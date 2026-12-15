import { ARENA } from '../config.ts';

const CELL = 64;
const COLS = Math.ceil(ARENA.width / CELL);
const ROWS = Math.ceil(ARENA.height / CELL);

const clampCell = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v / CELL)));

/** Spatial grid over the arena. Stores indexes as a linked list per cell. */
export class Grid {
  private readonly head = new Int32Array(COLS * ROWS);
  private next = new Int32Array(256);
  /** Filled by query(). Only the first returned-count entries are valid. */
  readonly found: number[] = [];

  clear(): void {
    this.head.fill(-1);
  }

  insert(index: number, x: number, y: number): void {
    if (index >= this.next.length) {
      const bigger = new Int32Array(Math.max(index + 1, this.next.length * 2));
      bigger.set(this.next);
      this.next = bigger;
    }
    const cell = clampCell(y, ROWS) * COLS + clampCell(x, COLS);
    this.next[index] = this.head[cell]!;
    this.head[cell] = index;
  }

  /** Collects indexes whose cell touches the square around (x, y). Check exact distance yourself. */
  query(x: number, y: number, range: number): number {
    let n = 0;
    const x1 = clampCell(x + range, COLS);
    const y1 = clampCell(y + range, ROWS);
    for (let cy = clampCell(y - range, ROWS); cy <= y1; cy++) {
      for (let cx = clampCell(x - range, COLS); cx <= x1; cx++) {
        for (let i = this.head[cy * COLS + cx]!; i !== -1; i = this.next[i]!) this.found[n++] = i;
      }
    }
    return n;
  }
}
