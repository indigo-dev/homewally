import { useMemo } from 'react';
import { planWeek, type WeekPlan } from '../lib/calendarWeek';
import { addDays, dayKey, MONTH_BUF_WEEKS, MONTH_VISIBLE_WEEKS } from '../lib/dates';
import type { CalEvent, DayMarks, Member } from '../types';
import { bucketEventsByDay, type ViewProps } from './common';

/** height of the dates in the open week */
export const OPEN_HEAD = 58;

export interface TapeWeek {
  start: Date;
  plan: WeekPlan;
  marks: (DayMarks | undefined)[];
  sig: string;
}

export const TAPE_WEEKS = MONTH_VISIBLE_WEEKS + MONTH_BUF_WEEKS * 2;
/** The weeks of the tape with everything that is in them, sorted for the overview. */
export function useTapeWeeks(first: Date, events: readonly CalEvent[], marks: ViewProps['marks']): TapeWeek[] {
  return useMemo(() => {
    const from = addDays(first, -MONTH_BUF_WEEKS * 7);
    // demo families have school as single entries; real timetables only appear in the open week
    const list = events.filter((e) => !(e.calendarName === 'Demo' && e.key.endsWith('-school')));
    const byDay = bucketEventsByDay(list, from, TAPE_WEEKS * 7);
    return Array.from({ length: TAPE_WEEKS }, (_, w) => {
      const start = addDays(from, w * 7);
      const keys = Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i)));
      const plan = planWeek(keys.map((k) => byDay.get(k) ?? []));
      const dayMarks = keys.map((k) => marks.get(k));
      const sig = `${plan.sig}#${dayMarks.map((m) => (m ? [...m.publicNames, '/', ...m.schoolNames].join() : '')).join('|')}`;
      return { start, plan, marks: dayMarks, sig };
    });
  }, [first, events, marks]);
}

/** Quiet stripes in the colours of all people involved. */
export function peopleBand(members: readonly Member[], deg: number, pct = 30): string {
  const soft = (c: string) => `color-mix(in srgb, ${c} ${pct}%, var(--tint-base, var(--surface)))`;
  if (members.length === 0) return 'var(--surface-2)';
  if (members.length === 1) return soft(members[0].color);
  const step = 100 / members.length;
  return `linear-gradient(${deg}deg, ${members.map((m, i) => `${soft(m.color)} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
}
