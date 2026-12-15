import { ARENA, CAMERA, SIM, VIEW } from '../config.ts';

/**
 * Lives in the simulation because enemies spawn just outside the visible screen.
 * x and y are the center of the view. Screen shake is added later by the renderer.
 */
export interface Camera {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  width: number;
}

const clampAxis = (v: number, size: number, arena: number) =>
  Math.max(size / 2 - ARENA.border, Math.min(arena + ARENA.border - size / 2, v));

export function createCamera(width: number): Camera {
  const x = ARENA.width / 2;
  const y = ARENA.height / 2;
  return { x, y, prevX: x, prevY: y, width };
}

/** True if the point is on screen, at least margin away from the edge. */
export function isOnScreen(c: Camera, x: number, y: number, margin: number): boolean {
  return Math.abs(x - c.x) < c.width / 2 - margin && Math.abs(y - c.y) < VIEW.height / 2 - margin;
}

export function stepCamera(c: Camera, playerX: number, playerY: number, aimX: number, aimY: number): void {
  c.prevX = c.x;
  c.prevY = c.y;
  const aim = Math.hypot(aimX, aimY);
  const lean = aim > 0 ? Math.min(CAMERA.leanMax, aim * CAMERA.lean) / aim : 0;
  const k = 1 - Math.exp(-CAMERA.follow * SIM.step);
  c.x = clampAxis(c.x + (playerX + aimX * lean - c.x) * k, c.width, ARENA.width);
  c.y = clampAxis(c.y + (playerY + aimY * lean - c.y) * k, VIEW.height, ARENA.height);
}
