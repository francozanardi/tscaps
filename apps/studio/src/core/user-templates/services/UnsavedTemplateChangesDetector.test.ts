import { describe, expect, it } from 'vitest';
import { StructuralEquality } from '@core/_shared/services/StructuralEquality';
import { SvgFilterDefinitionsParser } from '@tscaps/engine';
import type { AlignmentConfig, SvgFilterDefinitions } from '@tscaps/engine';
import { Sheet } from '@core/sheets/domain/Sheet';
import { StyleValues } from '@core/sheets/domain/StyleValues';
import { ROTATION_DEFAULTS } from '@core/sheets/domain/RotationConfig';
import { TYPOGRAPHY_DEFAULTS } from '@core/sheets/domain/TypographyConfig';
import type { LineSplitterConfig } from '@core/line-splitter/domain/LineSplitterConfig';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import type { BehindActorTemplateConfig } from '@core/person-segmentation/domain/BehindActorTemplateConfig';
import type { FeaturesConfig } from '@core/templates/domain/definition/FeaturesConfig';
import type { RenderingConfig } from '@core/templates/domain/definition/RenderingConfig';
import type { StyleVariants } from '@core/templates/domain/definition/StyleVariant';
import type { TemplateMetadata } from '@core/templates/domain/TemplateMetadata';
import { Template } from '@core/templates/domain/Template';
import { TemplateFromSheetBuilder } from '@core/user-templates/services/TemplateFromSheetBuilder';
import { UnsavedTemplateChangesDetector } from '@core/user-templates/services/UnsavedTemplateChangesDetector';

/**
 * Whether the Save button should say there is a look to save: a sheet
 * changed away from its template, and the same sheet once saved.
 */

const CONTROLS: ControlField[] = [
  { id: 'primary-color', label: 'Text', type: 'color', default: '#ffffff', group: 'style', subgroup: 'colors' },
  { id: 'highlight-color', label: 'Highlight', type: 'color', default: '#ffea00', group: 'style', subgroup: 'colors' },
];

const PRESETS: StyleVariants = [
  { label: 'Yellow', overrides: { 'highlight-color': '#ffea00' } },
  { label: 'Cyan', overrides: { 'highlight-color': '#00e5ff' } },
];

const ALIGNMENT: AlignmentConfig = {
  verticalAlign: 'bottom', verticalOffset: 0, horizontalAlign: 'left', horizontalOffset: 0,
};

const CSS = '.caption { color: var(--primary-color); }';

const builtIn = new Template(
  { id: 'built-in', name: 'Built-in', category: 'lab' } as unknown as TemplateMetadata,
  TYPOGRAPHY_DEFAULTS,
  ROTATION_DEFAULTS,
  ALIGNMENT,
  {} as RenderingConfig,
  {} as FeaturesConfig,
  {} as BehindActorTemplateConfig,
  [],
  [],
  { mode: 'none' } as unknown as LineSplitterConfig,
  CONTROLS,
  PRESETS,
  {} as SvgFilterDefinitions,
  CSS,
  '',
  [],
);

const detector = new UnsavedTemplateChangesDetector(new StructuralEquality());

function pickedFresh(variantIndex = 0): Sheet {
  return new Sheet({
    id: 'main',
    name: 'Main',
    color: null,
    template: builtIn,
    variantIndex,
    styleValues: StyleValues.fromTemplateVariant(builtIn, variantIndex),
    typographyConfig: TYPOGRAPHY_DEFAULTS,
    rotationConfig: ROTATION_DEFAULTS,
    segmentSplitterConfigs: [],
    lineSplitterConfig: { mode: 'none' } as unknown as LineSplitterConfig,
    alignmentConfig: ALIGNMENT,
    effectConfigs: [],
  });
}

function withColor(sheet: Sheet, id: string, color: string): Sheet {
  const field = CONTROLS.find((control) => control.id === id)!;
  return sheet.with({ styleValues: sheet.styleValues.withValue(field, color) });
}

describe('UnsavedTemplateChangesDetector', () => {
  it('finds nothing to save on a template just picked, whichever preset', () => {
    expect(detector.hasUnsavedChanges(pickedFresh(0))).toBe(false);
    expect(detector.hasUnsavedChanges(pickedFresh(1))).toBe(false);
  });

  it('finds a colour changed away from the template', () => {
    expect(detector.hasUnsavedChanges(withColor(pickedFresh(), 'primary-color', '#ff0000'))).toBe(true);
  });

  it('finds nothing once the colour is put back', () => {
    const putBack = withColor(withColor(pickedFresh(), 'primary-color', '#ff0000'), 'primary-color', '#ffffff');

    expect(detector.hasUnsavedChanges(putBack)).toBe(false);
  });

  it('finds a moved caption, a bigger font and edited CSS', () => {
    const sheet = pickedFresh();

    expect(detector.hasUnsavedChanges(sheet.with({ alignmentConfig: { ...ALIGNMENT, verticalOffset: 12 } }))).toBe(true);
    expect(detector.hasUnsavedChanges(sheet.with({ typographyConfig: { ...TYPOGRAPHY_DEFAULTS, fontSize: 99 } }))).toBe(true);
    expect(detector.hasUnsavedChanges(sheet.with({ cssOverride: `${CSS} .word { opacity: .5; }` }))).toBe(true);
  });

  it('finds nothing in CSS opened and left as the template wrote it', () => {
    expect(detector.hasUnsavedChanges(pickedFresh().with({ cssOverride: CSS }))).toBe(false);
  });

  it('finds nothing once the changed sheet is saved and its template picked', () => {
    const changed = withColor(pickedFresh(1), 'highlight-color', '#ff00ff').with({
      alignmentConfig: { ...ALIGNMENT, verticalOffset: 12 },
    });
    const savedTemplate = new TemplateFromSheetBuilder(new SvgFilterDefinitionsParser())
      .build(changed, { id: 'mine', name: 'Mine' });

    expect(detector.hasUnsavedChanges(changed)).toBe(true);
    expect(detector.hasUnsavedChanges(changed.withTemplate(savedTemplate))).toBe(false);
  });

  it('finds nothing in settings read back from storage under another key order', () => {
    // Postgres `jsonb` hands objects back with their keys reordered.
    const reordered = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).reverse()) as T;
    const sheet = pickedFresh();

    expect(detector.hasUnsavedChanges(sheet.with({
      alignmentConfig: reordered(sheet.alignmentConfig),
      typographyConfig: reordered(sheet.typographyConfig),
      rotationConfig: reordered(sheet.rotationConfig),
    }))).toBe(false);
  });

  it('still finds a moved caption read back under another key order', () => {
    const moved = Object.fromEntries(Object.entries({ ...ALIGNMENT, verticalOffset: 12 }).reverse()) as unknown as AlignmentConfig;

    expect(detector.hasUnsavedChanges(pickedFresh().with({ alignmentConfig: moved }))).toBe(true);
  });
});
