import { CompositeTagger, TagRoutedTagger, type TagConditionParser, type Tagger } from '@tscaps/engine';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { DerivedTaggerContext, DerivedTaggerDescriptor } from '@core/derived-tagger/domain/DerivedTaggerDescriptor';
import type { TaggedDerivedTaggers } from '@core/derived-tagger/domain/TaggedDerivedTaggers';
import { IsolatedWordTaggerDescriptor } from '@core/derived-tagger/services/descriptors/IsolatedWordTaggerDescriptor';

/**
 * Registry of per-template derived taggers — taggers declared in a
 * template's layout configuration and recomputed dynamically on every
 * derivation and retag to stamp derived `StructureTag`s.
 */
export class DerivedTaggerRegistry {
  private readonly _byType = new Map<string, DerivedTaggerDescriptor>();

  constructor(private readonly tagConditionParser: TagConditionParser) {
    this.register(new IsolatedWordTaggerDescriptor(tagConditionParser));
  }

  get(type: DerivedTaggerConfig['type']): DerivedTaggerDescriptor {
    const descriptor = this._byType.get(type);
    if (!descriptor) throw new Error(`Unknown derived tagger type: ${type}`);
    return descriptor;
  }

  build(config: DerivedTaggerConfig, context: DerivedTaggerContext | null): Tagger {
    const descriptor = this.get(config.type) as DerivedTaggerDescriptor<typeof config>;
    return descriptor.build(config, context);
  }

  /**
   * Builds a composite tagger that runs the given configs in declared
   * order. An empty list yields an identity tagger.
   */
  buildPipeline(configs: ReadonlyArray<DerivedTaggerConfig>, context: DerivedTaggerContext | null): Tagger {
    return new CompositeTagger(configs.map((config) => this.build(config, context)));
  }

  /**
   * Builds a routed tagger covering the body (`configs`) and every tagged
   * mode (`tagged`). With nothing in `tagged` it is `buildPipeline(configs)`.
   */
  buildRoutedPipeline(
    configs: ReadonlyArray<DerivedTaggerConfig>,
    tagged: ReadonlyArray<TaggedDerivedTaggers>,
    context: DerivedTaggerContext | null,
  ): Tagger {
    const fallback = this.buildPipeline(configs, context);
    if (tagged.length === 0) return fallback;
    const routes = tagged.map((entry) => ({
      condition: this.tagConditionParser.parse(entry.tag),
      tagger: this.buildPipeline(entry.derivedTaggerConfigs, context),
    }));
    return new TagRoutedTagger(routes, fallback);
  }

  private register(descriptor: DerivedTaggerDescriptor): void {
    this._byType.set(descriptor.type, descriptor);
  }
}
