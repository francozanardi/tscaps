import { describe, expect, it } from 'vitest';
import { RemovePunctuationEffect } from '@modules/effect/RemovePunctuationEffect';
import { Document } from '@modules/document/Document';
import { Line } from '@modules/document/Line';
import { Section } from '@modules/document/Section';
import { Segment } from '@modules/document/Segment';
import { TimeFragment } from '@modules/document/TimeFragment';
import { Word } from '@modules/document/Word';

function document(...texts: string[]): Document {
  const words = texts.map((text, index) => new Word({ text, time: new TimeFragment(index, index + 1) }));
  return new Document({ sections: [new Section({ kind: 'main', segments: [
    new Segment({ id: 'a', hidden: false, lines: [new Line({ words })] }),
  ] })] });
}

function shown(effect: RemovePunctuationEffect, ...texts: string[]): string[] {
  return effect.apply(document(...texts)).getWords().map((word) => word.displayText);
}

describe('RemovePunctuationEffect', () => {
  it('strips the marks that close a clause and keeps questions and exclamations', () => {
    expect(shown(new RemovePunctuationEffect(), 'wait...', 'end.', 'why?', 'go!', '15:30')).toEqual(['wait', 'end', 'why?', 'go!', '15:30']);
  });

  it('strips only the marks it is given, any number of them in a row', () => {
    const effect = new RemovePunctuationEffect(undefined, ['.', '?', '!']);

    expect(shown(effect, 'really?!', 'end.', 'so,')).toEqual(['really', 'end', 'so,']);
  });

  it('reaches past trailing quotes and keeps them', () => {
    const effect = new RemovePunctuationEffect(undefined, ['?']);

    expect(shown(effect, '"why?"')).toEqual(['"why"']);
  });

  it('strips nothing when given no marks', () => {
    expect(shown(new RemovePunctuationEffect(undefined, []), 'end.', 'why?')).toEqual(['end.', 'why?']);
  });
});
