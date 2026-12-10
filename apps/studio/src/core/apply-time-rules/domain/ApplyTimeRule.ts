import type { Segment } from '@tscaps/engine';

/** What a rule is handed beside the captions it decides on. */
export interface ApplyTimeRuleContext {
  /**
   * Captions the person shaped by hand. A rule never tags one of them; it
   * reads them as they are, as neighbours of the ones it decides.
   */
  readonly fixed: ReadonlySet<string>;
  /** The tag a rule that ran before this one in the same pass gave a caption, by caption id. */
  readonly tagged: ReadonlyMap<string, string>;
  /**
   * Which pass this is, from 1. The first reads captions laid out with no
   * apply-time tag; each later one reads them laid out again with the tags
   * the pass before set, so a rule can take a second look at captions it
   * gave a tag for one. Passes stop once one decides what the one before
   * did.
   */
  readonly pass: number;
}

/**
 * A decision a template takes over the whole of a sheet's captions as its
 * own pipeline laid them out, only when the template is applied to them.
 * What it decides is a tag for some captions, set on every word of each:
 * `rest` for a caption it keeps plain, or another apply-time tag
 * (`APPLY_TIME_TAG_NAMES`) the template's derived taggers read. Tags stay
 * through every later edit and derivation, which is what lets a rule weigh
 * captions against each other without an edit to one ever changing another.
 */
export interface ApplyTimeRule {
  /**
   * The apply-time tag each caption of `captions`, one section's in reading
   * order, gets, by caption id; a caption absent gets none. Never one of
   * `context.fixed`, nor one of `context.tagged`.
   */
  decide(captions: ReadonlyArray<Segment>, context: ApplyTimeRuleContext): ReadonlyMap<string, string>;
}
