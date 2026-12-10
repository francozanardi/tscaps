import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Mp4SourceEditListReader } from '@core/videos/infrastructure/Mp4SourceEditListReader';

/**
 * What the reader finds in real files. `avc-aac-edit-list-skips.mp4`
 * holds six seconds of video, one colour a second, whose edit list
 * plays 0–1.5 s, then 2.5–4.5 s, then 5–6 s of it: 4.5 s, as long as
 * its sound, which has no cuts of its own. It was written by ffmpeg
 * with its `moov` last, and the video track's `edts` then replaced by
 * hand. `avc-aac-1s.mp4` is an ordinary ffmpeg file.
 */

async function fixture(name: string): Promise<Blob> {
  return new Blob([await readFile(resolve(import.meta.dirname, '../../_shared/fixtures', name))]);
}

describe('Mp4SourceEditListReader', () => {
  const reader = new Mp4SourceEditListReader();

  it('finds the stretches an edit list leaves out of the video', async () => {
    const lists = await reader.read(await fixture('avc-aac-edit-list-skips.mp4'));

    expect(lists.skipsInside()).toBe(true);
    const skipped = lists.video?.skippedStretches(6) ?? [];
    expect(skipped.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([[1.5, 2.5], [4.5, 5]]);
  });

  it('counts media past the last played stretch as left out, up to where the track ends', async () => {
    const lists = await reader.read(await fixture('avc-aac-edit-list-skips.mp4'));

    const skipped = lists.video?.skippedStretches(7) ?? [];
    expect(skipped.at(-1)).toEqual({ startSec: 6, endSec: 7 });
  });

  it('finds nothing left out of a file whose edit lists only line its tracks up', async () => {
    const lists = await reader.read(await fixture('avc-aac-1s.mp4'));

    expect(lists.skipsInside()).toBe(false);
  });

  it('reads a file that is not an MP4 as having no edit lists', async () => {
    const lists = await reader.read(await fixture('tone-1s.ogg'));

    expect(lists.video).toBeNull();
    expect(lists.audio).toBeNull();
  });
});
