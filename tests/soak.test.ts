import { describe, expect, it } from 'vitest';
import { ARENA, BLOOM, BOSS, ENEMIES, SIM, SPAWN } from '../src/config.ts';
import { continueIntoNight } from '../src/sim/boss.ts';
import { maxLight } from '../src/sim/upgrades.ts';
import { World } from '../src/sim/world.ts';
import { Bot } from './bot.ts';

const MINUTES = 8;
const LONG_RUN = 20; // minutes, reaches two endless bosses

function checkWorld(w: World): void {
  const p = w.player;
  const bodies: { x: number; y: number }[] = [p, w.camera];
  if (w.boss) bodies.push(w.boss);
  for (const pool of [w.enemies, w.bolts, w.embers, w.blooms, w.orbs, w.fires]) {
    for (let i = 0; i < pool.count; i++) bodies.push(pool.at(i));
  }
  // Plain checks: expect() per entity per step would be slow.
  for (const b of bodies) {
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) throw new Error(`invalid position at ${w.time}`);
    if (b.x < 0 || b.y < 0 || b.x > ARENA.width || b.y > ARENA.height) throw new Error(`outside at ${w.time}`);
  }
  if (!(p.light >= 0 && p.light <= maxLight(w)) || !Number.isFinite(p.radius)) throw new Error(`bad light at ${w.time}`);
  if (w.enemies.count > SPAWN.maxAlive) throw new Error('too many enemies');
  if (w.bolts.count > 60 || w.orbs.count > 260 || w.fires.count > 30) throw new Error('too many bolts, orbs or fires');
  if (w.blooms.count > BLOOM.max) throw new Error('too many blooms');
  if (w.embers.count > 200) throw new Error('too many embers');
}

describe('8 simulated minutes', { timeout: 60_000 }, () => {
  it.each([1, 2, 3, 4, 5, 6])('bot survives intact with god mode, seed %i', (seed) => {
    const w = new World(seed, [960, 1280, 1600][seed % 3]);
    w.godMode = true;
    const bot = new Bot(seed);
    const steps = (MINUTES * 60) / SIM.step;
    for (let i = 0; i < steps; i++) {
      bot.drive(w);
      w.step();
      if (w.won) continueIntoNight(w);
      w.events.length = 0;
      checkWorld(w);
    }
    expect(w.time).toBeGreaterThan(MINUTES * 60 - 1);
    expect(w.kills).toBeGreaterThan(50);
  });

  it('a player who never shoots faces the full cap without stacking', () => {
    const w = new World(9);
    w.godMode = true;
    // Stops just before the Eclipse, which ends normal spawning.
    for (let i = 0; i < (BOSS.at - 1) / SIM.step; i++) {
      w.step();
      checkWorld(w);
    }
    expect(w.enemies.count).toBe(SPAWN.maxAlive);
    let overlapping = 0;
    for (let a = 0; a < w.enemies.count; a++) {
      for (let b = a + 1; b < w.enemies.count; b++) {
        const e = w.enemies.at(a);
        const o = w.enemies.at(b);
        if (Math.hypot(e.x - o.x, e.y - o.y) < ENEMIES.shade.radius * 0.8) overlapping++;
      }
    }
    expect(overlapping).toBeLessThan(12);
  });

  it('endless mode stays intact for 20 minutes', () => {
    const w = new World(21);
    w.godMode = true;
    const bot = new Bot(21);
    for (let i = 0; i < (LONG_RUN * 60) / SIM.step; i++) {
      // God mode allows 1 light at least. Keep shooting so the bosses fall.
      w.player.light = Math.max(w.player.light, 40);
      bot.drive(w);
      w.step();
      if (w.won) continueIntoNight(w);
      w.events.length = 0;
      checkWorld(w);
    }
    expect(w.bossesBeaten).toBeGreaterThanOrEqual(2);
  });

  it('natural runs end in a clean death', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const w = new World(seed);
      const bot = new Bot(seed, 0.12, 400, 0.4);
      while (w.player.alive && !w.won && w.time < 600) {
        bot.drive(w);
        w.step();
        checkWorld(w);
      }
      if (!w.player.alive) expect(w.player.light).toBe(0);
    }
  });
});
