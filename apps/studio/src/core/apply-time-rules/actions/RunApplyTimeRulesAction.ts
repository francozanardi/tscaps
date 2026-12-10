import type { Document } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import type { ApplyTimeRuleRunner } from '@core/apply-time-rules/services/ApplyTimeRuleRunner';
import type { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

/**
 * Lays out `store`'s document and runs the apply-time rules of the sheets
 * in `sheetIds` (every sheet when absent) over it, as when their template
 * was just applied: every apply-time tag those sheets' captions carried is
 * taken off, the document is laid out, the rules decide on the captions as
 * laid out, and the document is laid out again with what they decided. A
 * rule may take a second look at what it tagged once the captions are laid
 * out with those tags, so the deciding and laying out repeat, a few passes
 * at most, until a pass decides what the one before did.
 *
 * A sheet whose template has no rules is only laid out, its old tags gone.
 * Nothing is decided while the document cannot be laid out (no frame size
 * yet): a rule that read captions no pipeline had laid out would keep every
 * one plain. Writes the document and nothing else: no undo step of its own,
 * left to the caller, like the `RefreshDocumentAction` it stands in for.
 */
export class RunApplyTimeRulesAction {
  constructor(
    private readonly refresh: RefreshDocumentAction,
    private readonly runner: ApplyTimeRuleRunner,
    private readonly tags: ApplyTimeTagWriter,
  ) {}

  execute(store: EditorStore, sheetIds?: ReadonlySet<string>): void {
    this.releaseTags(store, sheetIds);
    if (!this.refresh.execute(store)) return;
    const { document, sheets, frozenSegments } = store.snapshot();
    if (!document || !this.runner.hasRules(sheets, sheetIds)) return;
    this.runner.settleInPasses(document, sheets, frozenSegments, (settled) => this.layOut(store, settled), sheetIds);
  }

  /** `settled` written into `store` and laid out there, or null when it cannot be laid out. */
  private layOut(store: EditorStore, settled: Document): Document | null {
    store.patch({ document: settled });
    return this.refresh.execute(store) ? store.snapshot().document : null;
  }

  /**
   * `execute` for the sheets of `store` that are not the same instances
   * as in `before`, such as those an edit to a sheet's layout reached,
   * linked siblings included.
   */
  executeForSheetsChangedSince(store: EditorStore, before: ReadonlyArray<Sheet>): void {
    const changed = new Set(store.snapshot().sheets.filter((sheet) => !before.includes(sheet)).map((sheet) => sheet.id));
    this.execute(store, changed);
  }

  private releaseTags(store: EditorStore, sheetIds: ReadonlySet<string> | undefined): void {
    const { document } = store.snapshot();
    if (!document) return;
    const released = this.tags.releaseSheets(document, sheetIds);
    if (released !== document) store.patch({ document: released });
  }
}
