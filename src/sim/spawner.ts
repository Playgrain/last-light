import { ARENA, ENEMIES, SIM, SPAWN, VIEW } from '../config.ts';
import type { EnemyKind } from '../config.ts';
import { hitsObstacle } from './arena.ts';
import { spawnEnemy } from './enemies.ts';
import type { World } from './world.ts';

export function spawnInterval(time: number): number {
  const t = Math.min(1, time / SPAWN.rampEnd);
  return SPAWN.intervalStart + (SPAWN.intervalEnd - SPAWN.intervalStart) * t;
}

/** A point just outside the visible screen, inside the arena and away from the player. */
export function findSpawnPoint(w: World, radius: number): { x: number; y: number } | null {
  const cam = w.camera;
  const halfW = cam.width / 2 + SPAWN.margin;
  const halfH = VIEW.height / 2 + SPAWN.margin;
  const left = Math.max(radius, cam.x - halfW);
  const right = Math.min(ARENA.width - radius, cam.x + halfW);
  const top = Math.max(radius, cam.y - halfH);
  const bottom = Math.min(ARENA.height - radius, cam.y + halfH);

  for (let attempt = 0; attempt < 24; attempt++) {
    const side = w.rng.int(0, 3);
    let x = w.rng.range(left, right);
    let y = w.rng.range(top, bottom);
    if (side === 0) x = cam.x - halfW;
    else if (side === 1) x = cam.x + halfW;
    else if (side === 2) y = cam.y - halfH;
    else y = cam.y + halfH;
    if (x < radius || y < radius || x > ARENA.width - radius || y > ARENA.height - radius) continue;
    if (Math.hypot(x - w.player.x, y - w.player.y) < SPAWN.minPlayerDistance) continue;
    if (hitsObstacle(x, y, radius, w.obstacles)) continue;
    return { x, y };
  }
  return null;
}

/** Returns false when the enemy cap is reached or no fair place exists right now. */
export function trySpawn(w: World, kind: EnemyKind): boolean {
  if (w.enemies.count >= SPAWN.maxAlive) return false;
  const at = findSpawnPoint(w, ENEMIES[kind].radius);
  if (!at) return false;
  spawnEnemy(w, kind, at.x, at.y);
  return true;
}

export function stepSpawner(w: World): void {
  w.spawnTimer -= SIM.step;
  if (w.spawnTimer > 0) return;
  w.spawnTimer += spawnInterval(w.time);
  trySpawn(w, 'shade');
}
