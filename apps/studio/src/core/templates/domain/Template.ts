import type { AlignmentConfig, SvgFilterDefinitions, VerticalAlign } from '@tscaps/engine';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { DeclaredAnimation } from '@core/templates/domain/definition/DeclaredAnimation';
import type { SegmentSplitterConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { EffectConfig } from '@core/effect/domain/EffectConfig';
import type { TypographyConfig } from '@core/sheets/domain/TypographyConfig';
import type { RotationConfig } from '@core/sheets/domain/RotationConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { StyleVariants } from '@core/templates/domain/definition/StyleVariant';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { TemplateTile } from '@core/templates/domain/definition/TemplateTile';
import type { TemplateSound } from '@core/templates/domain/definition/TemplateSound';
import { BODY_ONLY_MODES, type TemplateModes } from '@core/templates/domain/definition/TemplateMode';

/**
 * A template carries configs (not splitter / effect instances) so the
 * editor can override individual fields per session. Splitter and effect
 * instances are constructed fresh from these configs in DocumentDeriver.
 */
export class Template {

  constructor(
    readonly metadata: TemplateMetadata,
    readonly typography: TypographyConfig,
    readonly rotation: RotationConfig,
    readonly alignment: AlignmentConfig,
    readonly rendering: RenderingConfig,
    readonly features: FeaturesConfig,
    readonly behindActor: BehindActorTemplateConfig,
    readonly effectConfigs: readonly EffectConfig[],
    readonly segmentSplitterConfigs: readonly SegmentSplitterConfig[],
    readonly lineSplitter: LineSplitterConfig,
    readonly styleControls: readonly ControlField[],
    readonly variants: StyleVariants,
    readonly svgFilterDefinitions: SvgFilterDefinitions,
    private readonly css: string,
    private readonly filtersSvg: string,
    readonly declaredAnimations: readonly DeclaredAnimation[],
    /** Fixed catalog dependencies declared by the stylesheet, independent of style controls. */
    readonly fontStackIds: readonly string[] = [],
    /** The caption the gallery's tile shows in place of the name, or `null` to show the name. */
    readonly tile: TemplateTile | null = null,
    /** The sounds the template plays on its captions' words, placed when it is applied. */
    readonly sounds: readonly TemplateSound[] = [],
    /** The body and any mode beyond it the template designs a layout of its own for. */
    readonly modes: TemplateModes = BODY_ONLY_MODES,
    /** Derived taggers run on every derivation and retag for the body captions. */
    readonly derivedTaggerConfigs: readonly DerivedTaggerConfig[] = [],
    /** Rules run once over a sheet's captions when the template is applied to them, in order. */
    readonly applyTimeRules: readonly ApplyTimeRuleConfig[] = [],
  ) { }

  getCss(): string {
    return this.css;
  }

  /**
   * The slot in `variants` that a sheet's preferred variant index lands
   * on for this template. A sheet's index is a preference, not a
   * position: it outlives templates that ship fewer variants — or none —
   * so every read of `variants` by index goes through here. Wraps into
   * range; returns `0` when the template ships no variants at all, where
   * the sheet renders the template's bare defaults.
   */
  resolveVariantIndex(preferredIndex: number): number {
    const count = this.variants.length;
    if (count === 0) return 0;
    return ((preferredIndex % count) + count) % count;
  }

  /**
   * The vertical anchor every caption of this template keeps, or `null`
   * when the reader is free to move it. A template that holds its anchor
   * holds the one its own alignment declares.
   */
  heldVerticalAlign(): VerticalAlign | null {
    return this.features.anchor.vertical ? null : this.alignment.verticalAlign;
  }

  /** Raw `filters.svg` source the template ships, or `''` if it has none. */
  getFiltersSvg(): string {
    return this.filtersSvg;
  }

  /** Returns a shallow copy carrying replacement `metadata` while preserving every style field. */
  withMetadata(metadata: TemplateMetadata): Template {
    return new Template(
      metadata,
      this.typography,
      this.rotation,
      this.alignment,
      this.rendering,
      this.features,
      this.behindActor,
      this.effectConfigs,
      this.segmentSplitterConfigs,
      this.lineSplitter,
      this.styleControls,
      this.variants,
      this.svgFilterDefinitions,
      this.css,
      this.filtersSvg,
      this.declaredAnimations,
      this.fontStackIds,
      this.tile,
      this.sounds,
      this.modes,
      this.derivedTaggerConfigs,
      this.applyTimeRules,
    );
  }
}
