import type { LessonStep } from '../sim/lesson.ts';

export type Device = 'keys' | 'touch' | 'pad';

const TEXT: Record<LessonStep, Record<Device, string>> = {
  move: { keys: 'Move with WASD or the arrow keys', touch: 'Drag on the left side to move', pad: 'Move with the left stick' },
  shoot: {
    keys: 'A Shade is coming. Aim with the mouse and hold the left button to shoot',
    touch: 'A Shade is coming. Drag on the right side to aim and shoot',
    pad: 'A Shade is coming. Aim and shoot with the right stick',
  },
  ember: same('It dropped an ember. Walk over it to win back light'),
  light: same('Light is your health, your sight and your ammo. Every shot burns some, so make it count'),
  dash: { keys: 'Press Space to dash through danger', touch: 'Tap Dash to slip through danger', pad: 'Press A to dash through danger' },
  flare: {
    keys: 'Surrounded! Press E or right-click to flare. It costs a lot of light',
    touch: 'Surrounded! Tap Flare. It costs a lot of light',
    pad: 'Surrounded! Press X to flare. It costs a lot of light',
  },
};

function same(text: string): Record<Device, string> {
  return { keys: text, touch: text, pad: text };
}

export const lessonText = (step: LessonStep, device: Device): string => TEXT[step][device];
export const READY = 'You are ready. Survive until dawn';
