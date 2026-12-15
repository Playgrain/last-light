import { FEEL } from '../config.ts';
import { Pool } from '../sim/pool.ts';
import { Rng } from '../sim/rng.ts';
import type { GameEvent } from '../sim/world.ts';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  /** Glowing particles are drawn on top of the darkness. */
  glow: boolean;
}

export interface Flash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

const newParticle = (): Particle => ({
  x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: '', glow: false,
});
const newFlash = (): Flash => ({ x: 0, y: 0, radius: 0, life: 0, maxLife: 1 });

/** Visual-only effects. Uses its own random generator, so it never changes gameplay. */
export class Fx {
  readonly rng = new Rng(Date.now());
  readonly particles = new Pool(newParticle);
  readonly flashes = new Pool(newFlash);
  time = 0;
  shake = 0;
  recoil = 0;
  sputter = 0;
  hurt = 0;
  /** Seconds since death, or -1. */
  dead = -1;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  get reducedMotion(): boolean {
    return this.calm.matches;
  }

  reset(): void {
    this.particles.count = this.flashes.count = 0;
    this.shake = this.recoil = this.sputter = this.hurt = 0;
    this.dead = -1;
  }

  handle(e: GameEvent): void {
    switch (e.type) {
      case 'shot':
        this.recoil = 1;
        this.addShake(FEEL.shotShake);
        this.flash(e.x, e.y, 70, 0.07);
        this.burst(e.x, e.y, 3, 220, e.angle, 0.4, '#FFC23D', 2, 0.14, true);
        break;
      case 'empty':
        this.sputter = 1;
        this.burst(e.x, e.y, 3, 50, -Math.PI / 2, 0.8, '#6B5AA8', 4, 0.5, false);
        break;
      case 'blocked':
        this.burst(e.x, e.y, 5, 200, e.angle + Math.PI, 0.9, '#FFC23D', 2, 0.2, true);
        break;
      case 'hit':
        this.flash(e.x, e.y, 60, 0.08);
        this.burst(e.x, e.y, 6, 260, e.angle + Math.PI, 0.8, '#FFF3DC', 2.5, 0.22, true);
        break;
      case 'kill':
        this.addShake(FEEL.killShake);
        this.flash(e.x, e.y, 130, 0.2);
        this.burst(e.x, e.y, 12, 210, e.angle, 1.5, '#3A2A78', 8, 0.5, false);
        this.burst(e.x, e.y, 8, 330, e.angle, 1.1, '#FFC23D', 3, 0.35, true);
        break;
      case 'ember':
        this.flash(e.x, e.y, 60, 0.15);
        this.burst(e.x, e.y, 5, 110, 0, Math.PI, '#FFC23D', 2, 0.3, true);
        break;
      case 'hurt':
        this.hurt = 1;
        this.addShake(FEEL.hurtShake);
        this.burst(e.x, e.y, 14, 320, 0, Math.PI, '#FF4D6D', 3, 0.4, true);
        break;
      case 'death':
        this.dead = 0;
        this.burst(e.x, e.y, 22, 120, 0, Math.PI, '#FFC23D', 2.5, 1.1, true);
        break;
    }
  }

  step(dt: number): void {
    this.time += dt;
    if (this.dead >= 0) this.dead += dt;
    this.shake *= Math.exp(-FEEL.shakeDecay * dt);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.sputter = Math.max(0, this.sputter - dt * 4);
    this.hurt = Math.max(0, this.hurt - dt * 3);
    const drag = Math.exp(-4 * dt);
    for (let i = this.particles.count - 1; i >= 0; i--) {
      const p = this.particles.at(i);
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.removeAt(i);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
    }
    for (let i = this.flashes.count - 1; i >= 0; i--) {
      const f = this.flashes.at(i);
      f.life -= dt;
      if (f.life <= 0) this.flashes.removeAt(i);
    }
  }

  private addShake(amount: number): void {
    const scaled = amount * (this.reducedMotion ? FEEL.reducedMotionShake : 1);
    this.shake = Math.min(FEEL.maxShake, this.shake + scaled);
  }

  private flash(x: number, y: number, radius: number, life: number): void {
    const f = this.flashes.add();
    f.x = x;
    f.y = y;
    f.radius = radius;
    f.life = f.maxLife = life;
  }

  private burst(
    x: number, y: number, count: number, speed: number, angle: number, spread: number,
    color: string, size: number, life: number, glow: boolean,
  ): void {
    for (let i = 0; i < count && this.particles.count < FEEL.maxParticles; i++) {
      const p = this.particles.add();
      const a = angle + this.rng.range(-spread, spread);
      const v = speed * this.rng.range(0.3, 1);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.life = p.maxLife = life * this.rng.range(0.6, 1);
      p.size = size * this.rng.range(0.6, 1.2);
      p.color = color;
      p.glow = glow;
    }
  }
}
