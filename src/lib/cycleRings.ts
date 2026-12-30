import { daysBetweenYmd, parseYmd, type CycleDayLog, type CycleSettings, type CycleSummary, type CycleSymptom } from './cycle';
import { addDays, dayKey } from './dates';

/** Lengths outside of this are most likely a missing entry; `analyzeCycle` leaves them out as well. */
const SHORTEST = 18;
export const LONGEST = 60;
/** Cycles compared with the current one. */
export const RING_HISTORY = 6;

export interface CycleRing {
  /** first day of the bleeding, YYYY-MM-DD */
  start: string;
  /** days in this cycle; for the current one the days so far */
  length: number;
  periodLength: number;
  ongoing: boolean;
  /** false when the gap is too long or too short to say anything about the rhythm */
  counts: boolean;
  /** entries by day of the cycle */
  logs: ReadonlyMap<number, CycleDayLog>;
}

/** Newest cycle first. The current one is always the first entry. */
export function cycleRings(logs: CycleDayLog[], summary: CycleSummary, todayKey: string): CycleRing[] {
  const { periods } = summary;
  return periods
    .map((p, i): CycleRing => {
      const next = periods[i + 1];
      const length = next ? daysBetweenYmd(p.start, next.start) : Math.max(1, daysBetweenYmd(p.start, todayKey) + 1);
      const days = new Map<number, CycleDayLog>();
      for (const log of logs) {
        const day = daysBetweenYmd(p.start, log.date) + 1;
        if (day >= 1 && day <= length && log.date <= todayKey) days.set(day, log);
      }
      return {
        start: p.start,
        length,
        periodLength: p.length,
        ongoing: !next,
        counts: !next || (length >= SHORTEST && length <= LONGEST),
        logs: days,
      };
    })
    .reverse();
}

export interface StartRange {
  from: string;
  to: string;
  /** cycle lengths the range is built on */
  min: number;
  max: number;
  /** number of own cycles behind it; 0 means the value from the settings */
  basis: number;
  state: 'ahead' | 'open' | 'past';
}

/**
 * When the next bleeding may begin: the span of the last own cycles. With fewer than three of them the span
 * would look more precise than it is, so it is widened by two days on each side.
 */
export function nextStartRange(summary: CycleSummary, settings: CycleSettings, todayKey: string): StartRange | null {
  const last = summary.periods.at(-1);
  if (!last) return null;
  const own = summary.cycleLengths.slice(-RING_HISTORY);
  const lengths = own.length ? own : [settings.defaultCycleLength];
  const slack = own.length < 3 ? 2 : 0;
  const min = Math.min(...lengths) - slack;
  const max = Math.max(...lengths) + slack;
  const from = dayKey(addDays(parseYmd(last.start), min));
  const to = dayKey(addDays(parseYmd(last.start), max));
  return { from, to, min, max, basis: own.length, state: todayKey < from ? 'ahead' : todayKey > to ? 'past' : 'open' };
}

export interface DayPattern {
  /** earlier cycles that reached this day */
  of: number;
  bleeding: number;
  symptoms: { id: CycleSymptom; n: number }[];
}

/** What was entered around this day (one day before to one day after) in the earlier cycles. It counts, nothing else. */
export function patternAt(rings: CycleRing[], day: number): DayPattern {
  const past = rings.filter((r) => !r.ongoing && r.counts && r.length >= day).slice(0, RING_HISTORY);
  const count = new Map<CycleSymptom, number>();
  for (const ring of past) {
    const seen = new Set<CycleSymptom>();
    for (let d = day - 1; d <= day + 1; d++) ring.logs.get(d)?.symptoms?.forEach((s) => seen.add(s));
    seen.forEach((s) => count.set(s, (count.get(s) ?? 0) + 1));
  }
  return {
    of: past.length,
    bleeding: past.filter((r) => day <= r.periodLength).length,
    symptoms: [...count].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)),
  };
}

/** Days once around the ring. Two spare days keep the end of the longest cycle apart from its beginning. */
export function ringScale(rings: CycleRing[], range: StartRange | null): number {
  const lengths = rings.filter((r) => r.counts).map((r) => r.length);
  return Math.min(LONGEST, Math.max(21, range ? range.max + 1 : 0, ...lengths)) + 2;
}

/** The next three possible starts. Every further one is less certain, so its span grows with it. */
export function startRanges(summary: CycleSummary, range: StartRange | null): { from: string; to: string }[] {
  const last = summary.periods.at(-1);
  if (!last || !range || range.state === 'past') return [];
  const start = parseYmd(last.start);
  return [1, 2, 3].map((n) => ({ from: dayKey(addDays(start, n * range.min)), to: dayKey(addDays(start, n * range.max)) }));
}

/** Complaints of all shown cycles. Those that appear outside of the bleeding come first: there the pattern is less obvious. */
export function symptomsIn(rings: CycleRing[]): CycleSymptom[] {
  const count = new Map<CycleSymptom, { days: number; apart: number }>();
  for (const ring of rings) {
    for (const [day, log] of ring.logs) {
      for (const id of log.symptoms ?? []) {
        const c = count.get(id) ?? { days: 0, apart: 0 };
        count.set(id, { days: c.days + 1, apart: c.apart + (day > ring.periodLength ? 1 : 0) });
      }
    }
  }
  return [...count].sort(([a, x], [b, y]) => y.apart - x.apart || y.days - x.days || a.localeCompare(b)).map(([id]) => id);
}

/** Average days of bleeding. A bleeding that may still go on is left out, it would pull the average down. */
export function usualBleeding(rings: CycleRing[]): number | null {
  const done = rings.filter((r) => !r.ongoing || r.length > r.periodLength + 2).slice(0, RING_HISTORY);
  return done.length ? Math.round(done.reduce((sum, r) => sum + r.periodLength, 0) / done.length) : null;
}
