import { ARENA } from '../src/config.ts';
import { nearestGlow } from '../src/sim/pickups.ts';
import { Rng } from '../src/sim/rng.ts';
import type { World } from '../src/sim/world.ts';

/**
 * A simple player: shoots the nearest visible enemy, backs away from threats, fetches embers and blooms,
 * dashes out of tight spots and flares into crowds.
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
    let close = 0;
    let panic = false;
    c.fire = c.dash = c.flare = false;

    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.at(i);
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 220) close++;
      if (d < 48) panic = true;
      if (e.state === 'lunge' && d < 170) {
        // Step out of the line of a lunge.
        const side = Math.sign(Math.cos(e.heading) * -dy + Math.sin(e.heading) * dx) || 1;
        mx += Math.sin(e.heading) * -side * 5;
        my += Math.cos(e.heading) * side * 5;
      }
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

    const glow = nearestGlow(w);
    if (glow && (p.lastLight > 0 || glow.distance < 350 || p.light < 70)) {
      const pull = p.lastLight > 0 ? 3 : 1;
      mx += ((glow.x - p.x) / (glow.distance || 1)) * pull;
      my += ((glow.y - p.y) / (glow.distance || 1)) * pull;
    }
    c.dash = panic && p.dashCooldown <= 0 && p.light > 15;
    c.flare = close >= 5 && p.flareCooldown <= 0 && p.light > 45;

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
