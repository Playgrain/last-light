import { ARENA, BLOOM, DASH, ENEMIES, LESSON, LIGHT, SIM, SPAWN, VIEW } from '../config.ts';
import { hitsObstacle } from './arena.ts';
import { spawnEnemy } from './enemies.ts';
import type { World } from './world.ts';

export const LESSON_STEPS = ['move', 'shoot', 'ember', 'light', 'dash', 'flare'] as const;
export type LessonStep = (typeof LESSON_STEPS)[number];

/** The playable introduction at the start of the first run. The clock stands still and the lantern cannot go out. */
export interface Lesson {
  step: LessonStep;
  /** Seconds in the current step. */
  shown: number;
  /** Units walked. */
  walked: number;
}

export function beginLesson(w: World): void {
  w.lesson = { step: 'move', shown: 0, walked: 0 };
  w.spawnTimer = w.bloomTimer = Infinity;
}

/** Turns the lesson into a normal run with a full lantern. Nothing from the lesson counts. */
export function endLesson(w: World): void {
  if (!w.lesson) return;
  w.lesson = null;
  w.spawnTimer = SPAWN.first;
  w.bloomTimer = BLOOM.interval;
  w.player.light = LIGHT.start;
  w.points = w.kills = w.embersTaken = w.levelEmbers = 0;
}

/** Runs at the end of each world step, while the events of that step are still in the list. */
export function stepLesson(w: World): void {
  const { lesson, player: p } = w;
  if (!lesson) return;
  lesson.shown += SIM.step;
  lesson.walked += Math.hypot(p.x - p.prevX, p.y - p.prevY);
  if (!isDone(w, lesson)) return;
  const next = LESSON_STEPS[LESSON_STEPS.indexOf(lesson.step) + 1];
  if (!next) {
    endLesson(w);
    return;
  }
  lesson.step = next;
  lesson.shown = 0;
  if (next === 'shoot') addShades(w, 1, LESSON.shadeDistance);
  if (next === 'flare') addShades(w, LESSON.ring, LESSON.ringDistance);
}

function isDone(w: World, { step, shown, walked }: Lesson): boolean {
  if (step === 'move') return walked >= LESSON.walk;
  if (step === 'shoot') return w.kills > 0;
  if (step === 'ember') return w.embersTaken > 0 && shown >= LESSON.minimum;
  if (step === 'light') return shown >= LESSON.read;
  if (step === 'flare') return w.events.some((e) => e.type === 'flare');
  // A dash that began in this step and has ended, so the ring of Shades forms where the player stops.
  const { dashing, dashCooldown } = w.player;
  return dashCooldown > 0 && dashing <= 0 && DASH.cooldown - dashCooldown < shown;
}

/** Places Shades evenly around the player, skipping spots that are blocked or out of view. */
function addShades(w: World, count: number, distance: number): void {
  const { radius } = ENEMIES.shade;
  const { camera: cam, player: p } = w;
  const tries = 16;
  let placed = 0;
  for (let i = 0; i < tries && placed < count; i++) {
    // Goes around in quarter turns, then fills in the angles between them.
    const angle = ((i % 4) / 4 + Math.floor(i / 4) / tries) * Math.PI * 2;
    const x = p.x + Math.cos(angle) * distance;
    const y = p.y + Math.sin(angle) * distance;
    const inArena = x > radius && y > radius && x < ARENA.width - radius && y < ARENA.height - radius;
    const inView = Math.abs(x - cam.x) < cam.width / 2 && Math.abs(y - cam.y) < VIEW.height / 2;
    if (!inArena || !inView || hitsObstacle(x, y, radius, w.obstacles)) continue;
    spawnEnemy(w, 'shade', x, y);
    placed++;
  }
  // Boxed in on every side: the arena center is always free.
  if (placed === 0) spawnEnemy(w, 'shade', ARENA.width / 2, ARENA.height / 2);
}
