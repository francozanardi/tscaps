import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';

/** A tag and the derived tagger pipeline for the captions whose words carry it. */
export interface TaggedDerivedTaggers {
  readonly tag: string;
  readonly derivedTaggerConfigs: ReadonlyArray<DerivedTaggerConfig>;
}
