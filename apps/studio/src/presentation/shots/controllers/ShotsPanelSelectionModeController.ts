/** Whether the shots panel is picking, and the ids of what is picked. */
export interface ShotsPanelSelectionModeSnapshot {
  readonly isActive: boolean;
  readonly selectedIds: ReadonlySet<string>;
}

const IDLE: ShotsPanelSelectionModeSnapshot = { isActive: false, selectedIds: new Set() };

/**
 * One of the shots panel's selections, of layers or of shots: a
 * temporary mode in which pressing an item picks it instead of opening
 * it, so several can be edited at once. Observable through `subscribe`,
 * read through `snapshot()`.
 *
 * Every gesture is given the ids of the items that can be picked right
 * now, in the order the panel shows them: a range runs along that
 * order, and nothing outside it can end up picked.
 *
 * The selection is not application state: it is never stored and has
 * no meaning outside the mode, which is why it lives here and not in
 * core. Edits made to the picked items leave it as it is, so several
 * changes can be made to one set; `retain` drops whatever stopped
 * existing.
 */
export class ShotsPanelSelectionModeController {
  private readonly subscribers = new Set<() => void>();
  private current: ShotsPanelSelectionModeSnapshot = IDLE;
  // The item a Shift-press extends from: the last one pressed.
  private anchorId: string | null = null;

  subscribe(callback: () => void): () => void {
    this.subscribers.add(callback);
    return () => { this.subscribers.delete(callback); };
  }

  snapshot(): ShotsPanelSelectionModeSnapshot {
    return this.current;
  }

  /** Starts picking, with nothing picked. Starting again while active starts over. */
  enter(): void {
    this.anchorId = null;
    this.replace({ isActive: true, selectedIds: new Set() });
  }

  /** Stops picking and forgets what was picked. */
  exit(): void {
    if (!this.current.isActive) return;
    this.anchorId = null;
    this.replace(IDLE);
  }

  /**
   * A press on `id`. A plain press picks it, or lets it go if it was
   * picked. With `extendRange`, every item from the last one pressed to
   * this one, along `order`, is picked as well, keeping what was already
   * picked; with no earlier press it is a plain press. Nothing happens
   * for an id `order` does not list.
   */
  press(id: string, extendRange: boolean, order: ReadonlyArray<string>): void {
    if (!this.current.isActive || !order.includes(id)) return;
    const range = extendRange ? this.rangeTo(id, order) : null;
    const next = range === null ? this.toggled(id) : new Set([...this.current.selectedIds, ...range]);
    this.anchorId = id;
    this.replace({ ...this.current, selectedIds: next });
  }

  /**
   * Picks `ids`, and only those, dropping what was picked before; an
   * empty list clears the selection. An id `order` does not list is
   * left out. A later Shift-press extends from the last of them along
   * `order`. Nobody is told when what is picked does not change.
   */
  selectOnly(ids: ReadonlyArray<string>, order: ReadonlyArray<string>): void {
    if (!this.current.isActive) return;
    const wanted = new Set(ids);
    const picked = order.filter((id) => wanted.has(id));
    this.anchorId = picked.at(-1) ?? null;
    if (this.isSelectionExactly(picked)) return;
    this.replace({ ...this.current, selectedIds: new Set(picked) });
  }

  /**
   * Drops from the selection every id `order` no longer lists — an
   * item removed, or no longer pickable — so what is picked is always
   * what is there. Nothing changes, and nobody is told, where all are
   * listed.
   */
  retain(order: ReadonlyArray<string>): void {
    const live = new Set(order);
    const kept = [...this.current.selectedIds].filter((id) => live.has(id));
    if (this.anchorId !== null && !live.has(this.anchorId)) this.anchorId = null;
    if (kept.length === this.current.selectedIds.size) return;
    this.replace({ ...this.current, selectedIds: new Set(kept) });
  }

  /** The picked ids among `order`, in its order: the order the panel shows them, whatever order they were picked in. */
  selectedIn(order: ReadonlyArray<string>): string[] {
    return order.filter((id) => this.current.selectedIds.has(id));
  }

  /** The items from the last one pressed to `id`, along `order`; null with no earlier press still listed. */
  private rangeTo(id: string, order: ReadonlyArray<string>): string[] | null {
    const anchorIndex = this.anchorId === null ? -1 : order.indexOf(this.anchorId);
    if (anchorIndex < 0) return null;
    const targetIndex = order.indexOf(id);
    return order.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1);
  }

  private isSelectionExactly(ids: ReadonlyArray<string>): boolean {
    const selected = this.current.selectedIds;
    return ids.length === selected.size && ids.every((id) => selected.has(id));
  }

  private toggled(id: string): Set<string> {
    const next = new Set(this.current.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  private replace(next: ShotsPanelSelectionModeSnapshot): void {
    this.current = next;
    for (const callback of this.subscribers) callback();
  }
}
