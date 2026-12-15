import { describe, expect, it } from 'vitest';
import { dangerLevel } from '../src/audio/music.ts';
import { AUTO_FIRE, HINTS, QUALITY, SIM } from '../src/config.ts';
import { findTarget } from '../src/input/autofire.ts';
import { deadZone } from '../src/input/gamepad.ts';
import { Quality } from '../src/render/quality.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { World } from '../src/sim/world.ts';
import { loadBest, loadHints, loadSettings, recordRun, saveHints, saveSettings } from '../src/storage.ts';
import { Hints } from '../src/ui/hints.ts';

function fake(initial: string | null = null): () => Storage {
  let data = initial;
  const storage = { getItem: () => data, setItem: (_: string, v: string) => (data = v) };
  return () => storage as unknown as Storage;
}
function quietWorld(): World {
  const w = new World(1);
  w.spawnTimer = w.bloomTimer = Infinity;
  w.obstacles.length = 0;
  return w;
}

describe('settings', () => {
  it('keeps settings, hints and records apart', () => {
    const storage = fake();
    const settings = loadSettings(false, storage);
    settings.music = 0.2;
    settings.shake = 'off';
    settings.autoFire = true;
    saveSettings(settings, storage);
    saveHints(3, storage);
    recordRun({ time: 60, score: 700 }, storage);
    expect(loadSettings(false, storage)).toEqual(settings);
    expect(loadHints(storage)).toBe(3);
    expect(loadBest(storage)).toEqual({ time: 60, score: 700 });
  });

  it('starts calm when the system asks for reduced motion, but the player decides', () => {
    expect(loadSettings(true, fake())).toMatchObject({ reducedFlashing: true, shake: 'low' });
    expect(loadSettings(false, fake())).toMatchObject({ reducedFlashing: false, shake: 'full' });
    const storage = fake('{"settings":{"reducedFlashing":false,"shake":"full"}}');
    expect(loadSettings(true, storage)).toMatchObject({ reducedFlashing: false, shake: 'full' });
  });

  it('repairs corrupt settings', () => {
    const normal = loadSettings(false, fake());
    for (const data of ['{', 'null', '7', '{"settings":null}', '{"settings":4}', '{"settings":{"music":"x","shake":9,"autoFire":1}}']) {
      expect(loadSettings(false, fake(data))).toEqual(normal);
    }
    expect(loadSettings(false, fake('{"settings":{"music":40,"effects":-2}}'))).toMatchObject({ music: 1, effects: 0 });
    expect(loadHints(fake('{"hints":"many"}'))).toBe(0);
  });
});

describe('automatic quality', () => {
  const feed = (q: Quality, ms: number, seconds: number) => {
    for (let t = 0; t < seconds; t += ms / 1000) q.frame(ms / 1000);
  };

  it('stays at full quality at 60 fps and ignores single long frames', () => {
    const q = new Quality();
    for (let i = 0; i < 2000; i++) q.frame(i % 500 === 0 ? 3 : 1 / 60);
    expect(q.level).toBe(0);
  });

  it('steps down while slow and stops when fast enough', () => {
    const q = new Quality();
    feed(q, 30, 2.8);
    expect(q.level).toBe(1);
    feed(q, 16.7, 20);
    expect(q.level).toBe(1);
  });

  it('goes back to full quality when drawing less does not help', () => {
    const q = new Quality();
    feed(q, 33.3, 30);
    expect(q.level).toBe(0);
  });

  it('tries to go back up only a few times', () => {
    const q = new Quality();
    let changes = 0;
    for (let t = 0; t < 900; ) {
      const dt = q.level === 0 ? 0.03 : 1 / 60;
      t += dt;
      if (q.frame(dt)) changes++;
    }
    expect(q.level).toBe(1);
    expect(changes).toBe(1 + QUALITY.retries * 2);
  });
});

describe('auto-fire', () => {
  it('shoots only at targets in the sights', () => {
    const w = quietWorld();
    const { x, y } = w.player;
    spawnEnemy(w, 'shade', x + 200, y);
    expect(findTarget(w, 0)).toMatchObject({ x: x + 200, y });
    expect(findTarget(w, 0.5)).toBeNull();
    expect(findTarget(w, Math.PI)).toBeNull();
  });

  it('picks the nearest target in clear view', () => {
    const w = quietWorld();
    const { x, y } = w.player;
    spawnEnemy(w, 'shade', x + 120, y);
    spawnEnemy(w, 'shade', x, y - 220);
    expect(findTarget(w, null)).toMatchObject({ x: x + 120 });
    w.obstacles.push({ x: x + 60, y, r: 20, kind: 'rock' });
    expect(findTarget(w, null)).toMatchObject({ y: y - 220 });
  });

  it('does not waste light on distant enemies', () => {
    const w = quietWorld();
    spawnEnemy(w, 'shade', w.player.x + AUTO_FIRE.range + 60, w.player.y);
    expect(findTarget(w, null)).toBeNull();
  });
});

describe('first-run hints', () => {
  it('moves on when each action is done', () => {
    const w = quietWorld();
    const h = new Hints(0);
    const go = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / SIM.step); i++) {
        w.step();
        h.step(w, SIM.step);
        w.events.length = 0;
      }
    };
    go(3);
    expect(h.text('keys')).toContain('WASD');
    expect(h.text('pad')).toContain('stick');
    w.commands.moveX = 1;
    go(1);
    expect(h.done).toBe(1);
    w.commands.fire = true;
    go(1);
    expect(h.text('touch')).toBe('Shooting burns your light');
    w.commands.fire = false;
    go(HINTS.read + 0.1);
    expect(h.done).toBe(3);
    w.embersTaken = 1;
    go(HINTS.minimum + 0.1);
    expect(h.done).toBe(4);
    w.commands.dash = true;
    go(0.1);
    expect(h.finished).toBe(true);
    expect(h.text('keys')).toBe('');
  });

  it('stays finished on later runs', () => {
    expect(new Hints(99).finished).toBe(true);
  });
});

describe('sticks and music', () => {
  it('ignores small tilts and never exceeds full tilt', () => {
    expect(deadZone(0.1, 0.1)).toEqual([0, 0]);
    expect(deadZone(NaN, 0)).toEqual([0, 0]);
    expect(Math.hypot(...deadZone(1, 1))).toBeCloseTo(1);
    expect(deadZone(0.5, 0)[0]).toBeLessThan(0.5);
  });

  it('gains danger with a crowd and is highest at the boss', () => {
    const w = quietWorld();
    expect(dangerLevel(w)).toBe(0);
    for (let i = 0; i < 10; i++) spawnEnemy(w, 'shade', w.player.x + 100 + i * 20, w.player.y);
    const crowd = dangerLevel(w);
    expect(crowd).toBeGreaterThan(0.3);
    w.surging = true;
    expect(dangerLevel(w)).toBeGreaterThan(crowd);
  });
});
