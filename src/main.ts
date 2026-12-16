import { Audio } from './audio/audio.ts';
import { clarityOf, dangerLevel } from './audio/music.ts';
import type { Mood } from './audio/music.ts';
import { BOSS, ENEMIES, FEEL, LESSON, LEVEL, MUSIC, SIM, VIEW } from './config.ts';
import type { EnemyKind } from './config.ts';
import { Input } from './input/input.ts';
import { Fx } from './render/fx.ts';
import { Quality } from './render/quality.ts';
import { Renderer } from './render/renderer.ts';
import { Stage } from './render/stage.ts';
import { continueIntoNight } from './sim/boss.ts';
import { spawnEnemy } from './sim/enemies.ts';
import { beginLesson, endLesson } from './sim/lesson.ts';
import { chooseUpgrade } from './sim/upgrades.ts';
import { World } from './sim/world.ts';
import { loadBest, loadSettings, loadTaught, recordRun, saveSettings, saveTaught } from './storage.ts';
import type { DebugPanel } from './ui/debug.ts';
import { lessonText, READY } from './ui/lessonText.ts';
import { Screens } from './ui/screens.ts';
import type { ScreenName } from './ui/screens.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const stage = new Stage(document.querySelector<HTMLElement>('#stage')!, canvas);
const ui = document.querySelector<HTMLElement>('#ui')!;
const settings = loadSettings(matchMedia('(prefers-reduced-motion: reduce)').matches);
const audio = new Audio();
const fx = new Fx(settings);
const quality = new Quality();
/** Enemies on the title screen, in units from the middle of the view. */
const WATCHERS: [EnemyKind, number, number][] = [
  ['shade', -420, -210], ['shade', 450, 40], ['shade', -330, 190], ['moth', 300, -270], ['moth', -520, 30],
  ['lurker', 390, 240], ['snuffer', -180, 290], ['husk', 560, -190],
];
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

let state: ScreenName = 'title';
let settingsFrom: 'title' | 'paused' = 'title';
let world = new World(newSeed(), stage.viewWidth);
let debug: DebugPanel | null = null;
let accumulator = 0; // s of simulation owed
let hitStop = 0; // s of freeze left
let diedAt = 0; // ms
let offeredAt = 0; // ms
let dawnTimer = 0; // s since the boss fell
let victoryAt = 0; // ms
let taught = loadTaught();
let graduated = false; // this run began with the whole introduction

const renderer = new Renderer(stage, fx, quality, world);
const screens = new Screens(ui, settings, {
  start: () => {
    if (state === 'playing') return;
    if (state === 'over' && !restartAllowed()) return;
    if (state === 'victory' && !victoryReady()) return;
    start();
  },
  resume,
  quit: () => {
    if (state !== 'victory' || victoryReady()) quit();
  },
  // The homepage is one folder up.
  home: () => location.assign('../'),
  goOn,
  choose,
  pause,
  openSettings: () => {
    settingsFrom = state === 'paused' ? 'paused' : 'title';
    screens.showSettings();
    setState('settings');
  },
  closeSettings,
  changed: (name) => {
    saveSettings(settings);
    audio.setVolumes(settings.music, settings.effects);
    if (name === 'effects') audio.sample();
  },
  skill: (name) => input.press(name),
  skipLesson,
});
const input = new Input(stage, ui, settings, (device) => (ui.dataset.device = device));
audio.setVolumes(settings.music, settings.effects);

type Direction = 'left' | 'right' | 'up' | 'down';
const DIRECTION: Record<Direction, [x: number, y: number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

const restartAllowed = () => performance.now() - diedAt > FEEL.restartGuard * 1000;

// Keeps a player who is still mashing buttons from skipping the victory screen.
const victoryReady = () => performance.now() - victoryAt > BOSS.victoryGuard * 1000;

function setState(next: ScreenName): void {
  state = next;
  screens.show(next);
}

/** Replaces the world. An abandoned run still counts for the records. */
function newWorld(): void {
  if (state === 'paused' && !world.lesson) recordRun(world);
  renderer.titleLantern = null;
  graduated = false;
  const seed = newSeed();
  world = new World(seed, stage.viewWidth);
  renderer.setWorld(world, seed);
  fx.reset();
  accumulator = hitStop = 0;
  input.clearPresses();
}

function start(): void {
  newWorld();
  if (!taught) beginLesson(world);
  audio.unlock();
  audio.relight();
  setState('playing');
}

function skipLesson(): void {
  if (state !== 'playing') return;
  endLesson(world);
  finishLesson();
}

/** The introduction is shown only once. */
function finishLesson(): void {
  if (taught || world.lesson) return;
  taught = true;
  saveTaught();
}

/** The introduction, then a short send-off in the real run. */
function hintText(): string {
  if (world.lesson) return lessonText(world.lesson.step, input.device);
  return graduated && world.time < LESSON.ready ? READY : '';
}

function quit(): void {
  newWorld();
  openTitle();
}

/** The title screen looks into a new arena, where a few enemies watch the lantern. */
function openTitle(): void {
  const { x, y } = world.camera;
  for (const [kind, dx, dy] of WATCHERS) spawnEnemy(world, kind, x + dx, y + dy);
  renderer.titleLantern = { x: 0, y: -150 };
  screens.showBest(loadBest());
  setState('title');
}

/** Moves the title lantern to the pointer, or lets it drift until there is one. */
function stepTitle(dt: number): void {
  const lantern = renderer.titleLantern;
  if (!lantern) return;
  const t = fx.time;
  const to = input.pointer ?? { x: Math.sin(t * 0.5) * 330, y: -170 + Math.sin(t * 0.9) * 45 };
  const k = 1 - Math.exp(-6 * dt);
  lantern.x += (to.x - lantern.x) * k;
  lantern.y += (to.y - lantern.y) * k;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.at(i);
    const dx = world.camera.x + lantern.x - e.x;
    const dy = world.camera.y + lantern.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.dirX = dx / d;
    e.dirY = dy / d;
  }
  const flicker = 1 + (Math.sin(t * 9) * 0.5 + Math.sin(t * 23.7) * 0.5) * (settings.reducedFlashing ? 0.01 : 0.05);
  const { left, top, cssScale, viewWidth } = stage;
  screens.lightTitle(
    left + (lantern.x + viewWidth / 2) * cssScale,
    top + (lantern.y + VIEW.height / 2) * cssScale,
    430 * cssScale * flicker,
  );
}

function closeSettings(): void {
  if (state !== 'settings') return;
  if (settingsFrom === 'paused') screens.showPause(world);
  else setState('title');
  state = settingsFrom;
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
  input.clearPresses();
  setState('playing');
}

/** What the music should sound like right now. */
function mood(): Mood {
  if (state === 'title' || (state === 'settings' && settingsFrom === 'title')) return { level: 0.8, danger: 0, clarity: 0.75, dawn: false };
  if (state === 'dawn' || state === 'victory') {
    return { level: state === 'dawn' && !fx.dawn.rising ? 0 : 0.8, danger: 0, clarity: 0.85, dawn: true };
  }
  if (state === 'over') return { level: performance.now() - diedAt < 1800 ? 0 : 0.5, danger: 0, clarity: 0.35, dawn: false };
  const live = { danger: dangerLevel(world), clarity: clarityOf(world), dawn: false };
  if (state !== 'playing') return { ...live, level: MUSIC.quiet };
  // Only the heartbeat is left during Last Light.
  return { ...live, level: world.player.lastLight > 0 ? 0 : 0.9 };
}

/** Gamepad presses on the menus. */
function stepPadMenu(): void {
  for (const press of input.pad.menu) {
    if (press === 'pause' && state === 'playing') pause();
    else if (press === 'pause' && state === 'paused') resume();
    else if (press === 'back' && world.lesson && state === 'playing') skipLesson();
    else if (state === 'playing' || state === 'dawn') continue;
    else if (press === 'back') goBack();
    else if (press === 'confirm') {
      if (state === 'over') {
        if (restartAllowed()) start();
      } else screens.confirm();
    } else if (press === 'pause') {
      if (state === 'title') start();
    } else screens.moveFocus(...DIRECTION[press]);
  }
}

function goBack(): void {
  if (state === 'paused') resume();
  else if (state === 'settings') closeSettings();
}

function handleEvents(): void {
  if (!taught && !world.lesson) {
    graduated = true;
    finishLesson();
  }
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

  if (quality.frame(elapsed)) {
    stage.setMaxRatio(quality.current.pixelRatio);
    fx.maxParticles = quality.current.particles;
  }
  input.poll(now);
  stepPadMenu();
  stepTitle(dt);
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
    // The steps above may have opened another screen, such as the level-up cards.
    if (state === 'playing') screens.showHint(hintText());
  }
  audio.playMusic(mood());
  renderer.draw(Math.min(1, accumulator / SIM.step));
  debug?.frame(elapsed);
  requestAnimationFrame(frame);
}

const MENU_KEYS: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const onSlider = document.activeElement instanceof HTMLInputElement && e.code.startsWith('Arrow');
  if (e.repeat && !onSlider) return;
  if (state === 'levelUp') {
    const digit = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (digit) choose(Number(digit[1]) - 1);
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'playing') pause();
    else goBack();
    return;
  }
  const confirm = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
  if (confirm && state === 'over') {
    // Stops the focused button from also firing a click.
    e.preventDefault();
    if (restartAllowed()) start();
    return;
  }
  // Before the line that starts a run, so one press cannot do both.
  if (e.code === 'Enter' && world.lesson) skipLesson();
  const onControl = document.activeElement instanceof HTMLButtonElement;
  if (confirm && state === 'title' && !onControl) start();
  if (state === 'playing' || state === 'dawn') return;
  const direction = MENU_KEYS[e.code];
  if (!direction) return;
  e.preventDefault();
  screens.moveFocus(...DIRECTION[direction]);
});
addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (state === 'over' && e.button === 0 && restartAllowed()) start();
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  audio.sleep(document.hidden);
});
// Touch only counts as permission to play sound when the finger lifts.
for (const type of ['pointerup', 'click']) addEventListener(type, () => audio.unlock());
addEventListener('gamepaddisconnected', () => {
  if (input.device === 'pad') pause();
});
matchMedia('(orientation: portrait) and (pointer: coarse)').addEventListener('change', (e) => {
  if (e.matches) pause();
});

openTitle();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  void import('./ui/debug.ts').then(({ DebugPanel }) => {
    debug = new DebugPanel(() => world, fx, quality);
    // For automated browser checks.
    Object.assign(window, { lastLight: { world: () => world, state: () => state, quality, settings } });
  });
}
