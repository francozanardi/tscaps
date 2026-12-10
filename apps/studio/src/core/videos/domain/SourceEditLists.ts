import type { TrackEditList } from '@core/videos/domain/TrackEditList';

/**
 * The edit lists of a video file's video and audio tracks: how the file
 * says each track's media is played. `null` for a track without one, or
 * with one that only repeats, reorders, pauses or speeds up its media,
 * which nothing here applies.
 */
export class SourceEditLists {
  constructor(
    readonly video: TrackEditList | null,
    readonly audio: TrackEditList | null,
  ) {}

  /**
   * Whether either track leaves out media between two stretches it
   * plays. Read without the lists, as the editor's decoders read every
   * file, such a video's picture and sound drift apart.
   */
  skipsInside(): boolean {
    return (this.video?.skipsInside() ?? false) || (this.audio?.skipsInside() ?? false);
  }
}
