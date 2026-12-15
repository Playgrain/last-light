import { ARENA, ENEMIES, ENEMY, LURKER, MOTH, PLAYER, SIM } from '../config.ts';
import type { EnemyKind } from '../config.ts';
import { keepInArena, pushOutOfObstacles } from './arena.ts';
import { isOnScreen } from './camera.ts';
import { dropEmbers } from './pickups.ts';
import { loseLight } from './player.ts';
import type { World } from './world.ts';

export interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** Walking direction, length 0 to about 1. */
  dirX: number;
  dirY: number;
  /** Knockback velocity. */
  pushX: number;
  pushY: number;
  hp: number;
  /** Seconds of hit flash left. */
  flash: number;
  /** 0 to 1, desynchronizes animation and picks a side when blocked. */
  phase: number;
  /** Seconds since it appeared. */
  age: number;
  /** Lurkers go through all of these. Everything else only moves. */
  state: 'move' | 'windup' | 'lunge' | 'recover';
  /** Seconds in the current state for 'move', seconds left for the others. */
  timer: number;
  /** Radians: wander heading of a Moth, lunge direction of a Lurker. */
  heading: number;
}

export const MAX_ENEMY_RADIUS = Math.max(...Object.values(ENEMIES).map((e) => e.radius));

export const createEnemy = (): Enemy => ({
  kind: 'shade', x: 0, y: 0, prevX: 0, prevY: 0, dirX: 0, dirY: 0, pushX: 0, pushY: 0,
  hp: 0, flash: 0, phase: 0, age: 0, state: 'move', timer: 0, heading: 0,
});

export function spawnEnemy(w: World, kind: EnemyKind, x: number, y: number): Enemy {
  const e = w.enemies.add();
  e.kind = kind;
  e.x = e.prevX = x;
  e.y = e.prevY = y;
  e.dirX = e.dirY = e.pushX = e.pushY = e.flash = e.age = e.timer = 0;
  e.hp = ENEMIES[kind].hp;
  e.phase = w.rng.next();
  e.heading = w.rng.range(0, Math.PI * 2);
  e.state = 'move';
  return e;
}

export function damageEnemy(w: World, e: Enemy, amount: number, angle: number, knockback: number): void {
  e.hp -= amount;
  e.flash = ENEMY.flash;
  e.pushX += Math.cos(angle) * knockback;
  e.pushY += Math.sin(angle) * knockback;
  if (e.hp > 0) w.events.push({ type: 'hit', x: e.x, y: e.y, angle });
  else w.events.push({ type: 'kill', x: e.x, y: e.y, angle, kind: e.kind });
}

/** Bends the wanted direction around obstacles that are close and ahead. */
function steerAroundObstacles(w: World, e: Enemy, radius: number, want: { x: number; y: number }): void {
  for (const o of w.obstacles) {
    const dx = o.x - e.x;
    const dy = o.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - o.r - radius;
    if (gap > ENEMY.avoidRange) continue;
    const ahead = (want.x * dx + want.y * dy) / d;
    if (ahead <= 0) continue;
    const cross = want.x * dy - want.y * dx;
    const side = Math.abs(cross) > 2 ? Math.sign(cross) : e.phase < 0.5 ? 1 : -1;
    const strength = ahead * (1 - Math.max(0, gap) / ENEMY.avoidRange) * 1.6;
    want.x += (dy / d) * side * strength - (dx / d) * strength * 0.5;
    want.y += (-dx / d) * side * strength - (dy / d) * strength * 0.5;
  }
  const len = Math.hypot(want.x, want.y) || 1;
  want.x /= len;
  want.y /= len;
}

function separate(w: World, e: Enemy, index: number, radius: number): void {
  const n = w.grid.query(e.x, e.y, radius + MAX_ENEMY_RADIUS);
  for (let j = 0; j < n; j++) {
    const other = w.grid.found[j]!;
    if (other === index) continue;
    const o = w.enemies.at(other);
    const min = radius + ENEMIES[o.kind].radius;
    let dx = e.x - o.x;
    let dy = e.y - o.y;
    let d = Math.hypot(dx, dy);
    if (d >= min) continue;
    if (d < 0.01) {
      // Exactly stacked: pick any direction, opposite for the two enemies.
      dx = index < other ? 1 : -1;
      dy = 0;
      d = 1;
    }
    const push = ((min - d) * ENEMY.separation) / d;
    e.x += dx * push;
    e.y += dy * push;
  }
}

/** Where the enemy wants to go this step: a direction and a speed. */
const want = { x: 0, y: 0, speed: 0 };

function thinkMoth(w: World, e: Enemy, toX: number, toY: number): void {
  const cfg = ENEMIES.moth;
  if (w.player.light > MOTH.chaseLight) {
    const wave = Math.sin(e.age * MOTH.waveRate + e.phase * Math.PI * 2) * MOTH.waveSize;
    const len = Math.hypot(1, wave);
    want.x = (toX - toY * wave) / len;
    want.y = (toY + toX * wave) / len;
    want.speed = cfg.speed;
    e.heading = Math.atan2(toY, toX);
    return;
  }
  e.heading += Math.sin(e.age * 1.3 + e.phase * 9) * MOTH.wanderTurn * SIM.step;
  const edge = MOTH.edge;
  if (e.x < edge || e.y < edge || e.x > ARENA.width - edge || e.y > ARENA.height - edge) {
    e.heading = Math.atan2(ARENA.height / 2 - e.y, ARENA.width / 2 - e.x);
  }
  want.x = Math.cos(e.heading);
  want.y = Math.sin(e.heading);
  want.speed = cfg.speed * MOTH.wanderSpeed;
}

function setState(e: Enemy, state: Enemy['state'], timer: number): void {
  e.state = state;
  e.timer = timer;
}

function thinkLurker(w: World, e: Enemy, toX: number, toY: number, dist: number): void {
  const dt = SIM.step;
  const edge = Math.max(LURKER.minEdge, w.player.radius);
  want.x = toX;
  want.y = toY;
  want.speed = 0;

  if (e.state === 'move') {
    e.timer += dt;
    const visible = isOnScreen(w.camera, e.x, e.y, LURKER.screenMargin);
    const ready = e.timer >= LURKER.cooldown && visible && dist < edge + 25;
    // Waits for a clean lunge from the edge, unless it is stuck inside the light.
    if (ready && (dist > edge - 45 || e.timer > LURKER.impatience)) {
      setState(e, 'windup', LURKER.windup);
      w.events.push({ type: 'windup', x: e.x, y: e.y });
      return;
    }
    // Keeps closing in while off screen, because a hidden lunge would be unfair.
    if (dist > edge + 8 || !visible) want.speed = ENEMIES.lurker.speed;
    else if (dist < edge - 20) {
      want.x = -toX;
      want.y = -toY;
      want.speed = ENEMIES.lurker.speed;
    }
    return;
  }

  e.timer -= dt;
  if (e.state === 'lunge') {
    want.x = Math.cos(e.heading);
    want.y = Math.sin(e.heading);
    want.speed = LURKER.lungeSpeed;
  }
  if (e.timer > 0) return;
  if (e.state === 'windup') {
    e.heading = Math.atan2(toY, toX);
    setState(e, 'lunge', (dist + LURKER.lungeExtra) / LURKER.lungeSpeed);
  } else if (e.state === 'lunge') setState(e, 'recover', LURKER.recover);
  else setState(e, 'move', 0);
}

export function stepEnemies(w: World): void {
  const dt = SIM.step;
  const p = w.player;
  const turn = 1 - Math.exp(-ENEMY.turn * dt);
  const drag = Math.exp(-ENEMY.knockbackDrag * dt);

  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const cfg = ENEMIES[e.kind];
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const toX = dx / dist;
    const toY = dy / dist;
    e.age += dt;

    if (e.kind === 'moth') thinkMoth(w, e, toX, toY);
    else if (e.kind === 'lurker') thinkLurker(w, e, toX, toY, dist);
    else {
      want.x = toX;
      want.y = toY;
      want.speed = cfg.speed * (dist > p.radius ? cfg.darkSpeed : 1);
    }

    if (e.state === 'lunge') {
      // A lunge flies straight, so the player can read it and step aside.
      e.dirX = want.x;
      e.dirY = want.y;
    } else {
      if (!cfg.flies) steerAroundObstacles(w, e, cfg.radius, want);
      e.dirX += (want.x - e.dirX) * turn;
      e.dirY += (want.y - e.dirY) * turn;
    }
    e.x += (e.dirX * want.speed + e.pushX) * dt;
    e.y += (e.dirY * want.speed + e.pushY) * dt;
    e.pushX *= drag;
    e.pushY *= drag;
    e.flash = Math.max(0, e.flash - dt);

    separate(w, e, i, cfg.radius);
    if (!cfg.flies) pushOutOfObstacles(e, cfg.radius, w.obstacles);
    keepInArena(e, cfg.radius);
  }
}

/** Runs after bolts, so an enemy killed this step cannot hurt the player. */
export function stepContacts(w: World): void {
  const p = w.player;
  if (p.invulnerable > 0 || w.godMode) return;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const cfg = ENEMIES[e.kind];
    const reach = cfg.radius + PLAYER.radius;
    if (e.hp <= 0 || (e.x - p.x) ** 2 + (e.y - p.y) ** 2 > reach * reach) continue;

    p.invulnerable = PLAYER.hurtInvulnerable;
    w.events.push({ type: 'hurt', x: e.x, y: e.y });
    if (e.state === 'lunge') setState(e, 'recover', LURKER.recover);
    pushEnemiesAway(w, PLAYER.hurtPushRadius, PLAYER.hurtPush);
    loseLight(w, cfg.damage, e.kind);
    return;
  }
}

export function pushEnemiesAway(w: World, range: number, speed: number): void {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const dx = e.x - w.player.x;
    const dy = e.y - w.player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > range) continue;
    e.pushX += (dx / d) * speed;
    e.pushY += (dy / d) * speed;
  }
}

export function removeDead(w: World): void {
  for (let i = w.enemies.count - 1; i >= 0; i--) {
    const e = w.enemies.at(i);
    if (e.hp > 0) continue;
    w.kills++;
    dropEmbers(w, e.x, e.y, ENEMIES[e.kind].embers);
    w.enemies.removeAt(i);
  }
}
