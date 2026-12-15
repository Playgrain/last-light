import { ARENA, BOSS, ENDLESS, PLAYER, SIM, SPAWN } from '../config.ts';
import { keepInArena } from './arena.ts';
import { isOnScreen } from './camera.ts';
import { pushEnemiesAway, spawnEnemy } from './enemies.ts';
import { launchOrb } from './hazards.ts';
import { dropEmbers } from './pickups.ts';
import { loseLight } from './player.ts';
import type { World } from './world.ts';

export type BossState =
  | 'rise' | 'drift' | 'ringWarn' | 'chargeWarn' | 'charge' | 'recover' | 'dimWarn' | 'spiral';

/** The Eclipse. Floats over obstacles and does one attack at a time. */
export interface Boss {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hp: number;
  maxHp: number;
  state: BossState;
  /** Seconds left in the current state. Unused while drifting. */
  timer: number;
  /** Radians, direction of the charge. */
  heading: number;
  ringCooldown: number;
  chargeCooldown: number;
  dimCooldown: number;
  summonCooldown: number;
  spiralAngle: number;
  spiralTimer: number;
  flash: number;
  /** Tenths of its health already paid out in embers. */
  tenthsPaid: number;
}

/** 1, 2 or 3, from the share of health left. */
export function bossPhase(b: Boss): number {
  const share = b.hp / b.maxHp;
  return share > BOSS.phase2 ? 1 : share > BOSS.phase3 ? 2 : 3;
}

/** Extra enemy health in endless mode, as a multiplier. */
export const endlessHp = (w: World) =>
  w.endlessSince < 0 ? 1 : 1 + ENDLESS.hpPerMinute * ((w.time - w.endlessSince) / 60);

export function startBoss(w: World): void {
  const p = w.player;
  // Rises toward the middle of the arena, close enough to be seen and far enough to be safe.
  const toMiddle = Math.atan2(ARENA.height / 2 - p.y, ARENA.width / 2 - p.x);
  const at = {
    x: p.x + Math.cos(toMiddle) * BOSS.riseDistance,
    y: p.y + Math.sin(toMiddle) * BOSS.riseDistance,
  };
  keepInArena(at, BOSS.radius);
  const hp = (BOSS.hp + BOSS.hpPerLevel * (w.level - 1)) * endlessHp(w);
  w.boss = {
    ...at, prevX: at.x, prevY: at.y, hp, maxHp: hp, state: 'rise', timer: BOSS.riseTime, heading: 0,
    ringCooldown: 0.5, chargeCooldown: BOSS.chargeEvery / 2, dimCooldown: 1, summonCooldown: 1,
    spiralAngle: 0, spiralTimer: 0, flash: 0, tenthsPaid: 0,
  };
  w.surging = false;
  w.bloomTimer = Math.min(w.bloomTimer, BOSS.bloomEvery);
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    e.state = 'flee';
    e.timer = BOSS.fleeTime;
  }
  w.events.push({ type: 'bossRise', x: at.x, y: at.y });
}

export function damageBoss(w: World, amount: number, angle: number, quiet = false): void {
  const b = w.boss;
  if (!b || b.state === 'rise' || b.hp <= 0) return;
  b.hp -= amount;
  if (!quiet) {
    b.flash = BOSS.flash;
    const edge = BOSS.radius * 0.9;
    w.events.push({ type: 'hit', x: b.x - Math.cos(angle) * edge, y: b.y - Math.sin(angle) * edge, angle });
  }
  if (b.hp <= 0) return;
  const tenths = Math.floor((1 - b.hp / b.maxHp) * 10 + 1e-9);
  for (; b.tenthsPaid < tenths; b.tenthsPaid++) dropEmbers(w, b.x, b.y, BOSS.embersPerTenth, BOSS.emberSpeed);
}

const setState = (b: Boss, state: BossState, timer = 0) => {
  b.state = state;
  b.timer = timer;
};

function fireRing(w: World, b: Boss): void {
  const start = w.rng.range(0, Math.PI * 2);
  const perGap = BOSS.ringSlots / BOSS.ringGaps;
  for (let i = 0; i < BOSS.ringSlots; i++) {
    if (i % perGap < BOSS.gapSlots) continue;
    shoot(w, b, start + (i / BOSS.ringSlots) * Math.PI * 2);
  }
  w.events.push({ type: 'bossRing', x: b.x, y: b.y });
}

const shoot = (w: World, b: Boss, angle: number) =>
  launchOrb(w, b.x + Math.cos(angle) * BOSS.radius, b.y + Math.sin(angle) * BOSS.radius, angle, {
    speed: BOSS.orbSpeed, life: BOSS.orbLife, damage: BOSS.orbDamage, cause: 'eclipse',
  });

function summonMoths(w: World, b: Boss): void {
  for (let i = 0; i < BOSS.moths && w.enemies.count < SPAWN.maxAlive; i++) {
    const a = (i / BOSS.moths) * Math.PI * 2;
    const e = spawnEnemy(w, 'moth', b.x + Math.cos(a) * BOSS.radius, b.y + Math.sin(a) * BOSS.radius);
    e.pushX = Math.cos(a) * 260;
    e.pushY = Math.sin(a) * 260;
    keepInArena(e, 13);
  }
  w.events.push({ type: 'bossSummon', x: b.x, y: b.y });
}

/** Picks the next attack. Phase 3 comes first in line, because it is the rarest. */
function chooseAttack(w: World, b: Boss, phase: number): void {
  if (phase >= 3 && b.dimCooldown <= 0) {
    b.dimCooldown = BOSS.dimEvery;
    setState(b, 'dimWarn', BOSS.dimWarn);
    w.events.push({ type: 'bossDim', x: b.x, y: b.y });
  } else if (phase >= 2 && b.chargeCooldown <= 0 && isOnScreen(w.camera, b.x, b.y, 0)) {
    b.chargeCooldown = BOSS.chargeEvery;
    setState(b, 'chargeWarn', BOSS.chargeWarn);
    w.events.push({ type: 'bossCharge', x: b.x, y: b.y });
  } else if (b.ringCooldown <= 0) {
    b.ringCooldown = BOSS.ringEvery;
    setState(b, 'ringWarn', BOSS.ringWarn);
  }
}

export function stepBoss(w: World): void {
  const b = w.boss;
  if (!b) return;
  const dt = SIM.step;
  const p = w.player;
  const toPlayer = Math.atan2(p.y - b.y, p.x - b.x);
  const distance = Math.hypot(p.x - b.x, p.y - b.y);
  b.timer -= dt;
  b.flash = Math.max(0, b.flash - dt);

  if (b.state === 'rise') {
    if (b.timer <= 0) setState(b, 'drift');
    return;
  }
  const phase = bossPhase(b);
  b.ringCooldown -= dt;
  b.dimCooldown -= dt;
  b.chargeCooldown -= dt;
  if (phase >= 2) {
    b.summonCooldown -= dt;
    if (b.summonCooldown <= 0) {
      b.summonCooldown = BOSS.summonEvery;
      summonMoths(w, b);
    }
  }

  switch (b.state) {
    case 'drift':
      if (distance > 4) {
        b.x += Math.cos(toPlayer) * BOSS.speed * dt;
        b.y += Math.sin(toPlayer) * BOSS.speed * dt;
      }
      chooseAttack(w, b, phase);
      break;
    case 'ringWarn':
      if (b.timer > 0) break;
      fireRing(w, b);
      setState(b, 'drift');
      break;
    case 'chargeWarn':
      // Follows the player at first, then holds still so the marked path can be trusted.
      if (b.timer > BOSS.chargeLock) b.heading = toPlayer;
      if (b.timer <= 0) setState(b, 'charge', BOSS.chargeDistance / BOSS.chargeSpeed);
      break;
    case 'charge': {
      b.x += Math.cos(b.heading) * BOSS.chargeSpeed * dt;
      b.y += Math.sin(b.heading) * BOSS.chargeSpeed * dt;
      const { x, y } = b;
      keepInArena(b, BOSS.radius);
      if (b.timer <= 0 || x !== b.x || y !== b.y) setState(b, 'recover', BOSS.recover);
      break;
    }
    case 'recover':
      if (b.timer <= 0) setState(b, 'drift');
      break;
    case 'dimWarn':
      if (b.timer > 0) break;
      w.dimmed = BOSS.dimTime;
      b.spiralTimer = 0;
      b.spiralAngle = w.rng.range(0, Math.PI * 2);
      setState(b, 'spiral', BOSS.dimTime);
      break;
    case 'spiral':
      b.spiralTimer -= dt;
      if (b.spiralTimer <= 0) {
        b.spiralTimer += BOSS.spiralEvery;
        b.spiralAngle += BOSS.spiralTurn;
        for (let arm = 0; arm < BOSS.spiralArms; arm++) {
          shoot(w, b, b.spiralAngle + (arm / BOSS.spiralArms) * Math.PI * 2);
        }
      }
      if (b.timer <= 0) setState(b, 'drift');
      break;
  }
  keepInArena(b, BOSS.radius);
}

export function stepBossContact(w: World): void {
  const b = w.boss;
  const p = w.player;
  if (!b || b.state === 'rise' || !p.alive || p.invulnerable > 0 || w.godMode) return;
  if (Math.hypot(b.x - p.x, b.y - p.y) > BOSS.radius + PLAYER.radius) return;
  p.invulnerable = PLAYER.hurtInvulnerable;
  w.events.push({ type: 'hurt', x: p.x, y: p.y });
  pushEnemiesAway(w, PLAYER.hurtPushRadius, PLAYER.hurtPush);
  loseLight(w, BOSS.damage, 'eclipse');
}

/** Ends the fight when the boss is out of health. The world then stands still. */
export function checkVictory(w: World): void {
  const b = w.boss;
  if (!b || b.hp > 0 || !w.player.alive) return;
  w.boss = null;
  w.won = true;
  w.bossesBeaten++;
  w.points += BOSS.points;
  w.dimmed = 0;
  w.enemies.count = w.orbs.count = w.bolts.count = w.fires.count = 0;
  w.events.push({ type: 'bossDown', x: b.x, y: b.y });
}

/** Leaves the dawn behind and goes on, harder than before. */
export function continueIntoNight(w: World): void {
  if (!w.won) return;
  const p = w.player;
  w.won = false;
  if (w.endlessSince < 0) w.endlessSince = w.time;
  w.nextBossAt = w.time + ENDLESS.bossEvery;
  w.spawnTimer = ENDLESS.breather;
  p.lastLight = 0;
  p.light = Math.max(p.light, ENDLESS.minLight);
  p.invulnerable = Math.max(p.invulnerable, 1);
}
