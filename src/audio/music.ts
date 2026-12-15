import { BOSS, ENEMIES, LIGHT, MUSIC } from '../config.ts';
import { Rng } from '../sim/rng.ts';
import type { World } from '../sim/world.ts';

export interface Mood {
  /** 0 to 1, how loud. */
  level: number;
  /** 0 to 1, how many layers play. */
  danger: number;
  /** 0 to 1, how open the sound is. Low light muffles it. */
  clarity: number;
  /** Major chords instead of minor ones. */
  dawn: boolean;
}

// Semitones above the root note.
const NIGHT_CHORDS = [[0, 7, 12, 15], [-4, 3, 12, 15], [-7, 5, 8, 12], [-5, 7, 10, 14]];
const DAWN_CHORDS = [[0, 7, 12, 16], [-7, 5, 9, 12], [-3, 4, 12, 16], [-5, 7, 11, 14]];
const NIGHT_NOTES = [24, 27, 29, 31, 34, 36, 39];
const DAWN_NOTES = [24, 26, 28, 31, 33, 36, 38];
const ARPEGGIO = [0, 2, 1, 3];

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** 0 to 1: how threatening the moment is. */
export function dangerLevel(w: World): number {
  if (w.boss) return 1;
  let crowd = 0;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    const d = Math.hypot(e.x - w.player.x, e.y - w.player.y);
    if (d < MUSIC.threatRange) crowd += ENEMIES[e.kind].heavy ? 2 : 1;
  }
  return clamp((crowd / MUSIC.crowd) * 0.75 + (w.surging ? 0.25 : 0) + Math.min(0.2, (w.time / BOSS.at) * 0.2));
}

export const clarityOf = (w: World) => clamp(w.player.light / LIGHT.max);

/** An endless, generated loop: soft chords and bells, then bass, drums and an arpeggio as danger grows. */
export class Music {
  private readonly ctx: AudioContext;
  private readonly rng = new Rng(Date.now());
  private readonly volume: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly echo: DelayNode;
  private readonly noise: AudioBuffer;
  private nextAt = 0; // s, audio clock
  private beat = 0; // eighth notes played
  private danger = 0;
  private chord: number[] = NIGHT_CHORDS[0]!;

  constructor(ctx: AudioContext, out: AudioNode, noise: AudioBuffer) {
    this.ctx = ctx;
    this.noise = noise;
    this.volume = ctx.createGain();
    this.volume.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = MUSIC.closed;
    this.echo = ctx.createDelay(2);
    this.echo.delayTime.value = MUSIC.eighth * 1.5;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    this.echo.connect(feedback).connect(this.echo);
    this.echo.connect(this.filter);
    this.filter.connect(this.volume).connect(out);
  }

  /** Runs every frame. Notes are planned a little ahead, so slow frames cause no gaps. */
  update(mood: Mood): void {
    const now = this.ctx.currentTime;
    this.volume.gain.setTargetAtTime(mood.level, now, mood.level < 0.05 ? 0.15 : 0.6);
    const open = MUSIC.closed * (MUSIC.open / MUSIC.closed) ** clamp(mood.clarity);
    this.filter.frequency.setTargetAtTime(open, now, 0.4);
    // After a pause or a hidden tab, start fresh instead of catching up.
    if (this.nextAt < now) this.nextAt = now + 0.05;
    while (this.nextAt < now + MUSIC.ahead) {
      // Layers come in quickly and leave slowly.
      const k = mood.danger > this.danger ? 0.35 : 0.06;
      this.danger += (mood.danger - this.danger) * k;
      this.eighth(this.nextAt, mood.dawn);
      this.nextAt += MUSIC.eighth;
      this.beat++;
    }
  }

  private eighth(at: number, dawn: boolean): void {
    const inBar = this.beat % 8;
    if (this.beat % 16 === 0) {
      const chords = dawn ? DAWN_CHORDS : NIGHT_CHORDS;
      this.chord = chords[(this.beat / 16) % chords.length]!;
      for (const n of this.chord) {
        this.note('triangle', n, at, MUSIC.eighth * 19, 0.085, 1.6);
        this.note('sine', n + 0.07, at, MUSIC.eighth * 19, 0.07, 2);
      }
    }
    if (this.rng.next() < (inBar % 2 === 0 ? 0.3 : 0.12)) {
      this.note('sine', this.pick(dawn ? DAWN_NOTES : NIGHT_NOTES), at, 1.5, 0.085, 0.01, true);
    }
    if (dawn) return;
    const root = this.chord[0]!;
    const bass = layer(this.danger, 0.15);
    if (bass > 0 && inBar % 2 === 0) this.note('triangle', root, at, 0.42, 0.3 * bass, 0.015);
    const drums = layer(this.danger, 0.4);
    if (drums > 0) {
      if (inBar === 0 || inBar === 3 || inBar === 6) this.drum(at, 0.5 * drums);
      if (inBar % 2 === 1) this.tick(at, 0.09 * drums);
    }
    const run = layer(this.danger, 0.65);
    if (run > 0) {
      for (const half of [0, 1]) {
        const n = this.chord[ARPEGGIO[(this.beat * 2 + half) % 4]!]!;
        this.note('square', n + 12, at + (half * MUSIC.eighth) / 2, 0.15, 0.04 * run, 0.005, half === 1);
      }
    }
  }

  private pick(notes: readonly number[]): number {
    return notes[this.rng.int(0, notes.length - 1)]!;
  }

  private note(type: OscillatorType, semitones: number, at: number, time: number, gain: number, attack: number, echo = false): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = MUSIC.root * 2 ** (semitones / 12);
    this.shape(osc, osc, at, time, gain, attack, echo);
  }

  private drum(at: number, gain: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(105, at);
    osc.frequency.exponentialRampToValueAtTime(44, at + 0.16);
    this.shape(osc, osc, at, 0.26, gain, 0.004);
  }

  private tick(at: number, gain: number): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const high = this.ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 5200;
    source.connect(high);
    this.shape(source, high, at, 0.05, gain, 0.002);
  }

  private shape(source: AudioScheduledSourceNode, from: AudioNode, at: number, time: number, gain: number, attack: number, echo = false): void {
    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.linearRampToValueAtTime(gain, at + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + time);
    from.connect(envelope);
    envelope.connect(this.filter);
    if (echo) envelope.connect(this.echo);
    source.onended = () => envelope.disconnect();
    source.start(at);
    source.stop(at + time + 0.02);
  }
}

/** Fades a layer in over 0.2 of danger above its start. */
const layer = (danger: number, from: number) => clamp((danger - from) / 0.2);
