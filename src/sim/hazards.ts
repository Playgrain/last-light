/** Dark orbs, Burning Trail fires and Fireflies. */
import { ARENA, BOSS, ENEMIES, FIREFLY, PLAYER, SIM, SNUFFER, TRAIL } from '../config.ts';
import { hitsObstacle } from './arena.ts';
import { fireBolt } from './bolts.ts';
import { damageBoss } from './boss.ts';
import { pushEnemiesAway } from './enemies.ts';
import { loseLight } from './player.ts';
import { fireflyCount, trailDamage } from './upgrades.ts';
import type { DeathCause, World } from './world.ts';

export interface Orb {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  cause: DeathCause;
}

export interface Fire {
  x: number;
  y: number;
  life: number;
}

export const createOrb = (): Orb => ({ x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, life: 0, damage: 0, cause: 'snuffer' });
export const createFire = (): Fire => ({ x: 0, y: 0, life: 0 });

interface OrbKind {
  speed: number; // u/s
  life: number; // s
  damage: number; // light
  cause: DeathCause;
}

const SPIT: OrbKind = {
  speed: SNUFFER.orbSpeed, life: SNUFFER.orbLife, damage: ENEMIES.snuffer.damage, cause: 'snuffer',
};

export function spitOrb(w: World, x: number, y: number, angle: number): void {
  launchOrb(w, x, y, angle, SPIT);
  w.events.push({ type: 'spit', x, y });
}

export function launchOrb(w: World, x: number, y: number, angle: number, kind: OrbKind): void {
  const o = w.orbs.add();
  o.x = o.prevX = x;
  o.y = o.prevY = y;
  o.vx = Math.cos(angle) * kind.speed;
  o.vy = Math.sin(angle) * kind.speed;
  o.life = kind.life;
  o.damage = kind.damage;
  o.cause = kind.cause;
}

/** Destroys orbs around a point. Returns how many. */
export function popOrbs(w: World, x: number, y: number, range: number): number {
  let popped = 0;
  for (let i = w.orbs.count - 1; i >= 0; i--) {
    const o = w.orbs.at(i);
    if ((o.x - x) ** 2 + (o.y - y) ** 2 > range * range) continue;
    w.events.push({ type: 'orbPop', x: o.x, y: o.y });
    w.orbs.removeAt(i);
    popped++;
  }
  return popped;
}

export function stepOrbs(w: World): void {
  const p = w.player;
  const reach = SNUFFER.orbRadius + PLAYER.radius;
  for (let i = w.orbs.count - 1; i >= 0; i--) {
    const o = w.orbs.at(i);
    o.x += o.vx * SIM.step;
    o.y += o.vy * SIM.step;
    o.life -= SIM.step;
    const outside = o.x < 0 || o.y < 0 || o.x > ARENA.width || o.y > ARENA.height;
    if (o.life <= 0 || outside || hitsObstacle(o.x, o.y, SNUFFER.orbRadius, w.obstacles)) {
      if (!outside) w.events.push({ type: 'orbPop', x: o.x, y: o.y });
      w.orbs.removeAt(i);
      continue;
    }
    // Dashing or protected players pass straight through.
    if (p.invulnerable > 0 || w.godMode || (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > reach * reach) continue;
    const { damage, cause } = o;
    w.orbs.removeAt(i);
    p.invulnerable = PLAYER.hurtInvulnerable;
    w.events.push({ type: 'hurt', x: o.x, y: o.y });
    pushEnemiesAway(w, PLAYER.hurtPushRadius, PLAYER.hurtPush);
    loseLight(w, damage, cause);
    return;
  }
}

export function addFire(w: World, x: number, y: number): void {
  const f = w.fires.add();
  f.x = x;
  f.y = y;
  f.life = TRAIL.life;
}

export function stepFires(w: World): void {
  for (let i = w.fires.count - 1; i >= 0; i--) {
    const f = w.fires.at(i);
    f.life -= SIM.step;
    if (f.life <= 0) w.fires.removeAt(i);
  }
  if (w.fires.count === 0) return;
  const damage = trailDamage(w) * SIM.step;
  if (w.boss && touchesFire(w, w.boss.x, w.boss.y, BOSS.radius)) damageBoss(w, damage, 0, true);
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    if (e.hp <= 0 || !touchesFire(w, e.x, e.y, ENEMIES[e.kind].radius)) continue;
    // Not damageEnemy(): a hit flash and sound on every step would be noise.
    e.hp -= damage;
    if (e.hp <= 0) w.events.push({ type: 'kill', x: e.x, y: e.y, angle: 0, kind: e.kind });
  }
}

/** Overlapping fires burn only once. */
function touchesFire(w: World, x: number, y: number, radius: number): boolean {
  const reach = TRAIL.radius + radius;
  for (let i = 0; i < w.fires.count; i++) {
    const f = w.fires.at(i);
    if ((f.x - x) ** 2 + (f.y - y) ** 2 < reach * reach) return true;
  }
  return false;
}

export function fireflyPosition(w: World, index: number, time = w.time): { x: number; y: number } {
  const a = time * FIREFLY.orbitSpeed + (index / Math.max(1, fireflyCount(w))) * Math.PI * 2;
  return { x: w.player.x + Math.cos(a) * FIREFLY.orbit, y: w.player.y + Math.sin(a) * FIREFLY.orbit };
}

/** Fireflies take turns, so several of them fire evenly spread over time. */
export function stepFireflies(w: World): void {
  const count = fireflyCount(w);
  if (count === 0 || w.player.lastLight > 0) return;
  w.fireflyTimer -= SIM.step;
  if (w.fireflyTimer > 0) return;
  const from = fireflyPosition(w, Math.floor(w.time) % count);
  let best = Infinity;
  let angle = 0;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const lit = Math.hypot(e.x - w.player.x, e.y - w.player.y) < w.player.radius;
    const d = Math.hypot(e.x - from.x, e.y - from.y);
    if (e.hp <= 0 || !lit || d >= best) continue;
    best = d;
    angle = Math.atan2(e.y - from.y, e.x - from.x);
  }
  const b = w.boss;
  if (b && b.state !== 'rise') {
    const d = Math.hypot(b.x - from.x, b.y - from.y) - BOSS.radius;
    const lit = Math.hypot(b.x - w.player.x, b.y - w.player.y) - BOSS.radius < w.player.radius;
    if (lit && d < best) {
      best = d;
      angle = Math.atan2(b.y - from.y, b.x - from.x);
    }
  }
  if (best === Infinity) {
    w.fireflyTimer = 0;
    return;
  }
  w.fireflyTimer = FIREFLY.interval / count;
  fireBolt(w, from.x, from.y, angle);
  w.events.push({ type: 'spark', x: from.x, y: from.y });
}
