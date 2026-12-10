import {
  DomProbeWordEdgeReader,
  IsolatedWordTagger,
  type IsolatedWordRelaxedRules,
  type TagConditionParser,
  type Tagger,
  type WordEdgeReader,
} from '@tscaps/engine';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { DerivedTaggerContext, DerivedTaggerDescriptor } from '@core/derived-tagger/domain/DerivedTaggerDescriptor';
import type { IsolatedWordTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';

export class IsolatedWordTaggerDescriptor implements DerivedTaggerDescriptor<IsolatedWordTaggerConfig> {
  readonly type = 'isolated-word' as const;

  readonly defaultConfig: IsolatedWordTaggerConfig = {
    type: 'isolated-word',
    minLetters: 4,
    minSecondsOnScreen: 0.8,
  };

  // The two times on screen, the tag priority, the words ruled out, the relaxed rules, where the search starts,
  // whether the first word can stand alone, the floors on words and line
  // length, how a word is picked, whether only the ends can be lifted,
  // and how even a word's edges must be stay out of the editor: they are
  // tuned per template in template.json, and read as noise to someone
  // editing captions.
  readonly controlsSchema: readonly ControlField[] = [
    { id: 'minLetters', label: 'Min letters in big word', type: 'integer', default: 4, min: 1, max: 12 },
  ];

  constructor(private readonly tagConditionParser: TagConditionParser) {}

  build(config: IsolatedWordTaggerConfig, context: DerivedTaggerContext | null): Tagger {
    return this.buildTagger(config, context);
  }

  private buildTagger(config: IsolatedWordTaggerConfig, context: DerivedTaggerContext | null): IsolatedWordTagger {
    return new IsolatedWordTagger({
      minLetters: config.minLetters,
      minSecondsOnScreen: config.minSecondsOnScreen,
      fallbackMinSecondsOnScreen: config.fallbackMinSecondsOnScreen,
      tagPriority: (config.tagPriority ?? []).map((expression) => this.tagConditionParser.parse(expression)),
      searchFrom: config.searchFrom,
      allowFirstWord: config.allowFirstWord,
      minSegmentWords: config.minSegmentWords,
      minLineChars: config.minLineChars,
      pickBy: config.pickBy,
      onlyAtEnds: config.onlyAtEnds,
      maxEdgeSpreadEm: config.maxEdgeSpreadEm,
      exceptWords: config.except === undefined ? undefined : this.tagConditionParser.parse(config.except),
    }, this.edgeReaderFor(config, context), this.relaxedRulesFor(config, context));
  }

  /** The tagger for the captions `relaxed.when` holds for: the config with the relaxed fields in place of its own. */
  private relaxedRulesFor(config: IsolatedWordTaggerConfig, context: DerivedTaggerContext | null): IsolatedWordRelaxedRules | null {
    const { relaxed, ...ownFields } = config;
    if (relaxed === undefined) return null;
    const { when, ...relaxedFields } = relaxed;
    return {
      when: this.tagConditionParser.parse(when),
      tagger: this.buildTagger({ ...ownFields, ...relaxedFields }, context),
    };
  }

  /** A reader in the template's own fonts, only when geometry is available and edges are weighed. */
  private edgeReaderFor(config: IsolatedWordTaggerConfig, context: DerivedTaggerContext | null): WordEdgeReader | null {
    if (config.maxEdgeSpreadEm === undefined || context === null) return null;
    return new DomProbeWordEdgeReader({
      css: context.css,
      cssVars: context.cssVars,
      containerWidth: context.videoWidth,
      containerHeight: context.videoHeight,
    });
  }
}
