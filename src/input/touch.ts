import { STICK } from '../config.ts';
import type { Stage } from '../render/stage.ts';

/** A virtual stick that appears where the thumb lands. */
export class Stick {
  /** Tilt, -1 to 1 on each axis. */
  x = 0;
  y = 0;
  private pointer = -1;
  private originX = 0; // CSS pixels
  private originY = 0;
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly stage: Stage;

  constructor(stage: Stage, parent: HTMLElement) {
    this.stage = stage;
    this.base.className = 'stick';
    this.base.hidden = true;
    this.base.append(this.knob);
    parent.append(this.base);
  }

  get active(): boolean {
    return this.pointer >= 0;
  }

  start(e: PointerEvent): void {
    this.pointer = e.pointerId;
    this.originX = e.clientX;
    this.originY = e.clientY;
    this.x = this.y = 0;
    this.draw();
  }

  move(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    const reach = STICK.radius * this.stage.cssScale;
    const dx = e.clientX - this.originX;
    const dy = e.clientY - this.originY;
    const distance = Math.hypot(dx, dy);
    if (distance > reach) {
      // The base follows the thumb, so turning around is always quick.
      this.originX = e.clientX - (dx / distance) * reach;
      this.originY = e.clientY - (dy / distance) * reach;
    }
    const k = 1 / Math.max(reach, distance);
    this.x = dx * k;
    this.y = dy * k;
    this.draw();
  }

  end(e: PointerEvent): void {
    if (e.pointerId === this.pointer) this.release();
  }

  release(): void {
    this.pointer = -1;
    this.x = this.y = 0;
    this.base.hidden = true;
  }

  private draw(): void {
    const { stage } = this;
    this.base.hidden = false;
    this.base.style.left = `${this.originX - stage.left}px`;
    this.base.style.top = `${this.originY - stage.top}px`;
    const reach = STICK.radius * stage.cssScale;
    this.knob.style.transform = `translate(${this.x * reach}px, ${this.y * reach}px)`;
  }
}
