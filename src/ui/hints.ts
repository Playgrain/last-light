import { HINTS } from '../config.ts';
import type { World } from '../sim/world.ts';

export type Device = 'keys' | 'touch' | 'pad';

const STEPS: Record<Device, string>[] = [
  { keys: 'WASD or arrows to move', touch: 'Drag on the left to move', pad: 'Left stick to move' },
  { keys: 'Hold the left mouse button to shoot', touch: 'Drag on the right to aim and shoot', pad: 'Tilt the right stick to shoot' },
  same('Shooting burns your light'),
  same('Defeat enemies and collect their embers'),
  { keys: 'Space to dash through danger', touch: 'Tap Dash to slip through danger', pad: 'A to dash through danger' },
];

function same(text: string): Record<Device, string> {
  return { keys: text, touch: text, pad: text };
}

/** Teaches the first run, one thing at a time. A hint goes away once its action is done. */
export class Hints {
  /** Finished steps. */
  done: number;
  private walked = 0; // u
  private shots = 0;
  private shown = 0; // s the current hint has been up

  constructor(done: number) {
    this.done = Math.min(done, STEPS.length);
  }

  get finished(): boolean {
    return this.done >= STEPS.length;
  }

  text(device: Device): string {
    return STEPS[this.done]?.[device] ?? '';
  }

  /** Call once per simulation step, before the events are cleared. Returns true when a hint was completed. */
  step(w: World, dt: number): boolean {
    if (this.finished) return false;
    const p = w.player;
    this.shown += dt;
    this.walked += Math.hypot(p.x - p.prevX, p.y - p.prevY);
    const dashed = w.events.some((e) => e.type === 'dash');
    for (const e of w.events) if (e.type === 'shot') this.shots++;
    const complete = [
      this.walked >= HINTS.walk,
      this.shots >= HINTS.shots,
      this.shown >= HINTS.read,
      w.embersTaken > 0 && this.shown >= HINTS.minimum,
      dashed,
    ][this.done];
    if (!complete) return false;
    this.done++;
    this.shown = 0;
    return true;
  }
}
