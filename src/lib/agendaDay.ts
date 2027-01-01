import type { CalEvent } from '../types';

/** Wapps whose calendar entries are things to do, not appointments. */
const TASK_SOURCES = new Set(['pinboard', 'pets', 'meds', 'cleaning', 'reminders', 'myday', 'finance', 'prepping', 'waste']);

export function isTaskEvent(e: Pick<CalEvent, 'key' | 'sourceModuleId' | 'appointment'>): boolean {
  if (e.appointment) return false;
  return (e.sourceModuleId !== undefined && TASK_SOURCES.has(e.sourceModuleId)) || e.key.startsWith('school-hw:');
}

/**
 * "School" of two children is one line with both people. The lines only show the start, so different
 * ends may share one. Where the end is shown, `sameEnd` keeps them apart.
 */
export function mergeSameEvents(events: readonly CalEvent[], sameEnd = false): CalEvent[] {
  const out = new Map<string, CalEvent>();
  for (const e of events) {
    const key = [e.title, e.start.getTime(), sameEnd ? e.end.getTime() : '', e.allDay, e.birthdayId ?? ''].join('|');
    const same = out.get(key);
    // Without a person the entry belongs to everybody, so it stays separate.
    if (!same || !same.memberIds.length || !e.memberIds.length) out.set(same ? `${key}|${e.key}` : key, e);
    else {
      out.set(key, {
        ...same,
        end: e.end > same.end ? e.end : same.end,
        memberIds: [...new Set([...same.memberIds, ...e.memberIds])],
      });
    }
  }
  return [...out.values()];
}

export interface AgendaDay {
  /** the next appointment that has not started yet, otherwise the running one */
  next?: CalEvent;
  /** all other appointments of the day */
  rows: CalEvent[];
  tasks: CalEvent[];
}

/** Splits a day into its next appointment, the other appointments and the things to do. */
export function agendaDay(events: readonly CalEvent[], now?: Date): AgendaDay {
  const tasks = events.filter(isTaskEvent);
  const appointments = events.filter((e) => !isTaskEvent(e));
  const merged = mergeSameEvents(appointments);
  if (!now) return { rows: merged, tasks };
  const upcoming = merged.find((e) => !e.allDay && e.start > now);
  if (upcoming) return { next: upcoming, rows: merged.filter((e) => e !== upcoming), tasks };
  const exact = mergeSameEvents(appointments, true);
  const running = exact.find((e) => !e.allDay && e.end > now);
  return { next: running, rows: mergeSameEvents(exact.filter((e) => e !== running)), tasks };
}
