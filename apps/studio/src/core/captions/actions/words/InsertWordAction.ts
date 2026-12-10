import type { CaptionsTextEditTelemetryReporter } from '@core/captions/services/CaptionsTextEditTelemetryReporter';
import { DocumentEditor } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { DocumentDeriver } from '@core/editor/services/DocumentDeriver';

const docEditor = new DocumentEditor();

// Inserts a new empty word after the given word. Does NOT set
// isStructureLocked — adding a word is a content edit, not a structural one.
// Effects are reapplied so time-shaping passes (e.g. gap-free padding)
// re-stamp against the post-edit segment.
export class InsertWordAction {
  constructor(
    private readonly store: EditorStore,
    private readonly deriver: DocumentDeriver,
    private readonly textEditReporter: CaptionsTextEditTelemetryReporter,
  ) {}

  execute(segIdx: number, lineIdx: number, wordIdx: number): string {
    const snap = this.store.snapshot();
    const document = snap.document;
    if (!document) return '';

    const { doc, wordId } = docEditor.insertWordAfter(document, segIdx, lineIdx, wordIdx);
    const withEffects = this.deriver.reapplyEffects(doc, snap.sheets, snap.video.duration, snap.decorationOverrides);
    const geometry = snap.frameLayout ? { videoWidth: snap.frameLayout.width, videoHeight: snap.frameLayout.height } : null;
    const next = this.deriver.retag(withEffects, snap.sheets, geometry);
    this.store.commit('Add word');
    this.store.patch({ document: next });
    this.textEditReporter.report('word-inserted');
    return wordId;
  }
}
