import type { CaptionScripts } from '@core/fonts/domain/CaptionScripts';
import { FONT_FAMILIES, type CatalogFamily } from '@core/fonts/domain/FontFamilyCatalog';
import { FONT_SCRIPTS, OTHER_FONT_FACE, type FontFaceSlot, type FontScript } from '@core/fonts/domain/FontScript';
import type { FontStack } from '@core/fonts/domain/FontStack';
import { FONT_STACKS } from '@core/fonts/domain/FontStackCatalog';
import { SYSTEM_FONT_FAMILIES } from '@core/fonts/domain/SystemFontFamily';
import type { ScriptRowResolver } from '@core/fonts/services/ScriptRowResolver';
import type { UserBlobsStore } from '@core/user-blobs/store/UserBlobsStore';

/** Outcome of resolving a requested font name against a stack and active scripts. */
export type FontSelectionResult =
  | { readonly ok: true; readonly stack: FontStack }
  | { readonly ok: false; readonly message: string };

/** One bundled family as `list_catalog fonts` exposes it. */
export interface BundledFontCatalogRow {
  readonly family: string;
  readonly scripts: readonly FontScript[];
}

/**
 * Resolves font names and active script slots for editor operations,
 * matching how the UI's font picker edits a `FontStack` one slot at a
 * time rather than replacing unrelated scripts.
 *
 * Accepts bundled families (by exact name, name without `Variable`, or
 * catalog stack id), uploaded user fonts from `UserBlobsStore` (usable
 * in any script slot), and CSS generic families (`sans-serif`, `serif`,
 * `monospace`) for the `other` slot.
 */
export class OperationFontResolver {
  constructor(
    private readonly userBlobs: UserBlobsStore,
    private readonly scriptRows: ScriptRowResolver,
  ) {}

  /** Family names of every custom font the person has uploaded, in store order. */
  uploadedFamilies(): string[] {
    return this.userBlobs.snapshot()
      .filter((blob) => blob.kind === 'font')
      .map((blob) => blob.family);
  }

  /** Every bundled font family with the writing systems it draws. */
  bundledCatalog(): ReadonlyArray<BundledFontCatalogRow> {
    return FONT_FAMILIES.map((entry) => ({ family: entry.family, scripts: entry.draws }));
  }

  /**
   * Active script slots of a sheet in canonical order, substituting
   * `urdu` for `arabic` when the sheet reads as Urdu and appending
   * `other` when unsupported letters are present. Falls back to
   * `['latin']` when the sheet carries no letters yet.
   */
  activeSlotsOf(scripts: CaptionScripts): FontFaceSlot[] {
    const slots: FontFaceSlot[] = [];
    for (const script of FONT_SCRIPTS) {
      if (script === 'arabic' && scripts.readsAsUrdu) continue;
      if (script === 'urdu') {
        if (scripts.readsAsUrdu && (scripts.present.has('arabic') || scripts.present.has('urdu'))) slots.push('urdu');
        continue;
      }
      if (scripts.present.has(script)) slots.push(script);
    }
    if (scripts.hasOtherLetters) slots.push(OTHER_FONT_FACE);
    return slots.length === 0 ? ['latin'] : slots;
  }

  /** Active script slots of a single element's text, honouring its sheet's Urdu hint. */
  slotsOfText(text: string, readsAsUrdu: boolean): FontFaceSlot[] {
    return this.scriptRows.resolve(text, readsAsUrdu);
  }

  /**
   * Applies `familyName` to `current` over `activeSlots`, or over
   * `targetScript` alone when given. Refuses unknown fonts, inactive
   * scripts, and bundled or generic families that cannot draw the target
   * script(s).
   */
  applyToStack(
    current: FontStack,
    familyName: string,
    activeSlots: ReadonlyArray<FontFaceSlot>,
    targetScript?: FontFaceSlot,
  ): FontSelectionResult {
    if (targetScript !== undefined && !activeSlots.includes(targetScript)) {
      return this.fail(`There are no captions in "${targetScript}" here (active scripts: ${activeSlots.join(', ')}).`);
    }
    const wanted = familyName.trim().toLowerCase();
    const uploaded = this.uploadedFamilies().find((family) => family.toLowerCase() === wanted);
    if (uploaded !== undefined) {
      return { ok: true, stack: this.writeSlots(current, targetScript === undefined ? activeSlots : [targetScript], uploaded) };
    }
    const bundled = this.findBundled(wanted);
    if (bundled !== undefined) return this.applyBundled(current, bundled, activeSlots, targetScript);

    const generic = SYSTEM_FONT_FAMILIES.find((family) => family.toLowerCase() === wanted);
    if (generic !== undefined) return this.applySystemGeneric(current, generic, activeSlots, targetScript);

    return this.fail(`There is no font "${familyName}". Call list_catalog with "fonts" to see bundled and uploaded fonts.`);
  }

  private applyBundled(
    current: FontStack,
    bundled: CatalogFamily,
    activeSlots: ReadonlyArray<FontFaceSlot>,
    targetScript?: FontFaceSlot,
  ): FontSelectionResult {
    if (targetScript !== undefined) {
      if (targetScript === OTHER_FONT_FACE || !bundled.draws.includes(targetScript)) {
        const hint = targetScript === OTHER_FONT_FACE ? ', or upload a custom font' : '';
        return this.fail(`"${bundled.family}" only draws ${bundled.draws.join(', ')}, not "${targetScript}". Call list_catalog with "fonts" for fonts that draw "${targetScript}"${hint}.`);
      }
      return { ok: true, stack: current.with(targetScript, bundled.family) };
    }
    const matching = activeSlots.filter((slot): slot is FontScript => slot !== OTHER_FONT_FACE && bundled.draws.includes(slot));
    if (matching.length === 0) {
      const hint = activeSlots.includes(OTHER_FONT_FACE) ? ', or upload a custom font' : '';
      return this.fail(`"${bundled.family}" only draws ${bundled.draws.join(', ')}, while the active scripts here are ${activeSlots.join(', ')}. Call list_catalog with "fonts" to pick a font for those scripts${hint}.`);
    }
    return { ok: true, stack: this.writeSlots(current, matching, bundled.family) };
  }

  private applySystemGeneric(
    current: FontStack,
    generic: string,
    activeSlots: ReadonlyArray<FontFaceSlot>,
    targetScript?: FontFaceSlot,
  ): FontSelectionResult {
    if (targetScript !== undefined && targetScript !== OTHER_FONT_FACE) {
      return this.fail(`"${generic}" is only for the "other" script slot, not "${targetScript}".`);
    }
    if (!activeSlots.includes(OTHER_FONT_FACE)) {
      return this.fail(`"${generic}" is only for the "other" script slot; the active scripts here are ${activeSlots.join(', ')}.`);
    }
    return { ok: true, stack: current.with(OTHER_FONT_FACE, generic) };
  }

  private findBundled(wanted: string): CatalogFamily | undefined {
    const direct = FONT_FAMILIES.find(
      (each) => each.family.toLowerCase() === wanted || each.family.replace(/\s+Variable$/, '').toLowerCase() === wanted,
    );
    if (direct !== undefined) return direct;
    const stack = FONT_STACKS.find((each) => each.id === wanted);
    return stack === undefined ? undefined : FONT_FAMILIES.find((each) => each.family === stack.faces.latin);
  }

  private writeSlots(current: FontStack, slots: ReadonlyArray<FontFaceSlot>, family: string): FontStack {
    return slots.reduce((stack, slot) => stack.with(slot, family), current);
  }

  private fail(message: string): FontSelectionResult {
    return { ok: false, message };
  }
}
