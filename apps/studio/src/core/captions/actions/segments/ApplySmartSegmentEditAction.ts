import type { CaptionsTextEditTelemetryReporter } from '@core/captions/services/CaptionsTextEditTelemetryReporter';
import type { Document, Segment } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';
import type { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import type { CharOwnership } from '@core/captions/domain/CharOwnership';
import { SegmentRecompiler, type NeighborWindow } from '@core/captions/services/SegmentRecompiler';

/**
 * Commits a textarea-driven scene edit. Called on every keystroke;
 * consecutive calls within the coalesce window collapse into one undo
 * entry per typing burst.
 *
 * Freezes the edited segment only when the edit is structural — words
 * added or removed, or line breaks moved compared to the pre-edit segment.
 * Pure character edits (typos, casing) keep the same lines and word ids and
 * leave the segment unfrozen so a subsequent style change can still reflow it.
 * Word add/remove and manual line breaks would otherwise be undone on the
 * next derivation. A structural edit also makes the segment stop resting:
 * the layout the person drew is theirs, not the template's apply-time
 * rules', so a line break can still lift a word of a caption those rules
 * kept plain.
 */
export class ApplySmartSegmentEditAction {
  private readonly recompiler = new SegmentRecompiler();

  constructor(
    private readonly store: EditorStore,
    private readonly deriver: DocumentDeriver,
    private readonly videoDurationProvider: () => number,
    private readonly textEditReporter: CaptionsTextEditTelemetryReporter,
    private readonly applyTimeTags: ApplyTimeTagWriter,
  ) {}

  execute(args: { segmentId: string; text: string; ownership: CharOwnership }): void {
    const snap = this.store.snapshot();
    const document = snap.document;
    const sheets = snap.sheets;
    if (!document || sheets.length === 0) return;

    const located = this._locate(document, args.segmentId);
    if (!located) return;

    const newSegment = this.recompiler.recompile({
      segment: located.segment,
      finalText: args.text,
      finalOwnership: args.ownership,
      pace: document.narrationPace,
      neighbors: this._neighborWindow(document, located.flatIdx),
    });
    const structurallyChanged = !this._sameLineStructure(located.segment, newSegment);
    const spliced = this._spliceSegment(document, located.flatIdx, newSegment);
    const newDoc = structurallyChanged ? this.applyTimeTags.releaseRest(spliced, new Set([newSegment.id])) : spliced;
    const withEffects = this.deriver.reapplyEffects(newDoc, sheets, snap.video.duration, snap.decorationOverrides);
    const geometry = snap.frameLayout ? { videoWidth: snap.frameLayout.width, videoHeight: snap.frameLayout.height } : null;
    const retagged = this.deriver.retag(withEffects, sheets, geometry);

    const frozenSegments = structurallyChanged
      ? snap.frozenSegments.withStructurallyEdited([newSegment.id])
      : snap.frozenSegments;

    this.store.commit('Edit text', 'caption-edit:' + args.segmentId);
    this.store.patch({ document: retagged, frozenSegments });
    this.textEditReporter.report('segment-text');
  }

  private _sameLineStructure(prev: Segment, next: Segment): boolean {
    if (prev.lines.length !== next.lines.length) return false;
    for (let li = 0; li < prev.lines.length; li++) {
      const a = prev.lines[li]!.words;
      const b = next.lines[li]!.words;
      if (a.length !== b.length) return false;
      for (let wi = 0; wi < a.length; wi++) {
        if (a[wi]!.id !== b[wi]!.id) return false;
      }
    }
    return true;
  }

  private _locate(
    document: Document,
    segmentId: string,
  ): { segment: Segment; flatIdx: number; kind: string } | null {
    let flatIdx = 0;
    for (const section of document.sections) {
      for (const segment of section.segments) {
        if (segment.id === segmentId) return { segment, flatIdx, kind: section.kind };
        flatIdx++;
      }
    }
    return null;
  }

  private _neighborWindow(document: Document, flatIdx: number): NeighborWindow {
    const flat = document.getSegments();
    const prev = flat[flatIdx - 1];
    const next = flat[flatIdx + 1];
    return {
      prevEnd: prev ? prev.time.end : 0,
      nextStart: next ? next.time.start : this.videoDurationProvider(),
    };
  }

  private _spliceSegment(document: Document, flatIdx: number, replacement: Segment): Document {
    let cursor = 0;
    const sections = document.sections.map((section) => {
      const len = section.segments.length;
      if (flatIdx < cursor || flatIdx >= cursor + len) {
        cursor += len;
        return section;
      }
      const within = flatIdx - cursor;
      cursor += len;
      const segs = section.segments.map((seg, i) => (i === within ? replacement : seg));
      return section.with({ segments: segs });
    });
    return document.with({ sections });
  }
}
