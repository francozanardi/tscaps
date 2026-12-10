import { SvgFilterDefinitions, SvgFilterDefinitionsParser } from '@tscaps/engine';
import type { AlignmentConfig } from '@tscaps/engine';
import { Template } from '@core/templates/domain/Template';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import type { TemplateSound } from '@core/templates/domain/definition/TemplateSound';
import type { TemplateSoundReader } from '@core/templates/services/TemplateSoundReader';
import { BODY_ONLY_MODES, type TemplateModes } from '@core/templates/domain/definition/TemplateMode';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import { BRIEF_SCENE_MS_DEFAULT, type FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { EffectConfig } from '@core/effect/domain/EffectConfig';
import type { SegmentSplitterConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { TypographyConfigSerializer, SerializedTypographyConfig } from '@core/sheets/services/TypographyConfigSerializer';
import type { RotationConfig } from '@core/sheets/domain/RotationConfig';
import type { StyleVariants } from '@core/templates/domain/definition/StyleVariant';
import type { CssAssetReferenceResolver } from '@core/templates/services/CssAssetReferenceResolver';
import type {
  BehindActorTemplateConfigSerializer,
  SerializedBehindActorTemplateConfig,
} from '@core/person-segmentation/services/BehindActorTemplateConfigSerializer';
import {
  TEMPLATE_RECORD_CURRENT_VERSION,
  type TemplateRecordMigrator,
} from '@core/templates/services/TemplateRecordMigrator';

export interface SerializedTemplate {
  readonly version: number;
  readonly metadata: TemplateMetadata;
  readonly typography: SerializedTypographyConfig;
  readonly rotation: RotationConfig;
  readonly alignment: AlignmentConfig;
  readonly rendering: RenderingConfig;
  readonly features: FeaturesConfig;
  readonly behindActor: SerializedBehindActorTemplateConfig;
  readonly effectConfigs: readonly EffectConfig[];
  readonly segmentSplitterConfigs: readonly SegmentSplitterConfig[];
  readonly derivedTaggerConfigs?: readonly DerivedTaggerConfig[];
  readonly lineSplitter: LineSplitterConfig;
  readonly styleControls: readonly ControlField[];
  readonly variants: StyleVariants;
  readonly css: string;
  readonly filtersSvg: string | null;
  readonly fontStackIds?: readonly string[];
  readonly sounds?: readonly TemplateSound[];
  readonly modes?: TemplateModes;
  readonly applyTimeRules?: readonly ApplyTimeRuleConfig[];
}

/**
 * Converts a `Template` to and from a JSON-serialisable record so any
 * persistence layer can store it without knowing the runtime class.
 * `deserialize` is the inverse of `serialize` for any template whose
 * fields are JSON-safe.
 *
 * Css and filters.svg are re-run through the asset reference resolver
 * on deserialise to defensively normalise any `asset:<id>` token left
 * in a saved override; a payload with no tokens passes through
 * unchanged.
 */
export class TemplateSerializer {

  constructor(
    private readonly cssAssetReferenceResolver: CssAssetReferenceResolver,
    private readonly svgFilterDefinitionsParser: SvgFilterDefinitionsParser,
    private readonly migrator: TemplateRecordMigrator,
    private readonly behindActorTemplateConfigSerializer: BehindActorTemplateConfigSerializer,
    private readonly typographyConfigSerializer: TypographyConfigSerializer,
    private readonly templateSoundReader: TemplateSoundReader,
  ) {}

  serialize(template: Template): SerializedTemplate {
    return {
      version: TEMPLATE_RECORD_CURRENT_VERSION,
      metadata: template.metadata,
      typography: this.typographyConfigSerializer.serialize(template.typography),
      rotation: template.rotation,
      alignment: template.alignment,
      rendering: template.rendering,
      features: template.features,
      behindActor: this.behindActorTemplateConfigSerializer.serialize(template.behindActor),
      effectConfigs: template.effectConfigs,
      segmentSplitterConfigs: template.segmentSplitterConfigs,
      ...(template.derivedTaggerConfigs.length > 0 ? { derivedTaggerConfigs: template.derivedTaggerConfigs } : {}),
      lineSplitter: template.lineSplitter,
      styleControls: template.styleControls,
      variants: template.variants,
      fontStackIds: template.fontStackIds,
      sounds: template.sounds,
      modes: template.modes,
      ...(template.applyTimeRules.length > 0 ? { applyTimeRules: template.applyTimeRules } : {}),
      css: template.getCss(),
      filtersSvg: this.normaliseFiltersSvg(template.getFiltersSvg()),
    };
  }

  /**
   * Accepts `unknown` because stored payloads may originate from
   * older schema versions: storage trusts whatever was written but
   * reads happen across app upgrades. The migrator brings the record
   * up to `TEMPLATE_RECORD_CURRENT_VERSION` before any field is read
   * off it.
   */
  deserialize(data: unknown): Template {
    if (typeof data !== 'object' || data === null) {
      throw new Error('Template payload is not an object.');
    }
    const migrated = this.migrator.migrate(
      data as Record<string, unknown>,
      TEMPLATE_RECORD_CURRENT_VERSION,
    ) as unknown as SerializedTemplate;
    if (typeof migrated.css !== 'string') {
      throw new Error('Template payload is missing a CSS string.');
    }
    if (migrated.filtersSvg !== null && migrated.filtersSvg !== undefined && typeof migrated.filtersSvg !== 'string') {
      throw new Error('Template payload filtersSvg must be a string or null.');
    }
    const filtersSvg = migrated.filtersSvg ?? '';
    return new Template(
      migrated.metadata,
      this.typographyConfigSerializer.deserialize(migrated.typography),
      migrated.rotation,
      migrated.alignment,
      migrated.rendering,
      this.backfillFeatures(migrated.features),
      this.behindActorTemplateConfigSerializer.deserialize(migrated.behindActor),
      migrated.effectConfigs,
      migrated.segmentSplitterConfigs,
      migrated.lineSplitter,
      migrated.styleControls,
      migrated.variants ?? [],
      filtersSvg ? this.svgFilterDefinitionsParser.parse(filtersSvg) : SvgFilterDefinitions.empty(),
      this.cssAssetReferenceResolver.resolve(migrated.css),
      filtersSvg ? this.cssAssetReferenceResolver.resolve(filtersSvg) : '',
      [],
      this.readFontStackIds(migrated.fontStackIds),
      null,
      this.templateSoundReader.readStored(migrated.sounds),
      this.readModes(migrated.modes),
      migrated.derivedTaggerConfigs ?? [],
      this.readApplyTimeRules(migrated.applyTimeRules),
    );
  }

  // Saved before modes existed, or by a build that wrote them otherwise,
  // a template designs only its body.
  private readModes(value: unknown): TemplateModes {
    if (typeof value !== 'object' || value === null) return BODY_ONLY_MODES;
    const modes = value as Partial<TemplateModes>;
    if (typeof modes.base?.label !== 'string' || !Array.isArray(modes.extra)) return BODY_ONLY_MODES;
    return {
      base: modes.base,
      extra: modes.extra.map((mode) => ({
        ...mode,
        derivedTaggerConfigs: Array.isArray(mode.derivedTaggerConfigs) ? mode.derivedTaggerConfigs : [],
      })),
    };
  }

  // Saved before apply-time rules existed, a template runs none. A rule
  // without a type is dropped; one this build cannot read throws when
  // the rules run, as for a built-in template.
  private readApplyTimeRules(value: unknown): readonly ApplyTimeRuleConfig[] {
    if (!Array.isArray(value)) return [];
    return value.filter((rule): rule is ApplyTimeRuleConfig =>
      typeof rule === 'object' && rule !== null && typeof (rule as { type?: unknown }).type === 'string');
  }

  private readFontStackIds(value: unknown): readonly string[] {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)))];
  }

  private normaliseFiltersSvg(filtersSvg: string): string | null {
    return filtersSvg === '' ? null : filtersSvg;
  }

  // Saved before a flag existed, a template carries no key for it.
  private backfillFeatures(features: FeaturesConfig): FeaturesConfig {
    return {
      ...features,
      anchor: features.anchor ?? { vertical: true },
      behindActorOverride: features.behindActorOverride ?? true,
      briefSceneMs: features.briefSceneMs ?? BRIEF_SCENE_MS_DEFAULT,
    };
  }
}
