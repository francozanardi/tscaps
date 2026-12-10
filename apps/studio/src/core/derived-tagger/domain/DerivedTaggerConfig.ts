import type { IsolatedWordPick, IsolatedWordSearchFrom } from '@tscaps/engine';

/** Tagged union of every per-template derived tagger config. */
export type DerivedTaggerConfig = IsolatedWordTaggerConfig;

export interface IsolatedWordTaggerConfig {
  readonly type: 'isolated-word';
  /** Fewest letters a word needs to stand on a line of its own. */
  readonly minLetters: number;
  /** Least seconds a word stays on screen, from when it is said until its caption leaves, to stand alone. */
  readonly minSecondsOnScreen: number;
  /** Looser time on screen, tried only when no word reaches `minSecondsOnScreen`; absent means no second pass. */
  readonly fallbackMinSecondsOnScreen?: number;
  /** Tag expressions tried before the letters, in order; the first that finds a word picks it. */
  readonly tagPriority?: ReadonlyArray<string>;
  /**
   * A tag expression for words never lifted, whatever else qualifies them, such as `rest`, which the
   * template's apply-time rules set on the captions they keep plain. Absent means none is ruled out.
   */
  readonly except?: string;
  /** Which end of the caption the search starts from; absent means the end. */
  readonly searchFrom?: IsolatedWordSearchFrom;
  /** Whether the first word, or the only word of a caption, can stand alone too; absent means it cannot. */
  readonly allowFirstWord?: boolean;
  /** Fewest words a caption needs before any is lifted; absent means no floor. */
  readonly minSegmentWords?: number;
  /** Fewest characters every resulting line may hold; a word whose lifting leaves a shorter one is passed over. Absent means no floor. */
  readonly minLineChars?: number;
  /** Which qualifying word a caption lifts: the first in search order (default) or the one that takes longest to say. */
  readonly pickBy?: IsolatedWordPick;
  /** Whether only the caption's last word, and with `allowFirstWord` its first, can stand alone, in search order; absent means any word. */
  readonly onlyAtEnds?: boolean;
  /**
   * How unevenly, in em, a word's letters may end at its top or bottom and still have a line on that
   * side, measured in the lifted word's own font; a word past it at the top can only open the caption,
   * at the bottom only close it, at both only stand alone. Absent means the shape of a word does not matter.
   */
  readonly maxEdgeSpreadEm?: number;
  /**
   * Looser rules for the captions some of whose words satisfy `when`, a tag expression, such as the
   * `loose` an apply-time rule sets on the captions it gives another look: every other field here
   * replaces the same field above for those captions. Absent means every caption is picked by the above.
   */
  readonly relaxed?: IsolatedWordRelaxedConfig;
}

/** The fields of an isolated-word config a caption picked by looser rules takes instead, and which captions are. */
export type IsolatedWordRelaxedConfig = { readonly when: string } & Partial<Omit<IsolatedWordTaggerConfig, 'type' | 'relaxed'>>;
