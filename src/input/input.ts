import type { Stage } from '../render/stage.ts';
import type { World } from '../sim/world.ts';
import { VIEW } from '../config.ts';

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const DASH_KEYS = new Set(['Space', 'ShiftLeft', 'ShiftRight']);
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

/** Keyboard and mouse. Uses physical key positions, so WASD works on every layout. */
export class Input {
  private readonly keys = new Set<string>();
  private mouseX = innerWidth * 0.75; // CSS pixels
  private mouseY = innerHeight / 2;
  private firing = false;
  private dashPressed = false;
  private flarePressed = false;
  private readonly stage: Stage;

  constructor(stage: Stage) {
    this.stage = stage;
    addEventListener('keydown', (e) => {
      if (SCROLL_KEYS.has(e.code) && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.keys.add(e.code);
      if (e.repeat) return;
      if (DASH_KEYS.has(e.code)) this.dashPressed = true;
      if (e.code === 'KeyE') this.flarePressed = true;
    });
    addEventListener('keyup', (e) => {
      // macOS swallows keyup events while Cmd is held, so drop everything when it is released.
      if (e.code === 'MetaLeft' || e.code === 'MetaRight') this.keys.clear();
      this.keys.delete(e.code);
    });
    addEventListener('pointermove', (e) => this.track(e));
    // Mouse events, not pointer events: pointerdown stays silent for a second button
    // while the first is held, and the flare must work while shooting.
    addEventListener('mousedown', (e) => {
      this.track(e);
      if (e.target !== stage.canvas) return;
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.flarePressed = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Forgets everything held, so the player never keeps running after losing focus. */
  clear(): void {
    this.keys.clear();
    this.firing = false;
    this.clearPresses();
  }

  /** Forgets single presses, so the key that starts a run does not also dash. */
  clearPresses(): void {
    this.dashPressed = this.flarePressed = false;
  }

  write(w: World): void {
    const c = w.commands;
    c.moveX = this.axis(LEFT, RIGHT);
    c.moveY = this.axis(UP, DOWN);
    const x = (this.mouseX - this.stage.left) / this.stage.cssScale - this.stage.viewWidth / 2;
    const y = (this.mouseY - this.stage.top) / this.stage.cssScale - VIEW.height / 2;
    c.aimX = w.camera.x + x - w.player.x;
    c.aimY = w.camera.y + y - w.player.y;
    c.fire = this.firing;
    c.dash = this.dashPressed;
    c.flare = this.flarePressed;
    this.clearPresses();
  }

  private track(e: MouseEvent): void {
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    // Catches a button released outside the window.
    if ((e.buttons & 1) === 0) this.firing = false;
  }

  private axis(negative: string[], positive: string[]): number {
    const held = (codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    return held(positive) - held(negative);
  }
}
