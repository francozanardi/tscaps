import type { TagName } from '@core/tagging/domain/TagName';

/**
 * The tag an apply-time rule sets on every word of a caption it keeps
 * plain. Stored with the words like any semantic tag, so it outlives every
 * edit and derivation; taken off when the person reshapes the caption and
 * set afresh whenever the rules run again. A derived tagger configured to
 * rule it out (`except`) lifts no word that carries it, and a stylesheet
 * can read it (`.segment:has(.word.rest)`).
 */
export const REST_TAG_NAME = 'rest' satisfies TagName;

/**
 * The tag an apply-time rule sets on every word of a caption it gives
 * another look under looser rules: a derived tagger that declares relaxed
 * rules for it (`relaxed.when`) picks that caption's word by them. Kept
 * through edits like `rest`, and set afresh whenever the rules run again.
 */
export const LOOSE_TAG_NAME = 'loose' satisfies TagName;

/** Every tag an apply-time rule may set; all of them come off before the rules decide afresh. */
export const APPLY_TIME_TAG_NAMES: ReadonlySet<string> = new Set<string>([REST_TAG_NAME, LOOSE_TAG_NAME]);
