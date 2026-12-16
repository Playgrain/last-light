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

/** The second chance when light reaches 0. */
export const LAST_LIGHT = {
  time: 6, // s to reach an ember, includes the invulnerable part
  timeLostPerUse: 1, // s less for each earlier use in the same run
  timeMin: 3, // s
  invulnerable: 1, // s
  speed: 1.15, // movement speed multiplier
  sparkRadius: 46, // u, lantern radius in this state
  relight: 30, // light after collecting an ember
  emberRange: 500, // u, an ember is created if none is this close
  emberMin: 300, // u, distance of the created ember
  emberMax: 450, // u
  burstRadius: 230, // u, relighting pushes enemies this close
  burstPush: 900, // u/s
};

export const DASH = {
  cost: 4, // light
  distance: 150, // u
  time: 0.15, // s, invulnerable throughout
  cooldown: 1.2, // s
  buffer: 0.15, // s, a press this early still counts when the cooldown ends
};

export const FLARE = {
  cost: 25, // light
  damage: 4, // hp
  radius: 260, // u
  push: 800, // u/s
  cooldown: 8, // s
  buffer: 0.15, // s
};

export const BLOOM = {
  light: 12, // light restored
  interval: 8, // s between blooms
  max: 3, // count at once
  minPlayerDistance: 350, // u
  growTime: 1.2, // s until it can be collected
  embers: 3, // embers it counts for in the level bar
  radius: 20, // u
};

export const SHOT = {
  cost: 1.35, // light
  extraBoltCost: 0.5, // light per extra bolt from Twin Flame
  quickMatchSaving: 0.05, // share of the base cost saved per level of Quick Match
  spread: 0.12, // rad between the bolts of one shot
  rate: 4, // bolts per s
  speed: 700, // u/s
  damage: 1, // hp
  life: 0.9, // s
  radius: 5, // u
  muzzle: 16, // u, distance from the player center where bolts appear
  knockback: 190, // u/s given to the enemy that is hit
};

export const EMBER = {
  light: 4, // light restored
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

export const LEVEL = {
  first: 6, // embers from level 1 to 2
  growth: 4, // more embers for each following level
  choices: 3, // cards per level-up
  emptyOfferLight: 30, // light restored when every upgrade is at its maximum
  grace: 0.6, // s of invulnerability after choosing
  darkPactBelow: 30, // light below which Dark Pact works
  choiceGuard: 0.35, // s before a card can be chosen, against accidental presses
};

export type UpgradeId =
  | 'brightWick' | 'slowBurn' | 'thriftyFlame' | 'quickMatch' | 'twinFlame' | 'piercingRay' | 'hotCore'
  | 'magnet' | 'lightFeet' | 'firefly' | 'burningTrail' | 'wildfire' | 'darkPact';

export interface UpgradeConfig {
  name: string;
  text: string; // shown on the card
  amount: number; // effect per level, unit in the comment
  max: number; // highest level
}

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  brightWick: { name: 'Bright Wick', text: '+15 maximum light, and 15 light now', amount: 15 /* light */, max: 4 },
  slowBurn: { name: 'Slow Burn', text: 'Your light drains 20% slower', amount: 0.2 /* share of base */, max: 3 },
  thriftyFlame: { name: 'Thrifty Flame', text: 'Shots cost 15% less', amount: 0.15 /* share of base */, max: 3 },
  quickMatch: { name: 'Quick Match', text: '+20% fire rate, and shots cost 5% less', amount: 0.2 /* share of base */, max: 4 },
  twinFlame: { name: 'Twin Flame', text: '+1 bolt per shot, +0.5 light per shot', amount: 1 /* bolts */, max: 2 },
  piercingRay: { name: 'Piercing Ray', text: 'Bolts pass through 1 more enemy', amount: 1 /* enemies */, max: 2 },
  hotCore: { name: 'Hot Core', text: '+0.5 bolt damage', amount: 0.5 /* hp */, max: 4 },
  magnet: { name: 'Magnet', text: '+50% ember pickup range', amount: 0.5 /* share of base */, max: 3 },
  lightFeet: { name: 'Light Feet', text: '+8% movement speed', amount: 0.08 /* share of base */, max: 3 },
  firefly: { name: 'Firefly', text: 'A companion fires 1 free bolt per second at lit enemies', amount: 1 /* flies */, max: 3 },
  burningTrail: { name: 'Burning Trail', text: 'Your dash leaves fire that burns enemies', amount: 2 /* hp per s */, max: 2 },
  wildfire: { name: 'Wildfire', text: 'Killed enemies have a 12% chance to explode', amount: 0.12 /* chance */, max: 3 },
  darkPact: { name: 'Dark Pact', text: '+30% damage while below 30 light', amount: 0.3 /* share */, max: 2 },
};

export const FIREFLY = {
  orbit: 46, // u
  orbitSpeed: 2.2, // rad/s
  interval: 1, // s between bolts of one firefly
};

export const TRAIL = {
  life: 2, // s a fire burns
  radius: 24, // u
  spacing: 0.03, // s of dashing between two fires
};

export const WILDFIRE = {
  damage: 2, // hp
  radius: 90, // u
  push: 260, // u/s
};

export const SCORE = {
  perSecond: 10, // points
};

export type EnemyKind = 'shade' | 'moth' | 'lurker' | 'snuffer' | 'husk';

export interface EnemyConfig {
  name: string; // shown on the game over screen
  hp: number; // hp
  speed: number; // u/s
  darkSpeed: number; // speed multiplier outside the lantern light
  damage: number; // light lost on hit
  embers: number; // count dropped
  radius: number; // u
  firstSeen: number; // s
  weight: number; // relative spawn chance once unlocked
  flies: boolean; // ignores obstacles
  heavy: boolean; // its death gives a moment of hit-stop
  points: number; // score
  shove: number; // knockback multiplier, lower is heavier
}

export const ENEMIES: Record<EnemyKind, EnemyConfig> = {
  shade: {
    name: 'a Shade', hp: 2, speed: 95, darkSpeed: 1.25, damage: 12, embers: 1, radius: 16,
    firstSeen: 0, weight: 1, flies: false, heavy: false, points: 10, shove: 1,
  },
  moth: {
    name: 'a Moth', hp: 1, speed: 190, darkSpeed: 1, damage: 8, embers: 1, radius: 13,
    firstSeen: 60, weight: 0.4, flies: true, heavy: false, points: 15, shove: 1,
  },
  lurker: {
    name: 'a Lurker', hp: 4, speed: 150, darkSpeed: 1, damage: 18, embers: 2, radius: 20,
    firstSeen: 120, weight: 0.25, flies: false, heavy: true, points: 30, shove: 0.8,
  },
  snuffer: {
    name: 'a Snuffer', hp: 3, speed: 80, darkSpeed: 1, damage: 15, embers: 2, radius: 17,
    firstSeen: 180, weight: 0.2, flies: false, heavy: false, points: 40, shove: 0.9,
  },
  husk: {
    name: 'a Husk', hp: 10, speed: 60, darkSpeed: 1, damage: 20, embers: 3, radius: 30,
    firstSeen: 270, weight: 0.14, flies: false, heavy: true, points: 60, shove: 0.25,
  },
};

export const MOTH = {
  chaseLight: 40, // light above which moths chase you
  waveRate: 5, // rad/s of the side-to-side motion
  waveSize: 0.9, // sideways share of the direction
  wanderSpeed: 0.55, // speed multiplier while wandering
  wanderTurn: 1.6, // rad/s
  edge: 120, // u from the border where a wandering moth turns back
};

export const LURKER = {
  minEdge: 150, // u, keeps at least this far away even when your light is tiny
  windup: 0.6, // s of flaring eyes before the lunge
  lungeSpeed: 480, // u/s
  lungeExtra: 90, // u it overshoots your position
  recover: 0.9, // s it stands still after a lunge
  cooldown: 1.6, // s of stalking before the next lunge
  impatience: 3, // s after which it lunges even if it could not reach the edge
  screenMargin: 30, // u, must be this far inside the screen to start a lunge
};

export const SNUFFER = {
  distance: 350, // u it tries to keep
  slack: 45, // u of tolerance before it moves
  windup: 0.5, // s its eye swells before it spits
  cooldown: 2.4, // s between spits
  screenMargin: 20, // u, must be this far inside the screen to spit
  orbSpeed: 200, // u/s
  orbRadius: 9, // u
  orbLife: 5, // s
  orbLeniency: 5, // u added when a bolt is checked against an orb
};

export const HUSK = {
  children: 3, // Shades released on death, they drop no embers
  burst: 300, // u/s they are thrown apart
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
  intervalStart: 2, // s between spawns at 0:00
  intervalEnd: 0.45, // s between spawns from rampEnd on
  rampEnd: 390, // s
  margin: 34, // u outside the visible screen
  minPlayerDistance: 300, // u
  maxAlive: 120, // count
};

/** The Eclipse. */
export const BOSS = {
  name: 'the Eclipse',
  at: 420, // s when it rises
  hp: 120, // hp at level 1
  hpPerLevel: 15, // hp more for each player level above 1
  points: 1000, // score
  radius: 55, // u
  speed: 55, // u/s while drifting
  damage: 25, // light lost on touch
  phase2: 0.66, // share of health where phase 2 starts
  phase3: 0.33, // share of health where phase 3 starts
  riseTime: 2.5, // s, harmless and untouchable
  riseDistance: 300, // u from the player
  fleeTime: 2.5, // s the remaining enemies have to run away
  fleeSpeed: 280, // u/s
  flash: 0.07, // s
  embersPerTenth: 3, // embers for each 10% of health lost
  emberSpeed: 420, // u/s they are thrown out
  bloomEvery: 5, // s between blooms during the fight
  orbSpeed: 165, // u/s
  orbLife: 6, // s
  orbDamage: 12, // light
  ringEvery: 3.4, // s
  ringWarn: 0.7, // s
  ringSlots: 27, // orb places in a full ring
  ringGaps: 3, // gaps in the ring
  gapSlots: 3, // orb places missing per gap
  chargeEvery: 7, // s
  chargeWarn: 1, // s
  chargeLock: 0.45, // s before the charge when its direction is final
  chargeSpeed: 640, // u/s
  chargeDistance: 900, // u
  recover: 1.1, // s it rests after a charge
  summonEvery: 10, // s
  moths: 4, // count
  dimEvery: 12, // s
  dimWarn: 1.5, // s
  dimTime: 3, // s
  dimRadius: 0.5, // lantern radius multiplier
  spiralEvery: 0.13, // s
  spiralTurn: 0.31, // rad per shot
  spiralArms: 3, // orbs per shot
  freeze: 0.7, // s the world freezes when it dies
  dawnTime: 2.6, // s the dawn takes to cross the arena
  victoryGuard: 0.6, // s before the victory screen takes presses
};

export const ENDLESS = {
  hpPerMinute: 0.1, // extra enemy health per minute, share of base
  bossEvery: 300, // s
  breather: 2, // s before the first enemy
  minLight: 50, // light you continue with at least
};

export const SURGE = {
  every: 60, // s
  length: 10, // s
  rate: 2, // spawn rate multiplier
  calm: 5, // s without spawns afterwards
};

export const FEEL = {
  hurtStop: 0.045, // s of hit-stop when hurt
  heavyStop: 0.035, // s of hit-stop when a heavy enemy dies
  flareShake: 9, // u
  flareLight: 0.8, // s the flare lights the whole screen
  maxShake: 12, // u, hard limit
  shakeDecay: 7, // 1/s
  hurtShake: 10, // u
  killShake: 2.5, // u
  shotShake: 0.8, // u
  lowShake: 0.35, // multiplier for the "low" screen shake setting
  recoil: 5, // u the character jerks back per shot
  restartGuard: 0.4, // s after death before a press restarts
};

export const AUDIO = {
  volume: 0.5, // 0 to 1
  maxVoices: 20, // sounds at once
  minGap: 0.03, // s between two copies of the same sound
  pitchJitter: 0.06, // +/- share of the base pitch
  comboReset: 1, // s without embers before the scale starts over
  panRange: 600, // u from the player for a full left or right pan
  muffled: 420, // Hz, low-pass cutoff during Last Light
};

export const MUSIC = {
  root: 73.42, // Hz, the low D everything is built on
  eighth: 0.38, // s per eighth note, about 79 beats per minute
  ahead: 0.25, // s, how early notes are planned
  closed: 260, // Hz, low-pass cutoff with no light left
  open: 7000, // Hz, low-pass cutoff at full light
  threatRange: 520, // u, enemies closer than this count as danger
  crowd: 16, // enemies in range for the most danger
  quiet: 0.35, // share of the volume in menus over a paused run
};

/** Drawing settings from best to cheapest. The game steps down when frames run slow. */
export const QUALITY = {
  levels: [
    // device pixels per CSS pixel, darkness layer size relative to the canvas, particles at once, soft extra glows
    { pixelRatio: 2, darkness: 0.5, particles: 400, glow: true },
    { pixelRatio: 1.5, darkness: 0.4, particles: 220, glow: true },
    { pixelRatio: 1, darkness: 0.4, particles: 90, glow: false },
  ],
  window: 90, // frames per measurement
  slow: 0.0205, // s, average frame time above this is too slow
  ignoreAbove: 0.25, // s, longer frames are not counted
  noGain: 0.92, // share of the first slow frame time; above this, drawing less did not help
  retries: 2, // times it tries to go back up
  retryAfter: 45, // s at a lower level before trying
};

export const STICK = {
  radius: 64, // u the thumb travels for a full tilt
  deadZone: 0.18, // share of the travel that does nothing
  fireFrom: 0.35, // tilt of the right stick that starts shooting
  aimReach: 260, // u, how far ahead a full tilt looks
  triggerFrom: 0.5, // how far a gamepad trigger must be pressed
  repeatFirst: 0.4, // s before a held direction repeats in menus
  repeatNext: 0.15, // s between repeats
};

export const AUTO_FIRE = {
  range: 420, // u
  beyondLight: 40, // u outside the lantern light where targets still count
  slack: 10, // u beside a target that still counts as aiming at it
};

/** The playable introduction at the start of the first run. */
export const LESSON = {
  walk: 260, // u to walk
  shadeDistance: 400, // u from the player to the first Shade, just outside the light
  minimum: 2.5, // s the ember step stays up at least
  read: 5.5, // s the explanation of light stays up
  ring: 4, // Shades around the player before the flare
  ringDistance: 240, // u, inside the reach of the flare
  lightFloor: 40, // light the lantern never stays below
  ready: 3, // s the last message stays up, in the real run
};
