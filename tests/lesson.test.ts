import { describe, expect, it } from 'vitest';
import { LESSON, LIGHT, SIM } from '../src/config.ts';
import { beginLesson, endLesson, LESSON_STEPS } from '../src/sim/lesson.ts';
import { loseLight } from '../src/sim/player.ts';
import { World } from '../src/sim/world.ts';

function go(w: World, seconds: number, act: () => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds / SIM.step); i++) {
    w.events.length = 0;
    act();
    w.step();
  }
}

describe('the introduction', () => {
  // Many seeds, because rocks and Shades land in different places.
  it.each(Array.from({ length: 30 }, (_, i) => i))('can be finished by following it (seed %i)', (seed) => {
    const w = new World(seed);
    beginLesson(w);
    const c = w.commands;
    const steps = new Set<string>();
    let before = 0; // Shades just before the flare
    go(w, 60, () => {
      // The whole ring must be in reach, even for a player who flares at once.
      if (!w.lesson && before > 0) {
        expect(w.enemies.count).toBe(0);
        before = 0;
      }
      c.moveX = c.moveY = 0;
      c.fire = c.dash = c.flare = false;
      if (!w.lesson) return;
      steps.add(w.lesson.step);
      const target = w.enemies.count > 0 ? w.enemies.at(0) : null;
      if (w.lesson.step === 'move') c.moveX = 1;
      if (w.lesson.step === 'shoot') {
        expect(target).not.toBeNull();
        c.aimX = target!.x - w.player.x;
        c.aimY = target!.y - w.player.y;
        c.fire = Math.hypot(c.aimX, c.aimY) < 300;
      }
      if (w.lesson.step === 'ember' && w.embers.count > 0) {
        c.moveX = w.embers.at(0).x - w.player.x;
        c.moveY = w.embers.at(0).y - w.player.y;
        const d = Math.hypot(c.moveX, c.moveY) || 1;
        c.moveX /= d;
        c.moveY /= d;
      }
      c.dash = w.lesson.step === 'dash';
      if (w.lesson.step === 'flare' && w.lesson.shown < SIM.step / 2) expect(w.enemies.count).toBeGreaterThan(1);
      c.flare = w.lesson.step === 'flare' && w.lesson.shown > 0.2;
      before = w.enemies.count;
    });
    expect([...steps]).toEqual([...LESSON_STEPS]);
    expect(w.lesson).toBeNull();
    expect(w.offers).toBeNull();
    expect(w.time).toBeGreaterThan(0);
  });

  it('waits for the player: no clock, no drain and no death', () => {
    const w = new World(1);
    beginLesson(w);
    go(w, 120);
    expect(w.lesson?.step).toBe('move');
    expect(w.enemies.count).toBe(0);
    expect(w.time).toBe(0);
    expect(w.player.light).toBe(LIGHT.start);
    w.commands.fire = true;
    go(w, 60);
    expect(w.player.light).toBeGreaterThan(LESSON.lightFloor - 2);
    loseLight(w, 1000, 'shade');
    expect(w.player.light).toBe(LESSON.lightFloor);
    expect(w.player.lastLight).toBe(0);
  });

  it('ends as a fresh run', () => {
    const w = new World(1);
    beginLesson(w);
    w.points = w.kills = w.embersTaken = w.levelEmbers = 3;
    w.player.light = 50;
    endLesson(w);
    expect([w.points, w.kills, w.embersTaken, w.levelEmbers, w.score]).toEqual([0, 0, 0, 0, 0]);
    expect(w.player.light).toBe(LIGHT.start);
    go(w, 2);
    expect(w.time).toBeCloseTo(2);
    expect(w.enemies.count).toBeGreaterThan(0);
  });
});
