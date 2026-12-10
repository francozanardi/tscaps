import { describe, expect, it } from 'vitest';
import { Document, Line, Section, Segment, Tag, TimeFragment, Word } from '@tscaps/engine';
import { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

const writer = new ApplyTimeTagWriter();

function documentOf(): Document {
  const word = (text: string, tags: string[] = []) => new Word({ text, time: new TimeFragment(0, 1), semanticTags: new Set(tags.map((tag) => Tag.of(tag))) });
  return new Document({
    sections: [
      new Section({ kind: 'main', segments: [
        new Segment({ id: 'one', lines: [new Line({ words: [word('hello', ['emphasis']), word('there')] })] }),
        new Segment({ id: 'two', lines: [new Line({ words: [word('again', ['loose'])] })] }),
      ] }),
      new Section({ kind: 'hook', segments: [new Segment({ id: 'three', lines: [new Line({ words: [word('hook', ['rest'])] })] })] }),
    ],
  });
}

function tagsOf(document: Document, segmentId: string): string[][] {
  const segment = document.getSegments().find((candidate) => candidate.id === segmentId)!;
  return segment.getWords().map((word) => [...word.semanticTags].map((tag) => tag.name));
}

describe('ApplyTimeTagWriter', () => {
  it('sets exactly the tag each named caption maps to, keeping the words\' other tags', () => {
    const assigned = writer.assign(documentOf(), new Map([['one', 'rest'], ['two', 'rest'], ['three', null]]));
    expect(tagsOf(assigned, 'one')).toEqual([['emphasis', 'rest'], ['rest']]);
    expect(tagsOf(assigned, 'two')).toEqual([['rest']]);
    expect(tagsOf(assigned, 'three')).toEqual([[]]);
  });

  it('takes rest off the captions named, and leaves their other apply-time tags', () => {
    const rested = writer.assign(documentOf(), new Map([['one', 'rest']]));
    expect(tagsOf(writer.releaseRest(rested, new Set(['one', 'two'])), 'one')).toEqual([['emphasis'], []]);
    expect(tagsOf(writer.releaseRest(rested, new Set(['one', 'two'])), 'two')).toEqual([['loose']]);
  });

  it('takes every apply-time tag off whole sheets', () => {
    const released = writer.releaseSheets(documentOf(), new Set(['main']));
    expect(tagsOf(released, 'two')).toEqual([[]]);
    expect(tagsOf(released, 'three')).toEqual([['rest']]);
  });

  it('returns the same document when no word changes', () => {
    const document = documentOf();
    expect(writer.assign(document, new Map([['two', 'loose']]))).toBe(document);
    expect(writer.releaseRest(document, new Set(['one']))).toBe(document);
  });
});
