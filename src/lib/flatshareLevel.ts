import { addDays, startOfDay } from './dates';
import { isAnnouncement, type FlatshareAnnouncement, type FlatshareNote, type FlatshareRule } from './flatshare';

/*
 * The level of the flat: a line through the next days. 0 is normal, above it gets louder, below everyone
 * keeps it down. Announcements bend it, quiet hours from the house rules let it sink a little.
 */

export const HOUR = 3_600_000;
/** How long the line takes to rise or sink around the beginning and the end. */
const EDGE = 2 * HOUR;
const LOUD = 0.9;
const QUIET = -0.85;
const REST = -0.32;

export interface Span {
  from: number;
  to: number;
}
export interface Rest extends Span {
  title: string;
}

export const strength = (level: FlatshareAnnouncement['level']) => (level === 'loud' ? LOUD : QUIET);

/** Announcements that are running or still to come, the next one first. */
export function announcements(notes: readonly FlatshareNote[], now: number): FlatshareAnnouncement[] {
  return notes
    .filter(isAnnouncement)
    .filter((note) => note.to > now)
    .sort((a, b) => a.from - b.from || a.createdAt - b.createdAt);
}

const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime();
};

/** Quiet hours from the house rules between two moments. */
export function restSpans(rules: readonly FlatshareRule[], from: number, to: number): Rest[] {
  const out: Rest[] = [];
  for (const { quiet, title } of rules) {
    if (!quiet) continue;
    const night = quiet.to <= quiet.from;
    for (let day = addDays(startOfDay(new Date(from)), -1); day.getTime() < to; day = addDays(day, 1)) {
      const morning = night ? addDays(day, 1) : day;
      if (quiet.weekdays && (morning.getDay() === 0 || morning.getDay() === 6)) continue;
      const span = { from: at(day, quiet.from), to: at(morning, quiet.to), title };
      if (span.to > from && span.from < to) out.push(span);
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/** 1 inside the span, 0 outside, with soft edges around both ends. */
export const within = ({ from, to }: Span, time: number) => smooth((time - from + EDGE / 2) / EDGE) * smooth((to + EDGE / 2 - time) / EDGE);

export interface Bend extends Span {
  /** -1 (silent) to 1 (loud) */
  amount: number;
}

/** Level at one moment. Loud wins, because that is what everybody will hear. */
export function levelAt(time: number, bends: readonly Bend[], rests: readonly Span[]): number {
  let up = 0;
  let down = 0;
  for (const rest of rests) down = Math.min(down, REST * within(rest, time));
  for (const bend of bends) {
    const v = bend.amount * within(bend, time);
    if (v > 0) up = Math.max(up, v);
    else down = Math.min(down, v);
  }
  return up > 0.02 ? up : down || 0;
}

/** SVG path of a value over time. The number of points depends only on the range, so that paths can morph. */
export function pathOf(from: number, to: number, step: number, x: (time: number) => number, y: (time: number) => number): string {
  let d = '';
  for (let time = from; time <= to; time += step) d += `${d ? 'L' : 'M'}${x(time).toFixed(1)} ${y(time).toFixed(1)}`;
  return d;
}

const meet = (a: Span, b: Span) => a.from < b.to && b.from < a.to;

/** Another announcement at the same time that wants the opposite. */
export const clashOf = (
  one: Span & { id?: string; level: FlatshareAnnouncement['level'] },
  all: readonly FlatshareAnnouncement[],
): FlatshareAnnouncement | undefined => all.find((other) => other.id !== one.id && other.level !== one.level && meet(one, other));

/** Quiet hours that a loud announcement runs into. */
export const restOf = (one: Span & { level: FlatshareAnnouncement['level'] }, rules: readonly FlatshareRule[]): Rest | undefined =>
  one.level === 'loud' ? restSpans(rules, one.from, one.to)[0] : undefined;

/** What everybody has to know right now, and what comes next within two days. */
export function boardNow(notes: readonly FlatshareNote[], rules: readonly FlatshareRule[], now: number) {
  const all = announcements(notes, now);
  const running = all.filter((note) => note.from <= now);
  return {
    current: running.find((note) => note.level === 'quiet') ?? running[0],
    rest: restSpans(rules, now, now + 1).find((rest) => rest.from <= now),
    next: all.find((note) => note.from > now && note.from < now + 48 * HOUR),
  };
}

/** Whole hours around the place that was pulled: three hours, longer if pulled sideways, never in the past. */
export function pulledSpan(centre: number, pointer: number, now: number, end: number): Span {
  const round = (time: number) => Math.round(time / HOUR) * HOUR;
  const first = Math.floor(now / HOUR) * HOUR;
  const from = Math.min(Math.max(first, round(Math.min(centre - 1.5 * HOUR, pointer))), end - HOUR);
  return { from, to: Math.min(end, Math.max(from + HOUR, round(Math.max(centre + 1.5 * HOUR, pointer)))) };
}
