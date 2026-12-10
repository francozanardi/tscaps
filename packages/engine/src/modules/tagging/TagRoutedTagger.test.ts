import { describe, expect, it } from 'vitest';
import { CompositeTagger } from '@modules/tagging/CompositeTagger';
import { TagRoutedTagger } from '@modules/tagging/TagRoutedTagger';
import { IsolatedWordTagger } from '@modules/tagging/IsolatedWordTagger';
import type { Tagger } from '@modules/tagging/Tagger';
import { Document } from '@modules/document/Document';
import { Section } from '@modules/document/Section';
import { Segment } from '@modules/document/Segment';
import { Line } from '@modules/document/Line';
import { Word } from '@modules/document/Word';
import { TimeFragment } from '@modules/document/TimeFragment';
import { Tag } from '@modules/tags/Tag';
import { TagConditionParser } from '@modules/tags/TagConditionParser';
import { StructureTag } from '@modules/tags/StructureTag';

function segmentWith(words: Array<[string, number, number]>, semanticTag?: string): Segment {
  const built = words.map(([text, start, end]) => new Word({
    text,
    time: new TimeFragment(start, end),
    semanticTags: semanticTag ? new Set([Tag.of(semanticTag)]) : undefined,
  }));
  return new Segment({ lines: [new Line({ words: built })] });
}

function pickedWords(document: Document): Array<string | null> {
  return document.sections[0]!.segments.map((segment) =>
    segment.getWords().find((word) => word.hasTagName(StructureTag.ISOLATED_WORD))?.text ?? null);
}

describe('TagRoutedTagger', () => {
  const parser = new TagConditionParser();

  it('routes matching segments to their route tagger and leaves unmatched segments untouched with an empty fallback', () => {
    const routed = new TagRoutedTagger([
      {
        condition: parser.parse('spotlight'),
        tagger: new IsolatedWordTagger({ minLetters: 4, minSecondsOnScreen: 0.5, allowFirstWord: true }),
      },
    ], new CompositeTagger([]));

    const doc = new Document({
      sections: [new Section({
        kind: 'main',
        segments: [
          segmentWith([['plain', 0, 0.3], ['caption', 0.3, 1.5]]),
          segmentWith([['dramatic', 1.5, 2.0], ['reveal', 2.0, 3.0]], 'spotlight'),
        ],
      })],
    });

    expect(pickedWords(routed.tag(doc))).toEqual([null, 'reveal']);
  });

  it('hands consecutive matching segments together as one run while preserving segment order', () => {
    const spotlightRuns: string[][] = [];
    const fallbackRuns: string[][] = [];
    const recording = (target: string[][]): Tagger => ({
      tag(document) {
        target.push(document.sections[0]!.segments.map((segment) => segment.getText()));
        return document;
      },
    });
    const routed = new TagRoutedTagger([
      { condition: parser.parse('spotlight'), tagger: recording(spotlightRuns) },
    ], recording(fallbackRuns));

    const doc = new Document({
      sections: [new Section({
        kind: 'main',
        segments: [
          segmentWith([['the', 0, 0.2], ['first', 0.2, 1.4]], 'spotlight'),
          segmentWith([['the', 1.4, 1.6], ['second', 1.6, 2.4]], 'spotlight'),
          segmentWith([['the', 2.4, 2.6], ['third', 2.6, 3.6]]),
          segmentWith([['the', 3.6, 3.8], ['fourth', 3.8, 4.6]], 'spotlight'),
        ],
      })],
    });

    const result = routed.tag(doc);
    expect(spotlightRuns).toEqual([['the first', 'the second'], ['the fourth']]);
    expect(fallbackRuns).toEqual([['the third']]);
    expect(result.sections[0]!.segments.map((segment) => segment.getText()))
      .toEqual(['the first', 'the second', 'the third', 'the fourth']);
  });
});
