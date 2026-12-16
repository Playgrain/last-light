import { BOSS, DASH, FLARE, LAST_LIGHT, LESSON, LIGHT, PLAYER, SHOT, SIM, TRAIL } from '../config.ts';
import { keepInArena, pushOutOfObstacles } from './arena.ts';
import { fireBolt } from './bolts.ts';
import { damageBoss } from './boss.ts';
import { damageEnemy, pushEnemiesAway } from './enemies.ts';
import { ensureEmberInReach } from './pickups.ts';
import { addFire, popOrbs } from './hazards.ts';
import { boltCount, drainRate, fireRate, maxLight, moveSpeed, shotCost, trailDamage } from './upgrades.ts';
import type { DeathCause, World } from './world.ts';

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
  /** Seconds left in the Last Light state, or 0 outside it. */
  lastLight: number;
  /** Seconds the current Last Light started with. */
  lastLightTotal: number;
  lastLightUses: number;
  /** Seconds left in the current dash. */
  dashing: number;
  dashAngle: number;
  dashCooldown: number;
  flareCooldown: number;
  /** Seconds until the dash leaves the next fire (Burning Trail). */
  trailTimer: number;
  /** Seconds a recent press still counts. */
  dashBuffer: number;
  flareBuffer: number;
}

export const lightRadius = (light: number) => LIGHT.baseRadius + LIGHT.radiusPerLight * light;

export function createPlayer(x: number, y: number): Player {
  const radius = lightRadius(LIGHT.start);
  return {
    x, y, prevX: x, prevY: y, vx: 0, vy: 0, aim: 0,
    light: LIGHT.start, radius, prevRadius: radius,
    fireCooldown: 0, invulnerable: 0, alive: true,
    lastLight: 0, lastLightTotal: 0, lastLightUses: 0,
    dashing: 0, dashAngle: 0, dashCooldown: 0, flareCooldown: 0, dashBuffer: 0, flareBuffer: 0, trailTimer: 0,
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

/** Adds light. In the Last Light state any pickup relights the lantern instead. */
export function gainLight(w: World, amount: number): void {
  const p = w.player;
  if (p.lastLight > 0) {
    p.lastLight = 0;
    p.light = LAST_LIGHT.relight;
    pushEnemiesAway(w, LAST_LIGHT.burstRadius, LAST_LIGHT.burstPush);
    popOrbs(w, p.x, p.y, LAST_LIGHT.burstRadius);
    w.events.push({ type: 'relight', x: p.x, y: p.y });
    return;
  }
  p.light = Math.min(maxLight(w), p.light + amount);
}

/** Takes light away. Reaching 0 starts the Last Light state, and losing more during it is death. */
export function loseLight(w: World, amount: number, cause: DeathCause): void {
  const p = w.player;
  if (p.lastLight > 0) {
    die(w, cause);
    return;
  }
  const least = w.lesson ? LESSON.lightFloor : w.godMode ? LIGHT.minAfterSpend : 0;
  p.light = Math.max(least, p.light - amount);
  if (p.light <= 0) enterLastLight(w);
}

function enterLastLight(w: World): void {
  const p = w.player;
  p.lastLight = p.lastLightTotal = Math.max(
    LAST_LIGHT.timeMin,
    LAST_LIGHT.time - LAST_LIGHT.timeLostPerUse * p.lastLightUses,
  );
  p.lastLightUses++;
  p.invulnerable = Math.max(p.invulnerable, LAST_LIGHT.invulnerable);
  ensureEmberInReach(w);
  w.events.push({ type: 'lastLight', x: p.x, y: p.y });
}

function die(w: World, cause: DeathCause): void {
  const p = w.player;
  p.alive = false;
  p.light = p.lastLight = 0;
  w.bolts.count = w.fires.count = w.orbs.count = 0;
  w.deathCause = cause;
  w.events.push({ type: 'death', x: p.x, y: p.y });
}

function walk(w: World): void {
  const p = w.player;
  const c = w.commands;
  // Analog input keeps its length; diagonals never exceed full speed.
  const speed = moveSpeed(w) * (p.lastLight > 0 ? LAST_LIGHT.speed : 1);
  const scale = speed / Math.max(1, Math.hypot(c.moveX, c.moveY));
  const dvx = c.moveX * scale - p.vx;
  const dvy = c.moveY * scale - p.vy;
  const dv = Math.hypot(dvx, dvy);
  const maxDv = (speed / PLAYER.accelTime) * SIM.step;
  const k = dv > maxDv ? maxDv / dv : 1;
  p.vx += dvx * k;
  p.vy += dvy * k;
}

function tryDash(w: World): void {
  const p = w.player;
  const c = w.commands;
  if (c.dash) p.dashBuffer = DASH.buffer;
  if (p.dashBuffer <= 0 || p.dashCooldown > 0 || p.lastLight > 0) return;
  p.dashBuffer = 0;
  if (!trySpend(w, DASH.cost)) return;
  p.dashing = DASH.time;
  p.trailTimer = 0;
  p.dashCooldown = DASH.cooldown;
  // Standing still: dash toward the aim point.
  p.dashAngle = c.moveX !== 0 || c.moveY !== 0 ? Math.atan2(c.moveY, c.moveX) : p.aim;
  w.events.push({ type: 'dash', x: p.x, y: p.y, angle: p.dashAngle });
}

function tryFlare(w: World): void {
  const p = w.player;
  if (w.commands.flare) p.flareBuffer = FLARE.buffer;
  if (p.flareBuffer <= 0 || p.flareCooldown > 0 || p.lastLight > 0) return;
  p.flareBuffer = 0;
  if (!trySpend(w, FLARE.cost)) return;
  p.flareCooldown = FLARE.cooldown;
  w.events.push({ type: 'flare', x: p.x, y: p.y });
  popOrbs(w, p.x, p.y, FLARE.radius);
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (e.hp <= 0 || dx * dx + dy * dy > FLARE.radius ** 2) continue;
    damageEnemy(w, e, FLARE.damage, Math.atan2(dy, dx), FLARE.push);
  }
  if (w.boss && Math.hypot(w.boss.x - p.x, w.boss.y - p.y) < FLARE.radius + BOSS.radius) {
    damageBoss(w, FLARE.damage, Math.atan2(w.boss.y - p.y, w.boss.x - p.x));
  }
}

function leaveTrail(w: World): void {
  const p = w.player;
  p.trailTimer -= SIM.step;
  if (trailDamage(w) <= 0 || p.trailTimer > 0) return;
  p.trailTimer += TRAIL.spacing;
  addFire(w, p.x, p.y);
}

export function stepPlayer(w: World): void {
  const p = w.player;
  const c = w.commands;
  const dt = SIM.step;
  const cool = (v: number) => Math.max(0, v - dt);

  p.invulnerable = cool(p.invulnerable);
  p.fireCooldown = cool(p.fireCooldown);
  p.dashCooldown = cool(p.dashCooldown);
  p.flareCooldown = cool(p.flareCooldown);
  if (c.aimX !== 0 || c.aimY !== 0) p.aim = Math.atan2(c.aimY, c.aimX);

  tryDash(w);
  tryFlare(w);
  p.dashBuffer = cool(p.dashBuffer);
  p.flareBuffer = cool(p.flareBuffer);

  let dashed = false;
  if (p.dashing > 1e-9) {
    const speed = DASH.distance / DASH.time;
    p.x += Math.cos(p.dashAngle) * speed * dt;
    p.y += Math.sin(p.dashAngle) * speed * dt;
    // Leaves the dash at running speed instead of stopping dead.
    p.vx = Math.cos(p.dashAngle) * moveSpeed(w);
    p.vy = Math.sin(p.dashAngle) * moveSpeed(w);
    dashed = true;
    p.dashing = cool(p.dashing);
    p.invulnerable = Math.max(p.invulnerable, dt);
  } else {
    p.dashing = 0;
    walk(w);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  pushOutOfObstacles(p, PLAYER.radius, w.obstacles);
  keepInArena(p, PLAYER.radius);
  if (dashed) leaveTrail(w);

  if (c.fire && p.fireCooldown <= 1e-9 && p.lastLight <= 0) {
    p.fireCooldown = 1 / fireRate(w);
    if (trySpend(w, shotCost(w))) {
      const bolts = boltCount(w);
      for (let i = 0; i < bolts; i++) fireBolt(w, p.x, p.y, p.aim + (i - (bolts - 1) / 2) * SHOT.spread);
      const x = p.x + Math.cos(p.aim) * SHOT.muzzle;
      w.events.push({ type: 'shot', x, y: p.y + Math.sin(p.aim) * SHOT.muzzle, angle: p.aim });
    }
  }
}

export function stepLantern(w: World): void {
  const p = w.player;
  if (w.lesson) {
    // Only shots, skills and hits cost light here, and there is always enough left for a flare.
    p.light = Math.max(LESSON.lightFloor, p.light);
  } else if (p.alive) {
    if (p.lastLight > 0) {
      p.lastLight -= SIM.step;
      if (p.lastLight <= 1e-9) die(w, 'dark');
    } else {
      loseLight(w, drainRate(w) * SIM.step, 'dark');
    }
  }
  const full = p.light > 0 ? lightRadius(p.light) : LAST_LIGHT.sparkRadius;
  const target = full * (w.dimmed > 0 && p.lastLight <= 0 ? BOSS.dimRadius : 1);
  p.radius += (target - p.radius) * (1 - Math.exp(-LIGHT.radiusEase * SIM.step));
}
