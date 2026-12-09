import type { CalEvent, ViewMode } from '../types';

/*
 * Lets other parts of the app (voice control, event reminders) switch the calendar's view, date, or open an event.
 * The calendar keeps these as its own state; a request waits here until the calendar is on screen and picks it up.
 */

export interface CalendarRequest {
  view?: ViewMode;
  date?: Date;
  event?: CalEvent;
}

let pending: CalendarRequest | null = null;
const listeners = new Set<(r: CalendarRequest) => void>();

function deliver() {
  if (!pending || !listeners.size) return;
  const r = pending;
  pending = null;
  listeners.forEach((fn) => fn(r));
}

export function requestCalendar(r: CalendarRequest) {
  if (!r.view && !r.date && !r.event) return;
  pending = r;
  deliver();
}

/** The calendar listens here; a request made before it was mounted arrives right away. */
export function onCalendarRequest(fn: (r: CalendarRequest) => void): () => void {
  listeners.add(fn);
  deliver();
  return () => listeners.delete(fn);
}
