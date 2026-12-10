import type { Sheet } from '@core/sheets/domain/Sheet';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { DerivedTaggerConfig } from '@core/derived-tagger/domain/DerivedTaggerConfig';
import type { RunApplyTimeRulesAction } from '@core/apply-time-rules/actions/RunApplyTimeRulesAction';
import type { LinkedSheetsSync } from '@core/sheets/services/LinkedSheetsSync';

/**
 * Updates one entry in the active Sheet's derived-tagger pipeline,
 * identified by its `type`, and lays the captions out again, running
 * the apply-time rules of every sheet it changed afresh. The pipeline
 * is the body's, or with `modeTag` the one of the template's mode whose
 * words carry that tag; a tag the template designs no mode for changes
 * nothing. The entry's remaining fields are preserved; the `patch` is
 * shallow-merged on top. Sections belonging to other Sheets are
 * unaffected. When the sheet belongs to a link group, the same derived-
 * tagger config rides across to every linked sibling.
 */
export class UpdateDerivedTaggerConfigAction {
  constructor(
    private readonly store: EditorStore,
    private readonly layOut: RunApplyTimeRulesAction,
    private readonly linkedSheetsSync: LinkedSheetsSync,
  ) {}

  execute(type: DerivedTaggerConfig['type'], patch: Partial<DerivedTaggerConfig>, modeTag: string | null = null): void {
    const active = this.store.activeSheet();
    if (!active) return;
    const updated = modeTag === null ? this.withBodyPatched(active, type, patch) : this.withModePatched(active, modeTag, type, patch);
    if (!updated) return;
    this.store.commit('Change caption layout', `derivedTagger:${active.id}:${modeTag ?? 'body'}:${type}:${Object.keys(patch).join(',')}`);
    const before = this.store.snapshot().sheets;
    this.store.patch({ sheets: this.linkedSheetsSync.applyStyleEdit(updated, before) });
    this.layOut.executeForSheetsChangedSince(this.store, before);
  }

  private withBodyPatched(sheet: Sheet, type: DerivedTaggerConfig['type'], patch: Partial<DerivedTaggerConfig>): Sheet {
    return sheet.with({ derivedTaggerConfigs: this.patched(sheet.derivedTaggerConfigs, type, patch) });
  }

  private withModePatched(sheet: Sheet, modeTag: string, type: DerivedTaggerConfig['type'], patch: Partial<DerivedTaggerConfig>): Sheet | null {
    const layout = sheet.modeLayout(modeTag);
    if (!layout) return null;
    return sheet.withModeLayout({ ...layout, derivedTaggerConfigs: this.patched(layout.derivedTaggerConfigs, type, patch) });
  }

  private patched(
    configs: ReadonlyArray<DerivedTaggerConfig>,
    type: DerivedTaggerConfig['type'],
    patch: Partial<DerivedTaggerConfig>,
  ): DerivedTaggerConfig[] {
    return configs.map((config) => (config.type === type ? ({ ...config, ...patch } as DerivedTaggerConfig) : config));
  }
}
