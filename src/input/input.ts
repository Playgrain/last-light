import { STICK, VIEW } from '../config.ts';
import type { Stage } from '../render/stage.ts';
import type { World } from '../sim/world.ts';
import type { Settings } from '../storage.ts';
import type { Device } from '../ui/lessonText.ts';
import { findTarget } from './autofire.ts';
import { Pad } from './gamepad.ts';
import { Stick } from './touch.ts';

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const DASH_KEYS = new Set(['Space', 'ShiftLeft', 'ShiftRight']);
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

const isControl = (target: EventTarget | null) =>
  target instanceof HTMLButtonElement || target instanceof HTMLInputElement;

/** Keyboard, mouse, touch and gamepad. Uses physical key positions, so WASD works on every layout. */
export class Input {
  readonly pad = new Pad();
  /** What the player used last. */
  device: Device;
  /** Pointer position in view units, or null until it moves. */
  pointer: { x: number; y: number } | null = null;
  private readonly keys = new Set<string>();
  private readonly moveStick: Stick;
  private readonly aimStick: Stick;
  private mouseX = innerWidth * 0.75; // CSS pixels
  private mouseY = innerHeight / 2;
  private firing = false;
  private dashPressed = false;
  private flarePressed = false;
  private readonly stage: Stage;
  private readonly settings: Settings;
  private readonly onDevice: (device: Device) => void;

  constructor(stage: Stage, ui: HTMLElement, settings: Settings, onDevice: (device: Device) => void) {
    this.stage = stage;
    this.settings = settings;
    this.onDevice = onDevice;
    this.moveStick = new Stick(stage, ui);
    this.aimStick = new Stick(stage, ui);
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    onDevice(this.device);
    this.listenToKeys();
    this.listenToMouse();
    this.listenToTouch();
  }

  /** Forgets everything held, so the player never keeps running after losing focus. */
  clear(): void {
    this.keys.clear();
    this.firing = false;
    this.moveStick.release();
    this.aimStick.release();
    this.clearPresses();
  }

  /** Forgets single presses, so the key that starts a run does not also dash. */
  clearPresses(): void {
    this.dashPressed = this.flarePressed = false;
  }

  /** The on-screen buttons. */
  press(skill: 'dash' | 'flare'): void {
    this.use('touch');
    if (skill === 'dash') this.dashPressed = true;
    else this.flarePressed = true;
  }

  /** Reads the gamepad. Call once per frame. */
  poll(now: number): void {
    this.pad.poll(now);
    if (this.pad.used) this.use('pad');
    if (this.pad.dash) this.dashPressed = true;
    if (this.pad.flare) this.flarePressed = true;
  }

  write(w: World): void {
    const c = w.commands;
    c.dash = this.dashPressed;
    c.flare = this.flarePressed;
    this.clearPresses();
    if (this.device === 'keys') this.writeMouse(w);
    else this.writeSticks(w);
  }

  private writeMouse(w: World): void {
    const c = w.commands;
    c.moveX = this.axis(LEFT, RIGHT);
    c.moveY = this.axis(UP, DOWN);
    const { x, y } = this.toView(this.mouseX, this.mouseY);
    c.aimX = w.camera.x + x - w.player.x;
    c.aimY = w.camera.y + y - w.player.y;
    c.fire = this.firing || (this.settings.autoFire && findTarget(w, Math.atan2(c.aimY, c.aimX)) !== null);
  }

  private writeSticks(w: World): void {
    const c = w.commands;
    const touch = this.device === 'touch';
    const move = touch ? deadStick(this.moveStick) : { x: this.pad.moveX, y: this.pad.moveY };
    const aim = touch ? deadStick(this.aimStick) : { x: this.pad.aimX, y: this.pad.aimY };
    c.moveX = move.x;
    c.moveY = move.y;
    const tilt = Math.hypot(aim.x, aim.y);
    c.fire = tilt > STICK.fireFrom;
    if (tilt > 0) {
      c.aimX = aim.x * STICK.aimReach;
      c.aimY = aim.y * STICK.aimReach;
      return;
    }
    // With the aim stick at rest, auto-fire picks the target. Otherwise look where you walk.
    const target = this.settings.autoFire ? findTarget(w, null) : null;
    if (target) {
      c.aimX = target.x - w.player.x;
      c.aimY = target.y - w.player.y;
      c.fire = true;
    } else if (move.x !== 0 || move.y !== 0) {
      c.aimX = move.x * 60;
      c.aimY = move.y * 60;
    } else {
      // Keeps the direction and lets the camera settle on the player.
      c.aimX = Math.cos(w.player.aim);
      c.aimY = Math.sin(w.player.aim);
    }
  }

  private use(device: Device): void {
    if (device === this.device) return;
    this.device = device;
    this.keys.clear();
    this.firing = false;
    this.onDevice(device);
  }

  private listenToKeys(): void {
    addEventListener('keydown', (e) => {
      if (SCROLL_KEYS.has(e.code) && !isControl(e.target)) e.preventDefault();
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.use('keys');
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
  }

  private listenToMouse(): void {
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      // Browsers also send moves when the page changes under a still mouse.
      if (e.movementX !== 0 || e.movementY !== 0) this.use('keys');
      this.track(e);
    });
    // Mouse events, not pointer events: pointerdown stays silent for a second button
    // while the first is held, and the flare must work while shooting.
    addEventListener('mousedown', (e) => {
      if (e.target !== this.stage.canvas) return;
      this.use('keys');
      this.track(e);
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.flarePressed = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private listenToTouch(): void {
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.use('touch');
      this.pointer = this.toView(e.clientX, e.clientY);
      if (e.target !== this.stage.canvas) return;
      e.preventDefault(); // No imitated mouse events.
      const first = e.clientX < innerWidth / 2 ? this.moveStick : this.aimStick;
      if (!first.active) first.start(e);
    });
    addEventListener('pointermove', (e) => {
      this.moveStick.move(e);
      this.aimStick.move(e);
      if (e.pointerType === 'touch') this.pointer = this.toView(e.clientX, e.clientY);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, (e) => {
        this.moveStick.end(e);
        this.aimStick.end(e);
      });
    }
    // Safari zooms with its own gesture events, and ignores the viewport setting.
    for (const type of ['gesturestart', 'dblclick']) addEventListener(type, (e) => e.preventDefault());
  }

  private track(e: MouseEvent): void {
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.pointer = this.toView(e.clientX, e.clientY);
    // Catches a button released outside the window.
    if ((e.buttons & 1) === 0) this.firing = false;
  }

  /** CSS pixels to units from the middle of the view. */
  private toView(x: number, y: number): { x: number; y: number } {
    const { left, top, cssScale, viewWidth } = this.stage;
    return { x: (x - left) / cssScale - viewWidth / 2, y: (y - top) / cssScale - VIEW.height / 2 };
  }

  private axis(negative: string[], positive: string[]): number {
    const held = (codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    return held(positive) - held(negative);
  }
}

const deadStick = (s: Stick) => (Math.hypot(s.x, s.y) > STICK.deadZone ? { x: s.x, y: s.y } : { x: 0, y: 0 });
