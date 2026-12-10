import { describe, expect, it } from 'vitest';
import {
  Document,
  Line,
  Section,
  Segment,
  StructureTag,
  StructureTagger,
  Tag,
  TimeFragment,
  Word,
  type AlignmentConfig,
  type SvgFilterDefinitions,
  TagConditionParser,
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
import { LineSplitterRegistry } from '@core/line-splitter/services/LineSplitterRegistry';
import type { SheetCssVarsBuilder } from '@core/sheets/services/SheetCssVarsBuilder';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import { Template } from '@core/templates/domain/Template';
import { ROTATION_DEFAULTS } from '@core/sheets/domain/RotationConfig';
import { TYPOGRAPHY_DEFAULTS } from '@core/sheets/domain/TypographyConfig';
import { MAIN_SHEET_ID, Sheet } from '@core/sheets/domain/Sheet';
import { CutRegistry } from '@core/cuts/domain/CutRegistry';
import { CharOwnership } from '@core/captions/domain/CharOwnership';
import { MergeSegmentWithSiblingAction } from '@core/captions/actions/segments/MergeSegmentWithSiblingAction';
import { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

const ALIGNMENT: AlignmentConfig = {
  verticalAlign: 'bottom',
  verticalOffset: 0,
  horizontalAlign: 'center',
  horizontalOffset: 0,
};

const template = new Template(
  { id: 'plain', category: 'lab' } as unknown as TemplateMetadata,
  TYPOGRAPHY_DEFAULTS,
  ROTATION_DEFAULTS,
  ALIGNMENT,
  {} as RenderingConfig,
  {} as FeaturesConfig,
  {} as BehindActorTemplateConfig,
  [],
  [],
  { mode: 'none' } as unknown as LineSplitterConfig,
  [],
  [],
  {} as SvgFilterDefinitions,
  '',
  '',
  [],
);

const VIDEO_DURATION_SEC = 12;

function deriver(): DocumentDeriver {
  return new DocumentDeriver(
    [],
    new SegmentSplitterRegistry(new TagConditionParser()),
    new DerivedTaggerRegistry(new TagConditionParser()),
    new LineSplitterRegistry(new TagConditionParser()),
    new EffectRegistry(),
    {} as SheetCssVarsBuilder,
    new DecorationTimeResolver(),
    new InlineEmojiPunctuationAbsorber(),
    new SegmentVisibilityResolver(new EditorStoreSegmentVisibilitySettings(new EditorStore())),
  );
}

function createAction(store: EditorStore): MergeSegmentWithSiblingAction {
  return new MergeSegmentWithSiblingAction(
    store,
    deriver(),
    () => VIDEO_DURATION_SEC,
    new ApplyTimeTagWriter(),
  );
}

function makeSegment(text: string, start: number, end: number): Segment {
  return new Segment({
    lines: [
      new Line({
        words: [new Word({ text, time: new TimeFragment(start, end) })],
      }),
    ],
  });
}

function createStore(segments: Segment[], cuts = CutRegistry.empty()): EditorStore {
  const store = new EditorStore();
  const main = Sheet.createMain(template);
  store.patch({
    document: new Document({
      sections: [new Section({ segments, kind: MAIN_SHEET_ID })],
    }),
    sheets: [main],
    activeSheetId: MAIN_SHEET_ID,
    video: { duration: VIDEO_DURATION_SEC, isReady: true },
    cuts,
  });
  return store;
}

describe('MergeSegmentWithSiblingAction', () => {
  it('merges with previous sibling on direction "prev"', () => {
    const seg1 = makeSegment('hello', 0, 2);
    const seg2 = makeSegment('world', 2, 4);
    const store = createStore([seg1, seg2]);
    const action = createAction(store);

    const { text, ownership } = CharOwnership.fromSegment(seg2);
    action.execute({
      segmentId: seg2.id,
      text,
      ownership,
      direction: 'prev',
    });

    const segments = store.snapshot().document!.getSegments();
    expect(segments).toHaveLength(1);
    expect(segments[0]!.id).toBe(seg1.id);
    expect(segments[0]!.getText()).toBe('hello world');
  });

  it('merges with next sibling on direction "next"', () => {
    const seg1 = makeSegment('hello', 0, 2);
    const seg2 = makeSegment('world', 2, 4);
    const store = createStore([seg1, seg2]);
    const action = createAction(store);

    const { text, ownership } = CharOwnership.fromSegment(seg1);
    action.execute({
      segmentId: seg1.id,
      text,
      ownership,
      direction: 'next',
    });

    const segments = store.snapshot().document!.getSegments();
    expect(segments).toHaveLength(1);
    expect(segments[0]!.id).toBe(seg1.id);
    expect(segments[0]!.getText()).toBe('hello world');
  });

  it('merges with visible previous sibling skipping cut segments in between', () => {
    const seg1 = makeSegment('visible-one', 0, 2);
    const segCut = makeSegment('cut-segment', 3, 4);
    const seg2 = makeSegment('visible-two', 6, 8);
    const cuts = CutRegistry.empty().add({ startSec: 2.5, endSec: 5.5 });
    const store = createStore([seg1, segCut, seg2], cuts);
    const action = createAction(store);

    const { text, ownership } = CharOwnership.fromSegment(seg2);
    action.execute({
      segmentId: seg2.id,
      text,
      ownership,
      direction: 'prev',
    });

    const segments = store.snapshot().document!.getSegments();
    // seg1 merged with seg2, segCut preserved in the document
    expect(segments).toHaveLength(2);
    expect(segments[0]!.id).toBe(seg1.id);
    expect(segments[0]!.getText()).toBe('visible-one visible-two');
    expect(segments[1]!.id).toBe(segCut.id);
    expect(segments[1]!.getText()).toBe('cut-segment');
  });

  it('no-ops when direction is "prev" on the first visible segment even if cut segments precede it', () => {
    const segCut = makeSegment('cut-first', 0, 2);
    const seg1 = makeSegment('visible-first', 4, 6);
    const cuts = CutRegistry.empty().add({ startSec: 0, endSec: 3 });
    const store = createStore([segCut, seg1], cuts);
    const action = createAction(store);

    const { text, ownership } = CharOwnership.fromSegment(seg1);
    action.execute({
      segmentId: seg1.id,
      text,
      ownership,
      direction: 'prev',
    });

    const segments = store.snapshot().document!.getSegments();
    expect(segments).toHaveLength(2);
    expect(segments[0]!.id).toBe(segCut.id);
    expect(segments[1]!.id).toBe(seg1.id);
  });

  it('no-ops when direction is "next" on the last visible segment even if cut segments follow it', () => {
    const seg1 = makeSegment('visible-last', 1, 3);
    const segCut = makeSegment('cut-last', 6, 8);
    const cuts = CutRegistry.empty().add({ startSec: 5, endSec: 10 });
    const store = createStore([seg1, segCut], cuts);
    const action = createAction(store);

    const { text, ownership } = CharOwnership.fromSegment(seg1);
    action.execute({
      segmentId: seg1.id,
      text,
      ownership,
      direction: 'next',
    });

    const segments = store.snapshot().document!.getSegments();
    expect(segments).toHaveLength(2);
    expect(segments[0]!.id).toBe(seg1.id);
    expect(segments[1]!.id).toBe(segCut.id);
  });

  it('preserves an isolated line when merging a lockup scene with the following scene', () => {
    const isolatedTemplate = new Template(
      { id: 'isolating', category: 'modern' } as unknown as TemplateMetadata,
      TYPOGRAPHY_DEFAULTS,
      ROTATION_DEFAULTS,
      ALIGNMENT,
      {} as RenderingConfig,
      {} as FeaturesConfig,
      {} as BehindActorTemplateConfig,
      [],
      [],
      { type: 'isolated-word' },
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
      [{ type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 1, allowFirstWord: true, pickBy: 'spoken-duration' }],
    );
    const lockup = new Segment({
      lines: [
        new Line({ words: [new Word({ text: 'Your', time: new TimeFragment(0, 0.2) })] }),
        new Line({
          words: [new Word({ text: 'captions', time: new TimeFragment(0.2, 0.6) })],
          structureTags: new Set([Tag.of(StructureTag.ISOLATED_LINE)]),
        }),
        new Line({
          words: [
            new Word({ text: 'are', time: new TimeFragment(0.6, 0.8) }),
            new Word({ text: 'the', time: new TimeFragment(0.8, 1.0) }),
            new Word({ text: 'whole', time: new TimeFragment(1.0, 1.3) }),
          ],
        }),
      ],
    });
    const trailing = makeSegment('video', 1.3, 1.8);

    const store = new EditorStore();
    const main = Sheet.createMain(isolatedTemplate);
    store.patch({
      document: new Document({ sections: [new Section({ segments: [lockup, trailing], kind: MAIN_SHEET_ID })] }),
      sheets: [main],
      activeSheetId: MAIN_SHEET_ID,
      video: { duration: VIDEO_DURATION_SEC, isReady: true },
      cuts: CutRegistry.empty(),
    });
    const isolatedDeriver = new DocumentDeriver(
      [new StructureTagger()],
      new SegmentSplitterRegistry(new TagConditionParser()),
      new DerivedTaggerRegistry(new TagConditionParser()),
      new LineSplitterRegistry(new TagConditionParser()),
      new EffectRegistry(),
      {} as SheetCssVarsBuilder,
      new DecorationTimeResolver(),
      new InlineEmojiPunctuationAbsorber(),
      new SegmentVisibilityResolver(new EditorStoreSegmentVisibilitySettings(store)),
    );
    const action = new MergeSegmentWithSiblingAction(store, isolatedDeriver, () => VIDEO_DURATION_SEC, new ApplyTimeTagWriter());

    const { text, ownership } = CharOwnership.fromSegment(lockup);
    action.execute({ segmentId: lockup.id, text, ownership, direction: 'next' });

    const merged = store.snapshot().document!.getSegments()[0]!;
    const isolatedTexts = merged.lines
      .filter((line) => [...line.structureTags].some((tag) => tag.name === StructureTag.ISOLATED_LINE))
      .map((line) => line.getText());
    expect(isolatedTexts).toEqual(['captions']);
  });
});
