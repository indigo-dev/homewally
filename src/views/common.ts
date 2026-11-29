import { addDays, dayKey, startOfDay } from '../lib/dates';
import type { CalEvent, DayMarks, Member, ViewMode } from '../types';

export interface ViewProps {
  date: Date;
  now: Date;
  events: CalEvent[];
  onEvent: (e: CalEvent) => void;
  onOpen: (view: ViewMode, date: Date) => void;
  /** public / school holidays per dayKey */
  marks: Map<string, DayMarks>;
}

export function markClass(m: DayMarks | undefined): string {
  if (!m) return '';
  return `${m.publicNames.length ? 'holiday' : ''} ${m.schoolNames.length ? 'school' : ''}`;
}

export function membersOf(e: CalEvent, byId: Map<string, Member>): Member[] {
  return e.memberIds.map((id) => byId.get(id)).filter((m): m is Member => !!m);
}

/** Tinted background for an event block based on its first member colour. */
export function tint(color: string, pct = 22): string {
  return `color-mix(in srgb, ${color} ${pct}%, var(--tint-base, var(--surface)))`;
}

export function stripe(members: Member[]): string {
  if (members.length <= 1) return members[0]?.color ?? '#888';
  const step = 100 / members.length;
  return `linear-gradient(180deg, ${members.map((m, i) => `${m.color} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
}

/**
 * Buckets events into each visible day `[start, addDays(start, days))` in a single pass
 * and sorts each day's list (all-day events first, then ascending by start time).
 */
export function bucketEventsByDay(events: readonly CalEvent[], start: Date, days: number): Map<string, CalEvent[]> {
  const map = new Map<string, CalEvent[]>();
  if (days <= 0) return map;
  const end = addDays(start, days);
  for (const e of events) {
    if (e.end <= start || e.start >= end) continue;
    let d = e.start > start ? startOfDay(e.start) : start;
    const limit = e.end < end ? e.end : end;
    for (; d < limit; d = addDays(d, 1)) {
      const k = dayKey(d);
      let list = map.get(k);
      if (!list) {
        list = [];
        map.set(k, list);
      }
      list.push(e);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
  }
  return map;
}
