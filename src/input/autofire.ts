import { AUTO_FIRE, BOSS, ENEMIES } from '../config.ts';
import type { World } from '../sim/world.ts';

/**
 * Finds something to shoot: the nearest target in clear view.
 * With an aim angle, only targets in that direction count.
 */
export function findTarget(w: World, aim: number | null): { x: number; y: number } | null {
  const p = w.player;
  const reach = Math.min(AUTO_FIRE.range, p.radius + AUTO_FIRE.beyondLight);
  let best = Infinity;
  let found: { x: number; y: number } | null = null;

  const consider = (x: number, y: number, radius: number) => {
    const dx = x - p.x;
    const dy = y - p.y;
    const distance = Math.hypot(dx, dy) - radius;
    if (distance > reach || distance >= best) return;
    if (aim !== null) {
      const along = dx * Math.cos(aim) + dy * Math.sin(aim);
      const beside = Math.abs(dy * Math.cos(aim) - dx * Math.sin(aim));
      if (along <= 0 || beside > radius + AUTO_FIRE.slack) return;
    }
    if (isBlocked(w, x, y)) return;
    best = distance;
    found = { x, y };
  };

  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.at(i);
    if (e.hp > 0 && e.state !== 'flee') consider(e.x, e.y, ENEMIES[e.kind].radius);
  }
  if (w.boss && w.boss.state !== 'rise') consider(w.boss.x, w.boss.y, BOSS.radius);
  return found;
}

/** True if a rock or stump stands between the player and the point. */
function isBlocked(w: World, x: number, y: number): boolean {
  const p = w.player;
  const dx = x - p.x;
  const dy = y - p.y;
  const length2 = dx * dx + dy * dy || 1;
  return w.obstacles.some((o) => {
    const t = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.y - p.y) * dy) / length2));
    return Math.hypot(p.x + dx * t - o.x, p.y + dy * t - o.y) < o.r;
  });
}
