// Further from the playhead than this, the frame shown is not the one it is on but one a seek left behind, still
// shown while the new one decodes; within it, a frame not yet replaced, however late.
const LONGEST_FRAME_GAP_SEC = 0.25;

/**
 * The moment whatever is drawn with the video's own picture is worked
 * out at: the time of the frame that picture shows, while that frame is
 * the one the playhead is on, so a shot's camera, which layers show and
 * how each looks are those of the frame under them, frame for frame, as
 * the export works them out. The playhead otherwise, and where the frame
 * shown is not known.
 */
export class ShownPictureMoment {
  momentAt(playheadSec: number, shownFrameSec: number | null): number {
    if (shownFrameSec === null || !Number.isFinite(shownFrameSec)) return playheadSec;
    return Math.abs(playheadSec - shownFrameSec) < LONGEST_FRAME_GAP_SEC ? shownFrameSec : playheadSec;
  }
}
