/**
 * Reuses objects instead of allocating. Live items are items[0 .. count-1].
 * Removing swaps the last live item into the gap, so loop backwards when removing.
 */
export class Pool<T> {
  readonly items: T[] = [];
  count = 0;
  private readonly create: () => T;

  constructor(create: () => T) {
    this.create = create;
  }

  /** Returns a recycled object. The caller must set every field. */
  add(): T {
    let item = this.items[this.count];
    if (item === undefined) {
      item = this.create();
      this.items.push(item);
    }
    this.count++;
    return item;
  }

  at(i: number): T {
    return this.items[i]!;
  }

  removeAt(i: number): void {
    this.count--;
    const removed = this.items[i]!;
    this.items[i] = this.items[this.count]!;
    this.items[this.count] = removed;
  }
}
