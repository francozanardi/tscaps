import { describe, expect, it } from 'vitest';
import { IsolatedWordTagger } from '@modules/tagging/IsolatedWordTagger';
import { Document } from '@modules/document/Document';
import { Section } from '@modules/document/Section';
import { Segment } from '@modules/document/Segment';
import { Line } from '@modules/document/Line';
import { Word } from '@modules/document/Word';
import { TimeFragment } from '@modules/document/TimeFragment';
import { Tag } from '@modules/tags/Tag';
import { TagConditionParser } from '@modules/tags/TagConditionParser';
import { StructureTag } from '@modules/tags/StructureTag';
import type { WordEdgeReader } from '@modules/splitting/WordEdgeReader';

type TimedWord = [text: string, start: number, end: number];
type TaggedWord = [text: string, start: number, end: number, tags?: string[]];

function segmentOf(words: TimedWord[], shownUntil?: number): Segment {
  const built = words.map(([text, start, end]) => new Word({ text, time: new TimeFragment(start, end) }));
  const segment = new Segment({ lines: [new Line({ words: built })] });
  if (shownUntil === undefined) return segment;
  return segment.with({ effectTime: new TimeFragment(segment.wordTime.start, shownUntil) });
}

function documentOf(segments: ReadonlyArray<Segment>): Document {
  return new Document({ sections: [new Section({ segments: [...segments], kind: 'main' })] });
}

function pickedWordsOf(tagger: IsolatedWordTagger, segments: ReadonlyArray<Segment>): Array<string | null> {
  const tagged = tagger.tag(documentOf(segments));
  return tagged.sections[0]!.segments.map((segment) => {
    const marked = segment.getWords().filter((word) => word.hasTagName(StructureTag.ISOLATED_WORD));
    expect(marked.length).toBeLessThanOrEqual(1);
    return marked[0]?.text ?? null;
  });
}

const tagger = new IsolatedWordTagger({
  minLetters: 4, minSecondsOnScreen: 0.8, fallbackMinSecondsOnScreen: 0.8,
});

function pick(words: TimedWord[]): string | null {
  return pickedWordsOf(tagger, [segmentOf(words)])[0]!;
}

function pickShownUntil(words: TimedWord[], shownUntil: number): string | null {
  return pickedWordsOf(tagger, [segmentOf(words, shownUntil)])[0]!;
}

describe('IsolatedWordTagger', () => {
  it('picks the last word when it stays on screen long enough', () => {
    expect(pick([['nobody', 0, 0.3], ['turning', 0.3, 1.2]])).toBe('turning');
  });

  it('picks an earlier word when the last one leaves the screen too soon', () => {
    expect(pick([
      ['your', 0, 0.2], ['captions', 0.2, 0.9], ['are', 0.9, 1.1], ['the', 1.1, 1.2],
    ])).toBe('captions');
  });

  it('prefers the qualifying word closest to the end', () => {
    expect(pick([
      ['your', 0, 0.2], ['captions', 0.2, 0.6], ['shape', 0.6, 0.9], ['every', 0.9, 1.1],
      ['single', 1.1, 2.0], ['frame', 2.0, 2.1],
    ])).toBe('single');
  });

  it('never picks a word too short to carry a line', () => {
    expect(pick([['sound', 0, 0.2], ['on', 0.2, 2]])).toBeNull();
  });

  it('leaves every word unmarked when none qualifies', () => {
    expect(pick([['your', 0, 0.1], ['captions', 0.1, 0.2], ['are', 0.2, 0.3]])).toBeNull();
  });

  it('never picks the first word without allowFirstWord', () => {
    expect(pick([['captions', 0, 2], ['go', 2, 2.1]])).toBeNull();
  });

  it('counts the time the segment is shown for past its last word', () => {
    expect(pickShownUntil([['i', 0, 0.1], ['am', 0.1, 0.2], ['at', 0.2, 0.3], ['legoland', 0.3, 0.9]], 1.2))
      .toBe('legoland');
  });

  it('stops counting where the segment stops being shown', () => {
    expect(pickShownUntil([['i', 0, 0.1], ['am', 0.1, 0.2], ['at', 0.2, 0.3], ['legoland', 0.3, 0.9]], 0.9))
      .toBeNull();
  });

  it('ignores how long the word takes to say', () => {
    expect(pickShownUntil([['i', 0, 0.1], ['am', 0.1, 0.2], ['at', 0.2, 0.3], ['legoland', 0.3, 0.4]], 1.2))
      .toBe('legoland');
  });

  it('on multi-line segments, restricts candidates to standalone-line words and clears stale marks', () => {
    const parser = new TagConditionParser();
    const sorenLike = new IsolatedWordTagger({
      minLetters: 4,
      minSecondsOnScreen: 0.8,
      allowFirstWord: true,
      pickBy: 'spoken-duration',
      tagPriority: [parser.parse('emphasis')],
    });
    const segment = new Segment({
      lines: [
        new Line({
          words: [new Word({
            text: 'your',
            time: new TimeFragment(0, 0.14),
            structureTags: new Set([Tag.of(StructureTag.ISOLATED_WORD)]),
          })],
        }),
        new Line({ words: [new Word({ text: 'captions', time: new TimeFragment(0.14, 0.60) })] }),
        new Line({
          words: [
            new Word({ text: 'are', time: new TimeFragment(0.60, 0.72) }),
            new Word({ text: 'the', time: new TimeFragment(0.72, 0.84) }),
            new Word({ text: 'whole', time: new TimeFragment(0.84, 1.10), semanticTags: new Set([Tag.of('emphasis')]) }),
            new Word({ text: 'video', time: new TimeFragment(1.10, 1.50) }),
          ],
        }),
      ],
    });

    const tagged = sorenLike.tag(documentOf([segment])).sections[0]!.segments[0]!;
    expect(tagged.lines.map((line) => line.getText())).toEqual(['your', 'captions', 'are the whole video']);
    expect(tagged.lines[0]!.words[0]!.hasTagName(StructureTag.ISOLATED_WORD)).toBe(false);
    expect(tagged.lines[1]!.words[0]!.hasTagName(StructureTag.ISOLATED_WORD)).toBe(true);
    expect(tagged.lines[2]!.words[2]!.hasTagName(StructureTag.ISOLATED_WORD)).toBe(false);
  });

  it('picks nothing on a multi-line segment when no line holds a single word', () => {
    const segment = new Segment({
      lines: [
        new Line({ words: [new Word({ text: 'your', time: new TimeFragment(0, 0.2) }), new Word({ text: 'captions', time: new TimeFragment(0.2, 0.8) })] }),
        new Line({ words: [new Word({ text: 'are', time: new TimeFragment(0.8, 1.0) }), new Word({ text: 'everything', time: new TimeFragment(1.0, 2.0) })] }),
      ],
    });

    expect(pickedWordsOf(tagger, [segment])[0]).toBeNull();
  });

  it('is idempotent and keeps word references when marks already match', () => {
    const first = tagger.tag(documentOf([segmentOf([['your', 0, 0.2], ['captions', 0.2, 1.2]])]));
    const second = tagger.tag(first);
    expect(second.sections[0]!.segments[0]).toBe(first.sections[0]!.segments[0]);
  });

  describe('with a looser fallback time', () => {
    const loose = new IsolatedWordTagger({
      minLetters: 4, minSecondsOnScreen: 0.8, fallbackMinSecondsOnScreen: 0.6,
    });

    it('prefers a word reaching the stricter time over a later one reaching only the looser', () => {
      expect(pickedWordsOf(loose, [segmentOf([
        ['your', 0, 0.2], ['captions', 0.2, 0.4], ['shape', 0.4, 0.7], ['every', 0.7, 1.0],
      ])])[0]).toBe('captions');
    });

    it('falls back to the looser time when no word reaches the stricter one', () => {
      expect(pickedWordsOf(loose, [segmentOf([
        ['your', 0, 0.1], ['captions', 0.1, 0.4], ['matter', 0.4, 0.8],
      ])])[0]).toBe('captions');
    });
  });

  describe('with a tag priority', () => {
    const parser = new TagConditionParser();
    const prioritizing = new IsolatedWordTagger({
      minLetters: 4,
      minSecondsOnScreen: 0.8,
      fallbackMinSecondsOnScreen: 0.6,
      tagPriority: [parser.parse('alpha'), parser.parse('beta')],
    });

    function pickTagged(words: TaggedWord[]): string | null {
      const built = words.map(([text, start, end, tags]) => new Word({
        text,
        time: new TimeFragment(start, end),
        semanticTags: new Set((tags ?? []).map((name) => Tag.of(name))),
      }));
      return pickedWordsOf(prioritizing, [new Segment({ lines: [new Line({ words: built })] })])[0]!;
    }

    it('picks the tagged word over a later word the length rule would take', () => {
      expect(pickTagged([
        ['and', 0, 0.2], ['every', 0.2, 0.4], ['story', 0.4, 0.8, ['alpha']], ['becomes', 0.8, 1.0],
        ['different', 1.0, 2.0],
      ])).toBe('story');
    });

    it('passes over a tagged word shorter than minLetters', () => {
      expect(pickTagged([['has', 0, 0.2], ['humbled', 0.2, 0.6], ['me', 0.6, 1.6, ['alpha']]])).toBe('humbled');
      expect(pickTagged([['has', 0, 0.2], ['me', 0.2, 1.6, ['alpha']]])).toBeNull();
    });

    it('takes a tagged word on the looser time before an untagged one on the stricter', () => {
      expect(pickTagged([
        ['how', 0, 0.1], ['always', 0.1, 0.3], ['grateful', 0.4, 0.5, ['alpha']], ['really', 0.5, 1.1],
      ])).toBe('grateful');
    });

    it('falls back to the length rule when no tagged word stays on screen long enough', () => {
      expect(pickTagged([
        ['for', 0, 0.2], ['the', 0.2, 0.3], ['people', 0.3, 1.4], ['here', 1.4, 1.5, ['alpha']],
      ])).toBe('people');
    });

    it('picks a word matching an earlier condition over a later word matching a later one', () => {
      expect(pickTagged([
        ['the', 0, 0.2], ['biggest', 0.2, 0.5, ['alpha']], ['decisions', 0.5, 0.9, ['beta']], ['of', 0.9, 1.6],
      ])).toBe('biggest');
    });

    it('turns to a later condition when no word matches an earlier one', () => {
      expect(pickTagged([
        ['for', 0, 0.2], ['the', 0.2, 0.3], ['people', 0.3, 0.6, ['beta']], ['around', 0.6, 1.6],
      ])).toBe('people');
    });

    it('never picks a tagged first word without allowFirstWord', () => {
      expect(pickTagged([['quarterly', 0, 0.5, ['alpha']], ['recaps', 0.5, 1.6]])).toBe('recaps');
    });
  });

  describe('searching from the start', () => {
    const fromStart = new IsolatedWordTagger({
      minLetters: 5, minSecondsOnScreen: 0.8, searchFrom: 'start',
    });

    it('picks the qualifying word closest to the start', () => {
      expect(pickedWordsOf(fromStart, [segmentOf([
        ['and', 0, 0.1], ['i', 0.1, 0.2], ['truly', 0.2, 0.5], ['cannot', 0.5, 0.8], ['express', 0.8, 1.7],
      ])])[0]).toBe('truly');
    });

    it('still never picks the first word', () => {
      expect(pickedWordsOf(fromStart, [segmentOf([['quarterly', 0, 0.5], ['recaps', 0.5, 1.6]])])[0]).toBe('recaps');
    });

    it('passes over an early word too short to carry a line', () => {
      expect(pickedWordsOf(fromStart, [segmentOf([
        ['go', 0, 0.1], ['to', 0.1, 0.2], ['really', 0.2, 0.3], ['quickly', 0.3, 1.2],
      ])])[0]).toBe('really');
    });
  });

  describe('allowing the first word', () => {
    const firstAllowed = new IsolatedWordTagger({
      minLetters: 5, minSecondsOnScreen: 0.8, searchFrom: 'start', allowFirstWord: true,
    });

    it('picks the first word when it qualifies', () => {
      expect(pickedWordsOf(firstAllowed, [segmentOf([['creators', 0, 0.5], ['you', 0.5, 0.7], ['know', 0.7, 1.6]])])[0]).toBe('creators');
    });

    it('picks the only word of a segment that stays on screen long enough', () => {
      expect(pickedWordsOf(firstAllowed, [segmentOf([['captions', 0, 0.9]])])[0]).toBe('captions');
    });

    it('leaves the only word unmarked when it leaves the screen too soon', () => {
      expect(pickedWordsOf(firstAllowed, [segmentOf([['captions', 0, 0.3]])])[0]).toBeNull();
    });
  });

  describe('with floors on the segment and its lines', () => {
    const floored = new IsolatedWordTagger({
      minLetters: 4, minSecondsOnScreen: 0.8, allowFirstWord: true, minSegmentWords: 2, minLineChars: 2,
    });

    it('picks nothing in a segment with fewer words than the floor', () => {
      expect(pickedWordsOf(floored, [segmentOf([['chicken', 0, 1.5]])])[0]).toBeNull();
    });

    it('passes over a word whose isolation would leave a line too short', () => {
      expect(pickedWordsOf(floored, [segmentOf([['i', 0, 0.1], ['think', 0.1, 0.4], ['really', 0.4, 1.5]])])[0]).toBe('really');
    });

    it('picks nothing when every candidate would leave a line too short', () => {
      expect(pickedWordsOf(floored, [segmentOf([['i', 0, 0.1], ['think', 0.1, 1.5]])])[0]).toBeNull();
    });
  });

  describe('picking by spoken duration', () => {
    const chooser = new IsolatedWordTagger({
      minLetters: 4, minSecondsOnScreen: 0.6, allowFirstWord: true, pickBy: 'spoken-duration',
    });

    it('picks, within a segment, the word that takes longest to say', () => {
      expect(pickedWordsOf(chooser, [
        segmentOf([['found', 0, 0.2], ['legoland', 0.2, 0.9], ['today', 0.9, 1.2]]),
      ])).toEqual(['legoland']);
    });
  });

  describe('only at the ends', () => {
    const atEnds = new IsolatedWordTagger({
      minLetters: 4, minSecondsOnScreen: 0.6, allowFirstWord: true, onlyAtEnds: true,
    });

    it('picks the last word when it qualifies', () => {
      expect(pickedWordsOf(atEnds, [segmentOf([
        ['nobody', 0, 0.3], ['really', 0.3, 0.6], ['talks', 0.6, 0.9], ['about', 0.9, 1.0], ['moving', 1.0, 2.0],
      ])])[0]).toBe('moving');
    });

    it('falls back to the first word when the last one leaves too soon, passing over the middle', () => {
      expect(pickedWordsOf(atEnds, [segmentOf([
        ['nobody', 0, 0.3], ['really', 0.3, 0.6], ['talks', 0.6, 0.9], ['about', 0.9, 1.4], ['it', 1.4, 1.5],
      ])])[0]).toBe('nobody');
    });

    it('picks nothing when neither end qualifies', () => {
      expect(pickedWordsOf(atEnds, [segmentOf([
        ['so', 0, 0.3], ['nobody', 0.3, 1.2], ['knows', 1.2, 1.3], ['it', 1.3, 1.4],
      ])])[0]).toBeNull();
    });
  });

  describe('weighing the edges of a word', () => {
    const EDGES: Record<string, { topSpreadEm: number; bottomSpreadEm: number }> = {
      bounces: { topSpreadEm: 0.27, bottomSpreadEm: 0 },
      money: { topSpreadEm: 0, bottomSpreadEm: 0.23 },
      simply: { topSpreadEm: 0.27, bottomSpreadEm: 0.23 },
      ounces: { topSpreadEm: 0, bottomSpreadEm: 0 },
    };
    const reader: WordEdgeReader = { edgesOf: (word) => EDGES[word.text] ?? { topSpreadEm: 0, bottomSpreadEm: 0 } };
    const weighing = new IsolatedWordTagger({
      minLetters: 5, minSecondsOnScreen: 0.5, allowFirstWord: true, maxEdgeSpreadEm: 0.15,
    }, reader);

    it('picks a word uneven at the top only with nothing before it', () => {
      expect(pickedWordsOf(weighing, [segmentOf([['then', 0, 0.2], ['bounces', 0.2, 1.5], ['back', 1.5, 1.6]])])[0]).toBeNull();
      expect(pickedWordsOf(weighing, [segmentOf([['bounces', 0, 1.5], ['around', 1.5, 1.6], ['here', 1.6, 1.7]])])[0]).toBe('bounces');
    });

    it('picks a word uneven at the bottom only with nothing after it', () => {
      expect(pickedWordsOf(weighing, [segmentOf([['your', 0, 0.2], ['money', 0.2, 1.5], ['back', 1.5, 1.6]])])[0]).toBeNull();
      expect(pickedWordsOf(weighing, [segmentOf([['want', 0, 0.2], ['your', 0.2, 0.3], ['money', 0.3, 1.5]])])[0]).toBe('money');
    });

    it('picks a word uneven at both edges only alone', () => {
      expect(pickedWordsOf(weighing, [segmentOf([['simply', 0, 1.5], ['done', 1.5, 1.6]])])[0]).toBeNull();
    });

    it('picks a word even at both edges anywhere', () => {
      expect(pickedWordsOf(weighing, [segmentOf([['light', 0, 0.2], ['ounces', 0.2, 1.5], ['around', 1.5, 1.6]])])[0]).toBe('ounces');
    });

    it('ignores the shape of a word without a limit to weigh it against', () => {
      const indifferent = new IsolatedWordTagger({ minLetters: 5, minSecondsOnScreen: 0.5, allowFirstWord: true }, reader);
      expect(pickedWordsOf(indifferent, [segmentOf([['light', 0, 0.2], ['bounces', 0.2, 1.5], ['around', 1.5, 1.6]])])[0]).toBe('bounces');
    });
  });
  describe('with words excepted by their tags', () => {
    const parser = new TagConditionParser();
    const excepting = new IsolatedWordTagger({
      minLetters: 4,
      minSecondsOnScreen: 0.8,
      tagPriority: [parser.parse('emphasis')],
      exceptWords: parser.parse('rest'),
    });

    function pickExcepting(words: TaggedWord[]): string | null {
      const built = words.map(([text, start, end, tags]) => new Word({
        text,
        time: new TimeFragment(start, end),
        semanticTags: new Set((tags ?? []).map((name) => Tag.of(name))),
      }));
      return pickedWordsOf(excepting, [new Segment({ lines: [new Line({ words: built })] })])[0]!;
    }

    it('never picks an excepted word, even one the tag priority would take first', () => {
      expect(pickExcepting([
        ['the', 0, 0.2], ['story', 0.2, 0.6, ['emphasis', 'rest']], ['becomes', 0.6, 1.0], ['different', 1.0, 2.0],
      ])).toBe('different');
    });

    it('picks nothing in a segment whose every word is excepted', () => {
      expect(pickExcepting([
        ['the', 0, 0.2, ['rest']], ['story', 0.2, 0.6, ['rest']], ['becomes', 0.6, 2.0, ['rest']],
      ])).toBeNull();
    });
  });
  describe('with relaxed rules for some segments', () => {
    const parser = new TagConditionParser();
    const strictRules = { minLetters: 4, minSecondsOnScreen: 0.8 };
    const relaxing = new IsolatedWordTagger(strictRules, null, {
      when: parser.parse('loose'),
      tagger: new IsolatedWordTagger({ ...strictRules, allowFirstWord: true }),
    });

    function segmentTagged(words: TaggedWord[]): Segment {
      const built = words.map(([text, start, end, tags]) => new Word({
        text,
        time: new TimeFragment(start, end),
        semanticTags: new Set((tags ?? []).map((name) => Tag.of(name))),
      }));
      return new Segment({ lines: [new Line({ words: built })] });
    }

    it('picks a segment whose words carry the tag by the relaxed rules, and every other by its own', () => {
      expect(pickedWordsOf(relaxing, [
        segmentTagged([['somebody', 0, 1.5], ['is', 1.5, 1.6]]),
        segmentTagged([['somebody', 0, 1.5, ['loose']], ['is', 1.5, 1.6, ['loose']]]),
      ])).toEqual([null, 'somebody']);
    });
  });
});
