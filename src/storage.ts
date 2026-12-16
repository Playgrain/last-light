/**
 * Best results, settings and the finished lesson in localStorage, as one JSON object.
 * Every failure is survivable: the game just forgets.
 */
export interface Best {
  time: number; // s
  score: number; // points
}

export const SHAKE_LEVELS = ['off', 'low', 'full'] as const;

export interface Settings {
  music: number; // 0 to 1
  effects: number; // 0 to 1
  shake: (typeof SHAKE_LEVELS)[number];
  reducedFlashing: boolean;
  highContrast: boolean;
  autoFire: boolean;
}

type Source = () => Storage;

const KEY = 'last-light';
const local: Source = () => localStorage;

function read(storage: Source): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(storage().getItem(KEY) ?? '{}');
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? { ...data } : {};
  } catch {
    return {};
  }
}

/** Replaces one part and keeps the others. */
function write(storage: Source, part: Record<string, unknown>): void {
  try {
    storage().setItem(KEY, JSON.stringify({ ...read(storage), ...part }));
  } catch {
    // Storage is full or blocked.
  }
}

const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const share = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

export function loadBest(storage = local): Best {
  const best = read(storage).best as Partial<Best> | null | undefined;
  return { time: amount(best?.time), score: amount(best?.score) };
}

/** Saves what improved. Reports which records are new. */
export function recordRun(run: Best, storage = local): { best: Best; newTime: boolean; newScore: boolean } {
  const old = loadBest(storage);
  const newTime = run.time > old.time;
  const newScore = run.score > old.score;
  const best = { time: Math.max(old.time, run.time), score: Math.max(old.score, run.score) };
  if (newTime || newScore) write(storage, { best });
  return { best, newTime, newScore };
}

/** calm is true when the system asks for reduced motion. It only sets the defaults. */
export function loadSettings(calm: boolean, storage = local): Settings {
  const s = (read(storage).settings ?? {}) as Partial<Record<keyof Settings, unknown>>;
  return {
    music: share(s.music, 0.7),
    effects: share(s.effects, 0.8),
    shake: SHAKE_LEVELS.find((level) => level === s.shake) ?? (calm ? 'low' : 'full'),
    reducedFlashing: flag(s.reducedFlashing, calm),
    highContrast: flag(s.highContrast, false),
    autoFire: flag(s.autoFire, false),
  };
}

export function saveSettings(settings: Settings, storage = local): void {
  write(storage, { settings });
}

/** True once the introduction was finished or skipped. */
export function loadTaught(storage = local): boolean {
  const { taught, hints } = read(storage);
  // Version 1.0 counted 5 text hints instead. Who finished those knows the game.
  return taught === true || amount(hints) >= 5;
}

export function saveTaught(storage = local): void {
  write(storage, { taught: true });
}
