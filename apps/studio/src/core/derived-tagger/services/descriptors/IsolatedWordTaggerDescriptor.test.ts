import { describe, expect, it } from 'vitest';
import { Document, Line, Section, Segment, StructureTag, TagConditionParser, TimeFragment, Word } from '@tscaps/engine';
import { IsolatedWordTaggerDescriptor } from '@core/derived-tagger/services/descriptors/IsolatedWordTaggerDescriptor';

function segmentOf(words: ReadonlyArray<readonly [text: string, start: number, end: number]>): Segment {
  return new Segment({
    lines: [new Line({ words: words.map(([text, start, end]) => new Word({ text, time: new TimeFragment(start, end) })) })],
  });
}

function isolatedWordsOf(
  descriptor: IsolatedWordTaggerDescriptor,
  overrides: Partial<IsolatedWordTaggerDescriptor['defaultConfig']>,
  words: ReadonlyArray<readonly [text: string, start: number, end: number]>,
): string[] {
  const config = { ...descriptor.defaultConfig, ...overrides, type: 'isolated-word' as const };
  const tagger = descriptor.build(config, null);
  const doc = new Document({ sections: [new Section({ kind: 'main', segments: [segmentOf(words)] })] });
  const tagged = tagger.tag(doc);
  return tagged
    .getWords()
    .filter((word) => word.hasTagName(StructureTag.ISOLATED_WORD))
    .map((word) => word.text);
}

describe('IsolatedWordTaggerDescriptor', () => {
  const descriptor = new IsolatedWordTaggerDescriptor(new TagConditionParser());

  it('does not fall back below minSecondsOnScreen when fallbackMinSecondsOnScreen is omitted', () => {
    const words = [
      ['this', 0, 0.2],
      ['moment', 0.2, 1.0],
      ['here', 1.0, 1.2],
    ] as const;

    expect(isolatedWordsOf(descriptor, { minSecondsOnScreen: 1.6 }, words)).toEqual([]);
  });

  it('uses fallbackMinSecondsOnScreen when a template explicitly declares one', () => {
    const words = [
      ['this', 0, 0.2],
      ['moment', 0.2, 1.0],
      ['here', 1.0, 1.2],
    ] as const;

    expect(isolatedWordsOf(descriptor, { minSecondsOnScreen: 1.6, fallbackMinSecondsOnScreen: 0.6 }, words)).toEqual(['moment']);
  });
});
