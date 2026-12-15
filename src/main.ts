import { Audio } from './audio/audio.ts';
import { BOSS, ENEMIES, FEEL, LEVEL, SIM } from './config.ts';
import { Input } from './input/input.ts';
import { Fx } from './render/fx.ts';
import { Renderer } from './render/renderer.ts';
import { Stage } from './render/stage.ts';
import { continueIntoNight } from './sim/boss.ts';
import { chooseUpgrade } from './sim/upgrades.ts';
import { World } from './sim/world.ts';
import { loadBest, recordRun } from './storage.ts';
import type { DebugPanel } from './ui/debug.ts';
import { Screens } from './ui/screens.ts';
import type { ScreenName } from './ui/screens.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const stage = new Stage(document.querySelector<HTMLElement>('#stage')!, canvas);
const input = new Input(stage);
const audio = new Audio();
const fx = new Fx();
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

let state: ScreenName = 'title';
let world = new World(newSeed(), stage.viewWidth);
let debug: DebugPanel | null = null;
let accumulator = 0; // s of simulation owed
let hitStop = 0; // s of freeze left
let diedAt = 0; // ms
let offeredAt = 0; // ms
let dawnTimer = 0; // s since the boss fell
let victoryAt = 0; // ms

const renderer = new Renderer(stage, fx, world);
const screens = new Screens(document.querySelector<HTMLElement>('#ui')!, {
  start: () => {
    if (state === 'over' && !restartAllowed()) return;
    if (state === 'victory' && !victoryReady()) return;
    start();
  },
  resume,
  quit: () => {
    if (state !== 'victory' || victoryReady()) quit();
  },
  goOn,
  choose,
});

const restartAllowed = () => performance.now() - diedAt > FEEL.restartGuard * 1000;

// Keeps a player who is still mashing buttons from skipping the victory screen.
const victoryReady = () => performance.now() - victoryAt > BOSS.victoryGuard * 1000;

function setState(next: ScreenName): void {
  state = next;
  screens.show(next);
}

/** Replaces the world. An abandoned run still counts for the records. */
function newWorld(): void {
  if (state === 'paused') recordRun(world);
  const seed = newSeed();
  world = new World(seed, stage.viewWidth);
  renderer.setWorld(world, seed);
  fx.reset();
  accumulator = hitStop = 0;
  input.clearPresses();
}

function start(): void {
  newWorld();
  audio.unlock();
  audio.relight();
  setState('playing');
}

function quit(): void {
  newWorld();
  screens.showBest(loadBest());
  setState('title');
}

function goOn(): void {
  if (state !== 'victory' || !victoryReady()) return;
  continueIntoNight(world);
  fx.dawn.rising = false;
  input.clearPresses();
  audio.relight();
  setState('playing');
}

/** Freeze, then dawn, then the victory screen. */
function stepDawn(dt: number): void {
  const before = dawnTimer;
  dawnTimer += dt;
  if (before < BOSS.freeze && dawnTimer >= BOSS.freeze) {
    fx.dawn.rising = true;
    audio.dawn();
  }
  if (dawnTimer < BOSS.freeze + BOSS.dawnTime) return;
  state = 'victory';
  victoryAt = performance.now();
  screens.showResults(world, recordRun(world));
}

function pause(): void {
  input.clear();
  if (state !== 'playing') return;
  state = 'paused';
  screens.showPause(world);
}

function offerUpgrades(): void {
  state = 'levelUp';
  offeredAt = performance.now();
  screens.updateHud(world);
  screens.showOffers(world);
}

function choose(index: number): void {
  if (state !== 'levelUp' || performance.now() - offeredAt < LEVEL.choiceGuard * 1000) return;
  if (!chooseUpgrade(world, index)) return;
  audio.chosen();
  input.clearPresses();
  if (world.offers) offerUpgrades();
  else setState('playing');
}

function resume(): void {
  audio.unlock();
  setState('playing');
}

function handleEvents(): void {
  for (const e of world.events) {
    fx.handle(e);
    audio.handle(e, world.player.x);
    if (e.type === 'hurt') hitStop = FEEL.hurtStop;
    if (e.type === 'kill' && ENEMIES[e.kind].heavy) hitStop = Math.max(hitStop, FEEL.heavyStop);
    if (e.type === 'bossDown') {
      dawnTimer = 0;
      setState('dawn');
    }
    if (e.type === 'death') {
      diedAt = performance.now();
      state = 'over';
      screens.showResults(world, recordRun(world));
    }
  }
  world.events.length = 0;
  if (world.offers && state === 'playing') offerUpgrades();
}

let last = performance.now();
function frame(now: number): void {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  const dt = Math.min(elapsed, SIM.step * SIM.maxCatchUpSteps);

  if (state === 'dawn') stepDawn(dt);
  if (state !== 'paused' && !(state === 'dawn' && dawnTimer < BOSS.freeze)) {
    fx.step(dt);
    fx.follow(world);
  }
  if (state === 'playing') {
    if (hitStop > 0) {
      hitStop -= dt;
    } else {
      accumulator += dt;
      world.camera.width = stage.viewWidth;
      while (accumulator >= SIM.step && state === 'playing' && hitStop <= 0) {
        accumulator -= SIM.step;
        input.write(world);
        world.step();
        handleEvents();
      }
    }
    audio.update(world);
    screens.updateHud(world);
  }
  renderer.draw(Math.min(1, accumulator / SIM.step));
  debug?.frame(elapsed);
  requestAnimationFrame(frame);
}

addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.repeat) return;
  const confirm = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
  if (state === 'levelUp') {
    const digit = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (digit) choose(Number(digit[1]) - 1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') screens.moveCardFocus(1);
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') screens.moveCardFocus(-1);
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'playing') pause();
    else if (state === 'paused') resume();
  } else if (confirm && (state === 'title' || state === 'over')) {
    // Stops the focused button from also firing a click.
    e.preventDefault();
    if (state === 'title' || restartAllowed()) start();
  }
});
addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (state === 'over' && e.button === 0 && restartAllowed()) start();
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

screens.showBest(loadBest());
setState('title');
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  void import('./ui/debug.ts').then(({ DebugPanel }) => {
    debug = new DebugPanel(() => world, fx);
    // For automated browser checks.
    Object.assign(window, { lastLight: { world: () => world, state: () => state } });
  });
}
