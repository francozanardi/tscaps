import { Tagger } from '@modules/tagging/Tagger';
import type { Document } from '@modules/document/Document';
import type { Section } from '@modules/document/Section';
import type { Segment } from '@modules/document/Segment';
import type { Line } from '@modules/document/Line';
import type { Word } from '@modules/document/Word';
import type { TagCondition } from '@modules/tags/TagCondition';
import type { WordEdgeReader } from '@modules/splitting/WordEdgeReader';
import { Tag } from '@modules/tags/Tag';
import { StructureTag } from '@modules/tags/StructureTag';

export interface IsolatedWordTaggerConfig {
  /**
   * Fewest letters a word needs to be picked as the isolated word of its
   * segment. Counted per letter, so in scripts that write a word in one
   * or two characters few words reach it.
   */
  readonly minLetters: number;
  /**
   * Least time, in seconds, a word must stay on screen — from the moment
   * it is said to the moment its segment ends — to be picked.
   */
  readonly minSecondsOnScreen: number;
  /**
   * A looser time on screen, tried only when no word reaches
   * `minSecondsOnScreen`, so a segment still gets a picked word without a
   * better candidate further back losing to a closer one. No second pass
   * when absent or not below `minSecondsOnScreen`.
   */
  readonly fallbackMinSecondsOnScreen?: number | undefined;
  /**
   * Tag conditions tried before untagged words, in order: the first that
   * finds a qualifying word picks it. Tagged words still obey `minLetters`
   * and every other floor. Absent means no tag preference.
   */
  readonly tagPriority?: ReadonlyArray<TagCondition> | undefined;
  /**
   * Words whose semantic tags satisfy this condition are never picked,
   * whatever else qualifies them; the rest of their segment still
   * competes. Absent means no word is ruled out by its tags.
   */
  readonly exceptWords?: TagCondition | undefined;
  /** Which end of the segment the search starts from. Absent means the end. */
  readonly searchFrom?: IsolatedWordSearchFrom | undefined;
  /**
   * Whether the first word can be picked too, a segment of one word
   * included. Absent means it cannot, which leaves at least one word
   * before it.
   */
  readonly allowFirstWord?: boolean | undefined;
  /**
   * Fewest words a segment needs before any of them is picked. A shorter
   * segment gets no isolated word. Absent means no floor.
   */
  readonly minSegmentWords?: number | undefined;
  /**
   * Fewest characters every resulting line would hold if the word stood
   * alone, counted as painted code points with one separator between
   * words. A word whose isolation would leave a shorter side — before it,
   * after it, or itself — is passed over. Absent means no floor.
   */
  readonly minLineChars?: number | undefined;
  /**
   * Which qualifying word a segment picks when more than one does.
   * `position`, the default, takes the first in `searchFrom` order;
   * `spoken-duration` takes the one that takes longest to say, with
   * `searchFrom` order breaking ties.
   */
  readonly pickBy?: IsolatedWordPick | undefined;
  /**
   * Whether only the segment's two end words can be picked: its last word
   * and, with `allowFirstWord`, its first, tried in `searchFrom` order
   * under every other rule. Absent means any word.
   */
  readonly onlyAtEnds?: boolean | undefined;
  /**
   * How unevenly, in em of the lifted word's font, a word's letters may
   * end at its top or its bottom and still have words on that side. A
   * word whose top is more uneven can only be picked with nothing before
   * it (as the segment's first word); one whose bottom is, only with
   * nothing after it (as its last); one uneven at both, only alone. Read
   * through the tagger's `WordEdgeReader`; absent, or without a reader,
   * the shape of a word does not matter.
   */
  readonly maxEdgeSpreadEm?: number | undefined;
}

export type IsolatedWordSearchFrom = 'end' | 'start';

/** Another set of rules for the segments some of whose words satisfy `when`. */
export interface IsolatedWordRelaxedRules {
  readonly when: TagCondition;
  /** A tagger built with those rules, which picks the word of such a segment. */
  readonly tagger: IsolatedWordTagger;
}

export type IsolatedWordPick = 'position' | 'spoken-duration';

const LETTER_PATTERN = /[\p{L}\p{N}]/gu;

/**
 * Picks at most one word per segment to stand apart on its own line and
 * stamps `StructureTag.ISOLATED_WORD` on it, stripping any stale
 * `ISOLATED_WORD` from every other word in the section.
 *
 * On single-line segments (such as segments before line splitting), every
 * word competes. Once a segment is already laid out across multiple lines,
 * only words standing alone on their own line compete, so manual line
 * layouts are respected without a word inside a multi-word line stealing
 * the mark from a qualifying standalone word. Downstream consumers
 * (`IsolatedWordLineSplitter`, `StructureTagger`) react to the tag
 * without duplicating selection rules.
 */
export class IsolatedWordTagger extends Tagger {
  // Durations are sums of floating-point differences; below this they tie.
  private static readonly TIE_TOLERANCE = 1e-9;

  /**
   * @param edgeReader reads a word's edges when `maxEdgeSpreadEm` is set.
   * @param relaxed rules picking the word of the segments some of whose
   *   words satisfy its condition, in place of `_config`; absent, every
   *   segment is picked by `_config`.
   */
  constructor(
    private readonly _config: IsolatedWordTaggerConfig,
    private readonly edgeReader: WordEdgeReader | null = null,
    private readonly relaxed: IsolatedWordRelaxedRules | null = null,
  ) {
    super();
  }

  tag(document: Document): Document {
    return document.with({
      sections: document.sections.map((section) => this.tagSection(section)),
    });
  }

  private tagSection(section: Section): Section {
    const segments = section.segments.map((segment) => this.applyMark(segment, this.pickerFor(segment).candidateIn(segment)));
    return section.with({ segments });
  }

  /** This tagger, or the relaxed one for a segment some of whose words satisfy its condition. */
  private pickerFor(segment: Segment): IsolatedWordTagger {
    const relaxed = this.relaxed;
    if (relaxed === null) return this;
    return segment.getWords().some((word) => relaxed.when.evaluate(word.semanticTags)) ? relaxed.tagger : this;
  }

  private applyMark(segment: Segment, targetWordIndex: number | null): Segment {
    let offset = 0;
    let changed = false;
    const lines = segment.lines.map((line) => {
      const updated = this.markLine(line, offset, targetWordIndex);
      offset += line.words.length;
      if (updated !== line) changed = true;
      return updated;
    });
    return changed ? segment.with({ lines }) : segment;
  }

  private markLine(line: Line, startOffset: number, targetWordIndex: number | null): Line {
    let changed = false;
    const words = line.words.map((word, idx) => {
      const shouldCarry = startOffset + idx === targetWordIndex;
      const carries = this.hasIsolatedWordTag(word);
      if (shouldCarry === carries) return word;
      changed = true;
      const tags = new Set<Tag>();
      for (const tag of word.structureTags) {
        if (tag.name !== StructureTag.ISOLATED_WORD) tags.add(tag);
      }
      if (shouldCarry) tags.add(Tag.of(StructureTag.ISOLATED_WORD));
      return word.with({ structureTags: tags });
    });
    return changed ? line.with({ words }) : line;
  }

  private hasIsolatedWordTag(word: Word): boolean {
    for (const tag of word.structureTags) {
      if (tag.name === StructureTag.ISOLATED_WORD) return true;
    }
    return false;
  }

  /** The word index this segment isolates, or null when none qualifies. */
  private candidateIn(segment: Segment): number | null {
    const words = segment.getWords();
    if (words.length === 0) return null;
    if (words.length < (this._config.minSegmentWords ?? 0)) return null;
    const standalone = segment.lines.length > 1 ? this.standaloneWordIndices(segment) : null;
    if (standalone !== null && standalone.size === 0) return null;
    const leavesScreenAt = segment.time.end;
    const fits = (word: Word, index: number): boolean =>
      !this.isExcepted(word)
      && this.letterCount(word) >= this._config.minLetters
      && (standalone === null || standalone.has(index))
      && this.edgesFitPlace(segment, words, index);
    for (const condition of this._config.tagPriority ?? []) {
      const tagged = this.bestFound(words, leavesScreenAt, (word, index) => condition.evaluate(word.semanticTags) && fits(word, index));
      if (tagged !== null) return tagged;
    }
    return this.bestFound(words, leavesScreenAt, fits);
  }

  private isExcepted(word: Word): boolean {
    return this._config.exceptWords?.evaluate(word.semanticTags) ?? false;
  }

  /** Flat word indices of every word standing alone on its own line in `segment`. */
  private standaloneWordIndices(segment: Segment): Set<number> {
    const indices = new Set<number>();
    let offset = 0;
    for (const line of segment.lines) {
      if (line.words.length === 1) indices.add(offset);
      offset += line.words.length;
    }
    return indices;
  }

  /** Whether the word at `index`, isolated, ends evenly on every side another line would sit. */
  private edgesFitPlace(segment: Segment, words: Word[], index: number): boolean {
    const limit = this._config.maxEdgeSpreadEm;
    if (limit === undefined || this.edgeReader === null) return true;
    const edges = this.edgeReader.edgesOf(words[index]!, segment);
    if (edges === null) return true;
    if (edges.topSpreadEm > limit && index !== 0) return false;
    if (edges.bottomSpreadEm > limit && index !== words.length - 1) return false;
    return true;
  }

  /** The word `matches` accepts on the strict time on screen, or failing that on the fallback time. */
  private bestFound(words: Word[], leavesScreenAt: number, matches: (word: Word, index: number) => boolean): number | null {
    const strict = this.bestOnScreenFor(words, leavesScreenAt, this._config.minSecondsOnScreen, matches);
    if (strict !== null) return strict;
    const fallback = this._config.fallbackMinSecondsOnScreen;
    if (fallback === undefined || fallback >= this._config.minSecondsOnScreen) return null;
    return this.bestOnScreenFor(words, leavesScreenAt, fallback, matches);
  }

  /** Among the words that qualify on `minSecondsOnScreen`, the one `pickBy` prefers. */
  private bestOnScreenFor(
    words: Word[],
    leavesScreenAt: number,
    minSecondsOnScreen: number,
    matches: (word: Word, index: number) => boolean,
  ): number | null {
    let bestIndex: number | null = null;
    let bestDuration = -1;
    for (const index of this.indicesInSearchOrder(words.length)) {
      const word = words[index]!;
      if (leavesScreenAt - word.time.start < minSecondsOnScreen || !matches(word, index)) continue;
      if (this.leavesShortLine(words, index)) continue;
      if (this._config.pickBy !== 'spoken-duration') return index;
      const duration = word.time.end - word.time.start;
      if (bestIndex === null || duration > bestDuration + IsolatedWordTagger.TIE_TOLERANCE) {
        bestIndex = index;
        bestDuration = duration;
      }
    }
    return bestIndex;
  }

  /** Whether isolating the word at `index` would leave any resulting line under `minLineChars`. */
  private leavesShortLine(words: Word[], index: number): boolean {
    const minLineChars = this._config.minLineChars;
    if (minLineChars === undefined) return false;
    const lines = [words.slice(0, index), [words[index]!], words.slice(index + 1)].filter((line) => line.length > 0);
    return lines.some((line) => this.paintedCharCount(line) < minLineChars);
  }

  private paintedCharCount(words: Word[]): number {
    const separators = Math.max(words.length - 1, 0);
    return words.reduce((sum, word) => sum + [...word.displayText].length, separators);
  }

  /**
   * Every index that can be isolated, the first only with `allowFirstWord`
   * and only the two ends with `onlyAtEnds`, in the order the search
   * visits them.
   */
  private indicesInSearchOrder(wordCount: number): number[] {
    const firstCandidate = this._config.allowFirstWord === true ? 0 : 1;
    const fromStart = Array.from({ length: Math.max(0, wordCount - firstCandidate) }, (_, offset) => offset + firstCandidate)
      .filter((index) => this._config.onlyAtEnds !== true || index === 0 || index === wordCount - 1);
    return this._config.searchFrom === 'start' ? fromStart : fromStart.reverse();
  }

  private letterCount(word: Word): number {
    return word.text.match(LETTER_PATTERN)?.length ?? 0;
  }
}
