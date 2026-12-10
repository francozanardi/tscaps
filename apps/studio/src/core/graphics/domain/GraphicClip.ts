/**
 * A video clip handed to a graphic, decoded by whoever hands it in: the
 * graphic is handed the frame of the time its code asked for, one frame of
 * its own clock at a time.
 */
export interface GraphicClip {
  /** How long the clip plays, in seconds. */
  readonly durationSec: number;
  /**
   * The frame shown `sec` seconds into the clip; a time at or past its end
   * gives its last frame. A new frame each call, the caller's to hand on
   * or close. Asked mostly in order, so a decoder may read ahead.
   */
  frameAt(sec: number): Promise<VideoFrame | ImageBitmap>;
}
