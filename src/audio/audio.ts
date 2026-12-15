import { AUDIO } from '../config.ts';
import { Rng } from '../sim/rng.ts';
import type { GameEvent, World } from '../sim/world.ts';
import { Music } from './music.ts';
import type { Mood } from './music.ts';

interface Tone {
  type: OscillatorType;
  from: number; // Hz
  to: number; // Hz
  time: number; // s
  gain: number;
  delay?: number; // s
}

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** Never dropped, even when many sounds play. */
const IMPORTANT = new Set(['hurt', 'death', 'windup', 'surge', 'lastLight', 'relight', 'flare', 'levelUp', 'bossRise', 'bossCharge', 'bossDim', 'bossDown']);

/** All sound is synthesized. Silent until unlock() runs inside a user gesture. */
export class Audio {
  private ctx: AudioContext | null = null;
  /** Game sounds pass through a filter, which closes during Last Light. */
  private out!: AudioNode;
  private filter!: BiquadFilterNode;
  /** Skips the filter: the heartbeat must stay clear. */
  private direct!: AudioNode;
  private effects!: GainNode;
  private musicVolume!: GainNode;
  private music!: Music;
  private volumes = { music: 0.7, effects: 0.8 };
  private askedAt = -Infinity; // ms
  private nextBeat = 0;
  private muffled = false;
  private noiseBuffer!: AudioBuffer;
  private readonly rng = new Rng(Date.now());
  private readonly lastPlayed = new Map<string, number>();
  private voices = 0;
  private combo = 0;
  private lastEmber = -Infinity;

  unlock(): void {
    this.askedAt = performance.now();
    if (this.ctx) {
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const ctx = new AudioContext();
      const volume = ctx.createGain();
      volume.gain.value = AUDIO.volume;
      const limiter = ctx.createDynamicsCompressor();
      volume.connect(limiter).connect(ctx.destination);
      this.effects = ctx.createGain();
      this.effects.connect(volume);
      this.musicVolume = ctx.createGain();
      this.musicVolume.connect(volume);
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = this.rng.range(-1, 1);
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 20000;
      this.filter.connect(this.effects);
      this.out = this.filter;
      this.direct = this.effects;
      this.noiseBuffer = buffer;
      this.music = new Music(ctx, this.musicVolume, buffer);
      this.ctx = ctx;
      this.setVolumes(this.volumes.music, this.volumes.effects);
    } catch {
      // No audio device or support: the game simply stays silent.
    }
  }

  /** Both 0 to 1. Squared, so the slider feels even. */
  setVolumes(music: number, effects: number): void {
    this.volumes = { music, effects };
    if (!this.ctx) return;
    this.musicVolume.gain.setTargetAtTime(music * music * 2.5, this.ctx.currentTime, 0.03);
    this.effects.gain.setTargetAtTime(effects * effects * 1.5, this.ctx.currentTime, 0.03);
  }

  /** Silences everything while the tab is hidden. */
  sleep(hidden: boolean): void {
    if (!this.ctx) return;
    void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** Runs every frame, on every screen. */
  playMusic(mood: Mood): void {
    if (this.ctx?.state === 'running') this.music.update(mood);
  }

  /** A sample for the settings screen. */
  sample(): void {
    if (this.ready) this.tone({ type: 'sine', from: 523, to: 523, time: 0.22, gain: 0.26 }, 0, false);
  }

  /** False while the browser still blocks sound, so notes do not pile up and then play all at once. */
  private get ready(): boolean {
    return this.ctx !== null && (this.ctx.state === 'running' || performance.now() - this.askedAt < 300);
  }

  /** listenerX is the player's position, for panning. */
  handle(e: GameEvent, listenerX: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.ready || !this.allowed(e.type, ctx.currentTime)) return;
    const pan = Math.max(-1, Math.min(1, (e.x - listenerX) / AUDIO.panRange));
    switch (e.type) {
      case 'shot':
        this.tone({ type: 'triangle', from: 880, to: 260, time: 0.11, gain: 0.3 }, pan);
        this.noise(2600, 0.05, 0.16, pan);
        break;
      case 'empty':
        this.tone({ type: 'sine', from: 190, to: 120, time: 0.1, gain: 0.25 }, pan);
        this.noise(700, 0.12, 0.12, pan);
        break;
      case 'blocked':
        this.noise(1800, 0.06, 0.2, pan);
        break;
      case 'hit':
        this.tone({ type: 'square', from: 320, to: 150, time: 0.07, gain: 0.13 }, pan);
        this.noise(1500, 0.05, 0.2, pan);
        break;
      case 'kill':
        this.tone({ type: 'triangle', from: 260, to: 52, time: 0.24, gain: 0.5 }, pan);
        this.noise(900, 0.18, 0.34, pan);
        break;
      case 'ember':
        this.ember(ctx.currentTime, pan);
        break;
      case 'bloom':
        [0, 4, 7, 12].forEach((n, i) => {
          const f = 392 * 2 ** (n / 12);
          this.tone({ type: 'sine', from: f, to: f, time: 0.4, gain: 0.17, delay: i * 0.05 }, pan, false);
        });
        break;
      case 'dash':
        this.noise(3200, 0.16, 0.32, pan);
        this.tone({ type: 'sine', from: 240, to: 620, time: 0.13, gain: 0.16 }, pan);
        break;
      case 'flare':
        this.tone({ type: 'sine', from: 150, to: 34, time: 0.7, gain: 0.9 }, 0);
        this.noise(2400, 0.5, 0.6, 0);
        this.tone({ type: 'triangle', from: 520, to: 1300, time: 0.3, gain: 0.16 }, 0);
        break;
      case 'spark':
        this.tone({ type: 'triangle', from: 1300, to: 700, time: 0.07, gain: 0.1 }, pan);
        break;
      case 'spit':
        this.tone({ type: 'sine', from: 300, to: 90, time: 0.22, gain: 0.4 }, pan);
        this.noise(800, 0.14, 0.25, pan);
        break;
      case 'orbPop':
        this.tone({ type: 'sine', from: 180, to: 420, time: 0.08, gain: 0.22 }, pan);
        this.noise(1400, 0.07, 0.18, pan);
        break;
      case 'explode':
        this.tone({ type: 'sine', from: 170, to: 40, time: 0.32, gain: 0.6 }, pan);
        this.noise(1300, 0.28, 0.5, pan);
        break;
      case 'levelUp':
        [0, 4, 7, 12, 16].forEach((n, i) => {
          const f = 440 * 2 ** (n / 12);
          this.tone({ type: 'triangle', from: f, to: f, time: 0.3, gain: 0.2, delay: i * 0.07 }, 0, false);
        });
        break;
      case 'bossRise':
        [55, 58.3, 82.4].forEach((f, i) =>
          this.tone({ type: 'sawtooth', from: f * 0.7, to: f, time: 2.4, gain: 0.24, delay: i * 0.12 }, pan, false),
        );
        this.noise(300, 2, 0.5, pan);
        break;
      case 'bossRing':
        this.tone({ type: 'sine', from: 210, to: 55, time: 0.35, gain: 0.55 }, pan);
        this.noise(1000, 0.2, 0.3, pan);
        break;
      case 'bossCharge':
        this.tone({ type: 'sawtooth', from: 48, to: 190, time: 0.98, gain: 0.4 }, pan);
        this.tone({ type: 'square', from: 96, to: 380, time: 0.98, gain: 0.09 }, pan);
        break;
      case 'bossSummon':
        this.tone({ type: 'triangle', from: 620, to: 930, time: 0.35, gain: 0.2 }, pan);
        this.tone({ type: 'triangle', from: 660, to: 985, time: 0.35, gain: 0.2, delay: 0.08 }, pan);
        break;
      case 'bossDim':
        this.tone({ type: 'sine', from: 660, to: 70, time: 1.45, gain: 0.45 }, 0, false);
        this.tone({ type: 'triangle', from: 698, to: 74, time: 1.45, gain: 0.2 }, 0, false);
        break;
      case 'bossDown':
        this.tone({ type: 'sine', from: 120, to: 26, time: 1.4, gain: 0.9 }, 0);
        this.noise(1800, 1.1, 0.7, 0);
        break;
      case 'windup':
        if (e.kind === 'snuffer') {
          this.tone({ type: 'sine', from: 140, to: 330, time: 0.45, gain: 0.22 }, pan);
          break;
        }
        // A rising growl, loud enough to find the Lurker by ear.
        this.tone({ type: 'sawtooth', from: 62, to: 150, time: 0.58, gain: 0.34 }, pan);
        this.tone({ type: 'square', from: 93, to: 225, time: 0.58, gain: 0.1 }, pan);
        break;
      case 'surge':
        this.tone({ type: 'sawtooth', from: 73, to: 71, time: 1.8, gain: 0.3 }, 0, false);
        this.tone({ type: 'triangle', from: 110, to: 107, time: 1.8, gain: 0.34 }, 0, false);
        break;
      case 'lastLight':
        this.tone({ type: 'sine', from: 420, to: 60, time: 0.8, gain: 0.5 }, 0, true, this.direct);
        break;
      case 'relight':
        this.relight();
        this.tone({ type: 'sine', from: 90, to: 180, time: 0.4, gain: 0.5 }, 0, true, this.direct);
        break;
      case 'hurt':
        this.tone({ type: 'sawtooth', from: 170, to: 48, time: 0.32, gain: 0.4 }, 0);
        this.noise(500, 0.22, 0.5, 0);
        break;
      case 'death':
        this.tone({ type: 'sine', from: 300, to: 40, time: 1.1, gain: 0.5 }, 0);
        this.noise(420, 0.9, 0.3, 0);
        // Defeat: a short phrase that falls back to the root.
        [15, 12, 7, 0].forEach((n, i) => {
          const f = 146.8 * 2 ** (n / 12);
          this.tone({ type: 'triangle', from: f, to: f, time: 0.5 + i * 0.22, gain: 0.2, delay: 0.25 + i * 0.24 }, 0, false);
        });
        break;
    }
  }

  /** Runs every frame while playing: muffles the world and plays the heartbeat in Last Light. */
  update(w: World): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const p = w.player;
    const inLastLight = p.lastLight > 0;
    if (inLastLight !== this.muffled) {
      this.muffled = inLastLight;
      this.filter.frequency.setTargetAtTime(inLastLight ? AUDIO.muffled : 20000, ctx.currentTime, 0.08);
      this.nextBeat = ctx.currentTime;
    }
    if (!inLastLight || ctx.currentTime < this.nextBeat) return;
    // Beats faster as time runs out.
    this.nextBeat = ctx.currentTime + 0.42 + 0.45 * (p.lastLight / p.lastLightTotal);
    this.tone({ type: 'sine', from: 78, to: 42, time: 0.16, gain: 0.9 }, 0, false, this.direct);
    this.tone({ type: 'sine', from: 66, to: 38, time: 0.18, gain: 0.65, delay: 0.17 }, 0, false, this.direct);
  }

  /** Plays while the dawn spreads. */
  dawn(): void {
    if (!this.ready) return;
    [0, 7, 12, 16, 19, 24].forEach((n, i) => {
      const f = 196 * 2 ** (n / 12);
      this.tone({ type: 'sine', from: f, to: f, time: 2.6 - i * 0.2, gain: 0.2, delay: i * 0.22 }, 0, false);
      this.tone({ type: 'triangle', from: f, to: f, time: 1.8, gain: 0.06, delay: i * 0.22 }, 0, false);
    });
  }

  /** An upgrade was picked. */
  chosen(): void {
    if (!this.ready) return;
    [12, 19].forEach((n, i) => {
      const f = 440 * 2 ** (n / 12);
      this.tone({ type: 'sine', from: f, to: f, time: 0.25, gain: 0.22, delay: i * 0.08 }, 0, false);
    });
  }

  relight(): void {
    if (!this.ready) return;
    [0, 7, 12].forEach((n, i) => {
      const f = 294 * 2 ** (n / 12);
      this.tone({ type: 'sine', from: f, to: f, time: 0.35, gain: 0.16, delay: i * 0.06 }, 0, false, this.direct);
    });
  }

  private allowed(name: string, now: number): boolean {
    if (this.voices >= AUDIO.maxVoices && !IMPORTANT.has(name)) return false;
    if (now - (this.lastPlayed.get(name) ?? -1) < AUDIO.minGap) return false;
    this.lastPlayed.set(name, now);
    return true;
  }

  private ember(now: number, pan: number): void {
    this.combo = now - this.lastEmber < AUDIO.comboReset ? Math.min(this.combo + 1, PENTATONIC.length - 1) : 0;
    this.lastEmber = now;
    const f = 523 * 2 ** (PENTATONIC[this.combo]! / 12);
    // No pitch jitter here: the scale must stay in tune.
    this.tone({ type: 'sine', from: f, to: f, time: 0.22, gain: 0.26 }, pan, false);
    this.tone({ type: 'sine', from: f * 2, to: f * 2, time: 0.12, gain: 0.09 }, pan, false);
  }

  private tone(t: Tone, pan: number, jitter = true, out = this.out): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (t.delay ?? 0);
    const osc = ctx.createOscillator();
    const k = jitter ? 1 + this.rng.range(-AUDIO.pitchJitter, AUDIO.pitchJitter) : 1;
    osc.type = t.type;
    osc.frequency.setValueAtTime(t.from * k, start);
    osc.frequency.exponentialRampToValueAtTime(t.to * k, start + t.time);
    this.play(osc, osc, start, t.time, t.gain, pan, out);
  }

  private noise(cutoff: number, time: number, gain: number, pan: number): void {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.loopStart = this.rng.range(0, 0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff * (1 + this.rng.range(-0.15, 0.15));
    source.connect(filter);
    this.play(source, filter, ctx.currentTime, time, gain, pan);
  }

  private play(
    source: AudioScheduledSourceNode, from: AudioNode, start: number, time: number,
    gain: number, pan: number, out = this.out,
  ): void {
    const ctx = this.ctx!;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + time);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan * 0.8;
    from.connect(envelope).connect(panner).connect(out);
    this.voices++;
    source.onended = () => {
      this.voices--;
      panner.disconnect();
    };
    source.start(start);
    source.stop(start + time + 0.02);
  }
}
