import type { Effect } from '@modules/effect/Effect';
import type { Document } from '@modules/document/Document';
import type { Segment } from '@modules/document/Segment';

/**
 * Strips trailing punctuation from each matching word's `displayText`,
 * leaving the original `text` (the transcription source of truth)
 * untouched. Only punctuation at the end of the word is removed, so
 * tokens like `google.com` or `15:30` keep their inner symbols. The
 * deriver re-runs splitters and taggers from `text`, so toggling this
 * effect off naturally restores the punctuated rendering on the next
 * derivation.
 *
 * Trailing quotes (`"`, `“`, `”`, `'`, `‘`, `’`) are preserved and
 * stripping reaches past them: `end."` becomes `end"`, and `said
 * "hello".` becomes `said "hello"`. Apostrophes in contractions
 * (`I'm`, `rockin'`) are left intact since they aren't trailing
 * punctuation.
 *
 * `marks` are the marks stripped, each a literal string matched at the
 * end of the word, any number of them in a row (`?!` goes whole when
 * both are listed). It defaults to `DEFAULT_MARKS`, which keeps `?` and
 * `!`. An empty list strips nothing.
 */
export class RemovePunctuationEffect implements Effect {
  /** The marks stripped when none are given: those that close a clause, without `?` and `!`. */
  static readonly DEFAULT_MARKS: readonly string[] = ['...', '.', ',', ';', ':', '…'];

  private static readonly TRAILING_QUOTES: readonly string[] = [
    '"',
    '“',
    '”',
    '\'',
    '‘',
    '’',
  ];

  private readonly marksBeforeTrailingQuotes: RegExp | null;

  constructor(
    private readonly segmentFilter: (segment: Segment) => boolean = () => true,
    marks: readonly string[] = RemovePunctuationEffect.DEFAULT_MARKS,
  ) {
    this.marksBeforeTrailingQuotes = this.buildRegex(marks);
  }

  apply(document: Document): Document {
    const newSections = document.sections.map((section) => {
      const newSegments = section.segments.map((segment) => {
        if (!this.segmentFilter(segment)) return segment;
        const newLines = segment.lines.map((line) => {
          const newWords = line.words.map((word) => {
            const stripped = this.strip(word.text);
            if (stripped === word.displayText) return word;
            return word.with({ displayText: stripped });
          });
          return line.with({ words: newWords });
        });
        return segment.with({ lines: newLines });
      });
      return section.with({ segments: newSegments });
    });
    return document.with({ sections: newSections });
  }

  private strip(text: string): string {
    if (this.marksBeforeTrailingQuotes === null) return text;
    return text.replace(this.marksBeforeTrailingQuotes, '');
  }

  /** Longest marks first, so `...` is taken whole before `.`; `null` when there is nothing to strip. */
  private buildRegex(marks: readonly string[]): RegExp | null {
    const nonEmpty = marks.filter((mark) => mark !== '');
    if (nonEmpty.length === 0) return null;
    const alternatives = [...nonEmpty]
      .sort((a, b) => b.length - a.length)
      .map((mark) => this.escapeForRegex(mark))
      .join('|');
    const quotes = RemovePunctuationEffect.TRAILING_QUOTES
      .map((quote) => this.escapeForRegex(quote))
      .join('|');
    return new RegExp(`(?:${alternatives})+(?=(?:${quotes})*$)`, 'u');
  }

  private escapeForRegex(literal: string): string {
    return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
