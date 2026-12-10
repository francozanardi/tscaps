import { describe, expect, it } from 'vitest';
import { ProjectV40ToV41Migration } from '@core/projects/services/migrations/ProjectV40ToV41Migration';

describe('ProjectV40ToV41Migration', () => {
  const migration = new ProjectV40ToV41Migration();

  it('extracts isolated-word options from sheet and mode lineSplitterConfig into derivedTaggerConfigs', () => {
    const v40 = {
      version: 40,
      sheets: [
        {
          id: 'main',
          lineSplitterConfig: {
            type: 'isolated-word',
            minLetters: 5,
            minSecondsOnScreen: 1,
            allowFirstWord: true,
            tagPriority: ['emphasis'],
            minPlainSegmentsBetween: 2,
          },
          modeLayouts: [
            {
              tag: 'spotlight',
              segmentSplitterConfigs: [],
              lineSplitterConfig: {
                type: 'isolated-word',
                minLetters: 3,
                minSecondsOnScreen: 0.9,
                onlyAtEnds: true,
              },
            },
          ],
        },
        {
          id: 'plain',
          lineSplitterConfig: { type: 'balanced', maxLines: 2, minLines: 1, maxCharsPerLine: 20, minCharsPerLine: 4 },
        },
      ],
    };

    const migrated = migration.migrate(v40) as {
      sheets: Array<{
        lineSplitterConfig: Record<string, unknown>;
        derivedTaggerConfigs?: Array<Record<string, unknown>>;
        modeLayouts?: Array<{
          lineSplitterConfig: Record<string, unknown>;
          derivedTaggerConfigs: Array<Record<string, unknown>>;
        }>;
      }>;
    };

    expect(migrated.sheets[0]!.lineSplitterConfig).toEqual({ type: 'isolated-word' });
    expect(migrated.sheets[0]!.derivedTaggerConfigs).toEqual([{
      type: 'isolated-word',
      minLetters: 5,
      minSecondsOnScreen: 1,
      allowFirstWord: true,
      tagPriority: ['emphasis'],
      except: 'rest',
    }]);
    expect(migrated.sheets[0]!.modeLayouts![0]!.lineSplitterConfig).toEqual({ type: 'isolated-word' });
    expect(migrated.sheets[0]!.modeLayouts![0]!.derivedTaggerConfigs).toEqual([{
      type: 'isolated-word',
      minLetters: 3,
      minSecondsOnScreen: 0.9,
      onlyAtEnds: true,
    }]);
    expect(migrated.sheets[1]!.lineSplitterConfig).toEqual(v40.sheets[1]!.lineSplitterConfig);
    expect(migrated.sheets[1]!.derivedTaggerConfigs).toBeUndefined();
  });

  it('stamps isolated-word onto the sole word of any stored isolated-line in top-level and captionTrack documents', () => {
    const makeDoc = () => ({
      sections: [{
        id: 'sec-1',
        kind: 'main',
        structureTags: [],
        segments: [{
          id: 'seg-1',
          structureTags: [],
          lines: [
            {
              id: 'l-1',
              structureTags: ['isolated-line'],
              words: [{ id: 'w-1', text: 'captions', start: 0, end: 1, structureTags: ['first-word-in-line'], semanticTags: [] }],
            },
            {
              id: 'l-2',
              structureTags: [],
              words: [{ id: 'w-2', text: 'matter', start: 1, end: 2, structureTags: [], semanticTags: [] }],
            },
          ],
        }],
      }],
    });

    const v40 = {
      version: 40,
      document: makeDoc(),
      sheets: [],
      captionTracks: [{
        id: 'track-1',
        document: makeDoc(),
        sheets: [{
          id: 'main',
          lineSplitterConfig: { type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.8 },
        }],
      }],
    };

    const migrated = migration.migrate(v40) as {
      document: { sections: Array<{ segments: Array<{ lines: Array<{ words: Array<{ structureTags: string[] }> }> }> }> };
      captionTracks: Array<{
        document: { sections: Array<{ segments: Array<{ lines: Array<{ words: Array<{ structureTags: string[] }> }> }> }> };
        sheets: Array<{ lineSplitterConfig: unknown; derivedTaggerConfigs: unknown }>;
      }>;
    };

    expect(migrated.document.sections[0]!.segments[0]!.lines[0]!.words[0]!.structureTags).toContain('isolated-word');
    expect(migrated.document.sections[0]!.segments[0]!.lines[1]!.words[0]!.structureTags).not.toContain('isolated-word');
    expect(migrated.captionTracks[0]!.document.sections[0]!.segments[0]!.lines[0]!.words[0]!.structureTags).toContain('isolated-word');
    expect(migrated.captionTracks[0]!.sheets[0]!.lineSplitterConfig).toEqual({ type: 'isolated-word' });
    expect(migrated.captionTracks[0]!.sheets[0]!.derivedTaggerConfigs).toEqual([{
      type: 'isolated-word',
      minLetters: 4,
      minSecondsOnScreen: 0.8,
    }]);
  });
  it('keeps plain the captions a spacing sheet showed plain, and only in its sections', () => {
    const word = (id: string, text: string) => ({ id, text, start: 0, end: 1, structureTags: [], semanticTags: ['emphasis'] });
    const section = (kind: string) => ({
      id: `sec-${kind}`,
      kind,
      structureTags: [],
      segments: [
        {
          id: `${kind}-lifted`,
          structureTags: [],
          lines: [
            { id: `${kind}-l1`, structureTags: [], words: [word(`${kind}-w1`, 'your')] },
            { id: `${kind}-l2`, structureTags: ['isolated-line'], words: [word(`${kind}-w2`, 'captions')] },
          ],
        },
        {
          id: `${kind}-plain`,
          structureTags: [],
          lines: [{ id: `${kind}-l3`, structureTags: [], words: [word(`${kind}-w3`, 'are'), word(`${kind}-w4`, 'everything')] }],
        },
      ],
    });
    const v40 = {
      version: 40,
      document: { sections: [section('main'), section('hook')] },
      sheets: [
        { id: 'main', lineSplitterConfig: { type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.6, minPlainSegmentsBetween: 2 } },
        { id: 'hook', lineSplitterConfig: { type: 'isolated-word', minLetters: 4, minSecondsOnScreen: 0.6 } },
      ],
    };

    const migrated = migration.migrate(v40) as {
      document: { sections: Array<{ segments: Array<{ lines: Array<{ words: Array<{ semanticTags: string[] }> }> }> }> };
    };
    const tagsOf = (sectionIndex: number, segmentIndex: number) => migrated.document.sections[sectionIndex]!.segments[segmentIndex]!
      .lines.flatMap((line) => line.words.map((entry) => entry.semanticTags));

    expect(tagsOf(0, 0)).toEqual([['emphasis'], ['emphasis']]);
    expect(tagsOf(0, 1)).toEqual([['emphasis', 'rest'], ['emphasis', 'rest']]);
    expect(tagsOf(1, 1)).toEqual([['emphasis'], ['emphasis']]);
  });
});
