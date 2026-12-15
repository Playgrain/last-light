/** Prints how long bots of different skill survive. Run with: npm run balance */
import { Bot } from '../tests/bot.ts';
import { BOSS } from '../src/config.ts';
import { World } from '../src/sim/world.ts';

const RUNS = 60;
const CAP = 900; // s, only reached if a boss fight drags on

const skills: [name: string, aimError: number, fireRange: number, reaction: number][] = [
  ['rookie', 0.12, 400, 0.4],
  ['average', 0.08, 340, 0.28],
  ['good', 0.05, 300, 0.2],
  ['perfect', 0, 260, 0],
];

for (const [name, aimError, fireRange, reaction] of skills) {
  const times: number[] = [];
  const causes: Record<string, number> = {};
  let shots = 0;
  let hits = 0;
  let kills = 0;
  let embers = 0;
  let lastLights = 0;
  let levels = 0;
  const fights: number[] = [];
  let reached = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    const w = new World(seed);
    const bot = new Bot(seed, aimError, fireRange, reaction);
    while (w.player.alive && !w.won && w.time < CAP) {
      bot.drive(w);
      w.step();
      for (const e of w.events) {
        if (e.type === 'shot') shots++;
        if (e.type === 'hit' || e.type === 'kill') hits++;
      }
      w.events.length = 0;
    }
    times.push(w.time);
    if (w.time > BOSS.at) reached++;
    if (w.won) fights.push(w.time - BOSS.at - BOSS.riseTime);
    levels += w.level;
    kills += w.kills;
    embers += w.embersTaken;
    lastLights += w.player.lastLightUses;
    const cause = w.player.alive ? 'won' : w.deathCause;
    causes[cause] = (causes[cause] ?? 0) + 1;
  }
  fights.sort((a, b) => a - b);
  times.sort((a, b) => a - b);
  const at = (q: number) => times[Math.floor(q * (RUNS - 1))]!.toFixed(0).padStart(4);
  console.log(
    `${name.padEnd(8)} time p10/50/90: ${at(0.1)}${at(0.5)}${at(0.9)} s  accuracy ${((hits / shots) * 100).toFixed(0)}%` +
      `  kills ${(kills / RUNS).toFixed(0)}  embers taken ${((embers / kills) * 100).toFixed(0)}%  last lights ${(lastLights / RUNS).toFixed(1)}  level ${(levels / RUNS).toFixed(1)}  boss reached ${reached}/${RUNS}, beaten ${fights.length}, median fight ${fights[fights.length >> 1]?.toFixed(0) ?? '-'} s  ends ${JSON.stringify(causes)}`,
  );
}
