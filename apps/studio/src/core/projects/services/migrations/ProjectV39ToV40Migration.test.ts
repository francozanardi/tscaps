import { describe, expect, it } from 'vitest';
import { ShotPartition } from '@core/shots/domain/ShotPartition';
import type { ShotsSnapshot } from '@core/shots/domain/ShotPartition';
import { ProjectV39ToV40Migration } from '@core/projects/services/migrations/ProjectV39ToV40Migration';

/** A v39 graphic was handed no files; it opens as it was, reading as one handed none. */

const migration = new ProjectV39ToV40Migration();

const V39_PROJECT: Record<string, unknown> = {
  version: 39,
  id: 'project',
  name: 'Talk',
  shots: {
    maxShotSec: 4,
    shots: [{
      id: 'shot-1',
      startSec: 0,
      layers: [{ id: 'layer-1', graphic: { document: { html: '<p>Hi</p>', css: '', js: '' }, fields: [], params: {}, aspectRatio: 4, moments: [], presetId: null, hidesCaptions: true } }],
    }],
  },
};

describe('a v39 project', () => {
  it('is carried as it was, in a payload of its own', () => {
    const migrated = migration.migrate(V39_PROJECT);

    expect(migrated).toEqual(V39_PROJECT);
    expect(migrated).not.toBe(V39_PROJECT);
  });

  it('reads its graphics as handed no files', () => {
    const shots = ShotPartition.fromSnapshot(migration.migrate(V39_PROJECT)['shots'] as ShotsSnapshot);

    expect(shots.findLayer('layer-1')).toEqual({
      id: 'layer-1',
      graphic: { document: { html: '<p>Hi</p>', css: '', js: '' }, fields: [], params: {}, aspectRatio: 4, moments: [], presetId: null, hidesCaptions: true, assets: {} },
    });
  });
});
