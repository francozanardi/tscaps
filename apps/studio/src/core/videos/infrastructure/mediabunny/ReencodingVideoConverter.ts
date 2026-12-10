import { ALL_FORMATS, BlobSource, Input, type InputTrack } from 'mediabunny';
import { RenderTimeMap } from '@tscaps/engine';
import type { CodecPolicy, MediaBunnyTranscodeCoordinator } from '@tscaps/engine/advanced';
import type { EncodedFileOutputStrategy } from '@core/_shared/domain/EncodedFileOutputStrategy';
import type { EncodedFileOutputStrategyFactory } from '@core/_shared/domain/EncodedFileOutputStrategyFactory';
import type { SoftwareHevcDecoder } from '@core/videos/domain/SoftwareHevcDecoder';
import type { SourceEditListReader } from '@core/videos/domain/SourceEditListReader';
import type { TrackEditList } from '@core/videos/domain/TrackEditList';
import type { VideoConversionReason } from '@core/videos/domain/VideoConversionReason';
import type { VideoConversionEstimate, VideoConverter } from '@core/videos/domain/VideoConverter';
import { VideoConversionFailedError } from '@core/videos/domain/errors/VideoConversionFailedError';

/** What a conversion leaves out of the source's picture and of its sound, each on its own track's timestamps. */
interface SkippedStretches {
  readonly video: RenderTimeMap;
  readonly audio: RenderTimeMap;
}

/**
 * Converts through the engine's own transcode coordinator into a
 * full-size H.264 MP4 staged on disk rather than in the heap. The
 * decoded frames go to the encoder as they are, never drawn: the output
 * keeps the source's pixels as stored, and a rotated source keeps its
 * rotation as metadata.
 *
 * A source converted for its codec is decoded by a software HEVC
 * decoder installed first; any other is decoded by the browser. Either
 * way, the stretches the source's edit lists leave out are left out:
 * the picture's and the sound's each on their own, and the result's
 * length follows the picture's.
 *
 * Never falls back to the `<video>`-element decoder the coordinator
 * offers: where the decoder does not take the track, the conversion
 * fails instead, because that decoder drops frames whenever the encoder
 * falls behind playback.
 *
 * An aborted conversion stops at the coordinator's next frame, and its
 * staged output is disposed of like any other.
 */
export class ReencodingVideoConverter implements VideoConverter {

  /**
   * Pixels a second that the whole conversion sustained on the slowest
   * machine measured, a 4-core Windows VM without a GPU, decoding HEVC
   * in software at 1080p. Faster machines and a hardware decoder finish
   * sooner, so the estimate errs long.
   */
  private static readonly PIXELS_PER_SECOND = 38_000_000;
  private static readonly OUTPUT_MIME_TYPE = 'video/mp4';

  constructor(
    private readonly softwareDecoder: SoftwareHevcDecoder,
    private readonly coordinator: MediaBunnyTranscodeCoordinator,
    private readonly codecPolicy: CodecPolicy,
    private readonly outputStrategyFactory: EncodedFileOutputStrategyFactory,
    private readonly editListReader: SourceEditListReader,
  ) {}

  async estimate(source: File): Promise<VideoConversionEstimate | null> {
    const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) return null;
      const stats = await track.computePacketStats(Infinity);
      const pixelsPerFrame = (await track.getDisplayWidth()) * (await track.getDisplayHeight());
      const decodedPixels = stats.packetCount * pixelsPerFrame;
      return { seconds: Math.ceil(decodedPixels / ReencodingVideoConverter.PIXELS_PER_SECOND), decodedPixels };
    } catch (cause) {
      console.warn('[video-conversion] estimate failed', cause);
      return null;
    } finally {
      input.dispose();
    }
  }

  async convert(
    source: File,
    reason: VideoConversionReason,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<File> {
    const strategy = this.outputStrategyFactory.create();
    try {
      if (reason === 'unreadable-codec') await this.softwareDecoder.install();
      signal.throwIfAborted();
      const skipped = await this.skippedStretches(source);
      signal.throwIfAborted();
      const converted = await this.transcode(source, skipped, strategy, onProgress, signal);
      return new File([converted], this.convertedName(source.name), { type: ReencodingVideoConverter.OUTPUT_MIME_TYPE });
    } catch (cause) {
      if (signal.aborted) throw cause;
      throw new VideoConversionFailedError({ cause });
    } finally {
      strategy.dispose();
    }
  }

  private async transcode(
    source: File,
    skipped: SkippedStretches,
    strategy: EncodedFileOutputStrategy,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<Blob> {
    await this.coordinator.execute({
      source,
      codecPolicy: this.codecPolicy,
      outputFormat: 'mp4',
      outputStream: await strategy.open(ReencodingVideoConverter.OUTPUT_MIME_TYPE),
      timeMap: skipped.video,
      audioTimeMap: skipped.audio,
      signal,
      onProgress: (progress) => onProgress(progress.percent / 100),
      confirmFallbackDecoder: async () => false,
    });
    return strategy.collect();
  }

  /** The stretches the source's edit lists leave out, up to where each of its tracks ends. */
  private async skippedStretches(source: File): Promise<SkippedStretches> {
    const editLists = await this.editListReader.read(source);
    if (!editLists.video && !editLists.audio) return { video: new RenderTimeMap([]), audio: new RenderTimeMap([]) };
    const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
    try {
      return {
        video: await this.skippedOf(editLists.video, await input.getPrimaryVideoTrack()),
        audio: await this.skippedOf(editLists.audio, await input.getPrimaryAudioTrack()),
      };
    } finally {
      input.dispose();
    }
  }

  private async skippedOf(editList: TrackEditList | null, track: InputTrack | null): Promise<RenderTimeMap> {
    if (!editList || !track) return new RenderTimeMap([]);
    return new RenderTimeMap(editList.skippedStretches(await track.computeDuration()));
  }

  /** Keeps the source's name, so the project it becomes is named the same: `IMG_0042.MOV` → `IMG_0042.mp4`. */
  private convertedName(sourceName: string): string {
    const dot = sourceName.lastIndexOf('.');
    return `${dot > 0 ? sourceName.slice(0, dot) : sourceName}.mp4`;
  }
}
