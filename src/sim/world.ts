import { ARENA, BLOOM, BOSS, SCORE, SIM, SPAWN } from '../config.ts';
import type { EnemyKind, UpgradeId } from '../config.ts';
import { createObstacles } from './arena.ts';
import type { Obstacle } from './arena.ts';
import { createBolt, stepBolts } from './bolts.ts';
import { checkVictory, startBoss, stepBoss, stepBossContact } from './boss.ts';
import type { Boss } from './boss.ts';
import { createCamera, stepCamera } from './camera.ts';
import { createEnemy, removeDead, stepContacts, stepEnemies } from './enemies.ts';
import { Grid } from './grid.ts';
import { createBloom, createEmber, stepBlooms, stepEmbers } from './pickups.ts';
import { createFire, createOrb, stepFireflies, stepFires, stepOrbs } from './hazards.ts';
import { stepLesson } from './lesson.ts';
import type { Lesson } from './lesson.ts';
import { createPlayer, stepLantern, stepPlayer } from './player.ts';
import { Pool } from './pool.ts';
import { Rng } from './rng.ts';
import { stepSpawner } from './spawner.ts';
import { noUpgrades } from './upgrades.ts';

/** What the player wants to do. Written by input (or a bot), read by the simulation. */
export interface Commands {
  moveX: number; // -1 to 1
  moveY: number; // -1 to 1
  aimX: number; // u, from the player to the aim point
  aimY: number; // u
  fire: boolean;
  dash: boolean; // true for the one step in which it was pressed
  flare: boolean; // true for the one step in which it was pressed
}

export type DeathCause = EnemyKind | 'dark' | 'eclipse';

/** Things that happened, for effects and sound. The reader empties the list. */
export type GameEvent =
  | { type: 'shot' | 'blocked' | 'hit' | 'dash'; x: number; y: number; angle: number }
  | { type: 'kill'; x: number; y: number; angle: number; kind: EnemyKind }
  | { type: 'empty' | 'ember' | 'bloom' | 'hurt' | 'death'; x: number; y: number }
  | { type: 'flare' | 'lastLight' | 'relight' | 'surge' | 'levelUp'; x: number; y: number }
  | { type: 'spark' | 'spit' | 'orbPop' | 'explode'; x: number; y: number }
  | {
      type: 'bossRise' | 'bossRing' | 'bossCharge' | 'bossDim' | 'bossSummon' | 'bossDown';
      x: number;
      y: number;
    }
  | { type: 'windup'; x: number; y: number; kind: EnemyKind };

export class World {
  readonly rng: Rng;
  readonly obstacles: Obstacle[];
  readonly player = createPlayer(ARENA.width / 2, ARENA.height / 2);
  readonly camera;
  readonly commands: Commands = { moveX: 0, moveY: 0, aimX: 1, aimY: 0, fire: false, dash: false, flare: false };
  readonly enemies = new Pool(createEnemy);
  readonly bolts = new Pool(createBolt);
  readonly embers = new Pool(createEmber);
  readonly blooms = new Pool(createBloom);
  readonly orbs = new Pool(createOrb);
  readonly fires = new Pool(createFire);
  readonly grid = new Grid();
  /** Enemy types that have appeared in this run. */
  readonly seen = new Set<EnemyKind>();
  events: GameEvent[] = [];

  time = 0;
  kills = 0;
  embersTaken = 0;
  /** Points from kills. The score adds the time survived. */
  points = 0;
  level = 1;
  /** Embers collected toward the next level. */
  levelEmbers = 0;
  readonly upgrades = noUpgrades();
  /** The cards of a level-up. The world stands still while this is set. */
  offers: UpgradeId[] | null = null;
  boss: Boss | null = null;
  nextBossAt = BOSS.at;
  bossesBeaten = 0;
  /** The boss is beaten. The world stands still until continueIntoNight(). */
  won = false;
  /** Time at which endless mode began, or -1. */
  endlessSince = -1;
  /** Seconds left of the boss halving the lantern. */
  dimmed = 0;
  fireflyTimer = 0;
  nextEnemyId = 1;
  spawnTimer = SPAWN.first;
  bloomTimer = BLOOM.interval;
  surging = false;
  deathCause: DeathCause = 'dark';
  /** Set during the introduction of the first run. */
  lesson: Lesson | null = null;
  /** Debug only: hits are ignored and light never reaches 0. */
  godMode = false;

  constructor(seed: number, viewWidth = 1280) {
    this.rng = new Rng(seed);
    this.obstacles = createObstacles(this.rng);
    this.camera = createCamera(viewWidth);
  }

  get score(): number {
    return this.points + Math.floor(this.time) * SCORE.perSecond;
  }

  /** Advances one fixed step. Does nothing once the player is dead, has won, or is choosing an upgrade. */
  step(): void {
    this.rememberPositions();
    if (!this.player.alive || this.offers || this.won) return;
    if (!this.lesson) this.time += SIM.step;

    this.dimmed = Math.max(0, this.dimmed - SIM.step);
    if (!this.boss && this.time >= this.nextBossAt) startBoss(this);

    stepPlayer(this);
    stepSpawner(this);
    stepBoss(this);
    this.rebuildGrid();
    stepEnemies(this);
    this.rebuildGrid();
    stepFireflies(this);
    stepBolts(this);
    stepFires(this);
    checkVictory(this);
    if (this.won) return;
    stepContacts(this);
    stepBossContact(this);
    if (this.player.alive) stepOrbs(this);
    removeDead(this);
    if (this.player.alive) {
      stepEmbers(this);
      stepBlooms(this);
    }
    stepLantern(this);
    stepCamera(this.camera, this.player.x, this.player.y, this.commands.aimX, this.commands.aimY);
    stepLesson(this);
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (let i = 0; i < this.enemies.count; i++) {
      const e = this.enemies.at(i);
      this.grid.insert(i, e.x, e.y);
    }
  }

  /** The renderer blends between the previous and the current step. */
  private rememberPositions(): void {
    const p = this.player;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevRadius = p.radius;
    this.camera.prevX = this.camera.x;
    this.camera.prevY = this.camera.y;
    if (this.boss) {
      this.boss.prevX = this.boss.x;
      this.boss.prevY = this.boss.y;
    }
    for (const pool of [this.enemies, this.bolts, this.embers, this.orbs]) {
      for (let i = 0; i < pool.count; i++) {
        const o = pool.at(i);
        o.prevX = o.x;
        o.prevY = o.y;
      }
    }
  }
}
