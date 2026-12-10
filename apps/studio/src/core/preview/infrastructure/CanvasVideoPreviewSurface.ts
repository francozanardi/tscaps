import { RenderTimeMap } from '@tscaps/engine';
import { SourcePicturePlacement } from '@tscaps/engine/advanced';
import type { PreviewAudioMix } from '@core/preview/domain/PreviewAudioMix';
import type { PreviewAudioLayerPlayer } from '@core/preview/domain/PreviewAudioLayerPlayer';
import type { PreviewFootage } from '@core/preview/domain/PreviewFootage';
import type { PreviewShownPicture } from '@core/preview/domain/PreviewShownPicture';
import type {
  PreviewLoadFailure,
  PreviewLoadFailureReason,
  VideoPreviewSurface,
  VideoPreviewSurfaceSnapshot,
} from '@core/preview/domain/VideoPreviewSurface';
import type { PreviewCutsSource, PreviewCutRange } from '@core/preview/domain/PreviewCutsSource';
import type { PreviewSourceLoader } from '@core/preview/domain/PreviewSourceLoader';
import type { OpenedPreviewSource } from '@core/preview/domain/OpenedPreviewSource';
import type { PlaybackClock } from '@core/preview/domain/PlaybackClock';
import type { PlaybackTimeSource } from '@core/preview/domain/PlaybackTimeSource';
import type { VideoFramePump } from '@core/preview/domain/VideoFramePump';
import type { AudioSamplePump } from '@core/preview/domain/AudioSamplePump';
import type { PreviewFootageLayer } from '@core/preview/domain/PreviewFootageLayer';
import { CanvasFramePainter } from '@core/preview/infrastructure/CanvasFramePainter';
import { ShownFrameRecordingFramePainter } from '@core/preview/infrastructure/ShownFrameRecordingFramePainter';
import { AnimationFramePlaybackTimeSource } from '@core/preview/infrastructure/AnimationFramePlaybackTimeSource';
import { AudioContextPlaybackClock } from '@core/preview/infrastructure/AudioContextPlaybackClock';
import { WebAudioAudioSamplePump } from '@core/preview/infrastructure/WebAudioAudioSamplePump';
import { RafVideoFramePump } from '@core/preview/infrastructure/RafVideoFramePump';
import { PreviewMemoryPressureLogger } from '@core/preview/infrastructure/PreviewMemoryPressureLogger';
import { MainThreadLongTaskLogger } from '@core/preview/infrastructure/MainThreadLongTaskLogger';
import type { PreviewResolutionCap } from '@core/preview/services/PreviewResolutionCap';

const TIME_DISPATCH_THRESHOLD_SEC = 0.001;
const MEMORY_DIAGNOSTICS_ENABLED = false;
const LONG_TASK_DIAGNOSTICS_ENABLED = false;

interface AudioRuntime {
  readonly context: AudioContext;
  /** The video's own level, ahead of `gain`. */
  readonly input: GainNode;
  /** The output level, under which every sound plays and scheduled mutes act. */
  readonly gain: GainNode;
}

interface PlaybackRuntime {
  readonly canvas: HTMLCanvasElement;
  /** Paints the canvas, and tells which frame it shows. */
  readonly painter: ShownFrameRecordingFramePainter;
  readonly audio: AudioRuntime;
  readonly clock: PlaybackClock;
  /** The clock as one time per animation frame: what a frame is drawn and published at. */
  readonly frameTime: PlaybackTimeSource;
}

interface LoadedRuntime {
  readonly source: OpenedPreviewSource;
  readonly videoPump: VideoFramePump;
  readonly audioPump: AudioSamplePump | null;
}

/**
 * Default {@link VideoPreviewSurface} implementation. Owns a
 * `<canvas>` created and mounted into the given container on
 * `start`, and composes a canvas painter, a unified playback
 * clock, and a pair of pumps that decode video and audio through
 * the {@link PreviewSourceLoader} port.
 *
 * Internally tracks playback in output time and translates to
 * source time at the snapshot boundary, so consumers see a
 * timeline that already excludes cut ranges.
 *
 * The surface holds its own {@link RenderTimeMap} and rebuilds it
 * only when the {@link PreviewCutsSource} reports a new range list.
 * On every such change the playback clock is re-anchored to the
 * equivalent output time of the current source position, and the
 * pumps restart, so audio and video stay in lockstep with the new
 * timeline.
 *
 * `start(container)` builds the runtime and appends the presentation
 * canvas on first call; subsequent calls with a different container
 * re-parent the same canvas, preserving the loaded source. `stop()`
 * tears the runtime down and detaches the canvas; a later `start`
 * rebuilds it from scratch.
 *
 * Footage layers play on a {@link PreviewFootageLayer} mounted over
 * the canvas, on the same clock, relayed every gesture the surface
 * takes. Audio layers play the same way on a
 * {@link PreviewAudioLayerPlayer} mounted on the surface's audio graph,
 * at the clock's rate: pitch shifted with it, as the video's own sound
 * is here.
 */
export class CanvasVideoPreviewSurface extends EventTarget implements VideoPreviewSurface {

  private runtime: PlaybackRuntime | null = null;
  private loaded: LoadedRuntime | null = null;
  private timeDispatchRafId = 0;
  private detachCutsListener: (() => void) | null = null;
  private memoryPressureLogger: PreviewMemoryPressureLogger | null = null;
  private longTaskLogger: MainThreadLongTaskLogger | null = null;

  private cachedRanges: ReadonlyArray<PreviewCutRange>;
  private cachedTimeMap: RenderTimeMap;

  private currentOutputTimeSec = 0;
  private scheduledStopOutputSec: number | null = null;
  private currentVolume = 1;
  private currentRate = 1;
  private isPlayingFlag = false;
  private isScrubbingFlag = false;
  private isReadyFlag = false;
  private loadFailure: PreviewLoadFailure | null = null;
  private loadGeneration = 0;

  constructor(
    private readonly loader: PreviewSourceLoader,
    private readonly cutsSource: PreviewCutsSource,
    private readonly resolutionCap: PreviewResolutionCap,
    private readonly footageLayer: PreviewFootageLayer,
    private readonly audioLayers: PreviewAudioLayerPlayer,
  ) {
    super();
    footageLayer.addEventListener('change', () => this.dispatchEvent(new Event('footagechange')));
    this.cachedRanges = [];
    this.cachedTimeMap = new RenderTimeMap(this.cachedRanges);
  }

  start(container: HTMLElement): void {
    if (this.runtime) {
      this.reparentPresentationCanvas(container);
      this.footageLayer.mount(container, this.runtime.frameTime, this.runtime.canvas, this.runtime.painter);
      return;
    }
    const canvas = this.buildPresentationCanvas();
    container.appendChild(canvas);
    const audio = this.buildAudioRuntime();
    const painter = new ShownFrameRecordingFramePainter(new CanvasFramePainter(canvas, this.resolutionCap), () => this.getTimeMap());
    const clock = new AudioContextPlaybackClock(audio.context);
    clock.setRate(this.currentRate);
    const frameTime = new AnimationFramePlaybackTimeSource(clock, document.timeline);
    this.runtime = { canvas, painter, audio, clock, frameTime };
    this.footageLayer.mount(container, frameTime, canvas, painter);
    this.audioLayers.mount(audio.context, audio.gain, clock, audio.input.gain);
    this.refreshTimeMapFromSource();
    this.detachCutsListener = this.cutsSource.onRangesChanged(this.onCutsChanged);
    this.startTimeDispatchLoop();
    this.startMemoryDiagnosticsIfEnabled();
    this.startLongTaskDiagnosticsIfEnabled();
  }

  private buildPresentationCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = 'calc(100% + 2px)';
    canvas.style.height = 'calc(100% + 2px)';
    canvas.style.margin = '-1px';
    canvas.style.maxWidth = 'none';
    canvas.style.maxHeight = 'none';
    // The box takes the output frame's shape, which need not be the video's.
    canvas.style.objectFit = 'contain';
    return canvas;
  }

  private reparentPresentationCanvas(container: HTMLElement): void {
    if (!this.runtime) return;
    if (this.runtime.canvas.parentElement === container) return;
    container.appendChild(this.runtime.canvas);
  }

  private startMemoryDiagnosticsIfEnabled(): void {
    if (!MEMORY_DIAGNOSTICS_ENABLED) return;
    this.memoryPressureLogger = new PreviewMemoryPressureLogger();
    this.memoryPressureLogger.start();
  }

  private startLongTaskDiagnosticsIfEnabled(): void {
    if (!LONG_TASK_DIAGNOSTICS_ENABLED) return;
    this.longTaskLogger = new MainThreadLongTaskLogger();
    this.longTaskLogger.start();
  }

  private refreshTimeMapFromSource(): void {
    const ranges = this.cutsSource.getRanges();
    if (ranges === this.cachedRanges) return;
    this.cachedRanges = ranges;
    this.cachedTimeMap = new RenderTimeMap(ranges);
  }

  stop(): void {
    this.unload();
    this.stopTimeDispatchLoop();
    this.detachCutsListener?.();
    this.detachCutsListener = null;
    this.memoryPressureLogger?.stop();
    this.memoryPressureLogger = null;
    this.longTaskLogger?.stop();
    this.longTaskLogger = null;
    this.footageLayer.unmount();
    this.audioLayers.unmount();
    if (this.runtime) {
      const context = this.runtime.audio.context;
      this.runtime.canvas.remove();
      this.runtime = null;
      void context.close().catch(() => { /* already closed */ });
    }
  }

  async load(source: Blob): Promise<void> {
    const runtime = this.runtime;
    if (!runtime) throw new Error('Surface must be started before loading a source.');
    this.unload();
    const generation = ++this.loadGeneration;
    try {
      const opened = await this.loader.open(source);
      if (generation !== this.loadGeneration) {
        opened.dispose();
        return;
      }
      this.prepareLoadedSource(runtime, opened);
      await this.paintInitialFrame();
      if (generation !== this.loadGeneration) return;
      this.footageLayer.showStillAt(0);
      await this.primeAudioDecoder();
      if (generation !== this.loadGeneration) return;
      this.markReadyAndDispatch();
    } catch (err) {
      if (generation !== this.loadGeneration) return;
      this.loadFailure = this.toLoadFailure(err);
      this.isReadyFlag = false;
      this.dispatchChange();
      throw err;
    }
  }

  unload(): void {
    this.loadGeneration++;
    if (this.loaded) {
      this.loaded.videoPump.cancel();
      this.loaded.audioPump?.cancel();
      this.loaded.source.dispose();
      this.loaded = null;
    }
    this.footageLayer.clear();
    this.audioLayers.stop();
    this.isReadyFlag = false;
    this.isPlayingFlag = false;
    this.currentOutputTimeSec = 0;
    this.scheduledStopOutputSec = null;
    if (this.runtime) {
      this.runtime.clock.seek(0);
      this.runtime.painter.clear();
    }
    this.dispatchChange();
  }

  async play(): Promise<void> {
    if (!this.runtime || !this.loaded || this.isPlayingFlag) return;
    await this.ensureAudioContextRunning();
    this.rewindIfParkedAtEnd();
    this.runtime.clock.play(this.currentOutputTimeSec);
    this.loaded.videoPump.startFromOutputTime(this.currentOutputTimeSec);
    this.loaded.audioPump?.startFromOutputTime(this.currentOutputTimeSec);
    this.footageLayer.playFrom(this.currentOutputTimeSec);
    this.audioLayers.playFrom(this.currentOutputTimeSec);
    this.isPlayingFlag = true;
    this.dispatchChange();
  }

  private rewindIfParkedAtEnd(): void {
    if (!this.runtime) return;
    const durationOutputSec = this.computeDurationOutputSec();
    if (durationOutputSec <= 0) return;
    if (this.currentOutputTimeSec < durationOutputSec) return;
    this.currentOutputTimeSec = 0;
    this.runtime.clock.seek(0);
    this.dispatchTimeChange();
  }

  pause(): void {
    if (!this.runtime || !this.isPlayingFlag) return;
    this.cancelScheduledStop();
    this.cancelScheduledAudioMute();
    this.runtime.clock.pause();
    this.currentOutputTimeSec = this.runtime.clock.currentOutputTimeSec();
    this.loaded?.videoPump.cancel();
    this.loaded?.audioPump?.cancel();
    this.footageLayer.pause();
    this.audioLayers.stop();
    this.isPlayingFlag = false;
    this.dispatchChange();
  }

  seek(sourceTimeSec: number): void {
    if (!this.runtime || !this.loaded) return;
    this.cancelScheduledStop();
    const outputSec = this.resolveSeekTarget(sourceTimeSec);
    this.runtime.clock.seek(outputSec);
    this.currentOutputTimeSec = outputSec;
    if (this.isPlayingFlag) {
      this.loaded.videoPump.startFromOutputTime(outputSec);
      this.loaded.audioPump?.startFromOutputTime(outputSec);
      this.footageLayer.playFrom(outputSec);
      this.audioLayers.playFrom(outputSec);
    } else if (this.isScrubbingFlag) {
      this.loaded.videoPump.paintScrubFrameAt(outputSec);
      this.footageLayer.scrubTo(outputSec);
    } else {
      void this.loaded.videoPump.paintSingleFrameAt(outputSec);
      this.footageLayer.showStillAt(outputSec);
    }
    this.dispatchTimeChange();
  }

  beginScrub(): void {
    if (this.isScrubbingFlag) return;
    this.isScrubbingFlag = true;
    this.loaded?.videoPump.beginScrubSession();
    this.footageLayer.beginScrub();
  }

  endScrub(): void {
    if (!this.isScrubbingFlag) return;
    this.isScrubbingFlag = false;
    this.loaded?.videoPump.endScrubSession();
    this.footageLayer.endScrub();
  }

  setVolume(level: number): void {
    this.currentVolume = Math.max(0, Math.min(1, level));
    if (this.runtime) this.runtime.audio.gain.gain.value = this.currentVolume;
    this.dispatchChange();
  }

  scheduleAudioMuteAt(sourceTimeSec: number): void {
    if (!this.runtime) return;
    const outputSec = this.getTimeMap().toOutputTime(sourceTimeSec);
    const audioContextSec = this.runtime.clock.audioContextTimeForOutputTime(outputSec);
    const gain = this.runtime.audio.gain.gain;
    const now = this.runtime.audio.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(this.currentVolume, now);
    gain.setValueAtTime(0, Math.max(now, audioContextSec));
  }

  cancelScheduledAudioMute(): void {
    if (!this.runtime) return;
    const gain = this.runtime.audio.gain.gain;
    const now = this.runtime.audio.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(this.currentVolume, now);
  }

  scheduleStopAt(sourceTimeSec: number): void {
    if (!this.loaded) return;
    const outputSec = this.getTimeMap().toOutputTime(sourceTimeSec);
    this.scheduledStopOutputSec = outputSec;
    this.loaded.videoPump.paintNoFurtherThan(outputSec);
  }

  cancelScheduledStop(): void {
    if (this.scheduledStopOutputSec === null) return;
    this.scheduledStopOutputSec = null;
    this.loaded?.videoPump.paintNoFurtherThan(null);
  }

  setPlaybackRate(rate: number): void {
    this.currentRate = Math.max(0.01, rate);
    if (!this.runtime) return;
    this.runtime.clock.setRate(this.currentRate);
    if (this.isPlayingFlag && this.loaded) {
      this.currentOutputTimeSec = this.runtime.clock.currentOutputTimeSec();
      this.loaded.videoPump.startFromOutputTime(this.currentOutputTimeSec);
      this.loaded.audioPump?.startFromOutputTime(this.currentOutputTimeSec);
      this.audioLayers.playFrom(this.currentOutputTimeSec);
    }
    this.dispatchChange();
  }

  setFootage(footage: PreviewFootage): void {
    this.footageLayer.setFootage(footage);
  }

  setAudioMix(mix: PreviewAudioMix): void {
    this.audioLayers.setLayers(mix.layers, mix.outputDurationSec);
    this.audioLayers.setInputLevel(mix.inputGain, mix.inputDucks);
  }

  isShowingFootage(): boolean {
    return this.footageLayer.isShowing();
  }

  shownPicture(): PreviewShownPicture | null {
    const footage = this.footageLayer.shownPicture();
    if (footage !== null) return footage;
    const canvas = this.runtime?.canvas ?? null;
    if (canvas === null || canvas.width === 0 || canvas.height === 0) return null;
    return { canvas, sourcePicture: SourcePicturePlacement.asIs(canvas.width, canvas.height, canvas.width, canvas.height) };
  }

  snapshot(): VideoPreviewSurfaceSnapshot {
    const sourceTime = this.getTimeMap().toSourceTime(this.currentOutputTimeSec);
    return {
      currentTimeSec: sourceTime,
      durationSec: this.openedDuration(),
      isPlaying: this.isPlayingFlag,
      volume: this.currentVolume,
      playbackRate: this.currentRate,
      videoSize: this.loaded
        ? { widthPx: this.loaded.source.widthPx, heightPx: this.loaded.source.heightPx }
        : null,
      isReady: this.isReadyFlag,
      loadFailure: this.loadFailure,
    };
  }

  captureStream(): MediaStream | null {
    if (!this.runtime) return null;
    const candidate = this.runtime.canvas as HTMLCanvasElement & { captureStream?: () => MediaStream };
    if (typeof candidate.captureStream !== 'function') return null;
    return candidate.captureStream();
  }

  captureFootageStream(): MediaStream | null {
    return this.footageLayer.captureStream();
  }

  private getTimeMap(): RenderTimeMap {
    return this.cachedTimeMap;
  }

  private readonly onCutsChanged = (): void => {
    const previousMap = this.cachedTimeMap;
    const previousSourceTime = previousMap.toSourceTime(this.currentOutputTimeSec);
    this.cachedRanges = this.cutsSource.getRanges();
    this.cachedTimeMap = new RenderTimeMap(this.cachedRanges);
    const sourceAfterCuts = this.cachedTimeMap.findContainingRange(previousSourceTime)?.endSec
      ?? previousSourceTime;
    const newOutputSec = this.cachedTimeMap.toOutputTime(sourceAfterCuts);
    this.currentOutputTimeSec = newOutputSec;
    if (this.runtime) this.runtime.clock.seek(newOutputSec);
    if (this.isPlayingFlag && this.loaded) {
      this.loaded.videoPump.startFromOutputTime(newOutputSec);
      this.loaded.audioPump?.startFromOutputTime(newOutputSec);
      this.footageLayer.playFrom(newOutputSec);
      this.audioLayers.playFrom(newOutputSec);
    } else if (this.loaded) {
      void this.loaded.videoPump.paintSingleFrameAt(newOutputSec);
      this.footageLayer.showStillAt(newOutputSec);
    }
    this.dispatchTimeChange();
  };

  private buildAudioRuntime(): AudioRuntime {
    const context = new AudioContext();
    const input = context.createGain();
    const gain = context.createGain();
    gain.gain.value = this.currentVolume;
    input.connect(gain);
    gain.connect(context.destination);
    return { context, input, gain };
  }

  private prepareLoadedSource(runtime: PlaybackRuntime, source: OpenedPreviewSource): void {
    runtime.painter.setIntrinsicSize(source.widthPx, source.heightPx);
    this.footageLayer.setFrameSize(source.widthPx, source.heightPx);
    const readTimeMap = (): RenderTimeMap => this.getTimeMap();
    const videoPump = new RafVideoFramePump(source.videoTrack, runtime.painter, runtime.clock, readTimeMap);
    const audioPump = source.audioTrack
      ? new WebAudioAudioSamplePump(source.audioTrack, runtime.audio.context, runtime.audio.input, runtime.clock, readTimeMap)
      : null;
    this.loaded = { source, videoPump, audioPump };
    this.loadFailure = null;
    this.currentOutputTimeSec = 0;
    runtime.clock.seek(0);
  }

  private markReadyAndDispatch(): void {
    this.isReadyFlag = true;
    this.dispatchChange();
  }

  private async paintInitialFrame(): Promise<void> {
    if (!this.loaded) return;
    await this.loaded.videoPump.paintSingleFrameAt(0);
  }

  private async primeAudioDecoder(): Promise<void> {
    if (!this.loaded?.audioPump) return;
    await this.loaded.audioPump.primeFirstFrame();
  }

  private resolveSeekTarget(sourceTimeSec: number): number {
    const map = this.getTimeMap();
    const adjusted = map.findContainingRange(sourceTimeSec)?.endSec ?? sourceTimeSec;
    const outputSec = map.toOutputTime(adjusted);
    const durationOutputSec = this.computeDurationOutputSec();
    return Math.max(0, Math.min(durationOutputSec, outputSec));
  }

  /**
   * The length of the source that is open, or `null` when none is or
   * when the one that opened reported no usable length. A decoder that
   * could not measure the track must not be reported as a zero-length
   * video.
   */
  private openedDuration(): number | null {
    if (!this.loaded) return null;
    const durationSec = this.loaded.source.durationSec;
    return durationSec > 0 ? durationSec : null;
  }

  private computeDurationOutputSec(): number {
    if (!this.loaded) return 0;
    const skipped = this.getTimeMap().totalSkipDuration();
    return Math.max(0, this.loaded.source.durationSec - skipped);
  }

  private async ensureAudioContextRunning(): Promise<void> {
    if (!this.runtime) return;
    if (this.runtime.audio.context.state !== 'suspended') return;
    await this.runtime.audio.context.resume();
  }

  private startTimeDispatchLoop(): void {
    const tick = (): void => {
      this.timeDispatchRafId = requestAnimationFrame(tick);
      this.publishCurrentTimeIfMoved();
    };
    this.timeDispatchRafId = requestAnimationFrame(tick);
  }

  private stopTimeDispatchLoop(): void {
    cancelAnimationFrame(this.timeDispatchRafId);
    this.timeDispatchRafId = 0;
  }

  private publishCurrentTimeIfMoved(): void {
    if (!this.runtime || !this.runtime.clock.isRunning()) return;
    // One tick can cross both bounds; the nearer one is what was asked for.
    if (this.pauseIfScheduledStopReached()) return;
    if (this.pauseIfEndOfTimelineReached()) return;
    const next = this.runtime.frameTime.currentOutputTimeSec();
    if (Math.abs(next - this.currentOutputTimeSec) < TIME_DISPATCH_THRESHOLD_SEC) return;
    this.currentOutputTimeSec = next;
    this.dispatchTimeChange();
  }

  private pauseIfScheduledStopReached(): boolean {
    if (!this.runtime || this.scheduledStopOutputSec === null) return false;
    const stopOutputSec = this.scheduledStopOutputSec;
    if (this.runtime.clock.currentOutputTimeSec() < stopOutputSec) return false;
    this.cancelScheduledStop();
    this.snapPlaybackTo(stopOutputSec);
    return true;
  }

  private pauseIfEndOfTimelineReached(): boolean {
    if (!this.runtime || !this.loaded) return false;
    const durationOutputSec = this.computeDurationOutputSec();
    if (durationOutputSec <= 0) return false;
    if (this.runtime.clock.currentOutputTimeSec() < durationOutputSec) return false;
    this.snapPlaybackTo(durationOutputSec);
    return true;
  }

  private snapPlaybackTo(outputSec: number): void {
    if (!this.runtime || !this.loaded) return;
    this.runtime.clock.pause();
    this.runtime.clock.seek(outputSec);
    this.currentOutputTimeSec = outputSec;
    this.loaded.videoPump.cancel();
    this.loaded.audioPump?.cancel();
    this.footageLayer.pause();
    this.audioLayers.stop();
    this.cancelScheduledAudioMute();
    this.isPlayingFlag = false;
    this.dispatchTimeChange();
    this.dispatchChange();
  }

  private dispatchChange(): void {
    this.dispatchEvent(new Event('change'));
  }

  private dispatchTimeChange(): void {
    this.dispatchEvent(new Event('timechange'));
  }

  private toLoadFailure(err: unknown): PreviewLoadFailure {
    return { reason: this.failureReasonOf(err), message: err instanceof Error ? err.message : String(err) };
  }

  // A blob whose file is gone fails its reads with `NotFoundError`, one the system will not hand over with
  // `NotReadableError`; the decoder may carry either as the cause of its own failure.
  private failureReasonOf(err: unknown): PreviewLoadFailureReason {
    for (let current = err; current instanceof Error; current = current.cause) {
      if (current.name === 'NotFoundError' || current.name === 'NotReadableError') return 'source-unreadable';
    }
    return 'unplayable';
  }
}
