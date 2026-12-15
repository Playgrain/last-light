import { EMBER, SIM } from '../config.ts';
import { keepInArena, pushOutOfObstacles } from './arena.ts';
import { gainLight } from './player.ts';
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

const RADIUS = 6;

export const createEmber = (): Ember => ({ x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, life: 0, flying: -1 });

export function dropEmbers(w: World, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const m = w.embers.add();
    const angle = w.rng.range(0, Math.PI * 2);
    m.x = m.prevX = x;
    m.y = m.prevY = y;
    m.vx = Math.cos(angle) * EMBER.popSpeed;
    m.vy = Math.sin(angle) * EMBER.popSpeed;
    m.life = EMBER.life;
    m.flying = -1;
  }
}

export function stepEmbers(w: World): void {
  const dt = SIM.step;
  const p = w.player;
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
      continue;
    }

    if (m.flying < 0 && dist < EMBER.magnetRadius) m.flying = 0;
    if (m.flying >= 0) {
      // Keeps some of its old direction at first, which makes the path curve.
      m.flying += dt;
      const speed = EMBER.flySpeed + EMBER.flyAccel * m.flying;
      const k = 1 - Math.exp(-(EMBER.turn + EMBER.turnGrowth * m.flying) * dt);
      m.vx += ((dx / dist) * speed - m.vx) * k;
      m.vy += ((dy / dist) * speed - m.vy) * k;
    } else {
      m.life -= dt;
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
