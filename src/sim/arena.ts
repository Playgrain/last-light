import { ARENA } from '../config.ts';
import type { Rng } from './rng.ts';

export interface Obstacle {
  x: number;
  y: number;
  r: number;
  kind: 'rock' | 'stump';
}

export interface Body {
  x: number;
  y: number;
}

export function createObstacles(rng: Rng): Obstacle[] {
  const list: Obstacle[] = [];
  const wanted = rng.int(ARENA.obstaclesMin, ARENA.obstaclesMax);
  while (list.length < wanted) {
    const r = rng.range(ARENA.obstacleRadiusMin, ARENA.obstacleRadiusMax);
    const edge = r + ARENA.obstacleGap;
    const x = rng.range(edge, ARENA.width - edge);
    const y = rng.range(edge, ARENA.height - edge);
    if (Math.hypot(x - ARENA.width / 2, y - ARENA.height / 2) < ARENA.startClear + r) continue;
    if (list.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + r + ARENA.obstacleGap)) continue;
    list.push({ x, y, r, kind: rng.next() < 0.6 ? 'rock' : 'stump' });
  }
  return list;
}

/** Moves a circle out of any obstacle. */
export function pushOutOfObstacles(b: Body, radius: number, obstacles: readonly Obstacle[]): void {
  for (const o of obstacles) {
    const dx = b.x - o.x;
    const dy = b.y - o.y;
    const min = o.r + radius;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    const nx = d > 0.001 ? dx / d : 1;
    const ny = d > 0.001 ? dy / d : 0;
    b.x = o.x + nx * min;
    b.y = o.y + ny * min;
  }
}

export function keepInArena(b: Body, radius: number): void {
  b.x = Math.max(radius, Math.min(ARENA.width - radius, b.x));
  b.y = Math.max(radius, Math.min(ARENA.height - radius, b.y));
}

export function hitsObstacle(x: number, y: number, radius: number, obstacles: readonly Obstacle[]): boolean {
  return obstacles.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 < (o.r + radius) ** 2);
}
