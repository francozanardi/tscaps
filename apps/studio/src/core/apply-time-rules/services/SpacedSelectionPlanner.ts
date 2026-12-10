/** One position of a sequence a `SpacedSelectionPlanner` chooses from. */
export type SpacedSelectionSlot =
  /** Already chosen and staying so: its neighbours have to keep their distance from it. */
  | { readonly kind: 'fixed' }
  /** May be chosen, for what choosing it is worth. */
  | { readonly kind: 'candidate'; readonly weight: number }
  /** Never chosen; it counts as a gap between the chosen ones. */
  | { readonly kind: 'gap' };

/** The best choice from one position to the end, for one distance from the last chosen slot. */
interface Plan {
  readonly weight: number;
  readonly count: number;
  readonly choosesHere: boolean;
}

/**
 * Chooses which candidates of a sequence to take so at least `minGap`
 * positions that are not chosen fall between any two chosen ones, fixed
 * ones included. Among the choices that keep that distance it takes the one
 * whose weights add up highest; between equal totals, the one with more
 * chosen; between those, the one that chooses earlier.
 *
 * Two fixed slots closer than `minGap` stay as they are: the distance is
 * only enforced on the candidates it chooses.
 */
export class SpacedSelectionPlanner {
  // Weights are sums of floating-point differences; below this they tie.
  private static readonly TIE_TOLERANCE = 1e-9;

  /** For each slot of `slots`, whether it is a candidate this plan takes. */
  plan(slots: ReadonlyArray<SpacedSelectionSlot>, minGap: number): boolean[] {
    const gap = Math.max(0, Math.floor(minGap));
    const tables = this.plans(slots, gap);
    const chosen = slots.map(() => false);
    let since = gap;
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index]!;
      if (slot.kind === 'candidate' && tables[index]![since]!.choosesHere) chosen[index] = true;
      since = slot.kind === 'fixed' || chosen[index] ? 0 : Math.min(gap, since + 1);
    }
    return chosen;
  }

  /**
   * `plans[index][since]`: the best plan over the slots from `index` to the
   * end when `since` slots (capped at the gap) passed unchosen since the
   * last chosen one. Built from the end.
   */
  private plans(slots: ReadonlyArray<SpacedSelectionSlot>, gap: number): Plan[][] {
    const none: Plan = { weight: 0, count: 0, choosesHere: false };
    const plans: Plan[][] = Array.from({ length: slots.length + 1 }, () => new Array<Plan>(gap + 1).fill(none));
    for (let index = slots.length - 1; index >= 0; index--) {
      const slot = slots[index]!;
      for (let since = 0; since <= gap; since++) {
        const passed = plans[index + 1]![Math.min(gap, since + 1)]!;
        const skip: Plan = { weight: passed.weight, count: passed.count, choosesHere: false };
        if (slot.kind === 'fixed') {
          plans[index]![since] = { ...plans[index + 1]![0]!, choosesHere: false };
          continue;
        }
        if (slot.kind === 'gap' || !this.canChoose(slots, index, since, gap)) {
          plans[index]![since] = skip;
          continue;
        }
        const after = plans[index + 1]![0]!;
        const take: Plan = { weight: after.weight + slot.weight, count: after.count + 1, choosesHere: true };
        plans[index]![since] = this.isAtLeastAsGood(take, skip) ? take : skip;
      }
    }
    return plans;
  }

  /** Whether the candidate at `index` keeps its distance from the chosen slot before it and the fixed ones after. */
  private canChoose(slots: ReadonlyArray<SpacedSelectionSlot>, index: number, since: number, gap: number): boolean {
    if (since < gap) return false;
    for (let ahead = index + 1; ahead <= index + gap && ahead < slots.length; ahead++) {
      if (slots[ahead]!.kind === 'fixed') return false;
    }
    return true;
  }

  private isAtLeastAsGood(plan: Plan, other: Plan): boolean {
    const difference = plan.weight - other.weight;
    if (Math.abs(difference) > SpacedSelectionPlanner.TIE_TOLERANCE) return difference > 0;
    return plan.count >= other.count;
  }
}
