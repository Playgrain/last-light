import { ARENA, BLOOM, BOSS, COLORS, EMBER, ENEMIES, FEEL, FLARE, LIGHT, LURKER, SNUFFER, TRAIL, VIEW } from '../config.ts';
import type { EnemyKind } from '../config.ts';
import { isOnScreen } from '../sim/camera.ts';
import type { Enemy } from '../sim/enemies.ts';
import { fireflyPosition } from '../sim/hazards.ts';
import { nearestGlow } from '../sim/pickups.ts';
import { fireflyCount, maxLight } from '../sim/upgrades.ts';
import type { World } from '../sim/world.ts';
import { drawBoss } from './boss.ts';
import type { Fx } from './fx.ts';
import type { Quality } from './quality.ts';
import { Scenery } from './scenery.ts';
import { coreGlow, dangerGlow, fogSprite, holeSprite, huskGlow, lanternGlow, lurkerGlow, mothGlow, snufferGlow, stamp, warmGlow } from './sprites.ts';
import type { Stage } from './stage.ts';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const EYES: Record<EnemyKind, { color: string; glow: HTMLCanvasElement }> = {
  shade: { color: COLORS.danger, glow: dangerGlow },
  moth: { color: '#FF7AD9', glow: mothGlow },
  lurker: { color: '#FF3B30', glow: lurkerGlow },
  snuffer: { color: '#FFB0C8', glow: snufferGlow },
  husk: { color: '#D65CFF', glow: huskGlow },
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Draw order: scene, darkness layer with holes cut for lights, warm glows,
 * then everything that must be seen in the dark (eyes, embers, bolts).
 */
export class Renderer {
  private readonly g: G;
  private readonly dark = document.createElement('canvas');
  private readonly d: G;
  private readonly stage: Stage;
  private readonly fx: Fx;
  private scenery: Scenery;
  private world: World;
  private alpha = 0;
  private readonly quality: Quality;
  /** On the title screen: where the lantern hangs, in units from the middle of the view. */
  titleLantern: { x: number; y: number } | null = null;

  constructor(stage: Stage, fx: Fx, quality: Quality, world: World) {
    this.quality = quality;
    this.stage = stage;
    this.fx = fx;
    this.g = stage.canvas.getContext('2d', { alpha: false })!;
    this.d = this.dark.getContext('2d')!;
    this.world = world;
    this.scenery = new Scenery(1, world.obstacles);
  }

  setWorld(world: World, seed: number): void {
    this.world = world;
    this.scenery = new Scenery(seed, world.obstacles);
  }

  /** alpha blends from the previous (0) to the current (1) simulation step. */
  draw(alpha: number): void {
    this.alpha = alpha;
    const { g, stage, world: w, fx } = this;
    const p = w.player;
    const px = mix(p.prevX, p.x, alpha);
    const py = mix(p.prevY, p.y, alpha);
    const shakeX = Math.sin(fx.time * 71) * fx.shake;
    const shakeY = Math.cos(fx.time * 83) * fx.shake;
    const left = mix(w.camera.prevX, w.camera.x, alpha) - stage.viewWidth / 2 + shakeX;
    const top = mix(w.camera.prevY, w.camera.y, alpha) - VIEW.height / 2 + shakeY;
    const title = this.titleLantern;
    const radius = title ? this.lanternRadius() * 0.85 : this.lanternRadius();

    g.setTransform(stage.scale, 0, 0, stage.scale, -left * stage.scale, -top * stage.scale);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.scenery.drawGround(g);
    this.scenery.drawObstacles(g);
    this.drawBloomPlants();
    for (let i = 0; i < w.enemies.count; i++) if (!ENEMIES[w.enemies.at(i).kind].flies) this.drawEnemyBody(w.enemies.at(i));
    this.drawStreak();
    if (!title) this.drawPlayer(px, py);
    for (let i = 0; i < w.enemies.count; i++) if (ENEMIES[w.enemies.at(i).kind].flies) this.drawEnemyBody(w.enemies.at(i));
    this.drawParticles(false);
    this.scenery.drawTrees(g);
    if (this.quality.current.glow) this.drawFog();

    const lanternX = title ? w.camera.x + title.x : px + Math.cos(p.aim) * 18;
    const lanternY = title ? w.camera.y + title.y : py + Math.sin(p.aim) * 11 + 4;
    this.drawDarkness(left, top, lanternX, lanternY, radius);

    g.globalCompositeOperation = 'lighter';
    this.drawGlows(lanternX, lanternY, radius);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (w.boss) drawBoss(g, w.boss, mix(w.boss.prevX, w.boss.x, alpha), mix(w.boss.prevY, w.boss.y, alpha), fx.time, fx.settings.reducedFlashing);
    if (fx.settings.highContrast) this.drawOutlines();
    for (let i = 0; i < w.enemies.count; i++) this.drawEyes(w.enemies.at(i));
    if (p.lastLight > 0) this.drawEmberTrail(px, py);
    this.drawEmbers();
    this.drawBloomCores();
    this.drawFires();
    this.drawOrbs();
    if (p.alive) this.drawFireflies(px, py);
    this.drawRings();
    this.drawBolts();
    this.drawParticles(true);
    if (p.alive) this.drawLantern(lanternX, lanternY);
    if (p.lastLight > 0) this.drawCountdown(px, py);
    this.drawBloomGlints(left, top);
    if (w.boss) this.drawBossGlint(left, top);
    if (fx.dawn.reach > 0) this.drawDawn(px, py, lanternX, lanternY);
    if (fx.hurt > 0) this.drawHurtEdge(left, top);
    g.globalAlpha = 1;
  }

  /** The simulated radius plus flicker, sputter and the fade after death. */
  private lanternRadius(): number {
    const { fx, world: w } = this;
    const t = fx.time;
    const p = w.player;
    const radius = mix(p.prevRadius, p.radius, this.alpha);
    if (fx.dead >= 0) return radius * Math.max(0, 1 - fx.dead * 2.6);
    const low = Math.max(0, 1 - p.light / LIGHT.low);
    const strength = (0.012 + low * 0.05) * (fx.settings.reducedFlashing ? 0.3 : 1);
    const flicker = Math.sin(t * 9) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 41.3) * 0.2 * (1 + low);
    // Relighting swells past the final size for a moment.
    return radius * (1 + flicker * strength - fx.sputter * 0.12) + fx.relit * 120;
  }

  private drawDarkness(left: number, top: number, lanternX: number, lanternY: number, radius: number): void {
    const { d, dark, g, stage, fx, world: w, alpha } = this;
    const width = Math.ceil(stage.canvas.width * this.quality.current.darkness);
    const height = Math.ceil(stage.canvas.height * this.quality.current.darkness);
    if (dark.width !== width || dark.height !== height) {
      dark.width = width;
      dark.height = height;
    }
    const s = stage.scale * this.quality.current.darkness;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.globalAlpha = 1;
    d.clearRect(0, 0, width, height);
    // A flare thins the darkness everywhere. It never becomes a white flash.
    // With reduced flashing it only lights the space it reaches.
    const calm = fx.settings.reducedFlashing;
    const lift = calm ? 0 : fx.flareLight * 0.8;
    d.fillStyle = `rgba(11,8,32,${0.96 * (1 - lift)})`;
    d.fillRect(0, 0, width, height);

    d.setTransform(s, 0, 0, s, -left * s, -top * s);
    d.globalCompositeOperation = 'destination-out';
    if (radius > 1) stamp(d, holeSprite, lanternX, lanternY, radius);
    if (calm && fx.flareLight > 0) {
      d.globalAlpha = fx.flareLight * 0.7;
      stamp(d, holeSprite, lanternX, lanternY, FLARE.radius * 1.4);
    }
    d.globalAlpha = 0.7;
    for (let i = 0; i < w.bolts.count; i++) {
      const b = w.bolts.at(i);
      stamp(d, holeSprite, mix(b.prevX, b.x, alpha), mix(b.prevY, b.y, alpha), 75);
    }
    d.globalAlpha = 0.5;
    for (let i = 0; i < w.embers.count; i++) {
      const m = w.embers.at(i);
      stamp(d, holeSprite, mix(m.prevX, m.x, alpha), mix(m.prevY, m.y, alpha), 42);
    }
    for (let i = 0; i < w.blooms.count; i++) {
      const b = w.blooms.at(i);
      d.globalAlpha = 0.75;
      stamp(d, holeSprite, b.x, b.y, 85 * Math.min(1, b.age / BLOOM.growTime));
    }
    if (w.boss) {
      d.globalAlpha = 0.6;
      stamp(d, holeSprite, w.boss.x, w.boss.y, BOSS.radius * 2.6);
    }
    for (let i = 0; i < w.fires.count; i++) {
      const f = w.fires.at(i);
      d.globalAlpha = 0.6 * Math.min(1, f.life * 2);
      stamp(d, holeSprite, f.x, f.y, 70);
    }
    for (let i = 0; i < fx.flashes.count; i++) {
      const f = fx.flashes.at(i);
      d.globalAlpha = 0.8 * (f.life / f.maxLife);
      stamp(d, holeSprite, f.x, f.y, f.radius);
    }

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(dark, 0, 0, stage.canvas.width, stage.canvas.height);
    g.setTransform(stage.scale, 0, 0, stage.scale, -left * stage.scale, -top * stage.scale);
  }

  private drawGlows(lanternX: number, lanternY: number, radius: number): void {
    const { g, fx, world: w, alpha } = this;
    const warmth = 0.2 + 0.2 * Math.min(1, w.player.light / LIGHT.low);
    if (radius > 1) {
      g.globalAlpha = warmth;
      stamp(g, lanternGlow, lanternX, lanternY, radius);
    }
    for (let i = 0; i < w.bolts.count; i++) {
      const b = w.bolts.at(i);
      g.globalAlpha = 0.5;
      stamp(g, warmGlow, mix(b.prevX, b.x, alpha), mix(b.prevY, b.y, alpha), 46);
    }
    for (let i = 0; i < fx.flashes.count; i++) {
      const f = fx.flashes.at(i);
      g.globalAlpha = 0.6 * (f.life / f.maxLife);
      stamp(g, warmGlow, f.x, f.y, f.radius);
    }
  }

  private drawFog(): void {
    const g = this.g;
    const t = this.fx.time;
    g.globalAlpha = 0.4;
    const drift = (i: number) => Math.sin(t * 0.18 + i * 1.7) * 40;
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * ARENA.width + drift(i);
      stamp(g, fogSprite, x, -60, 210);
      stamp(g, fogSprite, x, ARENA.height + 60, 210);
    }
    for (let i = 0; i < 6; i++) {
      const y = (i / 5) * ARENA.height + drift(i + 9);
      stamp(g, fogSprite, -60, y, 210);
      stamp(g, fogSprite, ARENA.width + 60, y, 210);
    }
    g.globalAlpha = 1;
  }

  private drawPlayer(x: number, y: number): void {
    const { g, fx, world: w } = this;
    const p = w.player;
    const speed = Math.hypot(p.vx, p.vy);
    const bob = speed > 20 ? Math.abs(Math.sin(fx.time * 13)) * 3 : Math.sin(fx.time * 2.5) * 0.8;
    const ax = Math.cos(p.aim);
    const ay = Math.sin(p.aim);
    const back = fx.recoil * FEEL.recoil;

    g.fillStyle = 'rgba(11,8,32,0.45)';
    g.beginPath();
    g.ellipse(x, y + 17, 15, 6, 0, 0, TAU);
    g.fill();

    g.save();
    g.translate(x - ax * back, y - ay * back - bob);
    g.rotate((p.vx / 230) * 0.14);
    const blink = fx.settings.reducedFlashing || Math.sin(fx.time * 40) > 0.2;
    if (p.alive && p.invulnerable > 0 && p.dashing <= 0 && blink) g.globalAlpha = 0.45;
    if (!p.alive) g.globalAlpha = 0.6;

    // Cloak, then hood, then the dark face opening turned toward the aim point.
    g.strokeStyle = '#FFF3DC';
    g.lineWidth = 2.5;
    g.fillStyle = '#6A4CC0';
    g.beginPath();
    g.moveTo(0, -20);
    g.bezierCurveTo(13, -18, 13, 2, 17, 17);
    g.quadraticCurveTo(0, 23, -17, 17);
    g.bezierCurveTo(-13, 2, -13, -18, 0, -20);
    g.closePath();
    g.fill();
    g.stroke();
    if (ay > -0.6) {
      g.fillStyle = COLORS.night;
      g.beginPath();
      g.ellipse(ax * 4, -7 + ay * 2, 7, 7.5, 0, 0, TAU);
      g.fill();
      g.fillStyle = COLORS.core;
      g.beginPath();
      g.arc(ax * 6.5 - 2.6, -7 + ay * 3, 1.5, 0, TAU);
      g.arc(ax * 6.5 + 2.6, -7 + ay * 3, 1.5, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  /** A wedge from the start of the dash, widening toward the player. */
  private drawStreak(): void {
    const { x, y, toX, toY, alpha } = this.fx.streak;
    const length = Math.hypot(toX - x, toY - y);
    if (alpha <= 0 || length < 1) return;
    const g = this.g;
    const nx = (-(toY - y) / length) * 13;
    const ny = ((toX - x) / length) * 13;
    g.globalAlpha = alpha * 0.45;
    g.fillStyle = '#B9A6FF';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(toX + nx, toY + ny);
    g.lineTo(toX - nx, toY - ny);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  }

  private drawLantern(x: number, y: number): void {
    const { g, fx, world: w } = this;
    const light = w.player.light / maxLight(w);
    const back = fx.recoil * FEEL.recoil;
    g.save();
    g.translate(x - Math.cos(w.player.aim) * back, y - Math.sin(w.player.aim) * back);
    g.globalCompositeOperation = 'lighter';
    if (w.player.lastLight > 0) g.scale(0.8, 0.8);
    g.globalAlpha = (0.4 + light * 0.3) * (1 - fx.sputter * 0.7);
    stamp(g, warmGlow, 0, 0, 18 + light * 14 + fx.recoil * 10);
    g.globalAlpha *= 0.6;
    stamp(g, coreGlow, 0, 0, 12 + fx.recoil * 6);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = COLORS.lantern;
    g.strokeStyle = '#5A3A10';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(-5, -5, 10, 12, 3);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, -6, 4, Math.PI, 0);
    g.stroke();
    g.fillStyle = COLORS.core;
    g.beginPath();
    g.arc(0, 1.5, 1.6 + light * 1.8, 0, TAU);
    g.fill();
    g.restore();
  }

  private drawEnemyBody(e: Enemy): void {
    const { g, fx, alpha } = this;
    const { highContrast, reducedFlashing } = fx.settings;
    const flash = reducedFlashing ? '#8A72E0' : COLORS.core;
    const r = ENEMIES[e.kind].radius;
    const t = fx.time * 7 + e.phase * TAU;
    g.save();
    g.translate(mix(e.prevX, e.x, alpha), mix(e.prevY, e.y, alpha));
    g.fillStyle = e.flash > 0 ? flash : COLORS.enemy;
    g.strokeStyle = highContrast ? COLORS.core : e.flash > 0 ? flash : '#6A55B8';
    g.lineWidth = highContrast ? 3 : 1.5;
    if (e.kind === 'moth') mothPath(g, r, t);
    else if (e.kind === 'lurker') lurkerPath(g, r, t, e);
    else if (e.kind === 'snuffer') snufferPath(g, r, t);
    else if (e.kind === 'husk') huskPath(g, r, t);
    else shadePath(g, r, t);
    g.fill();
    g.stroke();
    g.restore();
  }

  /** High contrast: whole enemies with a bright outline, also in the dark. */
  private drawOutlines(): void {
    for (let i = 0; i < this.world.enemies.count; i++) this.drawEnemyBody(this.world.enemies.at(i));
  }

  private drawEyes(e: Enemy): void {
    const { g, fx, alpha, world: w } = this;
    const r = ENEMIES[e.kind].radius;
    const { color, glow } = EYES[e.kind];
    const x = mix(e.prevX, e.x, alpha) + e.dirX * r * 0.28;
    let y = mix(e.prevY, e.y, alpha) + e.dirY * r * 0.18;
    if (e.kind === 'shade') y -= r * 0.3;
    if (e.kind === 'lurker') y -= r * 0.1;

    // Eyes burn brighter as the enemy gets close, so near threats stand out.
    const near = Math.max(0, 1 - Math.hypot(e.x - w.player.x, e.y - w.player.y) / 260);
    const windup = e.kind === 'snuffer' ? SNUFFER.windup : LURKER.windup;
    const charge = e.state === 'windup' ? 1 - e.timer / windup : e.state === 'lunge' ? 1 : 0;
    const asleep = e.state === 'recover';
    const blinking = charge === 0 && (asleep || (fx.time * 0.31 + e.phase * 7) % 1 < 0.035);

    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = asleep ? 0.2 : Math.min(1, 0.4 + near * 0.35 + charge * 0.6);
    stamp(g, glow, x, y, r * (1.1 + near * 0.5 + charge * 2.2));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = e.flash > 0 ? COLORS.night : color;
    if (e.kind === 'snuffer') {
      // One round eye that swells before it spits.
      g.beginPath();
      g.ellipse(x, y, r * (0.34 + charge * 0.22), blinking ? 1 : r * (0.34 + charge * 0.22), 0, 0, TAU);
      g.fill();
      g.fillStyle = COLORS.night;
      g.beginPath();
      g.arc(x + e.dirX * 2, y + e.dirY * 2, r * 0.13, 0, TAU);
      g.fill();
      return;
    }
    if (e.kind === 'husk') {
      // Three pairs of eyes: one for each Shade inside.
      for (const [ox, oy] of HUSK_FACES) {
        for (const side of [-1, 1]) {
          g.beginPath();
          g.ellipse(x + ox * r + side * r * 0.15, y + oy * r, r * 0.09, blinking ? 0.8 : r * 0.13, side * -0.35, 0, TAU);
          g.fill();
        }
      }
      return;
    }
    for (const side of [-1, 1]) {
      g.beginPath();
      if (e.kind === 'moth') g.arc(x + side * r * 0.3, y, blinking ? 0.8 : r * 0.21, 0, TAU);
      else if (e.kind === 'lurker') {
        // Long slanted slits that open wide during the wind-up.
        const open = blinking ? 0.8 : r * (0.12 + charge * 0.2);
        g.ellipse(x + side * r * 0.45, y, r * 0.34, open, side * -0.45, 0, TAU);
      } else g.ellipse(x + side * r * 0.36, y, r * 0.2, blinking ? 0.8 : r * 0.28, side * -0.35, 0, TAU);
      g.fill();
    }
  }

  /** Dark balls with a burning rim, visible outside the light. */
  private drawOrbs(): void {
    const { g, fx, world: w, alpha } = this;
    const r = SNUFFER.orbRadius;
    for (let i = 0; i < w.orbs.count; i++) {
      const o = w.orbs.at(i);
      const x = mix(o.prevX, o.x, alpha);
      const y = mix(o.prevY, o.y, alpha);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.6;
      stamp(g, dangerGlow, x, y, r * 2.6 + Math.sin(fx.time * 12 + i) * 2);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = COLORS.night;
      g.strokeStyle = fx.settings.highContrast ? COLORS.core : COLORS.danger;
      g.lineWidth = fx.settings.highContrast ? 4.5 : 3;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.stroke();
    }
  }

  private drawFires(): void {
    const { g, fx, world: w } = this;
    for (let i = 0; i < w.fires.count; i++) {
      const f = w.fires.at(i);
      const k = Math.min(1, f.life * 2);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.5 * k;
      stamp(g, warmGlow, f.x, f.y, TRAIL.radius * 1.5);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.9 * k;
      g.fillStyle = COLORS.lantern;
      for (const side of [-1, 1]) {
        const h = (13 + Math.sin(fx.time * 15 + i * 2 + side) * 5) * k;
        const x = f.x + side * 8;
        g.beginPath();
        g.moveTo(x, f.y - h);
        g.quadraticCurveTo(x + 7, f.y + 2, x, f.y + 7);
        g.quadraticCurveTo(x - 7, f.y + 2, x, f.y - h);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  private drawFireflies(px: number, py: number): void {
    const { g, fx, world: w } = this;
    const awake = w.player.lastLight <= 0;
    for (let i = 0; i < fireflyCount(w); i++) {
      const at = fireflyPosition(w, i);
      const x = at.x - w.player.x + px;
      const y = at.y - w.player.y + py + Math.sin(fx.time * 6 + i) * 3;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = awake ? 0.8 : 0.2;
      stamp(g, warmGlow, x, y, 20);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = awake ? 1 : 0.4;
      g.fillStyle = COLORS.core;
      g.beginPath();
      g.arc(x, y, 3.5, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  private drawBloomPlants(): void {
    const { g, world: w } = this;
    for (let i = 0; i < w.blooms.count; i++) {
      const b = w.blooms.at(i);
      const k = Math.min(1, b.age / BLOOM.growTime);
      g.strokeStyle = '#8A72E0';
      g.lineWidth = 3;
      g.lineCap = 'round';
      for (const lean of [-1, 0, 1]) {
        g.beginPath();
        g.moveTo(b.x, b.y + 14);
        g.quadraticCurveTo(b.x + lean * 4 * k, b.y + 4, b.x + lean * 15 * k, b.y + 8 - Math.abs(lean) * 2 * k);
        g.stroke();
      }
    }
  }

  private drawBloomCores(): void {
    const { g, fx, world: w } = this;
    for (let i = 0; i < w.blooms.count; i++) {
      const b = w.blooms.at(i);
      const k = Math.min(1, b.age / BLOOM.growTime);
      const pulse = 1 + Math.sin(fx.time * 3 + i) * 0.06;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.75 * k;
      stamp(g, warmGlow, b.x, b.y, 62 * k * pulse);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = COLORS.lantern;
      for (let leaf = 0; leaf < 5; leaf++) {
        const a = -Math.PI / 2 + (leaf / 5) * TAU;
        g.beginPath();
        g.ellipse(b.x + Math.cos(a) * 9 * k, b.y + Math.sin(a) * 9 * k, 8.5 * k * pulse, 4.8 * k, a, 0, TAU);
        g.fill();
      }
      g.fillStyle = COLORS.core;
      g.beginPath();
      g.arc(b.x, b.y, 5 * k, 0, TAU);
      g.fill();
    }
  }

  /** A soft light at the edge of the screen for each bloom out of view. */
  private drawBloomGlints(left: number, top: number): void {
    const { g, fx, stage, world: w } = this;
    for (let i = 0; i < w.blooms.count; i++) {
      const b = w.blooms.at(i);
      if (b.age < BLOOM.growTime || isOnScreen(w.camera, b.x, b.y, 0)) continue;
      const { x, y } = edgePoint(left, top, stage.viewWidth, b.x, b.y);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.5 + Math.sin(fx.time * 3 + i) * 0.15;
      stamp(g, warmGlow, x, y, 36);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = COLORS.core;
      g.beginPath();
      g.arc(x, y, 3, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** Shows where the boss is while it is out of view. */
  private drawBossGlint(left: number, top: number): void {
    const { g, fx, stage, world: w } = this;
    const b = w.boss!;
    if (isOnScreen(w.camera, b.x, b.y, -BOSS.radius)) return;
    const { x, y } = edgePoint(left, top, stage.viewWidth, b.x, b.y);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.8 + Math.sin(fx.time * 6) * 0.2;
    stamp(g, dangerGlow, x, y, 70);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  /** The arena in full color, inside a circle that grows from where the boss fell. */
  private drawDawn(px: number, py: number, lanternX: number, lanternY: number): void {
    const { g, fx, world: w } = this;
    const { x, y, reach } = fx.dawn;
    const radius = reach * reach * 2400;
    g.save();
    g.beginPath();
    g.arc(x, y, radius, 0, TAU);
    g.clip();
    this.scenery.drawGround(g, true);
    this.scenery.drawObstacles(g, true);
    this.scenery.drawTrees(g, true);
    this.drawBloomPlants();
    this.drawBloomCores();
    this.drawPlayer(px, py);
    if (w.player.alive) this.drawLantern(lanternX, lanternY);
    // Low morning sun.
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = 0.55;
    g.fillStyle = '#FFC98A';
    g.fillRect(-400, -400, ARENA.width + 800, ARENA.height + 800);
    g.restore();
    this.drawParticles(true);
    if (reach >= 1) return;
    g.globalAlpha = 1 - reach * 0.5;
    g.strokeStyle = COLORS.core;
    g.lineWidth = 14;
    g.beginPath();
    g.arc(x, y, radius, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }

  /** Dots that run from the player toward the ember that can save them. */
  private drawEmberTrail(x: number, y: number): void {
    const { g, fx } = this;
    const glow = nearestGlow(this.world);
    if (!glow) return;
    const dx = (glow.x - x) / (glow.distance || 1);
    const dy = (glow.y - y) / (glow.distance || 1);
    const gap = 26;
    g.fillStyle = COLORS.lantern;
    for (let d = 34 + ((fx.time * 70) % gap); d < glow.distance - 14; d += gap) {
      g.globalAlpha = 0.5 * Math.min(1, (d - 30) / 40);
      g.beginPath();
      g.arc(x + dx * d, y + dy * d, 2.6, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** The Last Light timer, as a closing ring around the player. */
  private drawCountdown(x: number, y: number): void {
    const { g, world: w } = this;
    const left = w.player.lastLight / w.player.lastLightTotal;
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,243,220,0.18)';
    g.beginPath();
    g.arc(x, y, 34, 0, TAU);
    g.stroke();
    g.strokeStyle = w.player.lastLight < 2 ? COLORS.danger : COLORS.core;
    g.beginPath();
    g.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    g.stroke();
  }

  private drawRings(): void {
    const { g, fx } = this;
    for (let i = 0; i < fx.rings.count; i++) {
      const r = fx.rings.at(i);
      const k = r.life / r.maxLife;
      g.globalAlpha = k;
      g.strokeStyle = r.color;
      g.lineWidth = 2 + 10 * k;
      g.beginPath();
      g.arc(r.x, r.y, r.radius * (1 - k * k * k), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  private drawEmbers(): void {
    const { g, fx, world: w, alpha } = this;
    for (let i = 0; i < w.embers.count; i++) {
      const m = w.embers.at(i);
      const ending = m.flying < 0 && m.life < EMBER.blink;
      const visible = ending ? (Math.sin(m.life * 14) > -0.2 ? 1 : 0.2) : 1;
      const x = mix(m.prevX, m.x, alpha);
      const y = mix(m.prevY, m.y, alpha) + Math.sin(fx.time * 4 + i) * 1.5;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.75 * visible;
      stamp(g, warmGlow, x, y, 26 + Math.sin(fx.time * 5 + i) * 3);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = visible;
      // Flame shape: pointed on top, so it never reads as an enemy eye.
      g.fillStyle = COLORS.lantern;
      g.beginPath();
      g.moveTo(x, y - 9);
      g.quadraticCurveTo(x + 7, y + 1, x, y + 6);
      g.quadraticCurveTo(x - 7, y + 1, x, y - 9);
      g.fill();
      g.fillStyle = COLORS.core;
      g.beginPath();
      g.arc(x, y + 1.5, 2.2, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  private drawBolts(): void {
    const { g, world: w, alpha } = this;
    g.lineCap = 'round';
    for (let i = 0; i < w.bolts.count; i++) {
      const b = w.bolts.at(i);
      const x = mix(b.prevX, b.x, alpha);
      const y = mix(b.prevY, b.y, alpha);
      const cx = Math.cos(b.angle);
      const cy = Math.sin(b.angle);
      g.strokeStyle = COLORS.lantern;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - cx * 20, y - cy * 20);
      g.lineTo(x, y);
      g.stroke();
      g.strokeStyle = COLORS.core;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(x - cx * 9, y - cy * 9);
      g.lineTo(x, y);
      g.stroke();
    }
  }

  private drawParticles(glow: boolean): void {
    const { g, fx } = this;
    for (let i = 0; i < fx.particles.count; i++) {
      const p = fx.particles.at(i);
      if (p.glow !== glow) continue;
      const k = p.life / p.maxLife;
      g.globalAlpha = Math.min(1, k * 1.5);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.size * (0.3 + 0.7 * k), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** A red rim instead of a full-screen flash. */
  private drawHurtEdge(left: number, top: number): void {
    const { g, fx, stage } = this;
    const cx = left + stage.viewWidth / 2;
    const cy = top + VIEW.height / 2;
    const gradient = g.createRadialGradient(cx, cy, VIEW.height * 0.45, cx, cy, stage.viewWidth * 0.62);
    gradient.addColorStop(0, 'rgba(255,77,109,0)');
    gradient.addColorStop(1, 'rgba(255,77,109,0.55)');
    g.globalAlpha = fx.hurt * (fx.settings.reducedFlashing ? 0.4 : 1);
    g.fillStyle = gradient;
    g.fillRect(left, top, stage.viewWidth, VIEW.height);
  }
}

/** A tall ghost with two ear-like horns and a ragged hem. */
function shadePath(g: G, r: number, t: number): void {
  const squash = Math.sin(t) * 0.07;
  g.scale(1 - squash, 1 + squash);
  g.beginPath();
  g.moveTo(-r, r);
  g.lineTo(-r * 0.98, -r * 0.4);
  g.lineTo(-r * 0.85, -r * 1.55);
  g.quadraticCurveTo(-r * 0.4, -r * 1.05, 0, -r * 1.05);
  g.quadraticCurveTo(r * 0.4, -r * 1.05, r * 0.85, -r * 1.55);
  g.lineTo(r * 0.98, -r * 0.4);
  g.lineTo(r, r);
  for (let i = 1; i <= 4; i++) {
    const hx = r - (i * r) / 2;
    g.quadraticCurveTo(hx + r / 4, r * 1.45 + Math.sin(t * 1.3 + i) * 3, hx, r * 0.95);
  }
  g.closePath();
}

/** Four fast-beating wings around a small body. */
function mothPath(g: G, r: number, t: number): void {
  const flap = 0.55 + Math.abs(Math.sin(t * 3)) * 0.6;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(0, -r * 0.3);
    g.quadraticCurveTo(side * r * 1.2 * flap, -r * 1.7, side * r * 2 * flap, -r * 0.8);
    g.quadraticCurveTo(side * r * 1.7 * flap, r * 0.1, side * r * 0.3, r * 0.2);
    g.quadraticCurveTo(side * r * 1.5 * flap, r * 0.6, side * r * 1.1 * flap, r * 1.3);
    g.quadraticCurveTo(side * r * 0.5, r * 1.1, 0, r * 0.5);
    g.closePath();
  }
  g.moveTo(r * 0.5, 0);
  g.ellipse(0, 0, r * 0.5, r * 0.8, 0, 0, TAU);
}

/** A low, wide hunter with a spiked back. Crouches to lunge, then stretches. */
function lurkerPath(g: G, r: number, t: number, e: Enemy): void {
  if (e.state === 'windup') {
    g.translate(Math.sin(t * 9) * 1.5, 0);
    g.scale(1.15, 0.78);
  } else if (e.state === 'lunge') {
    const a = Math.atan2(Math.sin(e.heading), Math.abs(Math.cos(e.heading))) * Math.sign(Math.cos(e.heading) || 1);
    g.rotate(a * 0.6);
    g.scale(1.3, 0.85);
  } else g.scale(1, 1 + Math.sin(t * 0.6) * 0.05);
  g.beginPath();
  g.moveTo(-r * 1.5, r * 0.8);
  g.lineTo(-r * 1.25, -r * 0.25);
  for (let i = 0; i < 4; i++) {
    const x = -r * 1.05 + i * r * 0.6;
    g.lineTo(x, -r * (i === 1 || i === 2 ? 1.35 : 1));
    g.lineTo(x + r * 0.3, -r * 0.6);
  }
  g.lineTo(r * 1.5, r * 0.8);
  g.quadraticCurveTo(r * 0.9, r * 0.45, r * 0.6, r * 0.9);
  g.quadraticCurveTo(0, r * 0.5, -r * 0.6, r * 0.9);
  g.quadraticCurveTo(-r * 0.9, r * 0.45, -r * 1.5, r * 0.8);
  g.closePath();
}

/** Where the line from the middle of the screen to a point leaves the screen. */
function edgePoint(left: number, top: number, width: number, x: number, y: number): { x: number; y: number } {
  const cx = left + width / 2;
  const cy = top + VIEW.height / 2;
  const k = Math.min((width / 2 - 16) / Math.abs(x - cx), (VIEW.height / 2 - 16) / Math.abs(y - cy));
  return { x: cx + (x - cx) * k, y: cy + (y - cy) * k };
}

const HUSK_FACES = [[0, -0.5], [-0.42, 0.05], [0.42, 0.05]] as const;

/** A hooded, floating jar shape with drooping arms. */
function snufferPath(g: G, r: number, t: number): void {
  g.translate(0, Math.sin(t * 0.5) * 3);
  g.beginPath();
  g.moveTo(0, -r * 1.5);
  g.quadraticCurveTo(r * 1.25, -r * 0.9, r * 0.95, r * 0.1);
  g.quadraticCurveTo(r * 1.7, r * 0.5, r * 1.35, r * 1.3);
  g.quadraticCurveTo(r * 0.9, r * 0.9, r * 0.55, r * 0.8);
  g.quadraticCurveTo(0, r * 2 + Math.sin(t) * 2, -r * 0.55, r * 0.8);
  g.quadraticCurveTo(-r * 0.9, r * 0.9, -r * 1.35, r * 1.3);
  g.quadraticCurveTo(-r * 1.7, r * 0.5, -r * 0.95, r * 0.1);
  g.quadraticCurveTo(-r * 1.25, -r * 0.9, 0, -r * 1.5);
  g.closePath();
}

/** A heavy boulder of a body that rocks from side to side. */
function huskPath(g: G, r: number, t: number): void {
  g.rotate(Math.sin(t * 0.35) * 0.07);
  g.beginPath();
  g.moveTo(-r * 1.05, r * 0.85);
  g.lineTo(-r * 1.15, -r * 0.1);
  g.lineTo(-r * 0.75, -r * 0.75);
  g.lineTo(-r * 0.2, -r * 1.1);
  g.lineTo(r * 0.4, -r * 1.02);
  g.lineTo(r * 0.95, -r * 0.6);
  g.lineTo(r * 1.15, r * 0.1);
  g.lineTo(r * 1, r * 0.85);
  g.quadraticCurveTo(0, r * 1.15, -r * 1.05, r * 0.85);
  g.closePath();
}
