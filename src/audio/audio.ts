import { AUDIO } from '../config.ts';
import { Rng } from '../sim/rng.ts';
import type { GameEvent } from '../sim/world.ts';

interface Tone {
  type: OscillatorType;
  from: number; // Hz
  to: number; // Hz
  time: number; // s
  gain: number;
  delay?: number; // s
}

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** All sound is synthesized. Silent until unlock() runs inside a user gesture. */
export class Audio {
  private ctx: AudioContext | null = null;
  private out!: AudioNode;
  private noiseBuffer!: AudioBuffer;
  private readonly rng = new Rng(Date.now());
  private readonly lastPlayed = new Map<string, number>();
  private voices = 0;
  private combo = 0;
  private lastEmber = -Infinity;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const volume = ctx.createGain();
      volume.gain.value = AUDIO.volume;
      const limiter = ctx.createDynamicsCompressor();
      volume.connect(limiter).connect(ctx.destination);
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = this.rng.range(-1, 1);
      this.out = volume;
      this.noiseBuffer = buffer;
      this.ctx = ctx;
    } catch {
      // No audio device or support: the game simply stays silent.
    }
  }

  /** listenerX is the player's position, for panning. */
  handle(e: GameEvent, listenerX: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || !this.allowed(e.type, ctx.currentTime)) return;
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
      case 'hurt':
        this.tone({ type: 'sawtooth', from: 170, to: 48, time: 0.32, gain: 0.4 }, 0);
        this.noise(500, 0.22, 0.5, 0);
        break;
      case 'death':
        this.tone({ type: 'sine', from: 300, to: 40, time: 1.1, gain: 0.5 }, 0);
        this.noise(420, 0.9, 0.3, 0);
        break;
    }
  }

  relight(): void {
    if (!this.ctx) return;
    [0, 7, 12].forEach((n, i) => {
      const f = 294 * 2 ** (n / 12);
      this.tone({ type: 'sine', from: f, to: f, time: 0.35, gain: 0.16, delay: i * 0.06 }, 0);
    });
  }

  private allowed(name: string, now: number): boolean {
    if (this.voices >= AUDIO.maxVoices && name !== 'hurt' && name !== 'death') return false;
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

  private tone(t: Tone, pan: number, jitter = true): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (t.delay ?? 0);
    const osc = ctx.createOscillator();
    const k = jitter ? 1 + this.rng.range(-AUDIO.pitchJitter, AUDIO.pitchJitter) : 1;
    osc.type = t.type;
    osc.frequency.setValueAtTime(t.from * k, start);
    osc.frequency.exponentialRampToValueAtTime(t.to * k, start + t.time);
    this.play(osc, osc, start, t.time, t.gain, pan);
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

  private play(source: AudioScheduledSourceNode, from: AudioNode, start: number, time: number, gain: number, pan: number): void {
    const ctx = this.ctx!;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + time);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan * 0.8;
    from.connect(envelope).connect(panner).connect(this.out);
    this.voices++;
    source.onended = () => {
      this.voices--;
      panner.disconnect();
    };
    source.start(start);
    source.stop(start + time + 0.02);
  }
}
