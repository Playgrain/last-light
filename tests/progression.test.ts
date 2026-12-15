import { describe, expect, it } from 'vitest';
import {
  DASH, EMBER, ENEMIES, HUSK, LEVEL, LIGHT, PLAYER, SCORE, SHOT, SIM, SNUFFER, SPAWN, TRAIL, UPGRADES, WILDFIRE,
} from '../src/config.ts';
import type { UpgradeId } from '../src/config.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { spitOrb } from '../src/sim/hazards.ts';
import { dropEmbers } from '../src/sim/pickups.ts';
import {
  UPGRADE_IDS, boltDamage, chooseUpgrade, drainRate, embersForLevel, fireRate, gainEmbers, magnetRadius, maxLight,
  moveSpeed, pickOffers, shotCost,
} from '../src/sim/upgrades.ts';
import { World } from '../src/sim/world.ts';
import { loadBest, recordRun } from '../src/storage.ts';

function quietWorld(seed = 1): World {
  const w = new World(seed);
  w.spawnTimer = w.bloomTimer = Infinity;
  w.obstacles.length = 0;
  return w;
}
const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / SIM.step); i++) w.step();
};
const count = (w: World, type: string) => w.events.filter((e) => e.type === type).length;
const worldWith = (id: UpgradeId, level: number) => {
  const w = quietWorld();
  w.upgrades[id] = level;
  return w;
};

describe('levels', () => {
  it('needs 6 embers, then 4 more for each level', () => {
    expect([1, 2, 3, 10].map(embersForLevel)).toEqual([6, 10, 14, 42]);
    const w = quietWorld();
    gainEmbers(w, 5);
    expect(w.level).toBe(1);
    gainEmbers(w, 1);
    expect(w.level).toBe(2);
    expect(w.levelEmbers).toBe(0);
    expect(w.offers).toHaveLength(3);
  });

  it('stands still until an upgrade is chosen', () => {
    const w = quietWorld();
    gainEmbers(w, 6);
    const time = w.time;
    run(w, 1);
    expect(w.time).toBe(time);
    const id = w.offers![1]!;
    expect(chooseUpgrade(w, 7)).toBeNull();
    expect(chooseUpgrade(w, 1)).toBe(id);
    expect(w.upgrades[id]).toBe(1);
    run(w, 1);
    expect(w.time).toBeGreaterThan(time);
  });

  it('handles two level-ups at once, one after the other', () => {
    const w = quietWorld();
    gainEmbers(w, 16);
    expect(w.level).toBe(2);
    chooseUpgrade(w, 0);
    expect(w.level).toBe(3);
    expect(w.offers).not.toBeNull();
    chooseUpgrade(w, 0);
    expect(w.offers).toBeNull();
  });

  it('counts embers as 1 and blooms as 3', () => {
    const w = quietWorld();
    dropEmbers(w, w.player.x, w.player.y, 1);
    w.step();
    expect(w.levelEmbers).toBe(1);
    Object.assign(w.blooms.add(), { x: w.player.x, y: w.player.y, age: 5 });
    w.step();
    expect(w.levelEmbers).toBe(4);
  });

  it('offers different upgrades and never one at its maximum', () => {
    const w = quietWorld();
    for (let i = 0; i < 300; i++) {
      const offers = pickOffers(w);
      expect(new Set(offers).size).toBe(offers.length);
      for (const id of offers) expect(w.upgrades[id]).toBeLessThan(UPGRADES[id].max);
      if (offers[0]) w.upgrades[offers[0]]++;
    }
    for (const id of UPGRADE_IDS) expect(w.upgrades[id]).toBe(UPGRADES[id].max);
    expect(pickOffers(w)).toEqual([]);
  });

  it('restores 30 light when nothing is left to offer', () => {
    const w = quietWorld();
    for (const id of UPGRADE_IDS) w.upgrades[id] = UPGRADES[id].max;
    w.player.light = 50;
    gainEmbers(w, 6);
    expect(w.offers).toBeNull();
    expect(w.player.light).toBe(50 + LEVEL.emptyOfferLight);
  });
});

describe('upgrades', () => {
  it('change the numbers they promise', () => {
    expect(maxLight(worldWith('brightWick', 4))).toBe(160);
    expect(drainRate(worldWith('slowBurn', 3))).toBeCloseTo(LIGHT.drain * 0.4);
    expect(shotCost(worldWith('thriftyFlame', 3))).toBeCloseTo(SHOT.cost * 0.55);
    expect(shotCost(worldWith('twinFlame', 2))).toBeCloseTo(SHOT.cost + 1);
    expect(fireRate(worldWith('quickMatch', 4))).toBeCloseTo(SHOT.rate * 1.8);
    expect(shotCost(worldWith('quickMatch', 4))).toBeCloseTo(SHOT.cost * 0.8);
    expect(boltDamage(worldWith('hotCore', 4))).toBe(3);
    expect(magnetRadius(worldWith('magnet', 3))).toBe(EMBER.magnetRadius * 2.5);
    expect(moveSpeed(worldWith('lightFeet', 3))).toBeCloseTo(PLAYER.speed * 1.24);
  });

  it('Bright Wick also restores 15 light', () => {
    const w = quietWorld();
    w.player.light = 95;
    w.offers = ['brightWick'];
    chooseUpgrade(w, 0);
    expect(w.player.light).toBe(110);
  });

  it('Dark Pact only works below 30 light', () => {
    const w = worldWith('darkPact', 2);
    expect(boltDamage(w)).toBe(SHOT.damage);
    w.player.light = 29;
    expect(boltDamage(w)).toBeCloseTo(SHOT.damage * 1.6);
  });

  it('Twin Flame fires more bolts for one payment', () => {
    const w = worldWith('twinFlame', 2);
    w.commands.fire = true;
    w.step();
    expect(w.bolts.count).toBe(3);
    expect(w.player.light).toBeCloseTo(LIGHT.start - shotCost(w), 1);
  });

  it('Piercing Ray hits each enemy in line once', () => {
    const w = worldWith('piercingRay', 1);
    const line = [80, 160, 240].map((d) => spawnEnemy(w, 'husk', w.player.x + d, w.player.y));
    w.commands.fire = true;
    w.step();
    w.commands.fire = false;
    run(w, 0.6);
    expect(line.map((e) => ENEMIES.husk.hp - e.hp)).toEqual([1, 1, 0]);
  });

  it('a Firefly shoots lit enemies for free, about once per second', () => {
    const w = worldWith('firefly', 1);
    const near = spawnEnemy(w, 'husk', w.player.x + 250, w.player.y);
    run(w, 3);
    expect(count(w, 'spark')).toBe(3);
    expect(near.hp).toBeLessThan(ENEMIES.husk.hp);
    expect(w.player.light).toBeCloseTo(LIGHT.start - 3 * LIGHT.drain, 4);
    near.x = w.player.x + 600;
    w.events.length = 0;
    run(w, 1.5);
    expect(count(w, 'spark')).toBe(0);
  });

  it('Burning Trail burns for 2 damage per second, then goes out', () => {
    const w = worldWith('burningTrail', 1);
    w.commands.moveX = 1;
    w.commands.dash = true;
    w.step();
    w.commands.dash = false;
    run(w, DASH.time);
    expect(w.fires.count).toBeGreaterThan(3);
    const e = spawnEnemy(w, 'husk', w.player.x - 80, w.player.y);
    run(w, 1);
    expect(ENEMIES.husk.hp - e.hp).toBeCloseTo(UPGRADES.burningTrail.amount, 0);
    run(w, TRAIL.life);
    expect(w.fires.count).toBe(0);
  });

  it('Wildfire explodes at its chance and hurts neighbors', () => {
    let explosions = 0;
    for (let seed = 0; seed < 400; seed++) {
      const w = new World(seed);
      w.obstacles.length = 0;
      w.upgrades.wildfire = 1;
      w.spawnTimer = Infinity;
      const a = spawnEnemy(w, 'shade', 300, 300);
      const b = spawnEnemy(w, 'husk', 360, 300);
      a.hp = 0;
      w.step();
      if (count(w, 'explode') === 0) continue;
      explosions++;
      expect(b.hp).toBe(ENEMIES.husk.hp - WILDFIRE.damage);
    }
    expect(explosions / 400).toBeGreaterThan(0.07);
    expect(explosions / 400).toBeLessThan(0.17);
  });
});

describe('Snuffers and Husks', () => {
  it('a Snuffer keeps its distance, warns, then spits', () => {
    const w = quietWorld();
    w.godMode = true;
    const e = spawnEnemy(w, 'snuffer', w.player.x + 500, w.player.y);
    while (e.state !== 'windup' && w.time < 10) w.step();
    expect(count(w, 'spit')).toBe(0);
    run(w, SNUFFER.windup + 0.05);
    expect(count(w, 'spit')).toBe(1);
    run(w, 6);
    const d = Math.hypot(e.x - w.player.x, e.y - w.player.y);
    expect(Math.abs(d - SNUFFER.distance)).toBeLessThan(SNUFFER.slack + 25);
  });

  it('orbs cost 15 light on hit, and a dash passes through them', () => {
    const hit = quietWorld();
    spitOrb(hit, hit.player.x + 60, hit.player.y, Math.PI);
    run(hit, 0.5);
    expect(count(hit, 'hurt')).toBe(1);
    expect(hit.player.light).toBeLessThan(LIGHT.start - ENEMIES.snuffer.damage);

    const dashed = quietWorld();
    spitOrb(dashed, dashed.player.x + 60, dashed.player.y, Math.PI);
    dashed.commands.moveX = 1;
    dashed.commands.dash = true;
    run(dashed, 0.4);
    expect(count(dashed, 'hurt')).toBe(0);
  });

  it('a bolt destroys an orb, and both are gone', () => {
    const w = quietWorld();
    spitOrb(w, w.player.x + 250, w.player.y, Math.PI);
    w.commands.fire = true;
    w.step();
    w.commands.fire = false;
    run(w, 0.5);
    expect(w.orbs.count).toBe(0);
    expect(w.bolts.count).toBe(0);
    expect(count(w, 'orbPop')).toBe(1);
  });

  it('a Husk splits into 3 Shades without embers', () => {
    const w = quietWorld();
    spawnEnemy(w, 'husk', w.player.x + 300, w.player.y).hp = 0;
    w.step();
    expect(w.enemies.count).toBe(HUSK.children);
    expect(w.embers.count).toBe(ENEMIES.husk.embers);
    for (let i = 0; i < w.enemies.count; i++) w.enemies.at(i).hp = 0;
    w.step();
    expect(w.enemies.count).toBe(0);
    expect(w.embers.count).toBe(ENEMIES.husk.embers);
  });

  it('a splitting Husk respects the enemy cap', () => {
    const w = quietWorld();
    for (let i = 0; i < SPAWN.maxAlive; i++) spawnEnemy(w, 'shade', 100 + i * 10, 100);
    w.enemies.at(0).kind = 'husk';
    w.enemies.at(0).hp = 0;
    w.step();
    expect(w.enemies.count).toBe(SPAWN.maxAlive);
  });
});

describe('score', () => {
  it('adds enemy points and 10 per full second', () => {
    const w = quietWorld();
    spawnEnemy(w, 'lurker', 300, 300).hp = 0;
    spawnEnemy(w, 'moth', 400, 300).hp = 0;
    run(w, 3.5);
    expect(w.score).toBe(ENEMIES.lurker.points + ENEMIES.moth.points + 3 * SCORE.perSecond);
  });
});

describe('saved results', () => {
  const fake = (initial?: string) => {
    let value = initial ?? null;
    return () => ({ getItem: () => value, setItem: (_: string, v: string) => (value = v) }) as unknown as Storage;
  };

  it('keeps the best of each and reports new records', () => {
    const storage = fake();
    expect(recordRun({ time: 100, score: 900 }, storage)).toMatchObject({ newTime: true, newScore: true });
    expect(recordRun({ time: 90, score: 1000 }, storage)).toMatchObject({ newTime: false, newScore: true });
    expect(recordRun({ time: 90, score: 1000 }, storage)).toMatchObject({ newTime: false, newScore: false });
    expect(loadBest(storage)).toEqual({ time: 100, score: 1000 });
  });

  it.each(['', 'nonsense', 'null', '[]', '{"best":7}', '{"best":{"time":"x","score":-5}}', '{"best":{"time":1e999}}'])(
    'survives corrupt data: %s',
    (data) => {
      expect(loadBest(fake(data))).toEqual({ time: 0, score: 0 });
      expect(recordRun({ time: 5, score: 50 }, fake(data)).newScore).toBe(true);
    },
  );

  it('survives missing or blocked storage', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    expect(loadBest(blocked)).toEqual({ time: 0, score: 0 });
    expect(recordRun({ time: 5, score: 50 }, blocked).best).toEqual({ time: 5, score: 50 });
  });
});
