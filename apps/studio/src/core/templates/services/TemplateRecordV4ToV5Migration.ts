import type { TemplateRecordMigration } from '@core/templates/domain/favorites/TemplateRecordMigration';

/**
 * v4 → v5: selection options for `isolated-word` move out of `lineSplitter`
 * into `derivedTaggerConfigs` on both the template body and any mode in
 * `modes.extra`, leaving `lineSplitter` as `{ type: 'isolated-word' }`.
 * The body splitter's `minPlainSegmentsBetween` becomes the template's
 * `cooldown` apply-time rule over the captions with an isolated word,
 * whose isolated-word tagger then rules out the words it keeps plain.
 */
export class TemplateRecordV4ToV5Migration implements TemplateRecordMigration {
  readonly fromVersion = 4;

  migrate(record: Record<string, unknown>): Record<string, unknown> {
    const { lineSplitter, derivedTaggerConfigs } = this.splitLayout(
      record.lineSplitter,
      record.derivedTaggerConfigs,
    );
    const applyTimeRules = this.applyTimeRulesOf(record.lineSplitter, record.applyTimeRules);
    const taggers = applyTimeRules.length > 0 ? derivedTaggerConfigs.map((entry) => this.exceptingRest(entry)) : derivedTaggerConfigs;
    const next: Record<string, unknown> = {
      ...record,
      lineSplitter,
      ...(taggers.length > 0 ? { derivedTaggerConfigs: taggers } : {}),
      ...(applyTimeRules.length > 0 ? { applyTimeRules } : {}),
    };
    if (this.isRecord(record.modes) && Array.isArray(record.modes.extra)) {
      next.modes = {
        ...record.modes,
        extra: record.modes.extra.map((mode) => this.migrateMode(mode)),
      };
    }
    return next;
  }

  private applyTimeRulesOf(lineSplitter: unknown, existingRules: unknown): unknown[] {
    const rules = Array.isArray(existingRules) ? [...existingRules] : [];
    if (!this.isRecord(lineSplitter) || lineSplitter.type !== 'isolated-word') return rules;
    const between = lineSplitter.minPlainSegmentsBetween;
    if (typeof between !== 'number' || between <= 0) return rules;
    if (rules.some((rule) => this.isRecord(rule) && rule.type === 'cooldown')) return rules;
    return [...rules, { type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: between }];
  }

  /** An `isolated-word` tagger config that never lifts a word the rules keep plain. */
  private exceptingRest(entry: unknown): unknown {
    if (!this.isRecord(entry) || entry.type !== 'isolated-word' || entry.except !== undefined) return entry;
    return { ...entry, except: 'rest' };
  }

  private migrateMode(mode: unknown): unknown {
    if (!this.isRecord(mode)) return mode;
    const { lineSplitter, derivedTaggerConfigs } = this.splitLayout(
      mode.lineSplitter,
      mode.derivedTaggerConfigs,
    );
    return {
      ...mode,
      lineSplitter,
      derivedTaggerConfigs,
    };
  }

  private splitLayout(
    lineSplitter: unknown,
    existingTaggers: unknown,
  ): { lineSplitter: unknown; derivedTaggerConfigs: unknown[] } {
    const taggers = Array.isArray(existingTaggers) ? [...existingTaggers] : [];
    if (!this.isRecord(lineSplitter) || lineSplitter.type !== 'isolated-word') {
      return { lineSplitter, derivedTaggerConfigs: taggers };
    }
    const { type: _type, minPlainSegmentsBetween: _dropped, ...options } = lineSplitter;
    const hasIsolatedTagger = taggers.some((entry) => this.isRecord(entry) && entry.type === 'isolated-word');
    if (!hasIsolatedTagger) {
      taggers.push({
        type: 'isolated-word',
        minLetters: 4,
        minSecondsOnScreen: 0.8,
        ...options,
      });
    }
    return {
      lineSplitter: { type: 'isolated-word' },
      derivedTaggerConfigs: taggers,
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
