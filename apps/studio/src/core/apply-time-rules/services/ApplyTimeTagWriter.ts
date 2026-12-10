import { Tag, type Document, type Line, type Section, type Segment, type Word } from '@tscaps/engine';
import { APPLY_TIME_TAG_NAMES, REST_TAG_NAME } from '@core/apply-time-rules/domain/ApplyTimeTag';

/**
 * Sets and takes off the apply-time tags (`APPLY_TIME_TAG_NAMES`) on the
 * words of whole captions; a word carries at most one of them. Every
 * method returns `document` itself when no word changes, and keeps every
 * caption whose words do not change as the same instance.
 */
export class ApplyTimeTagWriter {

  /**
   * `document` with every caption named in `tagOf` carrying on each word
   * exactly the apply-time tag it maps to, or none for `null`. Captions not
   * named keep theirs.
   */
  assign(document: Document, tagOf: ReadonlyMap<string, string | null>): Document {
    return this.rewrite(document, (_section, segment) => tagOf.has(segment.id) ? tagOf.get(segment.id)! : undefined);
  }

  /** `document` with `rest` off every word of the captions in `segmentIds`; their other apply-time tags stay. */
  releaseRest(document: Document, segmentIds: ReadonlySet<string>): Document {
    return this.rewrite(document, (_section, segment, current) =>
      segmentIds.has(segment.id) && current === REST_TAG_NAME ? null : undefined);
  }

  /** `document` with every apply-time tag off the sections whose sheet is one of `sheetIds`, every section when absent. */
  releaseSheets(document: Document, sheetIds?: ReadonlySet<string>): Document {
    return this.rewrite(document, (section) => sheetIds === undefined || sheetIds.has(section.kind) ? null : undefined);
  }

  /**
   * Rewrites every word's apply-time tag to what `target` answers for its
   * caption (given the tag the word carries now): a tag, `null` for none,
   * or `undefined` to leave the word alone.
   */
  private rewrite(
    document: Document,
    target: (section: Section, segment: Segment, current: string | null) => string | null | undefined,
  ): Document {
    let documentChanged = false;
    const sections = document.sections.map((section) => {
      let sectionChanged = false;
      const segments = section.segments.map((segment) => {
        const next = this.rewriteSegment(segment, (current) => target(section, segment, current));
        if (next !== segment) sectionChanged = true;
        return next;
      });
      if (!sectionChanged) return section;
      documentChanged = true;
      return section.with({ segments });
    });
    return documentChanged ? document.with({ sections }) : document;
  }

  private rewriteSegment(segment: Segment, target: (current: string | null) => string | null | undefined): Segment {
    let changed = false;
    const lines = segment.lines.map((line) => {
      const next = this.rewriteLine(line, target);
      if (next !== line) changed = true;
      return next;
    });
    return changed ? segment.with({ lines }) : segment;
  }

  private rewriteLine(line: Line, target: (current: string | null) => string | null | undefined): Line {
    let changed = false;
    const words = line.words.map((word) => {
      const next = this.rewriteWord(word, target);
      if (next !== word) changed = true;
      return next;
    });
    return changed ? line.with({ words }) : line;
  }

  private rewriteWord(word: Word, target: (current: string | null) => string | null | undefined): Word {
    const current = [...word.semanticTags].find((tag) => APPLY_TIME_TAG_NAMES.has(tag.name))?.name ?? null;
    const next = target(current);
    if (next === undefined || next === current) return word;
    const kept = [...word.semanticTags].filter((tag) => !APPLY_TIME_TAG_NAMES.has(tag.name));
    return word.with({ semanticTags: new Set(next === null ? kept : [...kept, Tag.of(next)]) });
  }
}
