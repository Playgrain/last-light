import { BOSS, COLORS, ENEMIES, FEEL, FLARE, LAST_LIGHT, QUALITY, WILDFIRE } from '../config.ts';
import { Pool } from '../sim/pool.ts';
import { Rng } from '../sim/rng.ts';
import type { GameEvent, World } from '../sim/world.ts';
import type { Settings } from '../storage.ts';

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

/** An expanding circle, for the flare and the relight burst. */
export interface Ring extends Flash {
  color: string;
}

const newParticle = (): Particle => ({
  x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: '', glow: false,
});
const newFlash = (): Flash => ({ x: 0, y: 0, radius: 0, life: 0, maxLife: 1 });

const newRing = (): Ring => ({ x: 0, y: 0, radius: 0, life: 0, maxLife: 1, color: '' });

/** Visual-only effects. Uses its own random generator, so it never changes gameplay. */
export class Fx {
  readonly rng = new Rng(Date.now());
  readonly particles = new Pool(newParticle);
  readonly flashes = new Pool(newFlash);
  readonly rings = new Pool(newRing);
  /** The trail of the latest dash. */
  readonly streak = { x: 0, y: 0, toX: 0, toY: 0, alpha: 0 };
  time = 0;
  /** 1 right after a flare, fading to 0. */
  flareLight = 0;
  /** 1 right after relighting, fading to 0. */
  relit = 0;
  /** Share of the arena reached by the dawn, spreading from x, y. */
  readonly dawn = { x: 0, y: 0, reach: 0, rising: false };
  shake = 0;
  recoil = 0;
  sputter = 0;
  hurt = 0;
  /** Seconds since death, or -1. */
  dead = -1;
  /** Most particles at once. */
  maxParticles: number = QUALITY.levels[0]!.particles;
  readonly settings: Settings;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  reset(): void {
    this.particles.count = this.flashes.count = this.rings.count = 0;
    this.flareLight = this.relit = this.streak.alpha = 0;
    this.shake = this.recoil = this.sputter = this.hurt = 0;
    this.dead = -1;
    this.dawn.reach = 0;
    this.dawn.rising = false;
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
        if (ENEMIES[e.kind].heavy) {
          this.addShake(FEEL.killShake);
          this.burst(e.x, e.y, 14, 300, 0, Math.PI, '#3A2A78', 11, 0.7, false);
        }
        break;
      case 'ember':
        this.flash(e.x, e.y, 60, 0.15);
        this.burst(e.x, e.y, 5, 110, 0, Math.PI, '#FFC23D', 2, 0.3, true);
        break;
      case 'bloom':
        this.flash(e.x, e.y, 170, 0.35);
        this.ring(e.x, e.y, 70, 0.35, COLORS.lantern);
        this.burst(e.x, e.y, 16, 200, 0, Math.PI, '#FFC23D', 3, 0.6, true);
        break;
      case 'dash':
        Object.assign(this.streak, { x: e.x, y: e.y, toX: e.x, toY: e.y, alpha: 1 });
        this.burst(e.x, e.y, 10, 190, e.angle + Math.PI, 0.6, '#8A72E0', 5, 0.35, false);
        this.burst(e.x, e.y, 6, 260, e.angle + Math.PI, 0.4, '#FFC23D', 2, 0.3, true);
        break;
      case 'flare':
        this.flareLight = 1;
        this.addShake(FEEL.flareShake);
        this.ring(e.x, e.y, FLARE.radius, 0.4, COLORS.core);
        this.burst(e.x, e.y, 36, 900, 0, Math.PI, '#FFC23D', 4, 0.6, true);
        break;
      case 'spark':
        this.flash(e.x, e.y, 40, 0.08);
        break;
      case 'spit':
        this.burst(e.x, e.y, 6, 120, 0, Math.PI, '#FFB0C8', 2, 0.3, true);
        break;
      case 'orbPop':
        this.burst(e.x, e.y, 8, 170, 0, Math.PI, '#FF4D6D', 2.5, 0.3, true);
        break;
      case 'explode':
        this.addShake(FEEL.killShake);
        this.flash(e.x, e.y, WILDFIRE.radius * 1.6, 0.25);
        this.ring(e.x, e.y, WILDFIRE.radius, 0.3, COLORS.lantern);
        this.burst(e.x, e.y, 18, 420, 0, Math.PI, '#FFC23D', 3.5, 0.4, true);
        break;
      case 'levelUp':
        this.ring(e.x, e.y, 120, 0.5, COLORS.core);
        this.burst(e.x, e.y, 20, 260, 0, Math.PI, '#FFF3DC', 2.5, 0.7, true);
        break;
      case 'bossRise':
        this.addShake(FEEL.hurtShake);
        this.ring(e.x, e.y, 260, 1.2, COLORS.danger);
        break;
      case 'bossRing':
        this.addShake(FEEL.killShake);
        this.ring(e.x, e.y, 120, 0.3, COLORS.lantern);
        break;
      case 'bossSummon':
        this.ring(e.x, e.y, 130, 0.5, '#FF7AD9');
        break;
      case 'bossDim':
        this.ring(e.x, e.y, 320, 1.2, '#6B5AA8');
        break;
      case 'bossCharge':
        break; // The marked lane announces it.
      case 'bossDown':
        this.addShake(FEEL.maxShake);
        this.dawn.x = e.x;
        this.dawn.y = e.y;
        this.ring(e.x, e.y, 420, 1.1, COLORS.core);
        this.flash(e.x, e.y, 420, 0.9);
        this.burst(e.x, e.y, 60, 620, 0, Math.PI, '#FFC23D', 5, 1.2, true);
        this.burst(e.x, e.y, 30, 380, 0, Math.PI, '#FFF3DC', 4, 1.4, true);
        break;
      case 'windup':
        if (e.kind !== 'lurker') break;
        this.burst(e.x, e.y, 6, 90, 0, Math.PI, '#FF3B30', 2.5, 0.5, true);
        break;
      case 'lastLight':
        this.burst(e.x, e.y, 18, 240, 0, Math.PI, '#6B5AA8', 6, 0.8, false);
        break;
      case 'relight':
        this.relit = 1;
        this.addShake(FEEL.killShake);
        this.ring(e.x, e.y, LAST_LIGHT.burstRadius, 0.45, COLORS.lantern);
        this.burst(e.x, e.y, 30, 520, 0, Math.PI, '#FFC23D', 3.5, 0.7, true);
        break;
      case 'surge':
        break; // The HUD and the horn announce it.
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
    this.flareLight = Math.max(0, this.flareLight - dt / FEEL.flareLight);
    const spread = this.dawn.rising ? dt / BOSS.dawnTime : -dt / 1.2;
    this.dawn.reach = Math.max(0, Math.min(1, this.dawn.reach + spread));
    this.streak.alpha = Math.max(0, this.streak.alpha - dt * 4.5);
    this.relit = Math.max(0, this.relit - dt * 1.6);
    for (let i = this.rings.count - 1; i >= 0; i--) {
      const r = this.rings.at(i);
      r.life -= dt;
      if (r.life <= 0) this.rings.removeAt(i);
    }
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

  /** Stretches the dash streak to the player while the dash lasts. */
  follow(w: World): void {
    if (w.player.dashing <= 0) return;
    this.streak.toX = w.player.x;
    this.streak.toY = w.player.y;
    this.streak.alpha = 1;
  }

  private ring(x: number, y: number, radius: number, life: number, color: string): void {
    Object.assign(this.rings.add(), { x, y, radius, life, maxLife: life, color });
  }

  private addShake(amount: number): void {
    const scale = { off: 0, low: FEEL.lowShake, full: 1 }[this.settings.shake];
    this.shake = Math.min(FEEL.maxShake, this.shake + amount * scale);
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
    for (let i = 0; i < count && this.particles.count < this.maxParticles; i++) {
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
