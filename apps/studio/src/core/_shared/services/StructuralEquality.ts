/**
 * Equality of plain data by what it holds, not by the order its object
 * keys happen to be in: two values are equal when they encode to the
 * same JSON once every object's keys are sorted. Array order counts.
 *
 * Stored data does not keep key order. A project that went through
 * Postgres `jsonb` comes back with its keys reordered (shorter keys
 * first), so a config read from storage and the same config built from
 * its template hold the same value in a different order, and a plain
 * `JSON.stringify` comparison calls them different.
 *
 * Follows `JSON.stringify` otherwise: `toJSON` is honoured, `undefined`
 * properties are dropped, and functions are not compared.
 *
 * Pure: no state, no mutation.
 */
export class StructuralEquality {

  equal(left: unknown, right: unknown): boolean {
    if (left === right) return true;
    return this.canonicalJson(left) === this.canonicalJson(right);
  }

  // The replacer sees each value after its `toJSON`, and is called again
  // on the children of the object it returns, so every level is sorted.
  private canonicalJson(value: unknown): string | undefined {
    return JSON.stringify(value, (_key, held: unknown) => {
      if (held === null || typeof held !== 'object' || Array.isArray(held)) return held;
      const entries = Object.entries(held as Record<string, unknown>);
      entries.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
      return Object.fromEntries(entries);
    });
  }
}
