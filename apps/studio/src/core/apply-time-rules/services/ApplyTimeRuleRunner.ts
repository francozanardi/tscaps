import type { Document, Section } from '@tscaps/engine';
import type { Sheet } from '@core/sheets/domain/Sheet';
import type { FrozenSegmentSet } from '@core/captions/domain/FrozenSegmentSet';
import type { ApplyTimeRuleRegistry } from '@core/apply-time-rules/services/ApplyTimeRuleRegistry';
import type { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

/**
 * Runs each sheet's apply-time rules (`Template.applyTimeRules`) over the
 * sections it owns and writes what they decide into the words.
 */
export class ApplyTimeRuleRunner {
  // Every rule so far settles by its second pass; the third only confirms it.
  private static readonly MAX_PASSES = 3;

  constructor(
    private readonly rules: ApplyTimeRuleRegistry,
    private readonly tags: ApplyTimeTagWriter,
  ) {}

  /** Whether any of `sheets` (only those in `sheetIds`, when given) has a template with apply-time rules. */
  hasRules(sheets: ReadonlyArray<Sheet>, sheetIds?: ReadonlySet<string>): boolean {
    return sheets.some((sheet) => this.isTarget(sheet, sheetIds) && sheet.template.applyTimeRules.length > 0);
  }

  /**
   * `laidOut` with the apply-time tags its sheets' rules decide, in every
   * section of `sheetIds` (every section when absent), laid out again with
   * them by `layOut`. `laidOut` must be laid out by those sheets with no
   * apply-time tag left from an earlier run. A rule may take a second look
   * at what it tagged once the captions are laid out with those tags, so
   * deciding and laying out repeat, a few passes at most, until a pass
   * decides what the one before did. Captions in `frozen` are never tagged.
   * Returns `laidOut` itself when no rule tags anything; stops where
   * `layOut` answers `null`, returning the last document decided.
   */
  settleInPasses(
    laidOut: Document,
    sheets: ReadonlyArray<Sheet>,
    frozen: FrozenSegmentSet,
    layOut: (document: Document) => Document | null,
    sheetIds?: ReadonlySet<string>,
  ): Document {
    let current = laidOut;
    for (let pass = 1; pass <= ApplyTimeRuleRunner.MAX_PASSES; pass++) {
      const settled = this.settle(current, sheets, frozen, pass, sheetIds);
      if (settled === current) return current;
      const next = layOut(settled);
      if (next === null) return settled;
      current = next;
    }
    return current;
  }

  /** `document` with the tags the rules decide on pass `pass`; `document` itself when its captions already carry them. */
  private settle(
    document: Document,
    sheets: ReadonlyArray<Sheet>,
    frozen: FrozenSegmentSet,
    pass: number,
    sheetIds: ReadonlySet<string> | undefined,
  ): Document {
    const tagOf = new Map<string, string | null>();
    for (const section of document.sections) {
      const sheet = sheets.find((candidate) => candidate.id === section.kind);
      if (!sheet || !this.isTarget(sheet, sheetIds) || sheet.template.applyTimeRules.length === 0) continue;
      this.decideSection(section, sheet, frozen, pass, tagOf);
    }
    return tagOf.size === 0 ? document : this.tags.assign(document, tagOf);
  }

  private decideSection(
    section: Section,
    sheet: Sheet,
    frozen: FrozenSegmentSet,
    pass: number,
    tagOf: Map<string, string | null>,
  ): void {
    const fixed = new Set(section.segments.filter((segment) => frozen.has(segment.id)).map((segment) => segment.id));
    const tagged = new Map<string, string>();
    for (const config of sheet.template.applyTimeRules) {
      for (const [id, tag] of this.rules.build(config).decide(section.segments, { fixed, tagged, pass })) tagged.set(id, tag);
    }
    for (const segment of section.segments) {
      if (!fixed.has(segment.id)) tagOf.set(segment.id, tagged.get(segment.id) ?? null);
    }
  }

  private isTarget(sheet: Sheet, sheetIds: ReadonlySet<string> | undefined): boolean {
    return sheetIds === undefined || sheetIds.has(sheet.id);
  }
}
