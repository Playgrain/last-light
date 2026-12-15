import { describe, expect, it } from 'vitest';
import { ARENA, BLOOM, DASH, ENEMIES, FLARE, LAST_LIGHT, LIGHT, LURKER, MOTH, PLAYER, SIM } from '../src/config.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { dropEmbers, nearestGlow } from '../src/sim/pickups.ts';
import { World } from '../src/sim/world.ts';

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
const enterLastLight = (w: World) => {
  w.player.light = 0.001;
  w.step();
};

describe('Last Light state', () => {
  it('starts instead of death, from drain and from damage', () => {
    const drained = quietWorld();
    enterLastLight(drained);
    expect(drained.player.alive).toBe(true);
    expect(drained.player.lastLight).toBeGreaterThan(LAST_LIGHT.time - 0.1);

    const hurt = quietWorld();
    hurt.player.light = 5;
    spawnEnemy(hurt, 'shade', hurt.player.x + 10, hurt.player.y);
    run(hurt, 0.1);
    expect(hurt.player.alive).toBe(true);
    expect(hurt.player.lastLight).toBeGreaterThan(0);
  });

  it('ends in death after exactly its time, and then freezes', () => {
    const w = quietWorld();
    enterLastLight(w);
    run(w, LAST_LIGHT.time - 0.1);
    expect(w.player.alive).toBe(true);
    run(w, 0.2);
    expect(w.player.alive).toBe(false);
    expect(w.deathCause).toBe('dark');
    expect(count(w, 'death')).toBe(1);
    const time = w.time;
    run(w, 1);
    expect(w.time).toBe(time);
  });

  it('ignores hits for 1 s, then any hit kills', () => {
    const w = quietWorld();
    enterLastLight(w);
    const e = spawnEnemy(w, 'shade', w.player.x, w.player.y);
    run(w, LAST_LIGHT.invulnerable - 0.1);
    expect(w.player.alive).toBe(true);
    e.x = w.player.x;
    e.y = w.player.y;
    run(w, 0.2);
    expect(w.player.alive).toBe(false);
    expect(w.deathCause).toBe('shade');
  });

  it('blocks shooting, dash and flare, and moves 15% faster', () => {
    const w = quietWorld();
    enterLastLight(w);
    Object.assign(w.commands, { fire: true, dash: true, flare: true, moveX: 1 });
    run(w, 0.3);
    expect(count(w, 'shot') + count(w, 'dash') + count(w, 'flare')).toBe(0);
    expect(w.player.vx).toBeCloseTo(PLAYER.speed * LAST_LIGHT.speed, 3);
  });

  it.each(['ember', 'bloom'])('relights to 20 with any %s and pushes enemies away', (kind) => {
    const w = quietWorld();
    enterLastLight(w);
    const e = spawnEnemy(w, 'shade', w.player.x + 100, w.player.y);
    if (kind === 'ember') dropEmbers(w, w.player.x, w.player.y, 1);
    else Object.assign(w.blooms.add(), { x: w.player.x, y: w.player.y, age: BLOOM.growTime });
    w.step();
    expect(w.player.lastLight).toBe(0);
    expect(w.player.light).toBeCloseTo(LAST_LIGHT.relight, 1);
    expect(count(w, 'relight')).toBe(1);
    run(w, 0.2);
    expect(e.x - w.player.x).toBeGreaterThan(130);
  });

  it('gets 1 s shorter per use, down to 3 s', () => {
    const w = quietWorld();
    const times = [];
    for (let i = 0; i < 5; i++) {
      enterLastLight(w);
      times.push(w.player.lastLightTotal);
      dropEmbers(w, w.player.x, w.player.y, 1);
      w.step();
    }
    expect(times).toEqual([6, 5, 4, 3, 3]);
  });

  it('always leaves an ember in reach, inside the arena and off enemies', () => {
    for (let seed = 0; seed < 60; seed++) {
      const w = new World(seed);
      w.spawnTimer = w.bloomTimer = Infinity;
      const corner = seed % 4;
      w.player.x = corner % 2 ? PLAYER.radius : ARENA.width / 2;
      w.player.y = corner > 1 ? PLAYER.radius : ARENA.height / 2;
      const enemies = [];
      for (let i = 0; i < 25; i++) {
        enemies.push(spawnEnemy(w, 'shade', w.rng.range(20, ARENA.width - 20), w.rng.range(20, ARENA.height - 20)));
      }
      enterLastLight(w);
      const glow = nearestGlow(w)!;
      expect(glow.distance).toBeGreaterThan(LAST_LIGHT.emberMin - 5);
      expect(glow.distance).toBeLessThan(LAST_LIGHT.emberMax + 5);
      for (const e of enemies) expect(Math.hypot(e.x - glow.x, e.y - glow.y)).toBeGreaterThan(ENEMIES.shade.radius);
    }
  });

  it('keeps existing embers alive until the state ends', () => {
    const w = quietWorld();
    dropEmbers(w, w.player.x + 400, w.player.y, 1);
    run(w, 9.5);
    enterLastLight(w);
    run(w, 3);
    expect(w.embers.count).toBe(1);
  });
});

describe('dash', () => {
  it('covers its distance, costs light and respects the cooldown', () => {
    const w = quietWorld();
    const x = w.player.x;
    w.commands.moveX = 1;
    w.commands.dash = true;
    run(w, DASH.time);
    expect(w.player.x - x).toBeCloseTo(DASH.distance, 0);
    expect(w.player.light).toBeCloseTo(LIGHT.start - DASH.cost - DASH.time * LIGHT.drain, 4);
    run(w, DASH.cooldown - DASH.time - 0.05);
    expect(count(w, 'dash')).toBe(1);
    run(w, 0.1);
    expect(count(w, 'dash')).toBe(2);
  });

  it('passes through enemies unharmed', () => {
    const w = quietWorld();
    spawnEnemy(w, 'shade', w.player.x + 70, w.player.y);
    w.commands.moveX = 1;
    w.commands.dash = true;
    w.step();
    w.commands.dash = false;
    run(w, DASH.time + 0.1);
    expect(count(w, 'hurt')).toBe(0);
  });

  it('is refused without enough light', () => {
    const w = quietWorld();
    w.player.light = DASH.cost + 0.5;
    w.commands.dash = true;
    w.step();
    expect(count(w, 'dash')).toBe(0);
    expect(count(w, 'empty')).toBe(1);
  });
});

describe('flare', () => {
  it('hurts and pushes enemies in range only, once per cooldown', () => {
    const w = quietWorld();
    spawnEnemy(w, 'shade', w.player.x + 200, w.player.y);
    spawnEnemy(w, 'lurker', w.player.x, w.player.y + 240);
    w.godMode = true; // the survivor would otherwise eat the light for the second flare
    const far = spawnEnemy(w, 'shade', w.player.x - 300, w.player.y);
    w.commands.flare = true;
    run(w, 1);
    expect(count(w, 'flare')).toBe(1);
    expect(w.kills).toBe(2);
    expect(far.hp).toBe(ENEMIES.shade.hp);
    run(w, FLARE.cooldown - 0.9);
    expect(count(w, 'flare')).toBe(2);
  });

  it('is refused when it would leave less than 1 light', () => {
    const w = quietWorld();
    w.player.light = FLARE.cost + 0.9;
    w.commands.flare = true;
    w.step();
    expect(count(w, 'flare')).toBe(0);
    expect(w.player.light).toBeGreaterThan(FLARE.cost);
  });
});

describe('blooms', () => {
  it('grow every 8 s, far from the player, 3 at most', () => {
    const w = new World(4);
    w.spawnTimer = Infinity;
    w.godMode = true;
    run(w, BLOOM.interval - 0.1);
    expect(w.blooms.count).toBe(0);
    run(w, 0.2);
    expect(w.blooms.count).toBe(1);
    run(w, 60);
    expect(w.blooms.count).toBe(BLOOM.max);
    for (let i = 0; i < BLOOM.max; i++) {
      const b = w.blooms.at(i);
      expect(Math.hypot(b.x - w.player.x, b.y - w.player.y)).toBeGreaterThanOrEqual(BLOOM.minPlayerDistance);
    }
  });

  it('restore 12 light once grown', () => {
    const w = quietWorld();
    w.player.light = 50;
    Object.assign(w.blooms.add(), { x: w.player.x, y: w.player.y, age: 0 });
    run(w, BLOOM.growTime - 0.1);
    expect(w.blooms.count).toBe(1);
    run(w, 0.2);
    expect(w.blooms.count).toBe(0);
    expect(w.player.light).toBeGreaterThan(50 + BLOOM.light - 2);
  });
});

describe('moths and lurkers', () => {
  it('a Moth chases bright players and loses interest in dim ones', () => {
    const distanceAfter = (light: number) => {
      const w = quietWorld();
      w.godMode = true;
      w.player.light = light;
      const e = spawnEnemy(w, 'moth', w.player.x + 500, w.player.y);
      e.heading = 0;
      run(w, 2);
      return Math.hypot(e.x - w.player.x, e.y - w.player.y);
    };
    expect(distanceAfter(90)).toBeLessThan(300);
    expect(distanceAfter(MOTH.chaseLight - 5)).toBeGreaterThan(400);
  });

  it('a Lurker stops at the edge of the light and warns before it lunges', () => {
    const w = quietWorld();
    w.player.light = 60;
    const e = spawnEnemy(w, 'lurker', w.player.x + 500, w.player.y);
    while (e.state === 'move' && w.time < 10) w.step();
    expect(e.state).toBe('windup');
    expect(count(w, 'windup')).toBe(1);
    expect(Math.abs(Math.hypot(e.x - w.player.x, e.y - w.player.y) - w.player.radius)).toBeLessThan(50);
    run(w, LURKER.windup - 0.05);
    expect(e.state).toBe('windup');
    run(w, 0.1);
    expect(e.state).toBe('lunge');
    run(w, 1);
    expect(count(w, 'hurt')).toBe(1);
  });

  it('a lunge misses a player who steps aside', () => {
    const w = quietWorld();
    const e = spawnEnemy(w, 'lurker', w.player.x + 400, w.player.y);
    while (e.state !== 'lunge' && w.time < 10) w.step();
    w.commands.moveY = 1;
    while (e.state === 'lunge') w.step();
    expect(count(w, 'hurt')).toBe(0);
  });
});
