import { ARENA, COLORS } from '../config.ts';
import type { Obstacle } from '../sim/arena.ts';
import { Rng } from '../sim/rng.ts';

type G = CanvasRenderingContext2D;

/** Static scenery as ready-made paths. Built once per run. */
export class Scenery {
  private readonly patches = new Path2D();
  private readonly grass = new Path2D();
  private readonly pebbles = new Path2D();
  private readonly treesBack = new Path2D();
  private readonly treesFront = new Path2D();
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
    this.plantBorder(rng);
    this.outlines = obstacles.map((o) => (o.kind === 'rock' ? rockPath(o, rng) : circlePath(o)));
  }

  private plantBorder(rng: Rng): void {
    const w = ARENA.width;
    const h = ARENA.height;
    for (let row = 0; row < 2; row++) {
      const path = row === 0 ? this.treesFront : this.treesBack;
      const near = row === 0 ? 14 : 78;
      const plant = (x: number, y: number) => addTree(path, x, y, rng.range(54, 92), rng);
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

  drawGround(g: G): void {
    g.fillStyle = COLORS.ground;
    g.fillRect(-400, -400, ARENA.width + 800, ARENA.height + 800);
    g.fillStyle = '#31246A';
    g.fill(this.patches);
    g.fillStyle = '#453586';
    g.fill(this.pebbles);
    g.strokeStyle = '#47378C';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.stroke(this.grass);
  }

  drawObstacles(g: G): void {
    this.obstacles.forEach((o, i) => {
      g.fillStyle = 'rgba(11,8,32,0.4)';
      g.beginPath();
      g.ellipse(o.x + 4, o.y + o.r * 0.32, o.r * 1.1, o.r * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      const path = this.outlines[i]!;
      if (o.kind === 'rock') {
        g.fillStyle = '#4C3E8C';
        g.fill(path);
        g.save();
        g.clip(path);
        g.fillStyle = '#6656A8';
        g.beginPath();
        g.ellipse(o.x - o.r * 0.2, o.y - o.r * 0.5, o.r * 0.9, o.r * 0.62, -0.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
      } else {
        g.fillStyle = '#4A2F5E';
        g.fill(path);
        g.fillStyle = '#8A6488';
        g.beginPath();
        g.arc(o.x, o.y - o.r * 0.14, o.r * 0.78, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#6A4870';
        g.lineWidth = 2.5;
        for (const k of [0.5, 0.24]) {
          g.beginPath();
          g.arc(o.x, o.y - o.r * 0.14, o.r * k, 0, Math.PI * 2);
          g.stroke();
        }
      }
    });
  }

  drawTrees(g: G): void {
    g.lineCap = 'round';
    g.strokeStyle = '#1D1445';
    g.lineWidth = 7;
    g.stroke(this.treesBack);
    g.strokeStyle = '#150E36';
    g.lineWidth = 8;
    g.stroke(this.treesFront);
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
