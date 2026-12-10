import type { StructuralEquality } from '@core/_shared/services/StructuralEquality';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import type { RunApplyTimeRulesAction } from '@core/apply-time-rules/actions/RunApplyTimeRulesAction';
import type { Sheet, SheetProps } from '@core/sheets/domain/Sheet';
import { StyleValues } from '@core/sheets/domain/StyleValues';
import type { LinkedSheetsSync } from '@core/sheets/services/LinkedSheetsSync';

export type SheetSlice = 'typography' | 'style' | 'position' | 'effects' | 'layout' | 'code';

/**
 * Restores one slice of the active Sheet to its template's defaults.
 * Slices match the editor sidebar's tabs: `code` covers both the CSS
 * and the `filters.svg` overrides because they share the Code tab;
 * `layout` covers both segment- and line-splitter configs for the same
 * reason; `position` covers alignment and rotation because both live
 * in the Position tab. Every slice except `position` triggers a
 * document re-derivation; position is purely visual. `layout` also runs
 * the apply-time rules of the sheets it reset afresh, as a layout edit
 * does.
 *
 * No-ops when the slice is already equal to its template default, so
 * the button doesn't pollute the undo stack with empty entries.
 */
export class ResetSheetSliceAction {
  constructor(
    private readonly store: EditorStore,
    private readonly refresh: RefreshDocumentAction,
    private readonly layOut: RunApplyTimeRulesAction,
    private readonly linkedSheetsSync: LinkedSheetsSync,
    private readonly equality: StructuralEquality,
  ) {}

  execute(slice: SheetSlice): void {
    const active = this.store.activeSheet();
    if (!active) return;

    const patch = this.buildPatch(active, slice);
    if (patch === null) return;

    const updated = active.with(patch);
    this.store.commit('Reset to template default', `reset:${active.id}:${slice}`);
    const before = this.store.snapshot().sheets;
    this.store.patch({ sheets: this.linkedSheetsSync.applyStyleEdit(updated, before) });
    if (slice === 'layout') this.layOut.executeForSheetsChangedSince(this.store, before);
    else if (slice !== 'position') this.refresh.execute();
  }

  private buildPatch(active: Sheet, slice: SheetSlice): Partial<SheetProps> | null {
    const template = active.template;
    switch (slice) {
      case 'typography': {
        if (this.equality.equal(active.typographyConfig, template.typography)) return null;
        return { typographyConfig: template.typography };
      }
      case 'style': {
        const next = StyleValues.fromTemplateVariant(template, active.variantIndex);
        if (this.equality.equal(active.styleValues.values, next.values)) return null;
        return { styleValues: next };
      }
      case 'position': {
        const alignmentSame = this.equality.equal(active.alignmentConfig, template.alignment);
        const rotationSame = this.equality.equal(active.rotationConfig, template.rotation);
        if (alignmentSame && rotationSame) return null;
        return {
          alignmentConfig: template.alignment,
          rotationConfig: template.rotation,
        };
      }
      case 'effects': {
        if (this.equality.equal(active.effectConfigs, template.effectConfigs)) return null;
        return { effectConfigs: template.effectConfigs };
      }
      case 'layout': {
        const segSame = this.equality.equal(active.segmentSplitterConfigs, template.segmentSplitterConfigs);
        const derivedSame = this.equality.equal(active.derivedTaggerConfigs, template.derivedTaggerConfigs);
        const lineSame = this.equality.equal(active.lineSplitterConfig, template.lineSplitter);
        const modesSame = this.equality.equal(active.modeLayouts, active.templateModeLayouts());
        if (segSame && derivedSame && lineSame && modesSame) return null;
        return {
          segmentSplitterConfigs: template.segmentSplitterConfigs,
          derivedTaggerConfigs: template.derivedTaggerConfigs,
          lineSplitterConfig: template.lineSplitter,
          modeLayouts: active.templateModeLayouts(),
        };
      }
      case 'code': {
        if (active.cssOverride === null && active.filtersSvgOverride === null) return null;
        return { cssOverride: null, filtersSvgOverride: null };
      }
    }
  }
}
