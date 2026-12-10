import { describe, expect, it } from 'vitest';
import { TemplateRecordV4ToV5Migration } from '@core/templates/services/TemplateRecordV4ToV5Migration';

describe('TemplateRecordV4ToV5Migration', () => {
  const migration = new TemplateRecordV4ToV5Migration();

  it('moves isolated-word options out of body and mode lineSplitter into derivedTaggerConfigs', () => {
    const v4 = {
      version: 4,
      lineSplitter: {
        type: 'isolated-word',
        minLetters: 4,
        minSecondsOnScreen: 1,
        pickBy: 'spoken-duration',
        minPlainSegmentsBetween: 1,
      },
      modes: {
        base: { label: 'Body', legend: null },
        extra: [
          {
            tag: 'spotlight',
            label: 'Spotlight',
            legend: null,
            matchers: [],
            segmentSplitterConfigs: [],
            lineSplitter: {
              type: 'isolated-word',
              minLetters: 3,
              minSecondsOnScreen: 0.9,
              onlyAtEnds: true,
            },
          },
        ],
      },
    };

    const migrated = migration.migrate(v4) as {
      lineSplitter: unknown;
      derivedTaggerConfigs: unknown;
      applyTimeRules: unknown;
      modes: {
        extra: Array<{ lineSplitter: unknown; derivedTaggerConfigs: unknown }>;
      };
    };

    expect(migrated.lineSplitter).toEqual({ type: 'isolated-word' });
    expect(migrated.derivedTaggerConfigs).toEqual([{
      type: 'isolated-word',
      minLetters: 4,
      minSecondsOnScreen: 1,
      pickBy: 'spoken-duration',
      except: 'rest',
    }]);
    expect(migrated.applyTimeRules).toEqual([{ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 1 }]);
    expect(migrated.modes.extra[0]!.lineSplitter).toEqual({ type: 'isolated-word' });
    expect(migrated.modes.extra[0]!.derivedTaggerConfigs).toEqual([{
      type: 'isolated-word',
      minLetters: 3,
      minSecondsOnScreen: 0.9,
      onlyAtEnds: true,
    }]);
  });

  it('leaves non-isolated templates unchanged', () => {
    const v4 = {
      version: 4,
      lineSplitter: { type: 'balanced', maxLines: 2, minLines: 1, maxCharsPerLine: 20, minCharsPerLine: 4 },
    };

    const migrated = migration.migrate(v4);
    expect(migrated.lineSplitter).toEqual(v4.lineSplitter);
    expect(migrated.derivedTaggerConfigs).toBeUndefined();
    expect(migrated.applyTimeRules).toBeUndefined();
  });
});
