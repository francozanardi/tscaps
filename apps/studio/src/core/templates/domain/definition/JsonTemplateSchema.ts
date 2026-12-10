import type { TemplateTagName } from '@core/tagging/domain/TagName';
import type { AlignmentConfig } from '@tscaps/engine';
import type { ControlField, ControlValue } from '@core/templates/domain/definition/ControlField';
import type { SegmentSplitterConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { EffectConfig } from '@core/effect/domain/EffectConfig';
import type { SerializedTypographyConfig } from '@core/sheets/services/TypographyConfigSerializer';

/**
 * Typography as a template author writes it. Every knob is optional and
 * falls back to the app's default.
 *
 * The font is named, not spelled out: an author picks one of the
 * catalog's stacks by id and gets a face for every writing system their
 * readers may caption in, without having to know any of them.
 */
export interface JsonTypographyConfig extends Partial<Omit<SerializedTypographyConfig, 'fontStack'>> {
  readonly fontStack?: string;
}
import type { RotationConfig } from '@core/sheets/domain/RotationConfig';
import type { VideoFrameRequirement } from '@core/templates/domain/definition/RenderingConfig';
import type { StyleVariant } from '@core/templates/domain/definition/StyleVariant';

// Templates declare the effect configs they want as defaults. Each entry's
// sub-fields are optional; the loader fills missing fields from the
// descriptor's defaultConfig. Effects not listed here fall back to the
// registry's default (typically `enabled: false`).
export type EffectConfigOverride = Partial<EffectConfig> & { type: EffectConfig['type'] };

// Each entry in `segmentSplitters` declares one stage of the splitting
// pipeline. The `type` discriminator is required; every other field is
// optional and falls back to the descriptor's default.
export type SegmentSplitterEntry = Partial<SegmentSplitterConfig> & { type: SegmentSplitterConfig['type'] };

// Each entry in `derivedTaggers` declares one dynamically-computed structural
// tagger run on every derivation and retag. The `type` discriminator is
// required; every other field is optional and falls back to the descriptor's
// default.
export type DerivedTaggerEntry = Partial<DerivedTaggerConfig> & { type: DerivedTaggerConfig['type'] };

/**
 * A `styleControls` entry as it appears in `template.json`. Two forms:
 *
 * - **Shorthand** for a catalogued id: `{ id, default, cloudOnly?,
 *   label?, legend? }`. Type, unit, group and bounds come from
 *   `StyleControlCatalog` and cannot be redeclared; the two strings
 *   come from there too unless the template names the concept's role
 *   in its own layout.
 * - **Full** for a template-local id the catalog does not describe:
 *   the complete `ControlField` shape.
 *
 * `StyleControlResolver` picks the branch by consulting the catalog.
 */
export type JsonStyleControlEntry = ControlField | (Partial<ControlField> & { id: string; default: ControlValue });

/**
 * JSON-side rendering switches. The `padding` field is a CSS-padding
 * shorthand of `em` lengths (e.g. `"0.5em"`, `"1em 2em"`); the loader
 * parses it into the engine's per-side `EmEdges`.
 */
export interface JsonRenderingConfig {
  splitWordsIntoLetters?: boolean;
  videoFrame?: Partial<VideoFrameRequirement>;
  padding?: string;
}

/**
 * JSON-side opt-in for the text-behind-actor effect. `tagCondition`
 * is a boolean tag expression (e.g. `"peak or hook"`); absent
 * means every segment qualifies for automatic activation.
 */
export interface JsonBehindActorTemplateConfig {
  required?: boolean;
  tagCondition?: string;
}

/**
 * Opt-outs from features the engine treats as supported by default.
 * Every flag's default is `true` — a template only declares an entry
 * here when it does NOT support that feature (e.g. a template whose
 * layout would break if a per-word rotate were applied).
 */
export interface JsonFeaturesConfig {
  rotation?: { segment?: boolean; word?: boolean };
  /**
   * Which kinds of element the template's look survives being
   * animated. Keyed by the kind an animation lands on, so one entry
   * covers both the sheet's panel for that kind and one element
   * answering for itself. Declare `false` where an animation would
   * break the look — a caption that blends with the video cannot carry
   * one, since `transform` and `opacity` both put a stacking context
   * between the blend and the frame.
   */
  animation?: { segment?: boolean; line?: boolean; word?: boolean; decoration?: boolean };
  /**
   * Whether the reader may move the caption's anchor off the one the
   * template's `alignment` declares. Declare `vertical: false` for a
   * layout built from one edge of the caption box — one that sizes
   * space from where that edge landed — so dragging the caption and the
   * Position panel keep that edge pinned and move the caption along it.
   */
  anchor?: { vertical?: boolean };
  behindActorOverride?: boolean;
  /** Under how many milliseconds on screen a scene counts as too brief to read. `0` never hides one. */
  briefSceneMs?: number;
}

/** One word of a gallery tile's caption, as a template author writes it. */
export interface JsonTemplateTileWord {
  text: string;
  /** Semantic tag names the word carries. */
  tags?: string[];
  /** The emoji the word carries. */
  emoji?: string;
  /** The word being said at the moment the tile shows. At most one per tile. */
  said?: boolean;
}

/** The caption a gallery tile shows instead of the template's name: lines of words, in reading order. */
export interface JsonTemplateTile {
  lines: JsonTemplateTileWord[][];
}

/** What the editor calls a mode, as a template author writes it. */
export interface JsonTemplateModeIdentity {
  label?: string;
  /** One or two sentences the Layout tab shows under the mode's tab. */
  legend?: string;
}

/** A mode beyond the body, as a template author writes it. */
export interface JsonTemplateMode extends JsonTemplateModeIdentity {
  /** Which words go into the mode; a word joins it when any of them picks it. */
  matchers?: Array<{ type: string } & Record<string, unknown>>;
  /** The mode's own pipeline, filled in the way the body's `segmentSplitters` is. */
  segmentSplitters?: SegmentSplitterEntry[];
  /** The mode's own derived taggers, filled in the way the body's `derivedTaggers` is. */
  derivedTaggers?: DerivedTaggerEntry[];
  /** The mode's own line splitter, filled in the way the body's `lineSplitter` is. */
  lineSplitter?: Partial<LineSplitterConfig> & { type: LineSplitterConfig['type'] };
}

/**
 * The template's modes: `base` names the body, every caption no other
 * mode takes, laid out by the top-level `segmentSplitters` and
 * `lineSplitter`; every other key is a template tag (`spotlight`) and
 * describes the mode whose words carry it.
 */
export type JsonTemplateModes = { base?: JsonTemplateModeIdentity } & Partial<Record<TemplateTagName, JsonTemplateMode>>;

/** A sound the template plays on its words, as a template author writes it. */
export interface JsonTemplateSound {
  /** Tag expression a word's tags must satisfy (`"peak or hook"`). */
  when: string;
  /** A bundled sound's id (`"click-mouse"`). */
  sound: string;
  /** Linear gain, 0 to 1. Absent plays the sound at its own level. */
  volume?: number;
  /** Seconds from the word's start, from −10 to 10. Absent is 0. */
  offset?: number;
  /** Only a word that is the whole of its caption. Absent is false. */
  alone?: boolean;
  /**
   * Seconds a word must start after the last word that got this sound to
   * get it too, from 0 to 10; a word said sooner is passed over. Absent is 0.
   */
  minGap?: number;
}

// Full JSON schema for a template's template.json file. Splitter, alignment,
// rendering, and typography configs are partial; the loader fills missing
// fields with the system defaults. `segmentSplitters` is an ordered list —
// the deriver runs the entries left-to-right.
export interface JsonTemplateSchema {
  name: string;
  /**
   * The family the gallery lists this template under, as a
   * `TemplateCategory` slug. Absent means `lab` — a template that has
   * not said where it belongs has not left the workbench.
   */
  category?: string;
  /**
   * What the template looks like and what it suits, in a sentence or
   * two, for a reader choosing a look without seeing it. Required of
   * every built-in by the template contract.
   */
  description?: string;
  /** The day the template joined the gallery, as `YYYY-MM-DD`. */
  addedOn?: string;
  /**
   * Browsers this template must not be offered in, as `BrowserName`
   * slugs (`"chrome"`, `"edge"`, `"firefox"`, `"safari"`, `"opera"`).
   * Use to opt a template out of browsers where its CSS is known to
   * render incorrectly (e.g. `["firefox"]`).
   *
   * `"safari"` means WebKit, so it covers iOS Chrome and iOS Firefox
   * too — on iOS every browser paints with WebKit. Unknown slugs are
   * refused by the template contract.
   */
  unsupportedBrowsers?: string[];
  styleControls?: JsonStyleControlEntry[];
  typography?: JsonTypographyConfig;
  rotation?: Partial<RotationConfig>;
  segmentSplitters?: SegmentSplitterEntry[];
  derivedTaggers?: DerivedTaggerEntry[];
  lineSplitter?: Partial<LineSplitterConfig> & { type: LineSplitterConfig['type'] };
  alignment?: Partial<AlignmentConfig>;
  rendering?: JsonRenderingConfig;
  features?: JsonFeaturesConfig;
  behindActor?: JsonBehindActorTemplateConfig;
  effects?: EffectConfigOverride[];
  /**
   * Named style presets the template ships. Each variant overrides a
   * subset of `styleControls` values with the keys matching
   * `styleControls[].id`; unknown ids are silently ignored. A template
   * with two or more variants exposes a picker in the style tab and
   * powers the multi-speaker flow (one variant per speaker sheet,
   * cyclic by index). Omit or ship a single entry to behave as a
   * fixed-look template.
   */
  variants?: StyleVariant[];
  /**
   * The caption the gallery's tile shows instead of the template's name,
   * for a look one word cannot carry. Omit to show the name.
   */
  tile?: JsonTemplateTile;
  /**
   * Sounds placed on the captions' words when the template is applied,
   * as effects the person can then change or remove. Every word a
   * sound's `when` holds for gets one, at the moment it is said.
   */
  sounds?: JsonTemplateSound[];
  /**
   * Modes beyond the body: some captions laid out and styled their own
   * way, such as large key phrases, picked by matchers and routed by a
   * template tag the person can also set by hand. Absent means the body
   * is the only mode.
   */
  modes?: JsonTemplateModes;
  /**
   * Rules run once over a sheet's captions when the template is applied
   * to them, in order, each taking decisions across all of them at once
   * that the editor then keeps, such as spacing out the captions that
   * stand out (`cooldown`). Absent means none.
   */
  onApply?: ApplyTimeRuleConfig[];
}
