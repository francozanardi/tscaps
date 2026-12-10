import type { TimeRange } from '@tscaps/engine';

/**
 * What one track's edit list plays of the track's media: the stretches,
 * in playing order, on the timestamps a decoder reports for the track
 * when it applies only the list's first edit. Stretches never overlap
 * and only move forward; a list that repeats or reorders its media is
 * not one of these.
 */
export class TrackEditList {

  /** Gaps shorter than this are rounding between two edits that meet. */
  private static readonly GAP_TOLERANCE_SEC = 0.001;

  constructor(private readonly playedStretches: ReadonlyArray<TimeRange>) {}

  /**
   * Whether the list leaves out media between two stretches it plays.
   * Played without the list, such a track runs behind the other tracks
   * from the first left-out stretch on.
   */
  skipsInside(): boolean {
    return this.gapsBetweenPlayedStretches().length > 0;
  }

  /**
   * The stretches of the track's media the list leaves out, up to
   * `trackEndSec`: between the stretches it plays, and after the last
   * one. Media before the first played stretch sits before zero and is
   * not listed.
   */
  skippedStretches(trackEndSec: number): ReadonlyArray<TimeRange> {
    const skipped = [...this.gapsBetweenPlayedStretches()];
    const last = this.playedStretches.at(-1);
    if (last && trackEndSec - last.endSec > TrackEditList.GAP_TOLERANCE_SEC) {
      skipped.push({ startSec: last.endSec, endSec: trackEndSec });
    }
    return skipped;
  }

  private gapsBetweenPlayedStretches(): ReadonlyArray<TimeRange> {
    const gaps: TimeRange[] = [];
    for (let index = 1; index < this.playedStretches.length; index++) {
      const before = this.playedStretches[index - 1]!;
      const after = this.playedStretches[index]!;
      if (after.startSec - before.endSec > TrackEditList.GAP_TOLERANCE_SEC) {
        gaps.push({ startSec: before.endSec, endSec: after.startSec });
      }
    }
    return gaps;
  }
}
