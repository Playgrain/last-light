import { STICK } from '../config.ts';

export type MenuPress = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause';

// Positions in the "standard" gamepad mapping.
const A = 0, B = 1, X = 2, LEFT_TRIGGER = 6, RIGHT_TRIGGER = 7, START = 9;
const DIRECTIONS = [['up', 12], ['down', 13], ['left', 14], ['right', 15]] as const;

/** Reads the first connected gamepad once per frame. */
export class Pad {
  moveX = 0;
  moveY = 0;
  aimX = 0;
  aimY = 0;
  dash = false; // pressed this frame
  flare = false; // pressed this frame
  /** Menu presses of this frame. */
  readonly menu: MenuPress[] = [];
  /** Something was touched this frame. */
  used = false;
  private readonly held = new Map<string, boolean>();
  private direction = '';
  private repeatAt = 0; // ms

  poll(now: number): void {
    this.menu.length = 0;
    this.dash = this.flare = this.used = false;
    const pad = connected();
    if (!pad) {
      this.moveX = this.moveY = this.aimX = this.aimY = 0;
      this.held.clear();
      return;
    }
    [this.moveX, this.moveY] = deadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    [this.aimX, this.aimY] = deadZone(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    const down = (i: number) => (pad.buttons[i]?.value ?? 0) > STICK.triggerFrom || pad.buttons[i]?.pressed === true;
    const pressed = (name: string, isDown: boolean) => {
      const before = this.held.get(name) ?? false;
      this.held.set(name, isDown);
      return isDown && !before;
    };
    const a = pressed('a', down(A));
    this.dash = pressed('rightTrigger', down(RIGHT_TRIGGER)) || a;
    const x = pressed('x', down(X));
    this.flare = pressed('leftTrigger', down(LEFT_TRIGGER)) || x;
    if (a) this.menu.push('confirm');
    if (pressed('b', down(B))) this.menu.push('back');
    if (pressed('start', down(START))) this.menu.push('pause');
    this.readDirection(now, down);
    this.used = this.menu.length > 0 || this.dash || this.flare || [this.moveX, this.moveY, this.aimX, this.aimY].some((v) => v !== 0);
  }

  /** The D-pad or a strongly tilted left stick, repeating while held. */
  private readDirection(now: number, down: (i: number) => boolean): void {
    let direction: MenuPress | '' = DIRECTIONS.find(([, button]) => down(button))?.[0] ?? '';
    if (!direction && Math.hypot(this.moveX, this.moveY) > 0.6) {
      if (Math.abs(this.moveX) > Math.abs(this.moveY)) direction = this.moveX > 0 ? 'right' : 'left';
      else direction = this.moveY > 0 ? 'down' : 'up';
    }
    const isNew = direction !== this.direction;
    this.direction = direction;
    if (!direction || (!isNew && now < this.repeatAt)) return;
    this.repeatAt = now + (isNew ? STICK.repeatFirst : STICK.repeatNext) * 1000;
    this.menu.push(direction);
  }
}

function connected(): Gamepad | null {
  try {
    return navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard') ?? null;
  } catch {
    return null; // Blocked by the page's permissions.
  }
}

/** Ignores small tilts, then scales the rest from 0 to 1. */
export function deadZone(x: number, y: number): [number, number] {
  const tilt = Math.hypot(x, y);
  if (!(tilt > STICK.deadZone)) return [0, 0];
  const k = Math.min(1, (tilt - STICK.deadZone) / (1 - STICK.deadZone)) / tilt;
  return [x * k, y * k];
}
