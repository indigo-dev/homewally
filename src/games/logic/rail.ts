/*
 * The rank rail: where does each face sit? 1 = top, 0 = bottom. Everything here is plain numbers, so the
 * start page (faces glide while the reel turns) and a running round (own face climbs) share one truth.
 */

/** Best place, and the lowest one somebody with a result can have. Below sit those who have not played. */
export const RAIL_TOP = 0.88;
export const RAIL_LOW = 0.2;
/** A run that beats the best by this much reaches the very end of the rail. */
const BEYOND = 1.35;

export type Values = Record<string, number | undefined>;
export interface Runner {
  id: string;
  value: number;
  at: number;
}

const ahead = (a: number, b: number, lowerIsBetter: boolean) => (lowerIsBetter ? a < b : a > b);

/**
 * Everyone with a result, best first, spread so that no two faces are closer than `gap`.
 * `even` is for a running round: places follow the plain value, so the own face moves at a steady pace.
 */
export function runners(values: Values, lowerIsBetter: boolean, { gap = 0.12, even = false } = {}): Runner[] {
  const list = Object.entries(values)
    .filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))
    .sort((a, b) => (lowerIsBetter ? a[1] - b[1] : b[1] - a[1]));
  if (!list.length) return [];
  const best = list[0][1];
  const worst = list[list.length - 1][1];
  const step = Math.min(gap, list.length > 1 ? (RAIL_TOP - RAIL_LOW) / (list.length - 1) : gap);
  let last = RAIL_TOP + step;
  const wishFor = (value: number) => {
    if (even) return lowerIsBetter ? 1 - (value / Math.max(1, worst)) * (1 - RAIL_LOW) : (value / Math.max(1, best)) * RAIL_TOP;
    const ratio = best === value ? 1 : lowerIsBetter ? best / value : value / best;
    // half as good already is the lower end: near misses must look near, not identical
    return RAIL_LOW + (RAIL_TOP - RAIL_LOW) * Math.max(0, (ratio - 0.45) / 0.55);
  };
  const placed = list.map(([id, value]) => {
    const wish = wishFor(value);
    last = Math.min(wish, last - step);
    return { id, value, at: last };
  });
  // too many at the lower end: push them up again, keeping the order
  let floor = RAIL_LOW - step;
  for (let i = placed.length - 1; i >= 0; i--) {
    placed[i].at = Math.max(placed[i].at, floor + step);
    floor = placed[i].at;
  }
  return placed;
}

/** Where a running result stands between the others. Points climb from 0, times and strokes sink from the top. */
export function liveAt(value: number, others: Runner[], lowerIsBetter: boolean): number {
  if (!others.length) return lowerIsBetter ? RAIL_TOP : value > 0 ? RAIL_TOP : 0;
  const marks = [...others].sort((a, b) => a.value - b.value);
  const last = marks[marks.length - 1];
  const points: [number, number][] = [
    [0, lowerIsBetter ? 1 : 0],
    ...marks.map((m): [number, number] => [m.value, m.at]),
    [last.value * BEYOND, lowerIsBetter ? 0.04 : 1],
  ];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (value <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (value - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/** Whom did the running result pass between two moments (points), or who got past it (times, strokes)? */
export function crossed(before: number, after: number, others: Runner[]): string[] {
  if (after <= before) return [];
  return others
    .filter((o) => o.value >= before && o.value < after)
    .sort((a, b) => a.value - b.value)
    .map((o) => o.id);
}

export type Goal =
  | { kind: 'first' }
  | { kind: 'alone' }
  | { kind: 'lead'; next: string }
  | { kind: 'missing'; next: string }
  | { kind: 'chase'; next: string; gap: number };

/** What is there to win for `me`? The one sentence on the stage. */
export function goalFor(values: Values, me: string, lowerIsBetter: boolean): Goal {
  const mine = values[me];
  const others = runners({ ...values, [me]: undefined }, lowerIsBetter);
  if (mine === undefined) return others.length ? { kind: 'missing', next: others[others.length - 1].id } : { kind: 'first' };
  if (!others.length) return { kind: 'alone' };
  const front = others.filter((o) => !ahead(mine, o.value, lowerIsBetter));
  if (!front.length) return { kind: 'lead', next: others[0].id };
  const next = front[front.length - 1];
  // drawing level is not passing
  return { kind: 'chase', next: next.id, gap: Math.abs(next.value - mine) + 1 };
}

/** Who sits next to `me` at the table? */
export function nextInLine(ids: string[], me: string): string | undefined {
  const next = ids[(ids.indexOf(me) + 1) % ids.length];
  return next === me ? undefined : next;
}

/**
 * The most tempting game to open with: the one where `me` is closest behind somebody.
 * Without a chase: a game the others have played, else `fallback`.
 */
export function mostTempting(games: { values: Values; lowerIsBetter: boolean }[], me: string, fallback: number): number {
  let best = -1;
  let closest = Infinity;
  games.forEach(({ values, lowerIsBetter }, i) => {
    const goal = goalFor(values, me, lowerIsBetter);
    if (goal.kind !== 'chase') return;
    const share = goal.gap / Math.max(1, values[me] ?? 1);
    if (share < closest) {
      closest = share;
      best = i;
    }
  });
  if (best >= 0) return best;
  const played = games.findIndex(({ values, lowerIsBetter }) => goalFor(values, me, lowerIsBetter).kind === 'missing');
  return played >= 0 ? played : fallback;
}
