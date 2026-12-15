import { describe, expect, it } from 'vitest';
import { ARENA, BLOOM, BOSS, ENDLESS, ENEMIES, SIM, SPAWN } from '../src/config.ts';
import { bossPhase, continueIntoNight, damageBoss } from '../src/sim/boss.ts';
import type { BossState } from '../src/sim/boss.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { lightRadius } from '../src/sim/player.ts';
import { World } from '../src/sim/world.ts';

const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / SIM.step); i++) w.step();
};
const count = (w: World, type: string) => w.events.filter((e) => e.type === type).length;

/** A world where the boss has just started to rise. */
function bossWorld(seed = 1): World {
  const w = new World(seed);
  w.obstacles.length = 0;
  w.spawnTimer = Infinity;
  w.time = BOSS.at;
  w.step();
  return w;
}
function until(w: World, state: BossState, limit = 40): void {
  const end = w.time + limit;
  while (w.boss && w.boss.state !== state && w.time < end) w.step();
  expect(w.boss?.state).toBe(state);
}
const beat = (w: World) => {
  damageBoss(w, 1e6, 0);
  w.step();
};

describe('the Eclipse', () => {
  it('rises at 7:00, stops spawns and surges, and sends enemies away', () => {
    const w = new World(1);
    w.godMode = true;
    w.time = BOSS.at - 0.5;
    w.surging = true;
    for (let i = 0; i < 10; i++) spawnEnemy(w, 'shade', 700 + i * 40, 500);
    expect(w.boss).toBeNull();
    run(w, 1);
    expect(w.boss?.state).toBe('rise');
    run(w, BOSS.fleeTime + 0.1);
    expect(w.enemies.count).toBe(0);
    expect(w.kills).toBe(0);
    run(w, 5);
    expect(w.enemies.count).toBe(0);
    expect(count(w, 'surge')).toBe(0);
  });

  it('rises inside the arena, away from the player, wherever they stand', () => {
    for (const x of [12, ARENA.width / 2, ARENA.width - 12]) {
      for (const y of [12, ARENA.height / 2, ARENA.height - 12]) {
        const w = new World(2);
        w.player.x = x;
        w.player.y = y;
        w.time = BOSS.at;
        w.step();
        const b = w.boss!;
        expect(Math.hypot(b.x - x, b.y - y)).toBeGreaterThan(BOSS.radius + 150);
        expect(b.x).toBeGreaterThanOrEqual(BOSS.radius);
        expect(b.y).toBeGreaterThanOrEqual(BOSS.radius);
      }
    }
  });

  it('cannot be hurt while rising', () => {
    const w = bossWorld();
    damageBoss(w, 50, 0);
    expect(w.boss!.hp).toBe(BOSS.hp);
  });

  it('has more health against higher levels', () => {
    const w = new World(1);
    w.level = 11;
    w.time = BOSS.at;
    w.step();
    expect(w.boss!.maxHp).toBe(BOSS.hp + 10 * BOSS.hpPerLevel);
  });

  it('warns, then fires a ring with clear gaps', () => {
    const w = bossWorld();
    until(w, 'ringWarn');
    expect(w.orbs.count).toBe(0);
    until(w, 'drift');
    expect(w.orbs.count).toBe(BOSS.ringSlots - BOSS.ringGaps * BOSS.gapSlots);
    const b = w.boss!;
    const angles = Array.from({ length: w.orbs.count }, (_, i) => {
      const o = w.orbs.at(i);
      return Math.atan2(o.y - b.y, o.x - b.x);
    }).sort((p, q) => p - q);
    const steps = angles.map((a, i) => (i ? a - angles[i - 1]! : a + Math.PI * 2 - angles.at(-1)!));
    const slot = (Math.PI * 2) / BOSS.ringSlots;
    expect(steps.filter((s) => s > slot * 3)).toHaveLength(BOSS.ringGaps);
  });

  it('gains attacks in its 3 phases', () => {
    const w = bossWorld();
    w.godMode = true;
    until(w, 'drift');
    const seen = () => {
      const states = new Set<string>();
      const end = w.time + 14;
      while (w.time < end) {
        w.step();
        states.add(w.boss!.state);
      }
      return states;
    };
    expect(bossPhase(w.boss!)).toBe(1);
    expect([...seen()].sort()).toEqual(['drift', 'ringWarn']);
    w.boss!.hp = w.boss!.maxHp * 0.5;
    expect(bossPhase(w.boss!)).toBe(2);
    const second = seen();
    expect(second.has('charge')).toBe(true);
    expect(second.has('dimWarn')).toBe(false);
    expect(count(w, 'bossSummon')).toBeGreaterThan(0);
    w.boss!.hp = w.boss!.maxHp * 0.2;
    expect(bossPhase(w.boss!)).toBe(3);
    expect(seen().has('spiral')).toBe(true);
  });

  it('marks its charge and then keeps the direction', () => {
    const w = bossWorld();
    until(w, 'drift');
    w.boss!.hp = w.boss!.maxHp * 0.5;
    until(w, 'chargeWarn');
    while (w.boss!.timer > BOSS.chargeLock) w.step();
    w.step();
    const heading = w.boss!.heading;
    w.player.y += 200;
    until(w, 'charge');
    run(w, 0.2);
    expect(w.boss!.heading).toBe(heading);
  });

  it('halves the lantern for 3 s in phase 3, after a warning', () => {
    const w = bossWorld();
    w.godMode = true;
    until(w, 'drift');
    w.boss!.hp = w.boss!.maxHp * 0.2;
    until(w, 'dimWarn');
    expect(w.dimmed).toBe(0);
    until(w, 'spiral');
    run(w, 1.5);
    expect(w.player.radius).toBeLessThan(lightRadius(w.player.light) * 0.6);
    run(w, 3.5);
    expect(w.player.radius).toBeGreaterThan(lightRadius(w.player.light) * 0.9);
  });

  it('costs 25 light on touch', () => {
    const w = bossWorld();
    until(w, 'drift');
    w.orbs.count = 0;
    w.player.x = w.boss!.x;
    w.player.y = w.boss!.y;
    const light = w.player.light;
    w.step();
    expect(w.player.light).toBeCloseTo(light - BOSS.damage, 0);
  });

  it('drops 3 embers per 10% lost, and blooms grow every 5 s', () => {
    const w = bossWorld();
    w.godMode = true;
    until(w, 'drift');
    damageBoss(w, w.boss!.maxHp * 0.35, 0);
    expect(w.embers.count).toBe(9);
    const other = bossWorld(3);
    other.godMode = true;
    run(other, BOSS.bloomEvery * 2 + 0.2);
    expect(other.blooms.count).toBe(2);
    expect(BOSS.bloomEvery).toBeLessThan(BLOOM.interval);
  });
});

describe('dawn and endless mode', () => {
  it('wins once, adds 1,000 points and stands still', () => {
    const w = bossWorld();
    until(w, 'drift');
    const before = w.points;
    beat(w);
    expect(w.won).toBe(true);
    expect(w.points - before).toBe(BOSS.points);
    expect(w.orbs.count + w.enemies.count).toBe(0);
    const time = w.time;
    run(w, 2);
    expect(w.time).toBe(time);
    expect(count(w, 'bossDown')).toBe(1);
  });

  it('continues at the maximum rate with the boss due in 5 minutes', () => {
    const w = bossWorld();
    until(w, 'drift');
    w.player.light = 10;
    beat(w);
    continueIntoNight(w);
    expect(w.player.light).toBe(ENDLESS.minLight);
    w.godMode = true;
    const from = w.time;
    while (w.time % 60 < 16 || w.time % 60 > 40) w.step();
    const n = w.enemies.count;
    run(w, 9);
    expect(w.enemies.count - n).toBeGreaterThanOrEqual(Math.floor(9 / SPAWN.intervalEnd) - 2);
    w.time = from + ENDLESS.bossEvery - 0.1;
    w.step();
    expect(w.boss).toBeNull();
    run(w, 0.2);
    expect(w.boss).not.toBeNull();
    expect(w.boss!.maxHp).toBeCloseTo(BOSS.hp * 1.5, 0);
  });

  it('makes enemies 10% tougher per minute', () => {
    const w = bossWorld();
    until(w, 'drift');
    beat(w);
    continueIntoNight(w);
    expect(spawnEnemy(w, 'husk', 300, 300).hp).toBeCloseTo(ENEMIES.husk.hp);
    w.time += 180;
    expect(spawnEnemy(w, 'husk', 300, 300).hp).toBeCloseTo(ENEMIES.husk.hp * 1.3);
  });

  it('dying to the boss names it', () => {
    const w = bossWorld();
    until(w, 'drift');
    w.player.light = 0.001;
    w.step();
    w.player.invulnerable = 0;
    w.player.x = w.boss!.x;
    w.player.y = w.boss!.y;
    w.step();
    expect(w.player.alive).toBe(false);
    expect(w.deathCause).toBe('eclipse');
  });
});
