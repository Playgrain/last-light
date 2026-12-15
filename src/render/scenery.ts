import { ARENA, COLORS } from '../config.ts';
import type { Obstacle } from '../sim/arena.ts';
import { Rng } from '../sim/rng.ts';

type G = CanvasRenderingContext2D;

interface Palette {
  ground: string;
  patch: string;
  pebble: string;
  grass: string;
  shadow: string;
  rock: string;
  rockTop: string;
  stump: string;
  stumpTop: string;
  stumpRing: string;
  treeBack: string;
  treeFront: string;
}

const NIGHT: Palette = {
  ground: COLORS.ground, patch: '#31246A', pebble: '#453586', grass: '#47378C', shadow: 'rgba(11,8,32,0.4)',
  rock: '#4C3E8C', rockTop: '#6656A8', stump: '#4A2F5E', stumpTop: '#8A6488', stumpRing: '#6A4870',
  treeBack: '#1D1445', treeFront: '#150E36',
};

/** The arena in full color, seen only at dawn. */
const DAY: Palette = {
  ground: '#8CC68B', patch: '#A3D69A', pebble: '#F2E2C4', grass: '#4F9A62', shadow: 'rgba(42,60,80,0.22)',
  rock: '#8F86B5', rockTop: '#C9C0E6', stump: '#8A5A3C', stumpTop: '#F0C48E', stumpRing: '#C98F5A',
  treeBack: '#A9785A', treeFront: '#7C4F3A',
};

const PETALS = ['#FF8FA3', '#FFC23D', '#FFF3DC', '#C79BFF'];

/** Static scenery as ready-made paths. Built once per run. */
export class Scenery {
  private readonly patches = new Path2D();
  private readonly grass = new Path2D();
  private readonly pebbles = new Path2D();
  private readonly treesBack = new Path2D();
  private readonly treesFront = new Path2D();
  private readonly flowers = PETALS.map(() => new Path2D());
  private readonly blossoms = new Path2D();
  private readonly obstacles: readonly Obstacle[];
  private readonly outlines: Path2D[];

  constructor(seed: number, obstacles: readonly Obstacle[]) {
    const rng = new Rng(seed ^ 0xa11ce);
    this.obstacles = obstacles;
    const anyX = () => rng.range(-60, ARENA.width + 60);
    const anyY = () => rng.range(-60, ARENA.height + 60);

    for (let i = 0; i < 34; i++) {
      const x = anyX();
      const y = anyY();
      const r = rng.range(50, 150);
      this.patches.moveTo(x + r, y);
      this.patches.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
    }
    for (let i = 0; i < 260; i++) {
      const x = anyX();
      const y = anyY();
      for (let b = -1; b <= 1; b++) {
        this.grass.moveTo(x + b * 3, y);
        this.grass.lineTo(x + b * 6 + rng.range(-2, 2), y - rng.range(6, 13));
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = anyX();
      const y = anyY();
      const r = rng.range(2, 5);
      this.pebbles.moveTo(x + r, y);
      this.pebbles.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
    }
    for (let i = 0; i < 320; i++) {
      const x = anyX();
      const y = anyY();
      const path = this.flowers[i % PETALS.length]!;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        path.moveTo(x + Math.cos(a) * 3.2 + 2.6, y + Math.sin(a) * 3.2);
        path.arc(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 2.6, 0, Math.PI * 2);
      }
    }
    this.plantBorder(rng);
    this.outlines = obstacles.map((o) => (o.kind === 'rock' ? rockPath(o, rng) : circlePath(o)));
  }

  private plantBorder(rng: Rng): void {
    const w = ARENA.width;
    const h = ARENA.height;
    for (let row = 0; row < 2; row++) {
      const path = row === 0 ? this.treesFront : this.treesBack;
      const near = row === 0 ? 14 : 78;
      const plant = (x: number, y: number) => {
        const height = rng.range(54, 92);
        addTree(path, x, y, height, rng);
        for (let i = 0; i < 4; i++) {
          const bx = x + rng.range(-24, 24);
          const by = y - height * rng.range(0.65, 1.2);
          const r = rng.range(11, 20);
          this.blossoms.moveTo(bx + r, by);
          this.blossoms.arc(bx, by, r, 0, Math.PI * 2);
        }
      };
      for (let x = -120; x < w + 120; x += rng.range(48, 76)) {
        plant(x, -near - rng.range(0, 30));
        plant(x, h + near + 46 + rng.range(0, 30));
      }
      for (let y = -20; y < h + 60; y += rng.range(48, 76)) {
        plant(-near - 14 - rng.range(0, 30), y);
        plant(w + near + 14 + rng.range(0, 30), y);
      }
    }
  }

  drawGround(g: G, day = false): void {
    const c = day ? DAY : NIGHT;
    g.fillStyle = c.ground;
    g.fillRect(-400, -400, ARENA.width + 800, ARENA.height + 800);
    g.fillStyle = c.patch;
    g.fill(this.patches);
    g.fillStyle = c.pebble;
    g.fill(this.pebbles);
    g.strokeStyle = c.grass;
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.stroke(this.grass);
    if (!day) return;
    this.flowers.forEach((path, i) => {
      g.fillStyle = PETALS[i]!;
      g.fill(path);
    });
  }

  drawObstacles(g: G, day = false): void {
    const c = day ? DAY : NIGHT;
    this.obstacles.forEach((o, i) => {
      g.fillStyle = c.shadow;
      g.beginPath();
      g.ellipse(o.x + 4, o.y + o.r * 0.32, o.r * 1.1, o.r * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      const path = this.outlines[i]!;
      if (o.kind === 'rock') {
        g.fillStyle = c.rock;
        g.fill(path);
        g.save();
        g.clip(path);
        g.fillStyle = c.rockTop;
        g.beginPath();
        g.ellipse(o.x - o.r * 0.2, o.y - o.r * 0.5, o.r * 0.9, o.r * 0.62, -0.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
      } else {
        g.fillStyle = c.stump;
        g.fill(path);
        g.fillStyle = c.stumpTop;
        g.beginPath();
        g.arc(o.x, o.y - o.r * 0.14, o.r * 0.78, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = c.stumpRing;
        g.lineWidth = 2.5;
        for (const k of [0.5, 0.24]) {
          g.beginPath();
          g.arc(o.x, o.y - o.r * 0.14, o.r * k, 0, Math.PI * 2);
          g.stroke();
        }
      }
    });
  }

  drawTrees(g: G, day = false): void {
    const c = day ? DAY : NIGHT;
    g.lineCap = 'round';
    g.strokeStyle = c.treeBack;
    g.lineWidth = 7;
    g.stroke(this.treesBack);
    g.strokeStyle = c.treeFront;
    g.lineWidth = 8;
    g.stroke(this.treesFront);
    if (!day) return;
    g.fillStyle = 'rgba(255,170,190,0.85)';
    g.fill(this.blossoms);
  }
}

function addTree(path: Path2D, x: number, y: number, height: number, rng: Rng): void {
  const lean = rng.range(-10, 10);
  path.moveTo(x, y);
  path.lineTo(x + lean, y - height);
  for (let i = 0; i < 4; i++) {
    const t = 0.4 + i * 0.16;
    const side = i % 2 === 0 ? 1 : -1;
    const bx = x + lean * t;
    const by = y - height * t;
    const reach = height * rng.range(0.22, 0.4);
    path.moveTo(bx, by);
    path.lineTo(bx + side * reach * 0.7, by - reach * 0.5);
    path.lineTo(bx + side * reach, by - reach * 1.1);
  }
}

function circlePath(o: Obstacle): Path2D {
  const p = new Path2D();
  p.arc(o.x, o.y, o.r, 0, Math.PI * 2);
  return p;
}

function rockPath(o: Obstacle, rng: Rng): Path2D {
  const p = new Path2D();
  const points = 8;
  for (let i = 0; i < points; i++) {
    const a = ((i + rng.range(-0.2, 0.2)) / points) * Math.PI * 2;
    const r = o.r * rng.range(0.93, 1.07);
    p.lineTo(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
  }
  p.closePath();
  return p;
}
