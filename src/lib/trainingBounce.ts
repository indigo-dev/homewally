import { addDays, dayKey, daysBetweenYmd, startOfDay, startOfWeek } from './dates';
import { isTrainingPlanPaused, trainingFocus, type TrainingSettings, type TrainingState, type WorkoutLog } from './training';

/** How far the track reaches back. Older workouts stay in the history. */
export const TRACK_PAST = 84;
/** Room to the right of today: nothing is due later than in a week. */
export const TRACK_FUTURE = 8;
/** A longer gap lets the ball come to rest. Once a week is still a steady rhythm. */
const RHYTHM_DAYS = 8;

export interface BouncePoint {
  /** days from today, 0 = today, -3 = three days ago */
  day: number;
  logs: WorkoutLog[];
}
export interface BounceSegment {
  /** a full bounce, the last little ones, or rolling out */
  kind: 'hop' | 'settle' | 'roll';
  from: number;
  to: number;
}
export interface Bounce {
  points: BouncePoint[];
  segments: BounceSegment[];
  /** where the ball is: today while something is open, otherwise the next planned day */
  ball: number;
  paused: boolean;
}

/** The ball bounces from one workout to the next. Nothing here judges a gap: it rolls and waits. */
export function bounceSegments(days: number[], ball: number): BounceSegment[] {
  const stops = [...new Set(days)].sort((a, b) => a - b);
  if (stops.length && ball > stops[stops.length - 1]) stops.push(ball);
  return stops.slice(1).flatMap((to, i): BounceSegment[] => {
    const from = stops[i];
    if (to - from <= RHYTHM_DAYS) return [{ kind: 'hop', from, to }];
    return [
      { kind: 'settle', from, to: from + 2 },
      { kind: 'settle', from: from + 2, to: from + 3 },
      { kind: 'roll', from: from + 3, to },
    ];
  });
}

export function trainingBounce(state: TrainingState, today: Date, settings?: TrainingSettings, memberId?: string): Bounce {
  const todayKey = dayKey(today);
  const byDay = new Map<number, WorkoutLog[]>();
  for (const log of state.logs) {
    const day = daysBetweenYmd(todayKey, log.date);
    if (day > 0 || day < -TRACK_PAST) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), log]);
  }
  const points = [...byDay].map(([day, logs]) => ({ day, logs })).sort((a, b) => a.day - b.day);
  const paused = !!settings && isTrainingPlanPaused(settings, memberId);
  const { open, next } = trainingFocus(state, today, settings);
  const ball = paused || open.length || !next ? 0 : daysBetweenYmd(todayKey, dayKey(next.date));
  return {
    points,
    segments: bounceSegments(
      points.map((p) => p.day),
      ball,
    ),
    ball,
    paused,
  };
}

export const ofMember = (state: TrainingState, id?: string): TrainingState => ({
  plan: state.plan.filter((p) => p.memberId === id),
  logs: state.logs.filter((l) => l.memberId === id),
});

/** What someone can be proud of: done at all, and still at it. */
export function trainingSuccess(logs: WorkoutLog[], today: Date) {
  const start = startOfDay(today);
  const todayKey = dayKey(start);
  const past = logs.filter((l) => l.date <= todayKey);
  const since = dayKey(addDays(start, -27));
  const monday = startOfWeek(start, 1);
  const active = Array.from({ length: 12 }, (_, w) => {
    const from = dayKey(addDays(monday, -7 * w));
    const to = dayKey(addDays(monday, -7 * w + 7));
    return past.some((l) => l.date >= from && l.date < to);
  });
  // The running week is not over yet, so it never ends a row.
  const row = active.slice(active[0] ? 0 : 1);
  const end = row.indexOf(false);
  return {
    total: past.length,
    fourWeeks: past.filter((l) => l.date >= since).length,
    /** weeks in a row; an ended row is not mentioned, `weeksActive` always remains */
    weeksInRow: end < 0 ? row.length : end,
    weeksActive: active.filter(Boolean).length,
  };
}

/** The rare round number that deserves a bigger jump. */
export const isMilestone = (total: number) => total === 1 || total === 10 || total === 25 || (total > 0 && total % 50 === 0);
