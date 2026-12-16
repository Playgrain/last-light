import { ARENA, BLOOM, BOSS, EMBER, ENEMIES, LAST_LIGHT, PLAYER, SIM } from '../config.ts';
import { hitsObstacle, keepInArena, pushOutOfObstacles } from './arena.ts';
import { gainLight } from './player.ts';
import { gainEmbers, magnetRadius } from './upgrades.ts';
import type { World } from './world.ts';

export interface Ember {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  /** Seconds since the player's pull caught it, or -1 while it lies still. */
  flying: number;
}

/** A glowing plant that restores more light than an ember. Never moves or fades. */
export interface Bloom {
  x: number;
  y: number;
  age: number;
}

const RADIUS = 6;

export const createEmber = (): Ember => ({ x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, life: 0, flying: -1 });
export const createBloom = (): Bloom => ({ x: 0, y: 0, age: 0 });

function addEmber(w: World, x: number, y: number, speed: number): void {
  const m = w.embers.add();
  const angle = w.rng.range(0, Math.PI * 2);
  m.x = m.prevX = x;
  m.y = m.prevY = y;
  m.vx = Math.cos(angle) * speed;
  m.vy = Math.sin(angle) * speed;
  m.life = EMBER.life;
  m.flying = -1;
}

export function dropEmbers(w: World, x: number, y: number, count: number, speed = EMBER.popSpeed): void {
  for (let i = 0; i < count; i++) addEmber(w, x, y, speed);
}

/** The closest ember or grown bloom, or null if there is none. */
export function nearestGlow(w: World): { x: number; y: number; distance: number } | null {
  let best: { x: number; y: number } | null = null;
  let d2 = Infinity;
  const consider = (o: { x: number; y: number }) => {
    const d = (o.x - w.player.x) ** 2 + (o.y - w.player.y) ** 2;
    if (d < d2) {
      d2 = d;
      best = o;
    }
  };
  for (let i = 0; i < w.embers.count; i++) consider(w.embers.at(i));
  for (let i = 0; i < w.blooms.count; i++) if (w.blooms.at(i).age >= BLOOM.growTime) consider(w.blooms.at(i));
  const found = best as { x: number; y: number } | null;
  return found && { x: found.x, y: found.y, distance: Math.sqrt(d2) };
}

/** Guarantees that the Last Light state can be survived. */
export function ensureEmberInReach(w: World): void {
  const near = nearestGlow(w);
  if (near && near.distance <= LAST_LIGHT.emberRange) return;
  let fallback: { x: number; y: number } | null = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const angle = w.rng.range(0, Math.PI * 2);
    const distance = w.rng.range(LAST_LIGHT.emberMin, LAST_LIGHT.emberMax);
    const x = w.player.x + Math.cos(angle) * distance;
    const y = w.player.y + Math.sin(angle) * distance;
    const edge = PLAYER.radius;
    if (x < edge || y < edge || x > ARENA.width - edge || y > ARENA.height - edge) continue;
    if (hitsObstacle(x, y, EMBER.pickupRadius, w.obstacles)) continue;
    fallback = { x, y };
    if (isOnEnemy(w, x, y)) continue;
    addEmber(w, x, y, 0);
    return;
  }
  // Enemies everywhere: an ember between them is still better than none.
  if (fallback) addEmber(w, fallback.x, fallback.y, 0);
}

function isOnEnemy(w: World, x: number, y: number): boolean {
  if (w.boss && Math.hypot(w.boss.x - x, w.boss.y - y) < BOSS.radius + EMBER.magnetRadius) return true;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    if (Math.hypot(e.x - x, e.y - y) < ENEMIES[e.kind].radius + EMBER.magnetRadius) return true;
  }
  return false;
}

export function stepEmbers(w: World): void {
  const dt = SIM.step;
  const p = w.player;
  const pull = magnetRadius(w);
  for (let i = w.embers.count - 1; i >= 0; i--) {
    const m = w.embers.at(i);
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const dist = Math.hypot(dx, dy) || 1;

    if (dist < EMBER.pickupRadius) {
      gainLight(w, EMBER.light);
      w.embersTaken++;
      w.events.push({ type: 'ember', x: m.x, y: m.y });
      w.embers.removeAt(i);
      gainEmbers(w, 1);
      continue;
    }

    if (m.flying < 0 && dist < pull) m.flying = 0;
    if (m.flying >= 0) {
      // Keeps some of its old direction at first, which makes the path curve.
      m.flying += dt;
      const speed = EMBER.flySpeed + EMBER.flyAccel * m.flying;
      const k = 1 - Math.exp(-(EMBER.turn + EMBER.turnGrowth * m.flying) * dt);
      m.vx += ((dx / dist) * speed - m.vx) * k;
      m.vy += ((dy / dist) * speed - m.vy) * k;
    } else {
      // Embers never fade while one of them is the only way to survive, or to go on with the lesson.
      if (p.lastLight <= 0 && !w.lesson) m.life -= dt;
      if (m.life <= 0) {
        w.embers.removeAt(i);
        continue;
      }
      const drag = Math.exp(-EMBER.drag * dt);
      m.vx *= drag;
      m.vy *= drag;
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.flying < 0) pushOutOfObstacles(m, RADIUS, w.obstacles);
    keepInArena(m, RADIUS);
  }
}

export function stepBlooms(w: World): void {
  const p = w.player;
  for (let i = w.blooms.count - 1; i >= 0; i--) {
    const b = w.blooms.at(i);
    b.age += SIM.step;
    if (b.age < BLOOM.growTime) continue;
    if (Math.hypot(b.x - p.x, b.y - p.y) > BLOOM.radius + PLAYER.radius) continue;
    gainLight(w, BLOOM.light);
    w.events.push({ type: 'bloom', x: b.x, y: b.y });
    w.blooms.removeAt(i);
    gainEmbers(w, BLOOM.embers);
  }

  w.bloomTimer -= SIM.step;
  if (w.bloomTimer > 0) return;
  w.bloomTimer += w.boss ? BOSS.bloomEvery : BLOOM.interval;
  if (w.blooms.count < BLOOM.max) growBloom(w);
}

function growBloom(w: World): void {
  const edge = BLOOM.radius * 2;
  for (let attempt = 0; attempt < 40; attempt++) {
    const x = w.rng.range(edge, ARENA.width - edge);
    const y = w.rng.range(edge, ARENA.height - edge);
    if (Math.hypot(x - w.player.x, y - w.player.y) < BLOOM.minPlayerDistance) continue;
    if (hitsObstacle(x, y, BLOOM.radius + PLAYER.radius, w.obstacles)) continue;
    const b = w.blooms.add();
    b.x = x;
    b.y = y;
    b.age = 0;
    return;
  }
}
