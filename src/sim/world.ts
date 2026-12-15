import { ARENA, BLOOM, SIM, SPAWN } from '../config.ts';
import type { EnemyKind } from '../config.ts';
import { createObstacles } from './arena.ts';
import type { Obstacle } from './arena.ts';
import { createBolt, stepBolts } from './bolts.ts';
import { createCamera, stepCamera } from './camera.ts';
import { createEnemy, removeDead, stepContacts, stepEnemies } from './enemies.ts';
import { Grid } from './grid.ts';
import { createBloom, createEmber, stepBlooms, stepEmbers } from './pickups.ts';
import { createPlayer, stepLantern, stepPlayer } from './player.ts';
import { Pool } from './pool.ts';
import { Rng } from './rng.ts';
import { stepSpawner } from './spawner.ts';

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

export type DeathCause = EnemyKind | 'dark';

/** Things that happened, for effects and sound. The reader empties the list. */
export type GameEvent =
  | { type: 'shot' | 'blocked' | 'hit' | 'dash'; x: number; y: number; angle: number }
  | { type: 'kill'; x: number; y: number; angle: number; kind: EnemyKind }
  | { type: 'empty' | 'ember' | 'bloom' | 'hurt' | 'death'; x: number; y: number }
  | { type: 'flare' | 'lastLight' | 'relight' | 'windup' | 'surge'; x: number; y: number };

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
  readonly grid = new Grid();
  /** Enemy types that have appeared in this run. */
  readonly seen = new Set<EnemyKind>();
  events: GameEvent[] = [];

  time = 0;
  kills = 0;
  embersTaken = 0;
  spawnTimer = SPAWN.first;
  bloomTimer = BLOOM.interval;
  surging = false;
  deathCause: DeathCause = 'dark';
  /** Debug only: hits are ignored and light never reaches 0. */
  godMode = false;

  constructor(seed: number, viewWidth = 1280) {
    this.rng = new Rng(seed);
    this.obstacles = createObstacles(this.rng);
    this.camera = createCamera(viewWidth);
  }

  /** Advances one fixed step. Does nothing once the player is dead. */
  step(): void {
    this.rememberPositions();
    if (!this.player.alive) return;
    this.time += SIM.step;

    stepPlayer(this);
    stepSpawner(this);
    this.rebuildGrid();
    stepEnemies(this);
    this.rebuildGrid();
    stepBolts(this);
    stepContacts(this);
    removeDead(this);
    if (this.player.alive) {
      stepEmbers(this);
      stepBlooms(this);
    }
    stepLantern(this);
    stepCamera(this.camera, this.player.x, this.player.y, this.commands.aimX, this.commands.aimY);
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
    for (const pool of [this.enemies, this.bolts, this.embers]) {
      for (let i = 0; i < pool.count; i++) {
        const o = pool.at(i);
        o.prevX = o.x;
        o.prevY = o.y;
      }
    }
  }
}
