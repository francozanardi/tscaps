import { describe, expect, it } from 'vitest';
import {
  Document,
  Line,
  Section,
  Segment,
  StructureTag,
  StructureTagger,
  Tag,
  TagConditionParser,
  TimeFragment,
  Word,
  type AlignmentConfig,
  type SvgFilterDefinitions,
} from '@tscaps/engine';
import { EditorStore } from '@core/editor/store/EditorStore';
import { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import { EffectRegistry } from '@core/effect/services/EffectRegistry';
import { DecorationTimeResolver } from '@core/effect/services/DecorationTimeResolver';
import { InlineEmojiPunctuationAbsorber } from '@core/effect/services/InlineEmojiPunctuationAbsorber';
import { SegmentVisibilityResolver } from '@core/editor/services/SegmentVisibilityResolver';
import { EditorStoreSegmentVisibilitySettings } from '@core/editor/services/EditorStoreSegmentVisibilitySettings';
import { SegmentSplitterRegistry } from '@core/segment-splitter/services/SegmentSplitterRegistry';
import { DerivedTaggerRegistry } from '@core/derived-tagger/services/DerivedTaggerRegistry';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import { LineSplitterRegistry } from '@core/line-splitter/services/LineSplitterRegistry';
import type { SheetCssVarsBuilder } from '@core/sheets/services/SheetCssVarsBuilder';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import type { TemplateMode } from '@core/templates/domain/definition/TemplateMode';
import { Template } from '@core/templates/domain/Template';
import { ROTATION_DEFAULTS } from '@core/sheets/domain/RotationConfig';
import { TYPOGRAPHY_DEFAULTS } from '@core/sheets/domain/TypographyConfig';
import { MAIN_SHEET_ID, Sheet } from '@core/sheets/domain/Sheet';
import { DecorationOverrideRegistry } from '@core/captions/domain/DecorationOverrideRegistry';
import type { CharEdit } from '@core/captions/domain/CharEdit';
import { CharOwnership } from '@core/captions/domain/CharOwnership';
import { CaptionsTextEditTelemetryReporter } from '@core/captions/services/CaptionsTextEditTelemetryReporter';
import { ApplySmartSegmentEditAction } from '@core/captions/actions/segments/ApplySmartSegmentEditAction';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';
import { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

const NO_TELEMETRY: Telemetry = { capture: () => {} };
const VIDEO_DURATION_SEC = 10;

function diffChars(prev: string, next: string): CharEdit[] {
  let prefix = 0;
  while (prefix < prev.length && prefix < next.length && prev[prefix] === next[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < prev.length - prefix
    && suffix < next.length - prefix
    && prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix++;
  }
  const edits: CharEdit[] = [];
  if (prefix > 0) edits.push({ type: 'keep', oldStart: 0, oldEnd: prefix, newStart: 0, newEnd: prefix });
  const oldMidEnd = prev.length - suffix;
  const newMidEnd = next.length - suffix;
  if (oldMidEnd > prefix) edits.push({ type: 'delete', oldStart: prefix, oldEnd: oldMidEnd });
  if (newMidEnd > prefix) edits.push({ type: 'insert', newStart: prefix, newEnd: newMidEnd });
  if (suffix > 0) edits.push({ type: 'keep', oldStart: oldMidEnd, oldEnd: prev.length, newStart: newMidEnd, newEnd: next.length });
  return edits;
}

const ALIGNMENT: AlignmentConfig = {
  verticalAlign: 'center',
  verticalOffset: 0.7,
  horizontalAlign: 'center',
  horizontalOffset: 0.5,
};

const ISOLATED_TAGGERS: readonly DerivedTaggerConfig[] = [{
  type: 'isolated-word',
  minLetters: 4,
  minSecondsOnScreen: 1,
  allowFirstWord: true,
  minSegmentWords: 3,
  minLineChars: 3,
  pickBy: 'spoken-duration',
  tagPriority: ['emphasis'],
}];

const ISOLATED_LINE_SPLITTER: LineSplitterConfig = {
  type: 'isolated-word',
};

const BALANCED_LINE_SPLITTER: LineSplitterConfig = {
  type: 'balanced',
  minLines: 1,
  maxLines: 1,
  minCharsPerLine: 1,
  maxCharsPerLine: 40,
};

type TimedWordSpec = [text: string, start: number, end: number];

function makeTemplate(
  lineSplitter: LineSplitterConfig,
  derivedTaggers: readonly DerivedTaggerConfig[] = ISOLATED_TAGGERS,
  extraModes: ReadonlyArray<TemplateMode> = [],
): Template {
  return new Template(
    { id: 'test-template', category: 'modern' } as unknown as TemplateMetadata,
    TYPOGRAPHY_DEFAULTS,
    ROTATION_DEFAULTS,
    ALIGNMENT,
    {} as RenderingConfig,
    {} as FeaturesConfig,
    {} as BehindActorTemplateConfig,
    [{ type: 'gap_free', enabled: true }],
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
    { base: { label: 'Captions', legend: null }, extra: extraModes },
    derivedTaggers,
  );
}

function makeDeriver(store: EditorStore): DocumentDeriver {
  return new DocumentDeriver(
    [new StructureTagger()],
    new SegmentSplitterRegistry(new TagConditionParser()),
    new DerivedTaggerRegistry(new TagConditionParser()),
    new LineSplitterRegistry(new TagConditionParser()),
    new EffectRegistry(),
    { build: () => ({}) } as unknown as SheetCssVarsBuilder,
    new DecorationTimeResolver(),
    new InlineEmojiPunctuationAbsorber(),
    new SegmentVisibilityResolver(new EditorStoreSegmentVisibilitySettings(store)),
  );
}

function timedLine(
  words: ReadonlyArray<TimedWordSpec>,
  opts: { semanticTags?: ReadonlyArray<string> } = {},
): Line {
  const tags = new Set((opts.semanticTags ?? []).map((name) => Tag.of(name)));
  const built = words.map(([text, start, end]) => new Word({
    text,
    time: new TimeFragment(start, end),
    semanticTags: tags,
  }));
  return new Line({ words: built });
}

function setup(
  segment: Segment,
  lineSplitter: LineSplitterConfig = ISOLATED_LINE_SPLITTER,
  derivedTaggers: readonly DerivedTaggerConfig[] = ISOLATED_TAGGERS,
  modes: ReadonlyArray<TemplateMode> = [],
) {
  const store = new EditorStore();
  const template = makeTemplate(lineSplitter, derivedTaggers, modes);
  const main = Sheet.createMain(template);
  const deriver = makeDeriver(store);
  const raw = new Document({ sections: [new Section({ segments: [segment], kind: MAIN_SHEET_ID })] });
  const withEffects = deriver.reapplyEffects(raw, [main], VIDEO_DURATION_SEC, DecorationOverrideRegistry.empty());
  const initialDoc = deriver.retag(withEffects, [main]);

  store.patch({
    document: initialDoc,
    sheets: [main],
    activeSheetId: MAIN_SHEET_ID,
    video: { duration: VIDEO_DURATION_SEC, isReady: true },
  });

  const action = new ApplySmartSegmentEditAction(
    store,
    deriver,
    () => VIDEO_DURATION_SEC,
    new CaptionsTextEditTelemetryReporter(NO_TELEMETRY, store),
    new ApplyTimeTagWriter(),
  );

  const editTo = (nextText: string): Segment => {
    const current = store.snapshot().document!.getSegments()[0]!;
    const { text: prevText, ownership } = CharOwnership.fromSegment(current);
    const nextOwnership = ownership.applyDelta(diffChars(prevText, nextText));
    action.execute({ segmentId: current.id, text: nextText, ownership: nextOwnership });
    return store.snapshot().document!.getSegments()[0]!;
  };

  return { store, deriver, main, editTo };
}

function isolatedLineTexts(segment: Segment): string[] {
  return segment.lines
    .filter((line) => [...line.structureTags].some((tag) => tag.name === StructureTag.ISOLATED_LINE))
    .map((line) => line.getText());
}

function segmentStructureTags(segment: Segment): string[] {
  return [...segment.structureTags].map((tag) => tag.name);
}

describe('ApplySmartSegmentEditAction', () => {
  it('preserves the isolated lockup when fixing a typo on any line without freezing the segment', () => {
    const lockup = new Segment({
      lines: [
        timedLine([['Your', 0, 0.14]]),
        timedLine([['captions', 0.14, 0.60]]),
        timedLine([['are', 0.60, 0.72], ['the', 0.72, 0.84], ['whloe', 0.84, 1.15]]),
      ],
    });
    const { store, editTo } = setup(lockup);

    const afterSupportingFix = editTo('Your\ncaptions\nare the whole');
    expect(isolatedLineTexts(afterSupportingFix)).toEqual(['captions']);
    expect(store.snapshot().frozenSegments.has(afterSupportingFix.id)).toBe(false);

    const afterBigWordFix = editTo('Your\nCaptions\nare the whole');
    expect(isolatedLineTexts(afterBigWordFix)).toEqual(['Captions']);
    expect(store.snapshot().frozenSegments.has(afterBigWordFix.id)).toBe(false);
  });

  it('re-derives isolated-line when the user puts the winning word on its own line and freezes the layout across derive', () => {
    const plain = new Segment({
      lines: [timedLine([
        ['Your', 0, 0.14],
        ['captions', 0.14, 0.60],
        ['are', 0.60, 0.72],
        ['the', 0.72, 0.84],
        ['whole', 0.84, 1.05],
        ['video', 1.05, 1.40],
      ])],
    });
    const { store, deriver, main, editTo } = setup(plain);

    const edited = editTo('Your\ncaptions\nare the whole video');
    expect(isolatedLineTexts(edited)).toEqual(['captions']);
    expect(store.snapshot().frozenSegments.has(edited.id)).toBe(true);

    const rederived = deriver.derive(store.snapshot().document!, [main], {
      videoWidth: 720,
      videoHeight: 1280,
      videoDurationSeconds: VIDEO_DURATION_SEC,
      frozenSegments: store.snapshot().frozenSegments,
      decorationOverrides: DecorationOverrideRegistry.empty(),
    });
    expect(isolatedLineTexts(rederived.getSegments()[0]!)).toEqual(['captions']);
    expect(rederived.getSegments()[0]!.lines.map((line) => line.getText())).toEqual([
      'Your',
      'captions',
      'are the whole video',
    ]);
  });

  it('lets a qualifying standalone word win over a tagged word buried inside a multi-word line', () => {
    const plain = new Segment({
      lines: [new Line({
        words: [
          new Word({ text: 'Your', time: new TimeFragment(0, 0.14) }),
          new Word({ text: 'captions', time: new TimeFragment(0.14, 0.60) }),
          new Word({ text: 'are', time: new TimeFragment(0.60, 0.72) }),
          new Word({ text: 'the', time: new TimeFragment(0.72, 0.84) }),
          new Word({ text: 'whole', time: new TimeFragment(0.84, 1.05), semanticTags: new Set([Tag.of('emphasis')]) }),
          new Word({ text: 'video', time: new TimeFragment(1.05, 1.40) }),
        ],
      })],
    });
    const { editTo } = setup(plain);

    const arranged = editTo('Your\ncaptions\nare the whole video');
    expect(isolatedLineTexts(arranged)).toEqual(['captions']);
  });

  it('stamps opens-with-isolated-line and closes-with-isolated-line on two-line manual lockups', () => {
    const openingWinner = new Segment({
      lines: [timedLine([
        ["Nobody's", 0, 0.50],
        ['turning', 0.50, 0.70],
        ['the', 0.70, 0.80],
        ['sound', 0.80, 1.05],
      ])],
    });
    const opensBig = setup(openingWinner).editTo("Nobody's\nturning the sound");
    expect(isolatedLineTexts(opensBig)).toEqual(["Nobody's"]);
    expect(segmentStructureTags(opensBig)).toContain(StructureTag.OPENS_WITH_ISOLATED_LINE);

    const closingWinner = new Segment({
      lines: [timedLine([
        ["Nobody's", 0, 0.25],
        ['turning', 0.25, 0.45],
        ['the', 0.45, 0.55],
        ['sound', 0.55, 1.15],
      ])],
    });
    const closesBig = setup(closingWinner).editTo("Nobody's turning the\nsound");
    expect(isolatedLineTexts(closesBig)).toEqual(['sound']);
    expect(segmentStructureTags(closesBig)).toContain(StructureTag.CLOSES_WITH_ISOLATED_LINE);
  });

  it('leaves a manually isolated word unmarked when it does not meet the tagger criteria', () => {
    const plain = new Segment({
      lines: [timedLine([
        ['turning', 0, 0.30],
        ['the', 0.30, 0.40],
        ['sound', 0.40, 0.75],
        ['on', 0.75, 1.00],
      ])],
    });
    const { editTo } = setup(plain);

    const shortOrphan = editTo('turning the sound\non');
    expect(isolatedLineTexts(shortOrphan)).toEqual([]);
  });

  it('turns a lockup back into a plain caption when newlines are removed', () => {
    const lockup = new Segment({
      lines: [
        timedLine([['Your', 0, 0.14]]),
        timedLine([['captions', 0.14, 0.60]]),
        timedLine([['are', 0.60, 0.72], ['the', 0.72, 0.84], ['whole', 0.84, 1.15]]),
      ],
    });
    const { editTo } = setup(lockup);

    const flattened = editTo('Your captions are the whole');
    expect(isolatedLineTexts(flattened)).toEqual([]);
  });

  it('never marks isolated lines on templates without an isolated-word derived tagger', () => {
    const plain = new Segment({
      lines: [timedLine([
        ['Your', 0, 0.14],
        ['captions', 0.14, 0.60],
        ['are', 0.60, 0.72],
        ['the', 0.72, 0.84],
        ['whole', 0.84, 1.05],
        ['video', 1.05, 1.40],
      ])],
    });
    const { editTo } = setup(plain, BALANCED_LINE_SPLITTER, []);

    const edited = editTo('Your\ncaptions\nare the whole video');
    expect(isolatedLineTexts(edited)).toEqual([]);
  });

  it('runs the isolated-word derived tagger only on segments routed to that mode when body captions use balanced lines', () => {
    const spotlightMode: TemplateMode = {
      tag: 'spotlight',
      label: 'Posters',
      legend: null,
      matchers: [],
      segmentSplitterConfigs: [],
      derivedTaggerConfigs: ISOLATED_TAGGERS,
      lineSplitter: ISOLATED_LINE_SPLITTER,
    };

    const words: TimedWordSpec[] = [
      ['Your', 0, 0.14],
      ['captions', 0.14, 0.60],
      ['matter', 0.60, 0.90],
      ['most', 0.90, 1.25],
    ];
    const bodySegment = new Segment({ lines: [timedLine(words)] });
    const bodySetup = setup(bodySegment, BALANCED_LINE_SPLITTER, [], [spotlightMode]);
    expect(isolatedLineTexts(bodySetup.editTo('Your\ncaptions\nmatter most'))).toEqual([]);

    const spotlightSegment = new Segment({
      lines: [timedLine(words, { semanticTags: ['spotlight'] })],
    });
    const spotlightSetup = setup(spotlightSegment, BALANCED_LINE_SPLITTER, [], [spotlightMode]);
    expect(isolatedLineTexts(spotlightSetup.editTo('Your\ncaptions\nmatter most'))).toEqual(['captions']);
  });
});
