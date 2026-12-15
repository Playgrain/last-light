import { ARENA, ENEMIES, SHOT, SIM } from '../config.ts';
import { hitsObstacle } from './arena.ts';
import { damageEnemy } from './enemies.ts';
import type { World } from './world.ts';

export interface Bolt {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  angle: number;
  life: number;
}

export const createBolt = (): Bolt => ({ x: 0, y: 0, prevX: 0, prevY: 0, angle: 0, life: 0 });

export function fireBolt(w: World, angle: number): void {
  const b = w.bolts.add();
  b.x = b.prevX = w.player.x + Math.cos(angle) * SHOT.muzzle;
  b.y = b.prevY = w.player.y + Math.sin(angle) * SHOT.muzzle;
  b.angle = angle;
  b.life = SHOT.life;
  w.events.push({ type: 'shot', x: b.x, y: b.y, angle });
}

const MAX_ENEMY_RADIUS = Math.max(...Object.values(ENEMIES).map((e) => e.radius));

export function stepBolts(w: World): void {
  for (let i = w.bolts.count - 1; i >= 0; i--) {
    const b = w.bolts.at(i);
    b.x += Math.cos(b.angle) * SHOT.speed * SIM.step;
    b.y += Math.sin(b.angle) * SHOT.speed * SIM.step;
    b.life -= SIM.step;

    const outside = b.x < 0 || b.y < 0 || b.x > ARENA.width || b.y > ARENA.height;
    if (b.life <= 0 || outside) {
      w.bolts.removeAt(i);
      continue;
    }
    if (hitsObstacle(b.x, b.y, SHOT.radius, w.obstacles)) {
      w.events.push({ type: 'blocked', x: b.x, y: b.y, angle: b.angle });
      w.bolts.removeAt(i);
      continue;
    }
    const n = w.grid.query(b.x, b.y, MAX_ENEMY_RADIUS + SHOT.radius);
    for (let j = 0; j < n; j++) {
      const e = w.enemies.at(w.grid.found[j]!);
      const reach = ENEMIES[e.kind].radius + SHOT.radius;
      if (e.hp <= 0 || (e.x - b.x) ** 2 + (e.y - b.y) ** 2 > reach * reach) continue;
      damageEnemy(w, e, SHOT.damage, b.angle, SHOT.knockback);
      w.bolts.removeAt(i);
      break;
    }
  }
}
