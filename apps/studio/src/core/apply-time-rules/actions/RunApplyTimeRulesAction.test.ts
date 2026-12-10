import { describe, expect, it } from 'vitest';
import {
  Document,
  Line,
  Section,
  Segment,
  StructureTag,
  StructureTagger,
  TagConditionParser,
  TimeFragment,
  Word,
  type AlignmentConfig,
  type SvgFilterDefinitions,
} from '@tscaps/engine';
import { EditorStore } from '@core/editor/store/EditorStore';
import { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import { EffectRegistry } from '@core/effect/services/EffectRegistry';
import { DecorationTimeResolver } from '@core/effect/services/DecorationTimeResolver';
import { InlineEmojiPunctuationAbsorber } from '@core/effect/services/InlineEmojiPunctuationAbsorber';
import { SegmentVisibilityResolver } from '@core/editor/services/SegmentVisibilityResolver';
import { EditorStoreSegmentVisibilitySettings } from '@core/editor/services/EditorStoreSegmentVisibilitySettings';
import { SegmentSplitterRegistry } from '@core/segment-splitter/services/SegmentSplitterRegistry';
import type { PauseBasedSegmentConfig } from '@core/segment-splitter/domain/SegmentSplitterConfig';
import { DerivedTaggerRegistry } from '@core/derived-tagger/services/DerivedTaggerRegistry';
import { LineSplitterRegistry } from '@core/line-splitter/services/LineSplitterRegistry';
import type { SheetCssVarsBuilder } from '@core/sheets/services/SheetCssVarsBuilder';
import type { SheetScriptsSynchronizer } from '@core/sheets/services/SheetScriptsSynchronizer';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import { Template } from '@core/templates/domain/Template';
import { ROTATION_DEFAULTS } from '@core/sheets/domain/RotationConfig';
import { TYPOGRAPHY_DEFAULTS } from '@core/sheets/domain/TypographyConfig';
import { MAIN_SHEET_ID, Sheet } from '@core/sheets/domain/Sheet';
import type { CharEdit } from '@core/captions/domain/CharEdit';
import { CharOwnership } from '@core/captions/domain/CharOwnership';
import { CaptionsTextEditTelemetryReporter } from '@core/captions/services/CaptionsTextEditTelemetryReporter';
import { ApplySmartSegmentEditAction } from '@core/captions/actions/segments/ApplySmartSegmentEditAction';
import { MergeSegmentWithSiblingAction } from '@core/captions/actions/segments/MergeSegmentWithSiblingAction';
import { RunApplyTimeRulesAction } from '@core/apply-time-rules/actions/RunApplyTimeRulesAction';
import { ApplyTimeRuleRunner } from '@core/apply-time-rules/services/ApplyTimeRuleRunner';
import { ApplyTimeRuleRegistry } from '@core/apply-time-rules/services/ApplyTimeRuleRegistry';
import { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';
import type { ApplyTimeRuleConfig } from '@core/apply-time-rules/domain/ApplyTimeRuleConfig';
import type { IsolatedWordTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { Telemetry } from '@core/telemetry/domain/Telemetry';

const NO_TELEMETRY: Telemetry = { capture: () => {} };
const VIDEO_DURATION_SEC = 20;
const ALIGNMENT: AlignmentConfig = { verticalAlign: 'center', verticalOffset: 0.7, horizontalAlign: 'center', horizontalOffset: 0.5 };
const COOLDOWN: ApplyTimeRuleConfig[] = [{ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 1 } as ApplyTimeRuleConfig];

// Five captions a pause apart, each holding one long word the isolated-word tagger can lift.
const CAPTIONS: ReadonlyArray<ReadonlyArray<string>> = [
  ['we', 'built', 'remarkable'],
  ['and', 'people', 'noticed'],
  ['because', 'everything', 'changed'],
  ['nobody', 'expected', 'tomorrow'],
  ['still', 'growing', 'stronger'],
];

const UNRULED_TAGGER: IsolatedWordTaggerConfig = {
  type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.3, allowFirstWord: true, pickBy: 'spoken-duration',
};
const TAGGER: IsolatedWordTaggerConfig = { ...UNRULED_TAGGER, except: 'rest' };

function template(applyTimeRules: readonly ApplyTimeRuleConfig[], tagger: IsolatedWordTaggerConfig = TAGGER): Template {
  return new Template(
    { id: 'spaced', category: 'modern' } as unknown as TemplateMetadata,
    TYPOGRAPHY_DEFAULTS,
    ROTATION_DEFAULTS,
    ALIGNMENT,
    {} as RenderingConfig,
    {} as FeaturesConfig,
    {} as BehindActorTemplateConfig,
    [{ type: 'gap_free', enabled: true }],
    [{ type: 'pause_based', minGap: 0.5 } as PauseBasedSegmentConfig],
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
    { base: { label: 'Captions', legend: null }, extra: [] },
    [tagger],
    applyTimeRules,
  );
}

function transcript(captions: ReadonlyArray<ReadonlyArray<string>>): Document {
  const words: Word[] = [];
  captions.forEach((texts, captionIndex) => {
    texts.forEach((text, wordIndex) => {
      const start = captionIndex * 2 + wordIndex * 0.3;
      words.push(new Word({ text, time: new TimeFragment(start, start + 0.3) }));
    });
  });
  return new Document({ sections: [new Section({ kind: MAIN_SHEET_ID, segments: [new Segment({ lines: [new Line({ words })] })] })] });
}

function diffChars(prev: string, next: string): CharEdit[] {
  let prefix = 0;
  while (prefix < prev.length && prefix < next.length && prev[prefix] === next[prefix]) prefix++;
  let suffix = 0;
  while (suffix < prev.length - prefix && suffix < next.length - prefix && prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
  const edits: CharEdit[] = [];
  if (prefix > 0) edits.push({ type: 'keep', oldStart: 0, oldEnd: prefix, newStart: 0, newEnd: prefix });
  if (prev.length - suffix > prefix) edits.push({ type: 'delete', oldStart: prefix, oldEnd: prev.length - suffix });
  if (next.length - suffix > prefix) edits.push({ type: 'insert', newStart: prefix, newEnd: next.length - suffix });
  if (suffix > 0) edits.push({ type: 'keep', oldStart: prev.length - suffix, oldEnd: prev.length, newStart: next.length - suffix, newEnd: next.length });
  return edits;
}

function setup(applyTimeRules: readonly ApplyTimeRuleConfig[] = COOLDOWN, tagger: IsolatedWordTaggerConfig = TAGGER, captions = CAPTIONS) {
  const store = new EditorStore();
  const deriver = new DocumentDeriver(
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
  const refresh = new RefreshDocumentAction(
    store,
    deriver,
    { sync: (_document: Document, sheets: ReadonlyArray<Sheet>) => sheets } as unknown as SheetScriptsSynchronizer,
  );
  const applyTimeTags = new ApplyTimeTagWriter();
  const layOut = new RunApplyTimeRulesAction(refresh, new ApplyTimeRuleRunner(new ApplyTimeRuleRegistry(new TagConditionParser()), applyTimeTags), applyTimeTags);
  store.patch({
    document: transcript(captions),
    sheets: [Sheet.createMain(template(applyTimeRules, tagger))],
    activeSheetId: MAIN_SHEET_ID,
    video: { layout: { width: 1080, height: 1920 }, duration: VIDEO_DURATION_SEC, isReady: true },
  });
  const smartEdit = new ApplySmartSegmentEditAction(store, deriver, () => VIDEO_DURATION_SEC, new CaptionsTextEditTelemetryReporter(NO_TELEMETRY, store), applyTimeTags);
  const merge = new MergeSegmentWithSiblingAction(store, deriver, () => VIDEO_DURATION_SEC, applyTimeTags);

  const captionAt = (index: number): Segment => store.snapshot().document!.getSegments()[index]!;
  const editCaption = (index: number, nextText: string): void => {
    const current = captionAt(index);
    const { text, ownership } = CharOwnership.fromSegment(current);
    smartEdit.execute({ segmentId: current.id, text: nextText, ownership: ownership.applyDelta(diffChars(text, nextText)) });
  };
  const mergeWithNext = (index: number): void => {
    const current = captionAt(index);
    const { text, ownership } = CharOwnership.fromSegment(current);
    merge.execute({ segmentId: current.id, text, ownership, direction: 'next' });
  };
  return { store, layOut, refresh, editCaption, mergeWithNext, captionAt };
}

/** For each caption, its lifted word, or null when it is plain. */
function liftedWords(store: EditorStore): Array<string | null> {
  return store.snapshot().document!.getSegments().map((segment) =>
    segment.getWords().find((word) => word.hasTagName(StructureTag.ISOLATED_WORD))?.text ?? null);
}

describe('RunApplyTimeRulesAction', () => {
  it('lifts a word in every caption that has one when the template runs no rule', () => {
    const { store, layOut } = setup([]);
    layOut.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', 'noticed', 'changed', 'tomorrow', 'stronger']);
  });

  it('keeps a plain caption between two lifted ones with a cooldown of one', () => {
    const { store, layOut } = setup();
    layOut.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', null, 'changed', null, 'stronger']);
  });

  it('keeps its decisions through any later layout of the captions', () => {
    const { store, layOut, refresh } = setup();
    layOut.execute(store);
    refresh.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', null, 'changed', null, 'stronger']);
  });

  it('changes no other caption when the person fixes a typo in a plain one', () => {
    const { store, layOut, editCaption, refresh } = setup();
    layOut.execute(store);
    editCaption(1, 'and peopel noticed');
    refresh.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', null, 'changed', null, 'stronger']);
  });

  it('lifts a word of a plain caption the person breaks by hand, and changes no other caption', () => {
    const { store, layOut, editCaption, captionAt, refresh } = setup();
    layOut.execute(store);
    editCaption(1, 'and people\nnoticed');
    expect(liftedWords(store)).toEqual(['remarkable', 'noticed', 'changed', null, 'stronger']);
    expect(captionAt(1).lines.map((line) => line.getText())).toEqual(['and people', 'noticed']);
    refresh.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', 'noticed', 'changed', null, 'stronger']);
  });

  it('lets a caption the person merged by hand decide on its own words', () => {
    const { store, layOut, mergeWithNext } = setup();
    layOut.execute(store);
    mergeWithNext(1);
    expect(liftedWords(store)).toEqual(['remarkable', 'changed', null, 'stronger']);
  });

  it('decides afresh when run again, around the captions the person shaped', () => {
    const { store, layOut, editCaption } = setup();
    layOut.execute(store);
    editCaption(1, 'and people\nnoticed');
    layOut.execute(store);
    expect(liftedWords(store)).toEqual([null, 'noticed', null, 'tomorrow', null]);
  });
  it('leaves the captions it kept plain to a template whose tagger rules nothing out', () => {
    const { store, layOut, refresh } = setup();
    layOut.execute(store);
    store.patch({ sheets: [Sheet.createMain(template([], UNRULED_TAGGER))] });
    refresh.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', 'noticed', 'changed', 'tomorrow', 'stronger']);
  });
  it('fills a sheet where too few captions stand out with captions picked by the looser rules, spaced out', () => {
    const strict: IsolatedWordTaggerConfig = {
      ...TAGGER,
      allowFirstWord: false,
      relaxed: { when: 'loose', allowFirstWord: true },
    };
    const fill: ApplyTimeRuleConfig[] = [{
      type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 1, fill: { tag: 'loose', belowFraction: 0.3 },
    } as ApplyTimeRuleConfig];
    const onlyFirstWords = [
      ['we', 'built', 'remarkable'],
      ['wonderful', 'is', 'it'],
      ['beautiful', 'so', 'it'],
      ['brilliant', 'oh', 'no'],
      ['fantastic', 'so', 'we'],
      ['excellent', 'oh', 'my'],
    ];
    const { store, layOut, refresh } = setup(fill, strict, onlyFirstWords);
    layOut.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', null, 'beautiful', null, 'fantastic', null]);
    refresh.execute(store);
    expect(liftedWords(store)).toEqual(['remarkable', null, 'beautiful', null, 'fantastic', null]);
  });
});
