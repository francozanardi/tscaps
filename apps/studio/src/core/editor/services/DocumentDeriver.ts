import type { Tagger, Word } from '@tscaps/engine';
import { Document, Line, Section, Segment } from '@tscaps/engine';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { SegmentSplitterRegistry } from '@core/segment-splitter/services/SegmentSplitterRegistry';
import type { DerivedTaggerRegistry } from '@core/derived-tagger/services/DerivedTaggerRegistry';
import type { DerivedTaggerContext } from '@core/derived-tagger/domain/DerivedTaggerDescriptor';
import type { LineSplitterRegistry } from '@core/line-splitter/services/LineSplitterRegistry';
import type { EffectRegistry } from '@core/effect/services/EffectRegistry';
import type { SheetCssVarsBuilder } from '@core/sheets/services/SheetCssVarsBuilder';
import type { FrozenSegmentSet } from '@core/captions/domain/FrozenSegmentSet';
import type { DecorationOverrideRegistry } from '@core/captions/domain/DecorationOverrideRegistry';
import type { DecorationTimeResolver } from '@core/effect/services/DecorationTimeResolver';
import type { InlineEmojiPunctuationAbsorber } from '@core/effect/services/InlineEmojiPunctuationAbsorber';
import type { LineSplitterContext } from '@core/line-splitter/domain/LineSplitterDescriptor';
import type { SegmentVisibilityResolver } from '@core/editor/services/SegmentVisibilityResolver';

export interface DerivationGeometry {
  videoWidth: number;
  videoHeight: number;
}

export interface DocumentDeriverContext extends DerivationGeometry {
  frozenSegments: FrozenSegmentSet;
  decorationOverrides: DecorationOverrideRegistry;
  videoDurationSeconds: number;
}

/**
 * Re-pipes each Section of a Document according to its `Section.kind`
 * (which is a Sheet id). Within each section, contiguous runs of
 * unfrozen segments are merged into a single word stream and re-split
 * through the sheet's segment splitters in declared order; frozen
 * segments are kept verbatim between those runs. Splitters never see
 * across a frozen segment, so a frozen scene acts as an immovable
 * barrier the way the user shaped it.
 *
 * A full derivation then applies effects, runs each sheet's derived
 * taggers, splits lines on unfrozen runs, and runs the global taggers
 * (`StructureTagger`, `PauseTagger`), in that order. Derived taggers run
 * after effects so they read each segment's displayed `time` — held by
 * `gap_free` and cut by the next caption — and before line splitting so
 * splitters like `IsolatedWordLineSplitter` can break around derived
 * word marks. Global taggers run last because positional and isolated-
 * line tags describe lines.
 *
 * Semantic tags (regex/wordlist/AI) are not re-applied here: they live
 * on `Word.semanticTags` as persisted document state, written once by
 * the preprocessing pipeline and edited manually thereafter.
 */
export class DocumentDeriver {
  constructor(
    private readonly taggers: ReadonlyArray<Tagger>,
    private readonly segmentSplitters: SegmentSplitterRegistry,
    private readonly derivedTaggers: DerivedTaggerRegistry,
    private readonly lineSplitters: LineSplitterRegistry,
    private readonly effects: EffectRegistry,
    private readonly sheetCssVarsBuilder: SheetCssVarsBuilder,
    private readonly decorationTimeResolver: DecorationTimeResolver,
    private readonly inlineEmojiPunctuationAbsorber: InlineEmojiPunctuationAbsorber,
    private readonly visibilityResolver: SegmentVisibilityResolver,
  ) {}

  derive(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    ctx: DocumentDeriverContext,
  ): Document {
    const sheetById = new Map(sheets.map((s) => [s.id, s]));

    const sections: Section[] = [];
    for (const section of document.sections) {
      const sheet = sheetById.get(section.kind);
      if (!sheet) continue;
      const resegmented = this.eachUnfrozenRun(section.segments, ctx.frozenSegments, (run) =>
        this.resegmentRun(run, sheet));
      if (resegmented.length === 0) continue;
      sections.push(section.with({ segments: resegmented }));
    }

    const withEffects = this.applyEffects(document.with({ sections }), sheets, ctx.videoDurationSeconds);
    const withDerivedTags = this.runDerivedTaggers(withEffects, sheetById, ctx);
    const lined = this.splitLinesOfEverySection(withDerivedTags, sheetById, ctx);
    const tagged = this.runTaggers(lined);
    const withOverrides = this.applyDecorationOverrides(tagged, sheetById, ctx.decorationOverrides);
    return this.inlineEmojiPunctuationAbsorber.absorb(withOverrides, sheetById);
  }

  private splitLinesOfEverySection(
    document: Document,
    sheetById: ReadonlyMap<string, Sheet>,
    ctx: DocumentDeriverContext,
  ): Document {
    return document.with({ sections: document.sections.map((section) => {
      const sheet = sheetById.get(section.kind);
      if (!sheet) return section;
      const lineSplitter = this.lineSplitters.buildRouted(
        sheet.lineSplitterConfig,
        sheet.modeLayouts,
        this.splitterContextFor(sheet, ctx),
      );
      const segments = this.eachUnfrozenRun(section.segments, ctx.frozenSegments, (run) =>
        lineSplitter.split(run));
      return section.with({ segments });
    }) });
  }

  private splitterContextFor(sheet: Sheet, geometry: DerivationGeometry): LineSplitterContext {
    return {
      css: sheet.template.getCss(),
      cssVars: this.sheetCssVarsBuilder.build(sheet),
      videoWidth: geometry.videoWidth,
      videoHeight: geometry.videoHeight,
    };
  }

  private derivedTaggerContextFor(sheet: Sheet, geometry: DerivationGeometry): DerivedTaggerContext {
    return {
      css: sheet.template.getCss(),
      cssVars: this.sheetCssVarsBuilder.build(sheet),
      videoWidth: geometry.videoWidth,
      videoHeight: geometry.videoHeight,
    };
  }

  /**
   * Re-runs each section's per-sheet derived taggers and the global
   * taggers (`StructureTagger`, `PauseTagger`) on an already-structured
   * Document without re-running segment or line splitters. Section
   * identity (id + kind) is taken from the input.
   */
  retag(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    geometry: DerivationGeometry | null = null,
  ): Document {
    const sheetById = new Map(sheets.map((s) => [s.id, s]));
    const withDerivedTags = this.runDerivedTaggers(document, sheetById, geometry);
    return this.runTaggers(withDerivedTags);
  }

  /**
   * Clears stale word structure tags across the document, then runs each
   * section's sheet-configured derived taggers (body and modes).
   */
  private runDerivedTaggers(
    document: Document,
    sheetById: ReadonlyMap<string, Sheet>,
    geometry: DerivationGeometry | null,
  ): Document {
    const cleared = this.clearWordStructureTags(document);
    return cleared.with({
      sections: cleared.sections.map((section) => {
        const sheet = sheetById.get(section.kind);
        if (!sheet) return section;
        const context = geometry ? this.derivedTaggerContextFor(sheet, geometry) : null;
        const tagger = this.derivedTaggers.buildRoutedPipeline(
          sheet.derivedTaggerConfigs,
          sheet.modeLayouts,
          context,
        );
        return tagger.tag(cleared.with({ sections: [section] })).sections[0] ?? section;
      }),
    });
  }

  private applySheetDerivedTaggers(
    segments: ReadonlyArray<Segment>,
    sheet: Sheet,
    geometry: DerivationGeometry,
  ): Segment[] {
    const cleared = this.clearWordStructureTagsOfSegments(segments);
    const tagger = this.derivedTaggers.buildRoutedPipeline(
      sheet.derivedTaggerConfigs,
      sheet.modeLayouts,
      this.derivedTaggerContextFor(sheet, geometry),
    );
    const section = new Section({ segments: cleared, kind: sheet.id });
    const tagged = tagger.tag(new Document({ sections: [section] }));
    return [...(tagged.sections[0]?.segments ?? cleared)];
  }

  private clearWordStructureTags(document: Document): Document {
    return document.with({
      sections: document.sections.map((section) =>
        section.with({ segments: this.clearWordStructureTagsOfSegments(section.segments) }),
      ),
    });
  }

  private clearWordStructureTagsOfSegments(segments: ReadonlyArray<Segment>): Segment[] {
    return segments.map((segment) => {
      let segmentChanged = false;
      const lines = segment.lines.map((line) => {
        let lineChanged = false;
        const words = line.words.map((word) => {
          if (word.structureTags.size === 0) return word;
          lineChanged = true;
          return word.with({ structureTags: new Set() });
        });
        if (!lineChanged) return line;
        segmentChanged = true;
        return line.with({ words });
      });
      return segmentChanged ? segment.with({ lines }) : segment;
    });
  }

  private runTaggers(document: Document): Document {
    return this.taggers.reduce((doc, tagger) => tagger.tag(doc), document);
  }

  /**
   * Re-runs every enabled Effect of every sheet over `document` without
   * touching the splitter pipeline or the structure tagger. Cheap path
   * for edits that change segment content but not its splitter inputs
   * (text, tags, line breaks, cross-segment word moves) and that still
   * need Effects like gap-free to re-stamp time padding against the
   * fresh word boundaries.
   */
  reapplyEffects(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    videoDurationSeconds: number,
    decorationOverrides: DecorationOverrideRegistry,
  ): Document {
    const sheetById = new Map(sheets.map((s) => [s.id, s]));
    const withEffects = this.applyEffects(document, sheets, videoDurationSeconds);
    const withOverrides = this.applyDecorationOverrides(withEffects, sheetById, decorationOverrides);
    return this.inlineEmojiPunctuationAbsorber.absorb(withOverrides, sheetById);
  }

  /**
   * Runs the splitter pipeline of a single Sheet over the given segments,
   * unconditionally — freeze state is ignored. Used to re-pipe an
   * arbitrary slice of a Document under a target sheet's rules when the
   * caller has already decided no freeze should apply (e.g. piping a
   * single segment being moved into a new sheet).
   *
   * No effect has run on the result, so a tagger or splitter weighing time
   * on screen judges it on the words' own time until the next full
   * derivation.
   */
  runSheetPipeline(
    segments: ReadonlyArray<Segment>,
    sheet: Sheet,
    geometry: DerivationGeometry,
  ): Segment[] {
    if (segments.length === 0) return [];
    const resegmented = this.resegmentRun(segments, sheet);
    const tagged = this.applySheetDerivedTaggers(resegmented, sheet, geometry);
    return this.splitLines(tagged, sheet, geometry);
  }

  /**
   * Splits the segments into runs separated by frozen markers, re-pipes
   * each unfrozen run independently under the given sheet — segments,
   * derived tags, then lines — and stitches frozen segments back in their
   * original positions. The splitter pipeline cannot reach across a frozen
   * segment, so a frozen scene is an immovable boundary the user
   * explicitly shaped — and any segment the user styled is implicitly
   * frozen, so its identity (and the overrides keyed by it) survives the
   * reflow.
   *
   * No effect runs here, so a tagger or splitter weighing time on screen
   * judges the result on the words' own time until the next full
   * derivation.
   */
  reflowSection(
    segments: ReadonlyArray<Segment>,
    sheet: Sheet,
    ctx: DocumentDeriverContext,
  ): Segment[] {
    const resegmented = this.eachUnfrozenRun(segments, ctx.frozenSegments, (run) =>
      this.resegmentRun(run, sheet));
    const tagged = this.applySheetDerivedTaggers(resegmented, sheet, ctx);
    return this.eachUnfrozenRun(tagged, ctx.frozenSegments, (run) =>
      this.splitLines(run, sheet, ctx));
  }

  /**
   * Replaces each contiguous run of unfrozen segments with what
   * `transform` makes of it, keeping frozen segments verbatim and in
   * place.
   */
  private eachUnfrozenRun(
    segments: ReadonlyArray<Segment>,
    frozenSegments: FrozenSegmentSet,
    transform: (run: ReadonlyArray<Segment>) => Segment[],
  ): Segment[] {
    const out: Segment[] = [];
    let run: Segment[] = [];
    const flushRun = (): void => {
      if (run.length === 0) return;
      out.push(...transform(run));
      run = [];
    };
    for (const segment of segments) {
      if (frozenSegments.has(segment.id)) {
        flushRun();
        out.push(segment);
      } else {
        run.push(segment);
      }
    }
    flushRun();
    return out;
  }

  /**
   * Re-splits a run of segments under `sheet`'s splitters: the words of
   * each of its template's modes cut apart and by their mode's pipeline,
   * the others by the body's. Where captions
   * are kept off (`SegmentVisibilityResolver.captionlessSpans`), the run is
   * first cut at each stretch's edges, so no scene holds words from both
   * sides and the ones inside can be hidden whole.
   */
  private resegmentRun(segments: ReadonlyArray<Segment>, sheet: Sheet): Segment[] {
    const words = segments.flatMap((segment) => segment.getWords());
    const segmentPipeline = this.segmentSplitters.buildRoutedPipeline(sheet.segmentSplitterConfigs, sheet.modeLayouts, {
      fontSize: sheet.typographyConfig.fontSize,
      referenceFontSize: sheet.template.typography.fontSize,
      documentHasCues: words.some((word) => word.cueIndex !== null),
    });
    const captionless = this.visibilityResolver.captionlessSpans();
    const pieces = captionless.isEmpty()
      ? [this.mergeIntoSingleSegment(segments)]
      : captionless.runsOf(words).map((run) => new Segment({ lines: [new Line({ words: run })] }));
    return this.preserveInputIds(segmentPipeline.split(pieces), segments);
  }

  private splitLines(segments: ReadonlyArray<Segment>, sheet: Sheet, geometry: DerivationGeometry): Segment[] {
    const lineSplitter = this.lineSplitters.buildRouted(sheet.lineSplitterConfig, sheet.modeLayouts, this.splitterContextFor(sheet, geometry));
    return lineSplitter.split(segments);
  }

  private mergeIntoSingleSegment(segments: ReadonlyArray<Segment>): Segment {
    const allWords = segments.flatMap((s) => s.getWords());
    return new Segment({ lines: [new Line({ words: allWords })] });
  }

  /**
   * Restores segment identity where the pipeline produced a segment whose
   * word-id sequence matches one of the inputs verbatim — same words in the
   * same order, only line breaks or css vars may have changed. Outputs
   * without a match keep the fresh id they got from the pipeline.
   *
   * Words are partitioned across segments and Word instances survive the
   * pipeline (the deriver only regroups, never creates or removes them), so
   * a word-id sequence uniquely identifies the conceptual segment it came
   * from. This is what lets per-segment-id state (virtualizer height
   * cache, style overrides, freeze flags) survive a re-derivation without
   * any feature-aware code in the deriver.
   */
  private preserveInputIds(output: Segment[], input: ReadonlyArray<Segment>): Segment[] {
    const idByWordSequence = new Map<string, string>();
    for (const seg of input) {
      const key = this.wordIdSequence(seg);
      if (key.length > 0) idByWordSequence.set(key, seg.id);
    }
    return output.map((seg) => {
      const inputId = idByWordSequence.get(this.wordIdSequence(seg));
      return inputId !== undefined && inputId !== seg.id ? seg.with({ id: inputId }) : seg;
    });
  }

  private wordIdSequence(segment: Segment): string {
    return segment.getWords().map((w) => w.id).join('|');
  }

  /**
   * Runs every effect, then decides which segments are hidden (see
   * `SegmentVisibilityResolver`). A hidden segment leaves a hole, so the
   * effects run again to hold the caption before it across; `runEffects`
   * starts from clean words, so no effect sees its own first-pass output.
   */
  private applyEffects(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    videoDurationSeconds: number,
  ): Document {
    const settled = this.runEffects(this.visibilityResolver.reveal(document), sheets, videoDurationSeconds);
    const resolved = this.visibilityResolver.resolve(settled, sheets);
    if (resolved === settled) return settled;
    return this.runEffects(resolved, sheets, videoDurationSeconds);
  }

  /**
   * Runs the enabled effects of every sheet over the full document, in
   * sheet-then-effect order. Each effect is built fresh from its config
   * and given a `segmentFilter` that scopes mutations to its own sheet's
   * sections — the effect still sees the whole document for context (e.g.
   * `GapFreeEffect` looks at the next segment regardless of which sheet
   * owns it). Disabled effects are skipped, so toggling `enabled: false`
   * naturally restores the prior state on the next derivation.
   */
  private runEffects(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    videoDurationSeconds: number,
  ): Document {
    let result = this.resetWordOverrides(document);
    const sectionKindBySegmentId = this.indexSectionKindBySegmentId(result);
    const holdStopsSec = this.visibilityResolver.captionlessSpans().startsSec();
    for (const sheet of sheets) {
      const segmentFilter = (segment: Segment): boolean => sectionKindBySegmentId.get(segment.id) === sheet.id;
      for (const config of sheet.effectConfigs) {
        if (!config.enabled) continue;
        const effect = this.effects.build(config, { segmentFilter, videoDurationSeconds, holdStopsSec });
        result = effect.apply(result);
      }
    }
    return result;
  }

  private indexSectionKindBySegmentId(document: Document): Map<string, string> {
    const out = new Map<string, string>();
    for (const section of document.sections) {
      for (const segment of section.segments) out.set(segment.id, section.kind);
    }
    return out;
  }

  private resetWordOverrides(document: Document): Document {
    return document.with({ sections: document.sections.map((section) =>
      section.with({ segments: section.segments.map((segment) =>
        segment.with({ lines: segment.lines.map((line) =>
          line.with({ words: line.words.map((word) => word.with({ displayText: word.text })) }),
        ) }),
      ) }),
    ) });
  }

  /**
   * Walks `document` and re-applies the per-decoration glyph override
   * and resolved `customTime` to every decorated word. The host word
   * stays the same instance when neither the glyph nor the time would
   * change.
   */
  private applyDecorationOverrides(
    document: Document,
    sheetById: ReadonlyMap<string, Sheet>,
    decorationOverrides: DecorationOverrideRegistry,
  ): Document {
    return document.with({ sections: document.sections.map((section) => {
      const sheet = sheetById.get(section.kind);
      if (!sheet) return section;
      return section.with({ segments: section.segments.map((segment) =>
        segment.with({ lines: segment.lines.map((line) =>
          line.with({ words: line.words.map((word) => this.rebuildWordDecoration(word, sheet, segment, decorationOverrides)) }),
        ) }),
      ) });
    }) });
  }

  private rebuildWordDecoration(
    word: Word,
    sheet: Sheet,
    segment: Segment,
    decorationOverrides: DecorationOverrideRegistry,
  ): Word {
    const decoration = word.decoration;
    if (!decoration) return word;
    const glyph = decorationOverrides.get(decoration.id).glyph ?? decoration.glyph;
    const customTime = this.decorationTimeResolver.resolve(sheet, segment);
    if (glyph === decoration.glyph && this.sameTimeFragment(customTime, decoration.customTime)) return word;
    return word.with({ decoration: decoration.with({ glyph, customTime }) });
  }

  private sameTimeFragment(a: { start: number; end: number } | null, b: { start: number; end: number } | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.start === b.start && a.end === b.end;
  }
}
