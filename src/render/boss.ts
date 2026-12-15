import { BOSS, COLORS } from '../config.ts';
import { bossPhase } from '../sim/boss.ts';
import type { Boss } from '../sim/boss.ts';
import { dangerGlow, stamp, warmGlow } from './sprites.ts';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** 0 to 1 while a wind-up builds, otherwise 0. */
export function bossCharge(b: Boss): number {
  if (b.state === 'ringWarn') return 1 - b.timer / BOSS.ringWarn;
  if (b.state === 'chargeWarn') return 1 - b.timer / BOSS.chargeWarn;
  if (b.state === 'dimWarn') return 1 - b.timer / BOSS.dimWarn;
  return 0;
}

/** A black sun with a burning ring. Drawn above the darkness, so it can always be seen. */
export function drawBoss(g: G, b: Boss, x: number, y: number, time: number, calm: boolean): void {
  const risen = b.state === 'rise' ? Math.max(0.05, 1 - b.timer / BOSS.riseTime) : 1;
  const r = BOSS.radius * risen * risen;
  const charge = bossCharge(b);
  const flash = b.flash > 0 && !calm;
  const phase = bossPhase(b);

  if (b.state === 'chargeWarn') drawPath(g, b, x, y, charge);

  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.5 + charge * 0.4;
  // Before it dims the lantern it pulls its own light in, then bursts.
  const pull = b.state === 'dimWarn' ? 1 - charge * 0.45 : 1 + charge * 0.35;
  stamp(g, warmGlow, x, y, r * 2.5 * pull);
  g.globalAlpha = 0.3 + phase * 0.12 + charge * 0.3;
  stamp(g, dangerGlow, x, y, r * 2 * pull);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;

  // Flames around the rim: more and longer ones in later phases.
  const flames = 14 + phase * 4;
  g.fillStyle = flash ? COLORS.core : COLORS.lantern;
  g.beginPath();
  for (let i = 0; i < flames; i++) {
    const a = (i / flames) * TAU + time * 0.35 * phase;
    const wave = Math.sin(time * 7 + i * 2.4);
    const length = r * (0.2 + phase * 0.05 + wave * 0.07 + charge * 0.22) * pull;
    const half = (TAU / flames) * 0.5;
    g.moveTo(x + Math.cos(a - half) * r, y + Math.sin(a - half) * r);
    g.lineTo(x + Math.cos(a + 0.12) * (r + length), y + Math.sin(a + 0.12) * (r + length));
    g.lineTo(x + Math.cos(a + half) * r, y + Math.sin(a + half) * r);
  }
  g.fill();

  g.fillStyle = flash ? '#3A2A78' : b.flash > 0 ? '#1B1340' : '#07050F';
  g.strokeStyle = charge > 0 ? COLORS.danger : COLORS.core;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, r * 1.02, 0, TAU);
  g.fill();
  g.stroke();

  // Two slow eyes, narrow when calm and wide during a wind-up. Closed while it rests.
  const open = b.state === 'recover' ? 0.03 : 0.1 + charge * 0.12;
  g.fillStyle = COLORS.danger;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + side * r * 0.36, y - r * 0.05, r * 0.22, r * open, side * 0.3, 0, TAU);
    g.fill();
  }

  if (b.state === 'rise') return;
  const ring = BOSS.radius + 30;
  g.lineCap = 'butt';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,243,220,0.16)';
  g.beginPath();
  g.arc(x, y, ring, 0, TAU);
  g.stroke();
  g.strokeStyle = COLORS.danger;
  g.beginPath();
  g.arc(x, y, ring, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, b.hp / b.maxHp));
  g.stroke();
  // Notches where the next phases begin.
  g.strokeStyle = COLORS.night;
  for (const share of [BOSS.phase2, BOSS.phase3]) {
    const a = -Math.PI / 2 + TAU * share;
    g.beginPath();
    g.arc(x, y, ring, a - 0.03, a + 0.03);
    g.stroke();
  }
}

/** Marks the lane of a charge. Turns solid once the direction is final. */
function drawPath(g: G, b: Boss, x: number, y: number, charge: number): void {
  const locked = b.timer <= BOSS.chargeLock;
  g.save();
  g.translate(x, y);
  g.rotate(b.heading);
  g.globalAlpha = locked ? 0.34 : 0.14;
  g.fillStyle = COLORS.danger;
  g.fillRect(0, -BOSS.radius, BOSS.chargeDistance * Math.min(1, charge * 1.8), BOSS.radius * 2);
  g.restore();
}
