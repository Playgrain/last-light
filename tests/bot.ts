import { ARENA } from '../src/config.ts';
import { Rng } from '../src/sim/rng.ts';
import type { World } from '../src/sim/world.ts';

/**
 * A simple player: shoots the nearest visible enemy, backs away from threats, fetches embers.
 * aimError is in radians, fireRange in units.
 */
export class Bot {
  private readonly rng: Rng;
  private readonly aimError: number;
  private readonly fireRange: number;
  private error = 0;
  private errorTimer = 0;

  constructor(seed: number, aimError = 0.06, fireRange = 330) {
    this.rng = new Rng(seed ^ 0x5eed);
    this.aimError = aimError;
    this.fireRange = fireRange;
  }

  drive(w: World): void {
    const p = w.player;
    const c = w.commands;
    let mx = 0;
    let my = 0;
    let best = Infinity;
    c.fire = false;

    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.at(i);
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 150) {
        const k = ((150 - d) / 150) * 4;
        mx -= (dx / d) * k;
        my -= (dy / d) * k;
      }
      if (d < best) {
        best = d;
        const lead = d / 700;
        const ax = dx + (e.x - e.prevX) * 60 * lead;
        const ay = dy + (e.y - e.prevY) * 60 * lead;
        const a = Math.atan2(ay, ax) + this.error;
        c.aimX = Math.cos(a) * d;
        c.aimY = Math.sin(a) * d;
        c.fire = d < this.fireRange;
      }
    }

    if (--this.errorTimer <= 0) {
      this.errorTimer = 12;
      this.error = this.rng.range(-1, 1) * this.aimError * 2;
    }

    let nearest = Infinity;
    let ex = 0;
    let ey = 0;
    for (let i = 0; i < w.embers.count; i++) {
      const m = w.embers.at(i);
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.flying < 0 && d < nearest) {
        nearest = d;
        ex = (m.x - p.x) / (d || 1);
        ey = (m.y - p.y) / (d || 1);
      }
    }
    mx += ex;
    my += ey;

    const wall = 160;
    if (p.x < wall) mx += 1;
    if (p.x > ARENA.width - wall) mx -= 1;
    if (p.y < wall) my += 1;
    if (p.y > ARENA.height - wall) my -= 1;
    const len = Math.hypot(mx, my);
    c.moveX = len > 0.2 ? mx / len : 0;
    c.moveY = len > 0.2 ? my / len : 0;
  }
}
