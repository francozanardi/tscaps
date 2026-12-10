import { describe, expect, it } from 'vitest';
import {
  Document,
  Line,
  Section,
  Segment,
  TimeFragment,
  Word,
  type AlignmentConfig,
  type SvgFilterDefinitions,
  Tag,
  TagConditionParser,
} from '@tscaps/engine';
import { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import { EffectRegistry } from '@core/effect/services/EffectRegistry';
import { DecorationTimeResolver } from '@core/effect/services/DecorationTimeResolver';
import { InlineEmojiPunctuationAbsorber } from '@core/effect/services/InlineEmojiPunctuationAbsorber';
import { SegmentVisibilityResolver } from '@core/editor/services/SegmentVisibilityResolver';
import { EditorStoreSegmentVisibilitySettings } from '@core/editor/services/EditorStoreSegmentVisibilitySettings';
import type { SegmentVisibilitySettings } from '@core/captions/domain/SegmentVisibilitySettings';
import { SegmentVisibilityOverrideRegistry } from '@core/captions/domain/SegmentVisibilityOverrideRegistry';
import { EditorStore } from '@core/editor/store/EditorStore';
import { SegmentSplitterRegistry } from '@core/segment-splitter/services/SegmentSplitterRegistry';
import { DerivedTaggerRegistry } from '@core/derived-tagger/services/DerivedTaggerRegistry';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import { LineSplitterRegistry } from '@core/line-splitter/services/LineSplitterRegistry';
import type { SheetCssVarsBuilder } from '@core/sheets/services/SheetCssVarsBuilder';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { SegmentSplitterConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import type { ModeMatcherConfig } from '@core/caption-modes/domain/ModeMatcherConfig';
import type { EffectConfig } from '@core/effect/domain/EffectConfig';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import { Template } from '@core/templates/domain/Template';
import { ROTATION_DEFAULTS } from '@core/sheets/domain/RotationConfig';
import { TYPOGRAPHY_DEFAULTS } from '@core/sheets/domain/TypographyConfig';
import { Sheet } from '@core/sheets/domain/Sheet';
import { FrozenSegmentSet } from '@core/captions/domain/FrozenSegmentSet';
import { DecorationOverrideRegistry } from '@core/captions/domain/DecorationOverrideRegistry';

const ALIGNMENT: AlignmentConfig = {
  verticalAlign: 'bottom',
  verticalOffset: 0,
  horizontalAlign: 'center',
  horizontalOffset: 0,
};

function templateWith(
  lineSplitter: LineSplitterConfig,
  effects: readonly EffectConfig[],
  briefSceneMs = 100,
  derivedTaggers: readonly DerivedTaggerConfig[] = [],
): Template {
  return new Template(
    { id: 'plain', category: 'lab' } as unknown as TemplateMetadata,
    TYPOGRAPHY_DEFAULTS,
    ROTATION_DEFAULTS,
    ALIGNMENT,
    {} as RenderingConfig,
    { briefSceneMs } as FeaturesConfig,
    {} as BehindActorTemplateConfig,
    effects,
    [],
    lineSplitter,
    [],
    [],
    {} as SvgFilterDefinitions,
    '',
    '',
    [],
    [],
    null,
    [],
    undefined,
    derivedTaggers,
  );
}

// A caption held up to a second after its last word, lifting a word that
// stays on screen for 0.8s.
const isolating = Sheet.fromTemplate('isolating', 'Isolating', null, templateWith(
  { type: 'isolated-word' },
  [{ type: 'gap_free', enabled: true }],
  100,
  [{ type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.8 }],
), 'ltr');
const other = Sheet.fromTemplate('other', 'Other', null, templateWith(
  { type: 'isolated-word' },
  [],
  100,
  [{ type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.8 }],
), 'ltr');

function deriver(visibility: SegmentVisibilitySettings = new EditorStoreSegmentVisibilitySettings(new EditorStore())): DocumentDeriver {
  return new DocumentDeriver(
    [],
    new SegmentSplitterRegistry(new TagConditionParser()),
    new DerivedTaggerRegistry(new TagConditionParser()),
    new LineSplitterRegistry(new TagConditionParser()),
    new EffectRegistry(),
    { build: () => ({}) } as unknown as SheetCssVarsBuilder,
    new DecorationTimeResolver(),
    new InlineEmojiPunctuationAbsorber(),
    new SegmentVisibilityResolver(visibility),
  );
}

function segment(words: ReadonlyArray<[text: string, start: number, end: number]>): Segment {
  return new Segment({
    lines: [new Line({ words: words.map(([text, start, end]) => new Word({ text, time: new TimeFragment(start, end) })) })],
  });
}

// "legoland" is said at 0.3s. Held a second after its caption's last word
// it would stay on screen long enough; cut at 0.9s it would not.
const legoland = (): Segment => segment([['i', 0, 0.1], ['am', 0.1, 0.2], ['at', 0.2, 0.3], ['legoland', 0.3, 0.9]]);

function derive(
  sections: Section[],
  frozenSegments = FrozenSegmentSet.empty(),
  visibility?: SegmentVisibilitySettings,
): Document {
  return deriver(visibility).derive(new Document({ sections }), [isolating, other], {
    videoWidth: 1080,
    videoHeight: 1920,
    videoDurationSeconds: 10,
    frozenSegments,
    decorationOverrides: DecorationOverrideRegistry.empty(),
  });
}

function linesOfFirstSegment(document: Document): string[] {
  return document.sections[0]!.segments[0]!.lines.map((line) => line.getText());
}

describe('DocumentDeriver', () => {
  it('counts a caption as held when nothing follows it', () => {
    const derived = derive([new Section({ kind: 'isolating', segments: [legoland()] })]);

    expect(linesOfFirstSegment(derived)).toEqual(['i am at', 'legoland']);
  });

  it('cuts a caption short where the next section starts, whatever sheet it belongs to', () => {
    const derived = derive([
      new Section({ kind: 'isolating', segments: [legoland()] }),
      new Section({ kind: 'other', segments: [segment([['next', 0.9, 1.5]])] }),
    ]);

    expect(linesOfFirstSegment(derived)).toEqual(['i am at legoland']);
  });

  it('cuts a caption short where a frozen segment after it starts', () => {
    const frozen = segment([['next', 0.9, 1.5]]);
    const derived = derive(
      [new Section({ kind: 'isolating', segments: [legoland(), frozen] })],
      FrozenSegmentSet.fromSnapshot([frozen.id]),
    );

    expect(linesOfFirstSegment(derived)).toEqual(['i am at legoland']);
  });

  // Two people at once: the transcriber squeezes the second voice between
  // two words of the first, and it lands in a scene of its own.
  const conversation = (): Section[] => [
    new Section({ kind: 'isolating', segments: [segment([['doing', 0, 0.5], ['this', 0.5, 1.0]])] }),
    new Section({ kind: 'other', segments: [segment([['sure', 1.04, 1.04]]).with({ id: 'sure' })] }),
    new Section({ kind: 'isolating', segments: [segment([['so', 1.06, 1.5], ['nice', 1.5, 2.0]])] }),
  ];

  const settings = (hidesBriefScenes: boolean, overrides = SegmentVisibilityOverrideRegistry.empty()): SegmentVisibilitySettings => ({
    overrides: () => overrides,
    hidesBriefScenes: () => hidesBriefScenes,
    captionlessSpans: () => [],
  });

  it('hides a scene too brief to read, and holds the caption before it across', () => {
    const derived = derive(conversation());

    expect(derived.getActiveSegments(1.05).map((s) => s.getText())).toEqual(['doing this']);
    expect(derived.getText()).toContain('sure');
  });

  it('never holds a caption into a stretch where the captions are kept off', () => {
    const underCard: SegmentVisibilitySettings = {
      overrides: () => SegmentVisibilityOverrideRegistry.empty(),
      hidesBriefScenes: () => true,
      captionlessSpans: () => [{ startSec: 1.2, endSec: 3 }],
    };
    const derived = derive([
      new Section({ kind: 'isolating', segments: [segment([['doing', 0, 0.5], ['this', 0.5, 1.0]])] }),
      new Section({ kind: 'isolating', segments: [segment([['under', 1.2, 1.8], ['the', 1.8, 2.0], ['card', 2.0, 2.5]])] }),
    ], FrozenSegmentSet.empty(), underCard);
    // Shots are cut between words, so the stretch often starts right where the caption's last word ends.
    const flush: SegmentVisibilitySettings = { ...underCard, captionlessSpans: () => [{ startSec: 1.0, endSec: 3 }] };
    const derivedFlush = derive([
      new Section({ kind: 'isolating', segments: [segment([['doing', 0, 0.5], ['this', 0.5, 1.0]])] }),
      new Section({ kind: 'isolating', segments: [segment([['under', 1.0, 1.8], ['the', 1.8, 2.0], ['card', 2.0, 2.5]])] }),
    ], FrozenSegmentSet.empty(), flush);

    expect(derived.getActiveSegments(1.1).map((s) => s.getText())).toEqual(['doing this']);
    expect(derived.getActiveSegments(1.5)).toEqual([]);
    expect(derivedFlush.getActiveSegments(1.2)).toEqual([]);
  });

  it('paints a brief scene when brief scenes are not hidden', () => {
    const derived = derive(conversation(), FrozenSegmentSet.empty(), settings(false));

    expect(derived.getSegments().some((s) => s.hidden)).toBe(false);
  });

  it('paints a brief scene under a template that never hides one', () => {
    const singleWords = other.withTemplate(templateWith(
      { type: 'isolated-word' },
      [],
      0,
      [{ type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.8 }],
    ));
    const derived = deriver().derive(new Document({ sections: conversation() }), [isolating, singleWords], {
      videoWidth: 1080,
      videoHeight: 1920,
      videoDurationSeconds: 10,
      frozenSegments: FrozenSegmentSet.empty(),
      decorationOverrides: DecorationOverrideRegistry.empty(),
    });

    expect(derived.getSegments().some((s) => s.hidden)).toBe(false);
  });

  it('paints a brief scene the user chose to show', () => {
    const derived = derive(conversation(), FrozenSegmentSet.empty(), settings(true, SegmentVisibilityOverrideRegistry.empty().with('sure', 'shown')));

    expect(derived.getSegments().some((s) => s.hidden)).toBe(false);
  });

  it('hides a scene the user chose to hide, brief scenes hidden or not', () => {
    const long = segment([['hello', 0, 1]]).with({ id: 'long' });
    const derived = derive(
      [new Section({ kind: 'other', segments: [long] })],
      FrozenSegmentSet.empty(),
      settings(false, SegmentVisibilityOverrideRegistry.empty().with('long', 'hidden')),
    );

    expect(derived.getSegments().map((s) => s.hidden)).toEqual([true]);
  });

  it('lifts the word the sheet\'s tag priority points at, searching from the start', () => {
    const prioritizing = other.withTemplate(templateWith(
      { type: 'isolated-word' },
      [],
      100,
      [{
        type: 'isolated-word',
        minLetters: 4,
        minSecondsOnScreen: 0.8,
        tagPriority: ['emphasis'],
        searchFrom: 'start',
      }],
    ));
    const emphasized = new Word({ text: 'story', time: new TimeFragment(0.4, 0.8), semanticTags: new Set([Tag.of('emphasis')]) });
    const words = [
      new Word({ text: 'and', time: new TimeFragment(0, 0.2) }),
      new Word({ text: 'every', time: new TimeFragment(0.2, 0.4) }),
      emphasized,
      new Word({ text: 'becomes', time: new TimeFragment(0.8, 1.0) }),
      new Word({ text: 'different', time: new TimeFragment(1.0, 2.0) }),
    ];
    const derived = deriver().derive(
      new Document({ sections: [new Section({ kind: 'other', segments: [new Segment({ lines: [new Line({ words })] })] })] }),
      [isolating, prioritizing],
      {
        videoWidth: 1080,
        videoHeight: 1920,
        videoDurationSeconds: 10,
        frozenSegments: FrozenSegmentSet.empty(),
        decorationOverrides: DecorationOverrideRegistry.empty(),
      },
    );

    expect(linesOfFirstSegment(derived)).toEqual(['and every', 'story', 'becomes different']);
  });
});

/**
 * Where a graphic keeps the captions off its shot, no scene is built
 * across the shot's edge, and the scenes inside are hidden; a scene the
 * user froze is left as they shaped it.
 */
describe('DocumentDeriver, where captions are kept off', () => {
  const offUntil = (endSec: number): SegmentVisibilitySettings => ({
    overrides: () => SegmentVisibilityOverrideRegistry.empty(),
    hidesBriefScenes: () => false,
    captionlessSpans: () => [{ startSec: 0, endSec }],
  });
  const opening = (): Segment => segment([['i', 0, 0.1], ['am', 0.1, 0.2], ['at', 0.2, 0.3], ['legoland', 0.3, 0.9], ['and', 1.0, 1.2], ['now', 1.2, 1.5]]);
  const scenes = (document: Document) => document.getSegments().map((scene) => [scene.getText(), scene.hidden]);

  it('cuts the scene at the shot\'s end and hides what falls inside', () => {
    const derived = derive([new Section({ kind: 'other', segments: [opening()] })], FrozenSegmentSet.empty(), offUntil(1.0));

    expect(scenes(derived)).toEqual([['i am at legoland', true], ['and now', false]]);
    expect(derived.getActiveSegments(0.5)).toEqual([]);
  });

  it('builds the scenes as before where no stretch is kept off', () => {
    const derived = derive([new Section({ kind: 'other', segments: [opening()] })], FrozenSegmentSet.empty(), offUntil(0));

    expect(scenes(derived)).toEqual([['i am at legoland and now', false]]);
  });

  it('leaves a frozen scene across the edge whole, and shown', () => {
    const frozen = opening();
    const derived = derive([new Section({ kind: 'other', segments: [frozen] })], FrozenSegmentSet.fromSnapshot([frozen.id]), offUntil(1.0));

    expect(scenes(derived)).toEqual([['i am at legoland and now', false]]);
  });
});


describe('a sheet whose template designs a mode beyond its body', () => {
  // The body cuts every two words onto one line; the spotlight mode keeps
  // up to four words a caption, one word a line.
  const modal = new Template(
    { id: 'modal', category: 'lab' } as unknown as TemplateMetadata,
    TYPOGRAPHY_DEFAULTS, ROTATION_DEFAULTS, ALIGNMENT,
    {} as RenderingConfig, { briefSceneMs: 0 } as FeaturesConfig, {} as BehindActorTemplateConfig,
    [],
    [{ type: 'limit_by_words', maxWords: 2 } as SegmentSplitterConfig],
    { type: 'balanced', maxLines: 1, minLines: 1, maxCharsPerLine: 100 } as LineSplitterConfig,
    [], [], {} as SvgFilterDefinitions, '', '', [], [], null, [],
    {
      base: { label: 'Captions', legend: null },
      extra: [{
        tag: 'spotlight',
        label: 'Key phrases',
        legend: null,
        matchers: [{ type: 'tag-condition', condition: 'peak' } as ModeMatcherConfig],
        segmentSplitterConfigs: [{ type: 'limit_by_words', maxWords: 4 } as SegmentSplitterConfig],
        derivedTaggerConfigs: [],
        lineSplitter: { type: 'balanced', maxLines: 4, minLines: 4, maxCharsPerLine: 1 } as LineSplitterConfig,
      }],
    },
  );
  const sheet = Sheet.fromTemplate('main', 'Main', null, modal, 'ltr');

  /** A word written `word:tag` carries that tag. */
  function wordsOf(text: string): Segment {
    return new Segment({
      lines: [new Line({ words: text.split(' ').map((token, i) => {
        const [wordText, tag] = token.split(':');
        return new Word({ text: wordText!, time: new TimeFragment(i, i + 1), semanticTags: tag ? new Set([Tag.of(tag)]) : new Set<Tag>() });
      }) })],
    });
  }

  it('cuts and breaks the words of the mode by its layout, and every other word by the body\'s', () => {
    const derived = deriver().derive(
      new Document({ sections: [new Section({ kind: 'main', segments: [wordsOf('so here is it:spotlight really:spotlight matters:spotlight now then')] })] }),
      [sheet],
      { videoWidth: 1080, videoHeight: 1920, videoDurationSeconds: 20, frozenSegments: FrozenSegmentSet.empty(), decorationOverrides: DecorationOverrideRegistry.empty() },
    );

    expect(derived.sections[0]!.segments.map((caption) => caption.lines.map((line) => line.getText()))).toEqual([
      ['so here'],
      ['is'],
      ['it', 'really', 'matters'],
      ['now then'],
    ]);
  });
});
