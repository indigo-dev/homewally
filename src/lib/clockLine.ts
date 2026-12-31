import type { CalEvent } from '../types';
import { mergeSameEvents } from './agendaDay';
import { isAside } from './calendarWeek';
import { addDays, startOfDay } from './dates';

/** The day as a line: where today's appointments lie and how far the day has come (dashboard clock). */

const HOUR = 3_600_000;
/** More people at once share the last lane. */
const MAX_LANES = 3;
/** Even a short appointment stays visible from a distance. */
const MIN_WIDTH = 2.5;

export interface DayBlock {
  key: string;
  /** percent of the line */
  left: number;
  width: number;
  lane: number;
  past: boolean;
  memberIds: string[];
}

export interface ClockLine {
  blocks: DayBlock[];
  lanes: number;
  /** percent of the line */
  now: number;
  ticks: { hour: number; left: number }[];
}

/** Usually 6 to 22 o'clock. The whole day as soon as the time or an appointment lies outside. */
export function clockLine(events: readonly CalEvent[], now: Date): ClockLine {
  const day = startOfDay(now);
  const tomorrow = addDays(day, 1);
  const hourOf = (d: Date) => (d <= day ? 0 : d >= tomorrow ? 24 : d.getHours() + d.getMinutes() / 60);
  const today = mergeSameEvents(
    events.filter((e) => !e.allDay && !isAside(e) && e.start < tomorrow && e.end > day),
    true,
  ).sort((a, b) => a.start.getTime() - b.start.getTime());

  const at = hourOf(now);
  const whole = at < 6 || at > 22 || today.some((e) => hourOf(e.start) < 6 || hourOf(e.end) > 22);
  const from = whole ? 0 : 6;
  const span = whole ? 24 : 16;
  const percent = (hour: number) => ((hour - from) / span) * 100;

  const ends: number[] = [];
  const blocks = today.map((e): DayBlock => {
    const start = Math.max(e.start.getTime(), day.getTime());
    let lane = ends.findIndex((end) => end <= start);
    if (lane < 0) lane = Math.min(ends.length, MAX_LANES - 1);
    ends[lane] = Math.max(ends[lane] ?? 0, e.end.getTime(), start + HOUR / 4);
    const width = Math.max(MIN_WIDTH, percent(hourOf(e.end)) - percent(hourOf(e.start)));
    return { key: e.key, left: Math.min(100 - width, percent(hourOf(e.start))), width, lane, past: e.end <= now, memberIds: e.memberIds };
  });
  const ticks = [0, 1, 2, 3, 4].map((i) => ({ hour: from + (span / 4) * i, left: i * 25 }));
  return { blocks, lanes: ends.length, now: percent(at), ticks };
}
