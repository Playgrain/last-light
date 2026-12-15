/**
 * Every tunable number in the game. Units are in the comments.
 * "u" is a world unit: the visible height of the game is always 720 u.
 */

export const SIM = {
  step: 1 / 60, // s, fixed simulation step
  maxCatchUpSteps: 5, // steps per frame; time beyond this is dropped
};

export const VIEW = {
  height: 720, // u
  minWidth: 960, // u
  maxWidth: 1600, // u
  maxPixelRatio: 2, // device pixels per CSS pixel
  darknessScale: 0.5, // darkness layer resolution relative to the main canvas
};

export const COLORS = {
  night: '#0B0820',
  ground: '#2A1E5C',
  lantern: '#FFC23D',
  core: '#FFF3DC',
  enemy: '#120C2B',
  danger: '#FF4D6D',
};

export const LIGHT = {
  max: 100, // light
  start: 100, // light
  baseRadius: 90, // u, lantern radius at 0 light
  radiusPerLight: 2.6, // u per light
  radiusEase: 7, // 1/s, how fast the radius follows its target
  drain: 0.8, // light per s
  minAfterSpend: 1, // light that must remain after any spending
  low: 25, // light, below this the lantern flickers hard
};

export const PLAYER = {
  speed: 230, // u/s
  accelTime: 0.08, // s from standing to full speed
  radius: 12, // u, hit circle
  hurtInvulnerable: 0.8, // s
  hurtPushRadius: 110, // u, enemies this close are shoved away when you are hit
  hurtPush: 420, // u/s
};

export const SHOT = {
  cost: 1.5, // light
  rate: 4, // bolts per s
  speed: 700, // u/s
  damage: 1, // hp
  life: 0.9, // s
  radius: 5, // u
  muzzle: 16, // u, distance from the player center where bolts appear
  knockback: 190, // u/s given to the enemy that is hit
};

export const EMBER = {
  light: 6, // light restored. The brief says 4; bots starved at 4 without blooms (milestone 2)
  life: 10, // s
  blink: 3, // s, blinks for this long before vanishing
  magnetRadius: 70, // u
  pickupRadius: 18, // u
  flySpeed: 260, // u/s when the pull starts
  flyAccel: 1400, // u/s^2
  turn: 9, // 1/s, steering toward the player at first (lower = wider curve)
  turnGrowth: 40, // 1/s per s, steering gets tighter so it always arrives
  popSpeed: 110, // u/s, scatter speed when dropped
  drag: 5, // 1/s
};

export const ARENA = {
  width: 1920, // u
  height: 1200, // u
  border: 150, // u of trees and fog drawn outside the arena
  obstaclesMin: 12, // count
  obstaclesMax: 18, // count
  obstacleRadiusMin: 22, // u
  obstacleRadiusMax: 44, // u
  obstacleGap: 70, // u, free space between obstacles and to the border
  startClear: 200, // u, free space around the starting point
};

export const CAMERA = {
  follow: 6, // 1/s
  lean: 0.16, // share of the aim distance
  leanMax: 70, // u
};

export type EnemyKind = 'shade';

export interface EnemyConfig {
  name: string; // shown on the game over screen
  hp: number; // hp
  speed: number; // u/s
  darkSpeed: number; // speed multiplier outside the lantern light
  damage: number; // light lost on hit
  embers: number; // count dropped
  radius: number; // u
}

export const ENEMIES: Record<EnemyKind, EnemyConfig> = {
  shade: { name: 'a Shade', hp: 2, speed: 95, darkSpeed: 1.25, damage: 12, embers: 1, radius: 16 },
};

export const ENEMY = {
  knockbackDrag: 9, // 1/s
  turn: 7, // 1/s, how fast movement direction changes
  avoidRange: 46, // u, distance from an obstacle where steering begins
  separation: 0.35, // share of the overlap removed per step
  flash: 0.09, // s, cream flash when hit
};

export const SPAWN = {
  first: 0.4, // s until the first enemy
  intervalStart: 1.6, // s between spawns at 0:00
  intervalEnd: 0.45, // s between spawns from rampEnd on
  rampEnd: 390, // s
  margin: 34, // u outside the visible screen
  minPlayerDistance: 300, // u
  maxAlive: 120, // count
};

export const FEEL = {
  hurtStop: 0.045, // s of hit-stop when hurt
  maxShake: 12, // u, hard limit
  shakeDecay: 7, // 1/s
  hurtShake: 10, // u
  killShake: 2.5, // u
  shotShake: 0.8, // u
  reducedMotionShake: 0.25, // multiplier when the system asks for reduced motion
  recoil: 5, // u the character jerks back per shot
  maxParticles: 400, // count
  restartGuard: 0.4, // s after death before a press restarts
};

export const AUDIO = {
  volume: 0.5, // 0 to 1
  maxVoices: 20, // sounds at once
  minGap: 0.03, // s between two copies of the same sound
  pitchJitter: 0.06, // +/- share of the base pitch
  comboReset: 1, // s without embers before the scale starts over
  panRange: 600, // u from the player for a full left or right pan
};
