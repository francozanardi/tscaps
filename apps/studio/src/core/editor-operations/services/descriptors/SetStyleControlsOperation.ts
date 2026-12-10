import { z } from 'zod';
import type { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { EditorOperation } from '@core/editor-operations/domain/EditorOperation';
import type { OperationProblem, OperationResult } from '@core/editor-operations/domain/OperationResult';
import type { ActiveSheetEditRunner } from '@core/editor-operations/services/ActiveSheetEditRunner';
import type { CaptionReflowDetector } from '@core/editor-operations/services/CaptionReflowDetector';
import type { EditorRefParser } from '@core/editor-operations/services/EditorRefParser';
import type { OperationFontResolver } from '@core/editor-operations/services/OperationFontResolver';
import { OperationInput } from '@core/editor-operations/services/OperationInput';
import type { SheetRefResolver } from '@core/editor-operations/services/SheetRefResolver';
import { FontStack } from '@core/fonts/domain/FontStack';
import { DEFAULT_FONT_STACK_ID } from '@core/fonts/domain/FontStackCatalog';
import type { FontStackLibrary } from '@core/fonts/domain/FontStackLibrary';
import type { UpdateStyleControlAction } from '@core/sheets/actions/style/UpdateStyleControlAction';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { ControlField, ControlValue } from '@core/templates/domain/definition/ControlField';
import {
  StyleControlValueChecker,
  type StyleControlInputValue as StyleControlInput,
} from '@core/sheets/services/StyleControlValueChecker';

/** One value of the input, with the control of the sheet's template it is for and the value the control will hold. */
interface ControlWrite {
  readonly field: ControlField;
  readonly value: StyleControlInput;
  readonly stored: ControlValue;
}

type CheckedWrites =
  | { readonly ok: true; readonly value: ReadonlyArray<ControlWrite> }
  | { readonly ok: false; readonly problems: ReadonlyArray<OperationProblem> };

const LISTED_AT_MOST = 15;

/**
 * `set_style_controls`: sets style controls of a sheet's template, the
 * named dials it offers, as the Style tab does; a font control takes a
 * catalog stack for every alphabet, and an image control is refused. Every id and
 * value is checked against the template before anything is written,
 * and a value equal to what the control holds is not written again.
 * The captions are laid out again before it answers, so what reads or
 * renders them next sees the new values.
 */
export class SetStyleControlsOperation implements EditorOperation {
  readonly name = 'set_style_controls';
  readonly effect = 'edit';
  readonly description = [
    'Set style controls of a sheet\'s template: the named dials it offers (colours, sizes, toggles, choices; list_catalog lists each template\'s).',
    'Changes every caption painted with that sheet, and the sheets linked to it (one per speaker); per-element styles still win over it.',
    'Values: a colour as #rrggbb or #rrggbbaa, a number within the control\'s range in its unit, a toggle as true or false, a choice as one of its option values, text as text, a font as a family set_caption_typography takes. Image controls are not set here.',
    'Prefer this over set_sheet_css whenever a control does what is wanted.',
  ].join(' ');

  private readonly input = new OperationInput({
    values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .describe('The new values, by control id, e.g. {"primary-color": "#ffd400"}.'),
    sheet: z.string().optional().describe('The sheet, as a ref: sheet:<id>. The active sheet when left out.'),
  });

  readonly inputSchema = this.input.jsonSchema();
  private readonly checker = new StyleControlValueChecker();

  constructor(
    private readonly sheets: SheetRefResolver,
    private readonly store: EditorStore,
    private readonly parser: EditorRefParser,
    private readonly activeSheetEdits: ActiveSheetEditRunner,
    private readonly updateStyleControl: UpdateStyleControlAction,
    private readonly fonts: FontStackLibrary,
    private readonly fontResolver: OperationFontResolver,
    private readonly refresh: RefreshDocumentAction,
    private readonly reflow: CaptionReflowDetector,
  ) {}

  async run(input: unknown): Promise<OperationResult> {
    const checked = this.input.check(input);
    if (!checked.ok) return this.refused(checked.problems);
    const sheet = this.sheets.resolve(checked.value.sheet);
    if (!sheet.ok) return this.refused([sheet.problem]);
    const writes = this.checkedWrites(sheet.value, checked.value.values);
    if (!writes.ok) return this.refused(writes.problems);

    const changing = writes.value.filter(({ field, stored }) => !this.holds(sheet.value.styleValues.values[field.id], stored));
    const before = this.store.snapshot().document;
    if (changing.length > 0) {
      this.activeSheetEdits.runOn(sheet.value.id, () => {
        for (const write of changing) this.write(write);
      });
      this.refresh.execute();
    }
    const reflowed = this.reflow.warningFor(before, this.store.snapshot().document);
    return {
      ok: true,
      output: { sheet: this.parser.formatOf('sheet', sheet.value.id), changed: changing.map(({ field }) => field.id) },
      problems: reflowed === null ? [] : [reflowed],
    };
  }

  private write({ field, stored }: ControlWrite): void {
    this.updateStyleControl.execute(field, stored);
  }

  /** Whether a control holding `held` already holds `wanted`; a font's faces are compared one by one. */
  private holds(held: ControlValue | undefined, wanted: ControlValue): boolean {
    if (typeof wanted !== 'object' || typeof held !== 'object') return held === wanted;
    const slots = new Set([...Object.keys(held), ...Object.keys(wanted)]) as Set<keyof typeof wanted>;
    return [...slots].every((slot) => held[slot] === wanted[slot]);
  }

  private checkedWrites(sheet: Sheet, values: Readonly<Record<string, StyleControlInput>>): CheckedWrites {
    const entries = Object.entries(values);
    if (entries.length === 0) return { ok: false, problems: [this.problem('values is empty: name at least one control.')] };
    const writes: ControlWrite[] = [];
    const problems: OperationProblem[] = [];
    for (const [id, value] of entries) {
      const field = sheet.template.styleControls.find((candidate) => candidate.id === id);
      if (field === undefined) {
        problems.push(this.problem(this.unknownControl(sheet, id)));
        continue;
      }
      const checked = this.checkedValue(sheet, field, value);
      if (!checked.ok) problems.push(this.problem(checked.message));
      else writes.push({ field, value, stored: checked.stored });
    }
    return problems.length > 0 ? { ok: false, problems } : { ok: true, value: writes };
  }

  private unknownControl(sheet: Sheet, id: string): string {
    const known = sheet.template.styleControls.map((field) => this.checker.summary(field));
    const shown = known.slice(0, LISTED_AT_MOST).join(', ');
    const more = known.length > LISTED_AT_MOST ? ', … (list_catalog for all)' : '';
    return `${sheet.template.metadata.name} has no control "${id}". Its controls: ${shown || 'none'}${more}.`;
  }

  private checkedValue(
    sheet: Sheet,
    field: ControlField,
    value: StyleControlInput,
  ): { readonly ok: true; readonly stored: ControlValue } | { readonly ok: false; readonly message: string } {
    if (field.type !== 'font') {
      const wrong = this.checker.problemWith(field, value);
      return wrong === null ? { ok: true, stored: value } : { ok: false, message: wrong };
    }
    if (typeof value !== 'string') {
      return { ok: false, message: `${field.id} takes a font family name (list_catalog fonts lists bundled and uploaded fonts).` };
    }
    const base = FontStack.fromStoredFaces(sheet.styleValues.values[field.id] ?? field.default) ?? this.fonts.stackFor(DEFAULT_FONT_STACK_ID);
    const resolved = this.fontResolver.applyToStack(base, value, this.fontResolver.activeSlotsOf(sheet.scripts));
    return resolved.ok ? { ok: true, stored: resolved.stack.toSnapshot() } : { ok: false, message: resolved.message };
  }

  private problem(message: string): OperationProblem {
    return { severity: 'error', message };
  }

  private refused(problems: ReadonlyArray<OperationProblem>): OperationResult {
    return { ok: false, output: null, problems };
  }
}
