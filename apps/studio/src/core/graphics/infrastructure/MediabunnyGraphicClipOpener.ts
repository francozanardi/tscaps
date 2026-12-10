import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from 'mediabunny';
import type { GraphicClipOpener } from '@core/graphics/domain/GraphicClipOpener';
import type { OwnedGraphicClip } from '@core/graphics/domain/OwnedGraphicClip';
import { MediabunnyGraphicClip } from '@core/graphics/infrastructure/MediabunnyGraphicClip';

/** Opens a video file as a clip with mediabunny, its first video track decoded through WebCodecs. */
export class MediabunnyGraphicClipOpener implements GraphicClipOpener {
  async open(file: Blob): Promise<OwnedGraphicClip> {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (track === null) throw new Error('The file holds no video');
      if (!(await track.canDecode())) throw new Error(`This browser cannot decode its video (${track.codec ?? 'unknown codec'})`);
      const firstSec = await track.getFirstTimestamp();
      const durationSec = Math.max(0, (await track.computeDuration()) - firstSec);
      return new MediabunnyGraphicClip(input, new VideoSampleSink(track), firstSec, durationSec);
    } catch (error) {
      input.dispose();
      throw error;
    }
  }
}
