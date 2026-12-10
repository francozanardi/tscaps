import { describe, expect, it } from 'vitest';
import { SpacedSelectionPlanner, type SpacedSelectionSlot } from '@core/apply-time-rules/services/SpacedSelectionPlanner';

const planner = new SpacedSelectionPlanner();
const candidate = (weight: number): SpacedSelectionSlot => ({ kind: 'candidate', weight });
const FIXED: SpacedSelectionSlot = { kind: 'fixed' };
const GAP: SpacedSelectionSlot = { kind: 'gap' };

function chosenIndices(slots: SpacedSelectionSlot[], gap: number): number[] {
  return planner.plan(slots, gap).flatMap((chosen, index) => (chosen ? [index] : []));
}

describe('SpacedSelectionPlanner', () => {
  it('keeps the distance between chosen candidates', () => {
    expect(chosenIndices([candidate(1), candidate(1), candidate(1), candidate(1), candidate(1)], 1)).toEqual([0, 2, 4]);
    expect(chosenIndices([candidate(1), candidate(1), candidate(1), candidate(1), candidate(1)], 2)).toEqual([0, 3]);
  });

  it('takes the set whose weights add up highest, not the earliest', () => {
    expect(chosenIndices([candidate(0.2), candidate(1.5), candidate(0.2)], 1)).toEqual([1]);
  });

  it('prefers more chosen between equal totals, then the earlier ones', () => {
    expect(chosenIndices([candidate(1), candidate(2), candidate(1)], 1)).toEqual([0, 2]);
    expect(chosenIndices([candidate(1), candidate(1)], 1)).toEqual([0]);
  });

  it('counts gaps as plain positions between chosen ones', () => {
    expect(chosenIndices([candidate(1), GAP, candidate(1), GAP, GAP, candidate(1)], 2)).toEqual([0, 5]);
  });

  it('keeps candidates away from fixed slots on both sides, and leaves fixed slots as they are', () => {
    expect(chosenIndices([candidate(5), FIXED, candidate(5), candidate(1), candidate(1)], 1)).toEqual([3]);
    expect(chosenIndices([FIXED, FIXED, candidate(1)], 1)).toEqual([]);
    expect(chosenIndices([candidate(1), candidate(1), FIXED], 1)).toEqual([0]);
  });

  it('takes every candidate with no distance to keep', () => {
    expect(chosenIndices([candidate(1), candidate(1), GAP, candidate(1)], 0)).toEqual([0, 1, 3]);
  });
});
