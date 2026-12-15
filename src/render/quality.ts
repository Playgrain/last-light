import { QUALITY } from '../config.ts';

const { levels } = QUALITY;

/**
 * Watches the frame time and draws less when frames run slow.
 * If drawing less does not help, the frame rate is limited by something else
 * (a 30 Hz power-saving mode, for example), so it goes back to full quality.
 */
export class Quality {
  /** 0 is full quality. */
  level = 0;
  private total = 0; // s
  private frames = 0;
  private fullTime = 0; // s per frame that made it leave full quality
  private settled = 0; // s at the current level
  private retries: number = QUALITY.retries;
  private locked = false;

  get current(): (typeof levels)[number] {
    return levels[this.level]!;
  }

  /** Returns true when the level changed. */
  frame(seconds: number): boolean {
    // Long gaps come from a hidden tab or loading, not from drawing.
    if (this.locked || seconds <= 0 || seconds > QUALITY.ignoreAbove) return false;
    this.total += seconds;
    this.settled += seconds;
    if (++this.frames < QUALITY.window) return false;
    const average = this.total / this.frames;
    this.total = this.frames = 0;

    if (average > QUALITY.slow) {
      if (this.level === 0) this.fullTime = average;
      if (this.level < levels.length - 1) return this.change(this.level + 1);
      if (average > this.fullTime * QUALITY.noGain) {
        this.locked = true;
        return this.change(0);
      }
    } else if (this.level > 0 && this.retries > 0 && this.settled > QUALITY.retryAfter) {
      this.retries--;
      return this.change(this.level - 1);
    }
    return false;
  }

  private change(level: number): boolean {
    this.level = level;
    this.settled = 0;
    return true;
  }
}
