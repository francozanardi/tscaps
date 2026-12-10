import { describe, expect, it } from 'vitest';
import { BidiJsAnalyzer } from '@modules/bidi/BidiJsAnalyzer';
import { CursiveScriptDetector } from '@modules/bidi/CursiveScriptDetector';
import { BidiJsCharacterClassifier } from '@modules/bidi/BidiJsCharacterClassifier';
import { LineBaseDirectionResolver } from '@modules/bidi/LineBaseDirectionResolver';
import { WordFragmenter } from '@modules/bidi/WordFragmenter';
import { DataAttribute } from '@modules/document/DataAttribute';
import { Decoration } from '@modules/document/Decoration';
import { Line } from '@modules/document/Line';
import { Segment } from '@modules/document/Segment';
import { TimeFragment } from '@modules/document/TimeFragment';
import { Word } from '@modules/document/Word';
import { InlineStyleEmitter } from '@modules/rendering/styles/InlineStyleEmitter';
import { ElementRenderOverrides } from '@modules/rendering/types/ElementRenderOverrides';
import { ElementMeasures } from '@modules/rendering/subtitle/ElementMeasures';
import { SubtreeIsolationMarks } from '@modules/rendering/subtitle/SubtreeIsolationMarks';
import { SegmentSubtreeHtmlBuilder, type SegmentSubtreeStyleInput } from '@modules/rendering/subtitle/SegmentSubtreeHtmlBuilder';
import { GraphemeWordSplitter } from '@modules/splitting/GraphemeWordSplitter';
import { BackgroundVideoFrameLayerMarkup } from '@modules/rendering/subtitle/BackgroundVideoFrameLayerMarkup';

const builder = new SegmentSubtreeHtmlBuilder(
  new GraphemeWordSplitter(),
  new WordFragmenter(
    new BidiJsAnalyzer(),
    new CursiveScriptDetector(),
    new LineBaseDirectionResolver(new BidiJsCharacterClassifier()),
    new BidiJsCharacterClassifier(),
  ),
  new BackgroundVideoFrameLayerMarkup(),
);

function styleInput(
  addressableElementIds: ReadonlySet<string>,
  ownStyles: Record<string, Record<string, string>> = {},
  segmentId = '',
): SegmentSubtreeStyleInput {
  const emitted = Object.values(ownStyles).flatMap((styles) => Object.keys(styles));
  return {
    scopeClass: 'tscaps-render-test-aaa111',
    baseInlineStyles: {},
    segmentInlineStyles: ownStyles[segmentId] ?? {},
    subtreeOverrides: ElementRenderOverrides.fromEntries(
      Object.entries(ownStyles)
        .filter(([elementId]) => elementId !== segmentId)
        .map(([elementId, inlineStyles]) => [elementId, { inlineStyles }] as const),
    ),
    splitWordsIntoLetters: false,
    includeVideoFrameLayer: false,
    extraWrapperStyles: {},
    extraSegmentClasses: [],
    decorationPlacements: new Map(),
    inlineStyleEmitter: new InlineStyleEmitter(new Set(emitted)),
    textDirection: 'ltr',
    addressableElementIds,
    elementMeasures: ElementMeasures.empty(),
    isolationMarks: SubtreeIsolationMarks.none(),
  };
}

function word(text: string, id: string, start: number, end: number): Word {
  return new Word({ id, text, time: new TimeFragment(start, end) });
}

function render(seg: Segment, addressableElementIds: ReadonlySet<string>): string {
  return builder.buildSegmentSubtree(styleInput(addressableElementIds), seg, 0.5, new Set(), 0);
}

function segmentOf(words: readonly Word[], id = 'seg-1'): Segment {
  return new Segment({ id, lines: [new Line({ id: 'line-1', words: [...words] })] });
}

describe('SegmentSubtreeHtmlBuilder element ids', () => {
  it('stamps no attribute when the stylesheet addresses nothing', () => {
    const html = render(segmentOf([word('hello', 'w-1', 0, 1)]), new Set());
    expect(html).not.toContain(DataAttribute.ELEMENT_ID);
  });

  it('stamps only the word that was asked for', () => {
    const seg = segmentOf([word('hello', 'w-1', 0, 1), word('there', 'w-2', 1, 2)]);
    const html = render(seg, new Set(['w-1']));
    expect(html).toContain(`${DataAttribute.ELEMENT_ID}="w-1"`);
    expect(html).not.toContain('w-2');
  });

  it('addresses a segment and a line by their own ids', () => {
    const seg = segmentOf([word('hello', 'w-1', 0, 1)]);
    const html = render(seg, new Set(['seg-1', 'line-1']));
    expect(html).toContain(`${DataAttribute.ELEMENT_ID}="seg-1"`);
    expect(html).toContain(`${DataAttribute.ELEMENT_ID}="line-1"`);
  });

  it('addresses a decoration by its own id, not its host word', () => {
    const hosted = new Word({
      id: 'w-1',
      text: 'party',
      time: new TimeFragment(0, 1),
      decoration: new Decoration({ id: 'dec-1', glyph: '🎉' }),
    });
    const html = render(segmentOf([hosted]), new Set(['dec-1']));
    expect(html).toContain(`${DataAttribute.ELEMENT_ID}="dec-1"`);
    expect(html).not.toContain('"w-1"');
  });

  // One token, two embedding levels, two painted elements — and the bidi
  // algorithm places each level separately, so the pieces can land far
  // apart on the line. A rule addressing the word means all of it; stamping
  // one piece would colour half a word.
  it('stamps every painted fragment of a bidi-split word', () => {
    const seg = segmentOf([word('טסקאפס.io', 'w-rtl', 0, 1)]);
    const html = render(seg, new Set(['w-rtl']));
    const occurrences = html.split(`${DataAttribute.ELEMENT_ID}="w-rtl"`).length - 1;
    expect(occurrences).toBe(2);
  });

  it('keeps the id out of the markup of elements it was not asked for', () => {
    const seg = segmentOf([word('hello', 'w-1', 0, 1)]);
    const withId = render(seg, new Set(['w-1']));
    const withoutId = render(seg, new Set());
    expect(withId.length).toBeGreaterThan(withoutId.length);
    expect(withoutId).toBe(withId.replace(` ${DataAttribute.ELEMENT_ID}="w-1"`, ''));
  });
});


/**
 * A stylesheet addressing an element declares on that element, so an
 * override scoped to it has to declare there too. Carried by an
 * ancestor, a custom property is only inherited, and inheritance is
 * what a declaration on the element itself replaces.
 */
describe('where an override scoped to an element lands', () => {
  const SEGMENT = new Segment({
    id: 'seg-1',
    lines: [new Line({ id: 'line-1', words: [word('hola', 'w1', 0, 1)] })],
  });
  const CARRIED = '--carried-by-the-consumer';

  /** The `style` attribute of the wrapper, the segment and the line, in that order. */
  function renderWith(ownStyles: Record<string, Record<string, string>>): string[] {
    const html = builder.buildSegmentSubtree(
      styleInput(new Set(['seg-1', 'line-1']), ownStyles, 'seg-1'), SEGMENT, 0.5, new Set(), 0,
    );
    return [...html.matchAll(/<div class="([^"]*)" style="([^"]*)"/g)].map((div) => div[2]!);
  }

  it('declares a segment override on the segment element', () => {
    const [, segment] = renderWith({ 'seg-1': { [CARRIED]: 'compiled' } });
    expect(segment).toContain(`${CARRIED}: compiled`);
  });

  it('leaves it off the scope wrapper, which the segment would only inherit it from', () => {
    const [wrapper] = renderWith({ 'seg-1': { [CARRIED]: 'compiled' } });
    expect(wrapper).not.toContain(CARRIED);
  });

  it('declares a line override on the line element', () => {
    const [, , line] = renderWith({ 'line-1': { [CARRIED]: 'compiled' } });
    expect(line).toContain(`${CARRIED}: compiled`);
  });

  it('leaves it off the segment, which the line would only inherit it from', () => {
    const [, segment] = renderWith({ 'line-1': { [CARRIED]: 'compiled' } });
    expect(segment).not.toContain(CARRIED);
  });

  it('lets a line declare over the segment it sits in', () => {
    const [, segment, line] = renderWith({
      'seg-1': { [CARRIED]: 'from-the-segment' },
      'line-1': { [CARRIED]: 'from-the-line' },
    });
    expect(segment).toContain(`${CARRIED}: from-the-segment`);
    expect(line).toContain(`${CARRIED}: from-the-line`);
  });
});

describe('the width of the line above', () => {
  const PREVIOUS = '--previous-line-width-em';

  function renderLines(): string[] {
    const seg = new Segment({
      id: 'seg-1',
      lines: [
        new Line({ id: 'line-1', words: [word('your', 'w-1', 0, 1)] }),
        new Line({ id: 'line-2', words: [word('captions', 'w-2', 1, 2)] }),
      ],
    });
    const input = {
      ...styleInput(new Set()),
      inlineStyleEmitter: new InlineStyleEmitter(new Set([PREVIOUS])),
      elementMeasures: new ElementMeasures(new Map([['line-1', 3.5], ['line-2', 2]])),
    };
    return builder.buildSegmentSubtree(input, seg, 0.5, new Set(), 0).split('class="line ').slice(1);
  }

  it('is carried by the second line, measured on the first', () => {
    expect(renderLines()[1]).toContain(`${PREVIOUS}: 3.5`);
  });

  it('is absent on the first line, which has none above it', () => {
    expect(renderLines()[0]).not.toContain(PREVIOUS);
  });
});

describe('how far a word starts from the start of its line', () => {
  const OFFSET = '--word-offset-em';

  function renderWords(): string[] {
    const seg = new Segment({
      id: 'seg-1',
      lines: [new Line({ id: 'line-1', words: [word('your', 'w-1', 0, 1), word('captions', 'w-2', 1, 2)] })],
    });
    const input = {
      ...styleInput(new Set()),
      inlineStyleEmitter: new InlineStyleEmitter(new Set([OFFSET])),
      elementMeasures: new ElementMeasures(new Map(), new Map(), new Map([['w-1', 0], ['w-2', 2.25]])),
    };
    return builder.buildSegmentSubtree(input, seg, 0.5, new Set(), 0).split('class="word ').slice(1);
  }

  it('is carried by each word, as measured', () => {
    const [first, second] = renderWords();

    expect(first).toContain(`${OFFSET}: 0`);
    expect(second).toContain(`${OFFSET}: 2.25`);
  });
});
