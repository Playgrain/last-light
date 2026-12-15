import { describe, expect, it } from 'vitest';
import { ARENA, EMBER, ENEMIES, LIGHT, PLAYER, SHOT, SIM, SPAWN, VIEW } from '../src/config.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { dropEmbers } from '../src/sim/pickups.ts';
import { lightRadius, loseLight, trySpend } from '../src/sim/player.ts';
import { chooseKind, findSpawnPoint, spawnInterval, surgePhase, trySpawn } from '../src/sim/spawner.ts';
import { World } from '../src/sim/world.ts';

/** An empty arena with no spawns, so each rule is tested alone. */
function quietWorld(seed = 1): World {
  const w = new World(seed);
  w.spawnTimer = Infinity;
  w.obstacles.length = 0;
  return w;
}
const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / SIM.step); i++) w.step();
};
const count = (w: World, type: string) => w.events.filter((e) => e.type === type).length;

describe('light', () => {
  it('drains at the configured rate', () => {
    const w = quietWorld();
    run(w, 10);
    expect(w.player.light).toBeCloseTo(LIGHT.start - 10 * LIGHT.drain, 5);
  });

  it('refuses spending that would leave less than 1 light, and allows exactly 1', () => {
    const w = quietWorld();
    w.player.light = SHOT.cost + LIGHT.minAfterSpend - 0.01;
    expect(trySpend(w, SHOT.cost)).toBe(false);
    expect(w.player.light).toBeCloseTo(SHOT.cost + LIGHT.minAfterSpend - 0.01);
    expect(count(w, 'empty')).toBe(1);
    w.player.light = SHOT.cost + LIGHT.minAfterSpend;
    expect(trySpend(w, SHOT.cost)).toBe(true);
    expect(w.player.light).toBe(LIGHT.minAfterSpend);
  });

  it('never kills through shooting', () => {
    const w = quietWorld();
    w.player.light = 3;
    w.commands.fire = true;
    run(w, 1.5); // the drain alone would end the run at 1.9 s
    expect(w.player.alive).toBe(true);
    expect(count(w, 'shot')).toBe(1);
    expect(count(w, 'empty')).toBeGreaterThan(1);
  });

  it('moves the lantern radius smoothly', () => {
    const w = quietWorld();
    w.player.light = 10;
    w.step();
    expect(w.player.radius).toBeGreaterThan(lightRadius(80));
    run(w, 1.5);
    expect(w.player.radius).toBeCloseTo(lightRadius(w.player.light), 0);
  });
});

describe('player', () => {
  it('reaches full speed in the acceleration time, also on diagonals', () => {
    const w = quietWorld();
    w.commands.moveX = w.commands.moveY = 1;
    run(w, PLAYER.accelTime + SIM.step);
    expect(Math.hypot(w.player.vx, w.player.vy)).toBeCloseTo(PLAYER.speed, 3);
  });

  it('keeps analog speed below full tilt', () => {
    const w = quietWorld();
    w.commands.moveX = 0.5;
    run(w, 0.5);
    expect(w.player.vx).toBeCloseTo(PLAYER.speed / 2, 3);
  });

  it('cannot leave the arena or enter obstacles', () => {
    const w = new World(3);
    w.spawnTimer = Infinity;
    w.godMode = true;
    for (let i = 0; i < 3000; i++) {
      w.commands.moveX = Math.sin(i / 90);
      w.commands.moveY = Math.cos(i / 200);
      w.step();
      for (const o of w.obstacles) {
        expect(Math.hypot(w.player.x - o.x, w.player.y - o.y)).toBeGreaterThan(o.r + PLAYER.radius - 0.5);
      }
      expect(w.player.x).toBeGreaterThanOrEqual(PLAYER.radius);
      expect(w.player.y).toBeLessThanOrEqual(ARENA.height - PLAYER.radius);
    }
  });

  it('fires at the configured rate and pays for each shot', () => {
    const w = quietWorld();
    w.commands.fire = true;
    run(w, 2);
    expect(count(w, 'shot')).toBe(2 * SHOT.rate);
    expect(w.player.light).toBeCloseTo(LIGHT.start - 8 * SHOT.cost - 2 * LIGHT.drain, 5);
  });
});

describe('damage', () => {
  it('takes light once, then protects the player for a moment', () => {
    const w = quietWorld();
    const { x, y } = w.player;
    for (let i = 0; i < 4; i++) spawnEnemy(w, 'shade', x + 10 + i, y);
    run(w, PLAYER.hurtInvulnerable - 0.1);
    expect(count(w, 'hurt')).toBe(1);
    expect(w.player.light).toBeGreaterThan(LIGHT.start - ENEMIES.shade.damage - 1);
  });

  it('can hurt again after the protection ends', () => {
    const w = quietWorld();
    spawnEnemy(w, 'shade', w.player.x + 20, w.player.y);
    run(w, 5);
    expect(count(w, 'hurt')).toBeGreaterThan(1);
  });

  it('names the enemy that took the last light', () => {
    const w = quietWorld();
    w.player.light = 0.001;
    w.step();
    w.player.invulnerable = 0;
    spawnEnemy(w, 'shade', w.player.x + 10, w.player.y);
    run(w, 0.1);
    expect(w.player.alive).toBe(false);
    expect(w.deathCause).toBe('shade');
  });

  it('is ignored in debug god mode', () => {
    const w = quietWorld();
    w.godMode = true;
    loseLight(w, 500, 'dark');
    expect(w.player.alive).toBe(true);
    expect(w.player.light).toBe(LIGHT.minAfterSpend);
  });
});

describe('shades and embers', () => {
  it('a Shade dies after 2 bolts and drops 1 ember', () => {
    const w = quietWorld();
    spawnEnemy(w, 'shade', w.player.x + 200, w.player.y);
    w.commands.fire = true;
    run(w, 0.8);
    expect(count(w, 'hit')).toBe(1);
    expect(w.kills).toBe(1);
    expect(w.embers.count).toBe(1);
  });

  it('Shades move faster outside the light', () => {
    const travel = (light: number) => {
      const w = quietWorld();
      w.player.light = light;
      w.player.radius = lightRadius(light);
      const e = spawnEnemy(w, 'shade', w.player.x + 330, w.player.y);
      run(w, 0.5);
      const from = e.x;
      run(w, 0.4);
      return (from - e.x) / 0.4;
    };
    expect(travel(100)).toBeCloseTo(ENEMIES.shade.speed, -0.5);
    expect(travel(20)).toBeCloseTo(ENEMIES.shade.speed * ENEMIES.shade.darkSpeed, -0.5);
  });

  it('an ember flies in, restores light and never passes the maximum', () => {
    const w = quietWorld();
    w.player.light = 50;
    dropEmbers(w, w.player.x + 50, w.player.y, 1);
    run(w, 1);
    expect(w.embersTaken).toBe(1);
    expect(w.player.light).toBeCloseTo(50 + EMBER.light - LIGHT.drain, 5);
    dropEmbers(w, w.player.x, w.player.y, 40);
    w.step();
    expect(w.player.light).toBeLessThanOrEqual(LIGHT.max);
  });

  it('an ember out of reach fades after its lifetime', () => {
    const w = quietWorld();
    dropEmbers(w, w.player.x + 400, w.player.y, 1);
    run(w, EMBER.life - 0.1);
    expect(w.embers.count).toBe(1);
    run(w, 0.2);
    expect(w.embers.count).toBe(0);
  });

  it('an ember that is flying always catches a running player', () => {
    const w = quietWorld();
    dropEmbers(w, w.player.x - 60, w.player.y, 1);
    w.commands.moveX = 1;
    run(w, 1.5);
    expect(w.embersTaken).toBe(1);
  });
});

describe('arena and spawning', () => {
  it('places obstacles by the rules for many seeds', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { obstacles } = new World(seed);
      expect(obstacles.length).toBeGreaterThanOrEqual(ARENA.obstaclesMin);
      expect(obstacles.length).toBeLessThanOrEqual(ARENA.obstaclesMax);
      for (const o of obstacles) {
        expect(Math.hypot(o.x - ARENA.width / 2, o.y - ARENA.height / 2) - o.r).toBeGreaterThanOrEqual(ARENA.startClear);
      }
    }
  });

  it.each([960, 1280, 1600])('spawns off screen, inside the arena and 300+ units away (view %i wide)', (width) => {
    for (const px of [20, 600, 960, 1900]) {
      for (const py of [20, 600, 1180]) {
        const w = new World(7, width);
        w.player.x = px;
        w.player.y = py;
        w.spawnTimer = Infinity;
        w.godMode = true;
        run(w, 2);
        const r = ENEMIES.shade.radius;
        let found = 0;
        for (let i = 0; i < 100; i++) {
          const at = findSpawnPoint(w, r);
          if (!at) continue;
          found++;
          const offX = Math.abs(at.x - w.camera.x) >= width / 2 + r;
          const offY = Math.abs(at.y - w.camera.y) >= VIEW.height / 2 + r;
          expect(offX || offY).toBe(true);
          expect(Math.hypot(at.x - w.player.x, at.y - w.player.y)).toBeGreaterThanOrEqual(SPAWN.minPlayerDistance);
          expect(at.x).toBeGreaterThanOrEqual(r);
          expect(at.x).toBeLessThanOrEqual(ARENA.width - r);
          expect(at.y).toBeGreaterThanOrEqual(r);
          expect(at.y).toBeLessThanOrEqual(ARENA.height - r);
        }
        expect(found).toBeGreaterThan(95);
      }
    }
  });

  it('speeds up smoothly and stops at the enemy cap', () => {
    expect(spawnInterval(0)).toBe(SPAWN.intervalStart);
    expect(spawnInterval(SPAWN.rampEnd / 2)).toBeCloseTo((SPAWN.intervalStart + SPAWN.intervalEnd) / 2);
    expect(spawnInterval(9999)).toBeCloseTo(SPAWN.intervalEnd);
    const w = quietWorld();
    for (let i = 0; i < 300; i++) trySpawn(w, 'shade');
    expect(w.enemies.count).toBe(SPAWN.maxAlive);
  });

  it('introduces each enemy at its time', () => {
    const w = quietWorld();
    w.time = 59;
    for (let i = 0; i < 50; i++) expect(chooseKind(w)).toBe('shade');
    w.seen.add('shade');
    w.time = 61;
    expect(chooseKind(w)).toBe('moth');
    w.seen.add('moth');
    w.time = 121;
    expect(chooseKind(w)).toBe('lurker');
  });

  it('surges for 10 s each minute, then stays calm for 5 s', () => {
    expect(surgePhase(5)).toBe('normal');
    expect(surgePhase(60)).toBe('surge');
    expect(surgePhase(69.9)).toBe('surge');
    expect(surgePhase(72)).toBe('calm');
    expect(surgePhase(75)).toBe('normal');
    const spawned = (from: number, seconds: number) => {
      const w = new World(5);
      w.godMode = true;
      w.time = from;
      w.spawnTimer = 0;
      run(w, seconds);
      return { n: w.enemies.count, horns: count(w, 'surge') };
    };
    expect(spawned(70.1, 4.5).n).toBe(0);
    const surge = spawned(60, 9.9);
    expect(surge.horns).toBe(1);
    expect(surge.n).toBeGreaterThan(spawned(46, 9.9).n * 1.6);
  });

  it('the same seed and commands give the same run', () => {
    const play = () => {
      const w = new World(42);
      w.commands.fire = true;
      w.commands.moveX = 0.3;
      run(w, 20);
      return [w.player.x, w.player.light, w.kills, w.enemies.count, w.enemies.at(0).x];
    };
    expect(play()).toEqual(play());
  });
});
