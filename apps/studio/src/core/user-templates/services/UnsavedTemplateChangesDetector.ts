import type { StructuralEquality } from '@core/_shared/services/StructuralEquality';
import type { Sheet } from '@core/sheets/domain/Sheet';

/**
 * Tells whether saving a sheet as a template would keep anything its
 * current template does not already hold: the slices
 * `TemplateFromSheetBuilder` folds into a template (style values,
 * typography, rotation, alignment, effects, splitters and mode layouts,
 * CSS and filters), compared with what a fresh pick of the same template
 * would leave on the sheet.
 *
 * What a save does not keep is not a change it could save, so it is not
 * read here: per-element styles, and the preset the sheet stands for,
 * which stays on the sheet whatever template it is on. A source override
 * that matches the template's own source word for word is no change, and
 * neither is a setting that holds the same value under another key order,
 * as one read back from storage can.
 *
 * Pure: no I/O, no mutation.
 */
export class UnsavedTemplateChangesDetector {

  constructor(private readonly equality: StructuralEquality) {}

  hasUnsavedChanges(sheet: Sheet): boolean {
    const fresh = sheet.withTemplate(sheet.template);
    return this.styleValuesDiffer(sheet, fresh)
      || !this.sameValue(sheet.typographyConfig, fresh.typographyConfig)
      || !this.sameValue(sheet.rotationConfig, fresh.rotationConfig)
      || !this.sameValue(sheet.alignmentConfig, fresh.alignmentConfig)
      || !this.sameValue(sheet.effectConfigs, fresh.effectConfigs)
      || !sheet.splitsLike(fresh, this.equality)
      || sheet.resolveCss() !== fresh.resolveCss()
      || sheet.resolveFiltersSvg() !== fresh.resolveFiltersSvg();
  }

  // Compared control by control, so a control the template no longer
  // declares is not read.
  private styleValuesDiffer(sheet: Sheet, fresh: Sheet): boolean {
    const current = sheet.styleValues.values;
    const baseline = fresh.styleValues.values;
    return sheet.template.styleControls.some((field) => !this.sameValue(current[field.id], baseline[field.id]));
  }

  private sameValue(left: unknown, right: unknown): boolean {
    return this.equality.equal(left, right);
  }
}
