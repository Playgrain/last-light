/** Best results in localStorage. Every failure is survivable: the game just forgets. */
export interface Best {
  time: number; // s
  score: number; // points
}

const KEY = 'last-light';

const clean = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function loadBest(storage: () => Storage = () => localStorage): Best {
  try {
    const data = JSON.parse(storage().getItem(KEY) ?? '{}') as { best?: Partial<Best> } | null;
    return { time: clean(data?.best?.time), score: clean(data?.best?.score) };
  } catch {
    return { time: 0, score: 0 };
  }
}

/** Saves what improved. Reports which records are new. */
export function recordRun(
  run: Best,
  storage: () => Storage = () => localStorage,
): { best: Best; newTime: boolean; newScore: boolean } {
  const old = loadBest(storage);
  const newTime = run.time > old.time;
  const newScore = run.score > old.score;
  const best = { time: Math.max(old.time, run.time), score: Math.max(old.score, run.score) };
  if (newTime || newScore) {
    try {
      storage().setItem(KEY, JSON.stringify({ best }));
    } catch {
      // Storage is full or blocked.
    }
  }
  return { best, newTime, newScore };
}
