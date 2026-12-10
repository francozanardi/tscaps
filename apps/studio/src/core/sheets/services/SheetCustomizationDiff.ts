import type { StructuralEquality } from '@core/_shared/services/StructuralEquality';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { TypographyConfig } from '@core/sheets/domain/TypographyConfig';

/**
 * Computes which properties of a Sheet differ from the defaults its
 * Template ships. The result is a flat list of analytics-friendly
 * property names — typography sub-fields and per-control style values
 * are reported individually because they map to user-visible knobs;
 * splitter / alignment / effects / source overrides are reported as
 * single coarse markers because they are composite configs whose
 * inner shape varies by template author.
 *
 * Pure: no I/O, no mutation, no observable state.
 */
export class SheetCustomizationDiff {

  constructor(private readonly equality: StructuralEquality) {}

  diff(sheet: Sheet): readonly string[] {
    const customized: string[] = [];
    this.collectTypographyDiff(sheet, customized);
    this.collectStyleControlsDiff(sheet, customized);
    this.collectAlignmentDiff(sheet, customized);
    this.collectSplittersDiff(sheet, customized);
    this.collectEffectsDiff(sheet, customized);
    this.collectSourceOverrides(sheet, customized);
    return customized;
  }

  private collectTypographyDiff(sheet: Sheet, out: string[]): void {
    const current = sheet.typographyConfig;
    const defaults = sheet.template.typography;
    for (const key of Object.keys(current) as ReadonlyArray<keyof TypographyConfig>) {
      if (!this.structurallyEqual(current[key], defaults[key])) out.push(`typography.${key}`);
    }
  }

  private collectStyleControlsDiff(sheet: Sheet, out: string[]): void {
    const values = sheet.styleValues.values;
    for (const field of sheet.template.styleControls) {
      if (!this.structurallyEqual(values[field.id], field.default)) out.push(`style:${field.id}`);
    }
  }

  private collectAlignmentDiff(sheet: Sheet, out: string[]): void {
    if (!this.structurallyEqual(sheet.alignmentConfig, sheet.template.alignment)) {
      out.push('alignment');
    }
  }

  private collectSplittersDiff(sheet: Sheet, out: string[]): void {
    const templateLayouts = sheet.templateModeLayouts();
    const modeSegmentsEdited = !this.structurallyEqual(
      sheet.modeLayouts.map((layout) => layout.segmentSplitterConfigs),
      templateLayouts.map((layout) => layout.segmentSplitterConfigs),
    );
    const modeLinesEdited = !this.structurallyEqual(
      sheet.modeLayouts.map((layout) => layout.lineSplitterConfig),
      templateLayouts.map((layout) => layout.lineSplitterConfig),
    );
    const modeDerivedTaggersEdited = !this.structurallyEqual(
      sheet.modeLayouts.map((layout) => layout.derivedTaggerConfigs),
      templateLayouts.map((layout) => layout.derivedTaggerConfigs),
    );
    if (modeSegmentsEdited || !this.structurallyEqual(sheet.segmentSplitterConfigs, sheet.template.segmentSplitterConfigs)) {
      out.push('segment_splitter');
    }
    if (
      modeLinesEdited
      || modeDerivedTaggersEdited
      || !this.structurallyEqual(sheet.lineSplitterConfig, sheet.template.lineSplitter)
      || !this.structurallyEqual(sheet.derivedTaggerConfigs, sheet.template.derivedTaggerConfigs)
    ) {
      out.push('line_splitter');
    }
  }

  private collectEffectsDiff(sheet: Sheet, out: string[]): void {
    if (!this.structurallyEqual(sheet.effectConfigs, sheet.template.effectConfigs)) {
      out.push('effects');
    }
  }

  private collectSourceOverrides(sheet: Sheet, out: string[]): void {
    if (sheet.cssOverride !== null) out.push('css_override');
    if (sheet.filtersSvgOverride !== null) out.push('filters_svg_override');
  }

  private structurallyEqual(a: unknown, b: unknown): boolean {
    return this.equality.equal(a, b);
  }
}
