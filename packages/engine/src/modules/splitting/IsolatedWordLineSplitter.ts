import type { LineSplitter } from '@modules/splitting/LineSplitter';
import type { Segment } from '@modules/document/Segment';
import { Line } from '@modules/document/Line';
import { StructureTag } from '@modules/tags/StructureTag';

/**
 * Breaks each segment around whichever word carries
 * `StructureTag.ISOLATED_WORD`:
 *
 * - the words before it, the word on its own line, then the words after it
 *   (omitting an empty side when the marked word opens or closes the segment);
 * - every word on one line when no word in the segment carries the tag.
 *
 * Performs no word selection and attaches no tags of its own: pair it with
 * `IsolatedWordTagger` (or any other tagger that marks `ISOLATED_WORD`)
 * before splitting, and `StructureTagger` afterwards to derive
 * `ISOLATED_LINE`.
 */
export class IsolatedWordLineSplitter implements LineSplitter {
  split(segments: ReadonlyArray<Segment>): Segment[] {
    return segments.map((segment) => this.splitSegment(segment));
  }

  private splitSegment(segment: Segment): Segment {
    const words = segment.getWords();
    if (words.length === 0) return segment;
    const isolatedIndex = words.findIndex((word) => word.hasTagName(StructureTag.ISOLATED_WORD));
    if (isolatedIndex === -1) return segment.with({ lines: [new Line({ words })] });
    const before = words.slice(0, isolatedIndex);
    const after = words.slice(isolatedIndex + 1);
    const lines: Line[] = [];
    if (before.length > 0) lines.push(new Line({ words: before }));
    lines.push(new Line({ words: [words[isolatedIndex]!] }));
    if (after.length > 0) lines.push(new Line({ words: after }));
    return segment.with({ lines });
  }
}
