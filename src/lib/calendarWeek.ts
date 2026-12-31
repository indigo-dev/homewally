import type { CalEvent } from '../types';
import { isTaskEvent } from './agendaDay';
import { addDays, dominantMonth, startOfWeek } from './dates';

/** How the overview sorts what comes together from Wapps, subscriptions and linked calendars (DESIGN_SYSTEM §8, „Kalender“). */

/** Entries that inform or fall due, but bind nobody: they never take a place in a person's row. */
const QUIET_SOURCES = new Set(['meals', 'cycle', 'health']);

/** Things to do, routines and meals: "+3" at the day, written out only when the day is open. */
export function isAside(e: Pick<CalEvent, 'key' | 'sourceModuleId' | 'allDay' | 'appointment'>): boolean {
  if (e.appointment) return false;
  if (isTaskEvent(e)) return true;
  if (e.sourceModuleId === undefined) return false;
  // a workout without a time fits in anywhere, one with a time is an appointment
  return QUIET_SOURCES.has(e.sourceModuleId) || (e.sourceModuleId === 'training' && e.allDay);
}

const DAY_MS = 86_400_000;
/** From this many days a week on something is part of everyday life. */
const ROUTINE_DAYS = 3;

export interface WeekSpan {
  e: CalEvent;
  /** first and last column, 0–6 */
  from: number;
  to: number;
}

export interface WeekDay {
  /** appointments, all-day entries first */
  main: CalEvent[];
  aside: CalEvent[];
}

export interface WeekPlan {
  days: WeekDay[];
  /** keys of the appointments that repeat on most days and step back */
  routine: ReadonlySet<string>;
  /** all-day entries over several days, longest first */
  spans: WeekSpan[];
  /** changes whenever something visible changes, so that untouched weeks keep their picture */
  sig: string;
}

const lastsDays = (e: CalEvent) => e.allDay && e.end.getTime() - e.start.getTime() > DAY_MS * 1.5;

/** @param days the entries of the seven days, as they come from `bucketEventsByDay` */
export function planWeek(days: readonly (readonly CalEvent[])[]): WeekPlan {
  const planned: WeekDay[] = days.map((list) => ({ main: list.filter((e) => !isAside(e)), aside: list.filter(isAside) }));

  // Different entries with the same name and people on several days. One long entry counts once.
  const byName = new Map<string, Set<string>>();
  const nameOf = (e: CalEvent) => `${e.title}|${e.memberIds.join()}`;
  const columns = new Map<string, WeekSpan>();
  planned.forEach(({ main }, i) => {
    for (const e of main) {
      const keys = byName.get(nameOf(e)) ?? new Set();
      byName.set(nameOf(e), keys.add(e.key));
      if (!lastsDays(e)) continue;
      const span = columns.get(e.key);
      if (span) span.to = i;
      else columns.set(e.key, { e, from: i, to: i });
    }
  });
  const routine = new Set([...byName.values()].filter((keys) => keys.size >= ROUTINE_DAYS).flatMap((keys) => [...keys]));
  const spans = [...columns.values()].sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);

  const sig = days
    .map((list) =>
      list
        .map((e) => [e.key, e.title, +e.start, +e.end, e.memberIds.join(), e.location ?? '', e.notes ?? '', e.calendarName ?? ''].join('~'))
        .join('^'),
    )
    .join('|');
  return { days: planned, routine, spans, sig };
}

/** The people with something out of the ordinary that day; `null` stands for an entry that concerns everybody. */
export function dayDots(plan: WeekPlan, day: number): (string | null)[] {
  const out = new Set<string | null>();
  for (const e of plan.days[day].main) {
    if (plan.routine.has(e.key) || lastsDays(e)) continue;
    if (e.memberIds.length === 0) out.add(null);
    else e.memberIds.forEach((id) => out.add(id));
  }
  return [...out];
}

/**
 * What a row has room for: out of the ordinary first, then in the order of the day.
 * Nothing disappears silently, `more` says how much is left out.
 */
export function fitLane<T extends { routine: boolean }>(entries: readonly T[], room: number): { shown: T[]; more: number } {
  if (entries.length <= room) return { shown: [...entries], more: 0 };
  const keep = new Set([...entries].sort((a, b) => Number(a.routine) - Number(b.routine)).slice(0, Math.max(1, room)));
  return { shown: entries.filter((e) => keep.has(e)), more: entries.length - keep.size };
}

/** Which week and which day in it are unfolded. No week: the whole month. */
export interface OverviewOpen {
  week: Date | null;
  day: Date | null;
}

/** Everything the overview needs to show this day: its week open, the one before it in view above. */
export function overviewAt(date: Date, weekStartsOn: 0 | 1, day: Date | null = null): { open: OverviewOpen; anchor: Date } {
  const week = startOfWeek(date, weekStartsOn);
  return { open: { week, day }, anchor: addDays(week, -7) };
}

/** Is the open week among the rows that are on screen? */
export const openInSight = (open: OverviewOpen, anchor: Date): boolean =>
  !!open.week && open.week >= anchor && open.week < addDays(anchor, 5 * 7);

/** The month in the title: the one of the open day or week as long as it is in sight, otherwise what fills the screen. */
export function overviewMonth(open: OverviewOpen, anchor: Date, today: Date): Date {
  if (open.week && openInSight(open, anchor)) {
    const end = addDays(open.week, 7);
    const d = open.day ?? (today >= open.week && today < end ? today : addDays(open.week, 3));
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }
  const { year, month } = dominantMonth(anchor);
  return new Date(year, month, 1);
}
