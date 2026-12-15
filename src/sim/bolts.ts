import { ARENA, BOSS, ENEMIES, SHOT, SIM, SNUFFER } from '../config.ts';
import { hitsObstacle } from './arena.ts';
import { damageBoss } from './boss.ts';
import { MAX_ENEMY_RADIUS, damageEnemy } from './enemies.ts';
import { popOrbs } from './hazards.ts';
import { boltDamage, pierceCount } from './upgrades.ts';
import type { World } from './world.ts';

export interface Bolt {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  angle: number;
  life: number;
  damage: number;
  /** Enemies it can still pass through. */
  pierce: number;
  /** Ids of enemies already hit. */
  hits: number[];
}

export const createBolt = (): Bolt => ({
  x: 0, y: 0, prevX: 0, prevY: 0, angle: 0, life: 0, damage: 0, pierce: 0, hits: [],
});

/** Starts a bolt just in front of the given point. */
export function fireBolt(w: World, x: number, y: number, angle: number): void {
  const b = w.bolts.add();
  b.x = b.prevX = x + Math.cos(angle) * SHOT.muzzle;
  b.y = b.prevY = y + Math.sin(angle) * SHOT.muzzle;
  b.angle = angle;
  b.life = SHOT.life;
  b.damage = boltDamage(w);
  b.pierce = pierceCount(w);
  b.hits.length = 0;
}

/** Returns true if the bolt is used up. */
function hitEnemies(w: World, b: Bolt): boolean {
  const n = w.grid.query(b.x, b.y, MAX_ENEMY_RADIUS + SHOT.radius);
  for (let j = 0; j < n; j++) {
    const e = w.enemies.at(w.grid.found[j]!);
    const reach = ENEMIES[e.kind].radius + SHOT.radius;
    if (e.hp <= 0 || (e.x - b.x) ** 2 + (e.y - b.y) ** 2 > reach * reach || b.hits.includes(e.id)) continue;
    damageEnemy(w, e, b.damage, b.angle, SHOT.knockback);
    b.hits.push(e.id);
    if (b.pierce-- <= 0) return true;
  }
  return false;
}

function hitBoss(w: World, b: Bolt): boolean {
  if (!w.boss || Math.hypot(w.boss.x - b.x, w.boss.y - b.y) > BOSS.radius + SHOT.radius) return false;
  damageBoss(w, b.damage, b.angle);
  return true;
}

export function stepBolts(w: World): void {
  for (let i = w.bolts.count - 1; i >= 0; i--) {
    const b = w.bolts.at(i);
    b.x += Math.cos(b.angle) * SHOT.speed * SIM.step;
    b.y += Math.sin(b.angle) * SHOT.speed * SIM.step;
    b.life -= SIM.step;

    const outside = b.x < 0 || b.y < 0 || b.x > ARENA.width || b.y > ARENA.height;
    if (b.life <= 0 || outside) {
      w.bolts.removeAt(i);
      continue;
    }
    if (hitsObstacle(b.x, b.y, SHOT.radius, w.obstacles)) {
      w.events.push({ type: 'blocked', x: b.x, y: b.y, angle: b.angle });
      w.bolts.removeAt(i);
      continue;
    }
    const orbReach = SHOT.radius + SNUFFER.orbRadius + SNUFFER.orbLeniency;
    if (popOrbs(w, b.x, b.y, orbReach) > 0 || hitEnemies(w, b) || hitBoss(w, b)) w.bolts.removeAt(i);
  }
}
