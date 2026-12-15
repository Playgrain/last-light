import { LIGHT, PLAYER, SHOT, SIM } from '../config.ts';
import { keepInArena, pushOutOfObstacles } from './arena.ts';
import type { DeathCause, World } from './world.ts';
import { fireBolt } from './bolts.ts';

export interface Player {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  /** Radians. */
  aim: number;
  light: number;
  /** Smoothed lantern radius, in units. */
  radius: number;
  prevRadius: number;
  fireCooldown: number;
  invulnerable: number;
  alive: boolean;
}

export const lightRadius = (light: number) => LIGHT.baseRadius + LIGHT.radiusPerLight * light;

export function createPlayer(x: number, y: number): Player {
  const radius = lightRadius(LIGHT.start);
  return {
    x, y, prevX: x, prevY: y, vx: 0, vy: 0, aim: 0,
    light: LIGHT.start, radius, prevRadius: radius,
    fireCooldown: 0, invulnerable: 0, alive: true,
  };
}

/** Pays light for an action. Refuses, and changes nothing, if too little would remain. */
export function trySpend(w: World, cost: number): boolean {
  if (w.player.light - cost < LIGHT.minAfterSpend) {
    w.events.push({ type: 'empty', x: w.player.x, y: w.player.y });
    return false;
  }
  w.player.light -= cost;
  return true;
}

export function gainLight(w: World, amount: number): void {
  w.player.light = Math.min(LIGHT.max, w.player.light + amount);
}

/** Takes light away. Reaching 0 ends the run (milestone 2 adds the Last Light state here). */
export function loseLight(w: World, amount: number, cause: DeathCause): void {
  const p = w.player;
  p.light = Math.max(w.godMode ? LIGHT.minAfterSpend : 0, p.light - amount);
  if (p.light > 0) return;
  p.alive = false;
  w.bolts.count = 0;
  w.deathCause = cause;
  w.events.push({ type: 'death', x: p.x, y: p.y });
}

export function stepPlayer(w: World): void {
  const p = w.player;
  const c = w.commands;
  const dt = SIM.step;

  // Analog input keeps its length; diagonals never exceed full speed.
  const len = Math.hypot(c.moveX, c.moveY);
  const scale = PLAYER.speed / Math.max(1, len);
  const dvx = c.moveX * scale - p.vx;
  const dvy = c.moveY * scale - p.vy;
  const dv = Math.hypot(dvx, dvy);
  const maxDv = (PLAYER.speed / PLAYER.accelTime) * dt;
  const k = dv > maxDv ? maxDv / dv : 1;
  p.vx += dvx * k;
  p.vy += dvy * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  pushOutOfObstacles(p, PLAYER.radius, w.obstacles);
  keepInArena(p, PLAYER.radius);

  if (c.aimX !== 0 || c.aimY !== 0) p.aim = Math.atan2(c.aimY, c.aimX);
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  if (c.fire && p.fireCooldown <= 1e-9) {
    p.fireCooldown = 1 / SHOT.rate;
    if (trySpend(w, SHOT.cost)) fireBolt(w, p.aim);
  }
}

export function stepLantern(w: World): void {
  const p = w.player;
  if (p.alive) loseLight(w, LIGHT.drain * SIM.step, 'dark');
  p.radius += (lightRadius(p.light) - p.radius) * (1 - Math.exp(-LIGHT.radiusEase * SIM.step));
}
