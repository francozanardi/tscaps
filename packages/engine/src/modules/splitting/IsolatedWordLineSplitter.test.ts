import { describe, expect, it } from 'vitest';
import { IsolatedWordLineSplitter } from '@modules/splitting/IsolatedWordLineSplitter';
import { Segment } from '@modules/document/Segment';
import { Line } from '@modules/document/Line';
import { Word } from '@modules/document/Word';
import { TimeFragment } from '@modules/document/TimeFragment';
import { Tag } from '@modules/tags/Tag';
import { StructureTag } from '@modules/tags/StructureTag';

function word(text: string, index: number, isolated = false): Word {
  return new Word({
    text,
    time: new TimeFragment(index * 0.3, (index + 1) * 0.3),
    structureTags: isolated ? new Set([Tag.of(StructureTag.ISOLATED_WORD)]) : undefined,
  });
}

function segmentOf(words: Word[]): Segment {
  return new Segment({ lines: [new Line({ words })] });
}

describe('IsolatedWordLineSplitter', () => {
  const splitter = new IsolatedWordLineSplitter();

  it('splits before, around, and after the word carrying ISOLATED_WORD', () => {
    const result = splitter.split([segmentOf([
      word('your', 0),
      word('captions', 1, true),
      word('are', 2),
      word('everything', 3),
    ])])[0]!;

    expect(result.lines.map((line) => line.getText())).toEqual(['your', 'captions', 'are everything']);
  });

  it('omits the leading line when the first word carries ISOLATED_WORD', () => {
    const result = splitter.split([segmentOf([
      word('creators', 0, true),
      word('you', 1),
      word('know', 2),
    ])])[0]!;

    expect(result.lines.map((line) => line.getText())).toEqual(['creators', 'you know']);
  });

  it('omits the trailing line when the last word carries ISOLATED_WORD', () => {
    const result = splitter.split([segmentOf([
      word('nobody', 0),
      word('turning', 1, true),
    ])])[0]!;

    expect(result.lines.map((line) => line.getText())).toEqual(['nobody', 'turning']);
  });

  it('keeps every word on one line when no word carries ISOLATED_WORD', () => {
    const result = splitter.split([segmentOf([
      word('your', 0),
      word('captions', 1),
      word('matter', 2),
    ])])[0]!;

    expect(result.lines.map((line) => line.getText())).toEqual(['your captions matter']);
  });

  it('attaches no structure tags to lines itself (StructureTagger derives ISOLATED_LINE)', () => {
    const result = splitter.split([segmentOf([
      word('your', 0),
      word('captions', 1, true),
      word('matter', 2),
    ])])[0]!;

    for (const line of result.lines) {
      expect([...line.structureTags]).toEqual([]);
    }
  });
});
