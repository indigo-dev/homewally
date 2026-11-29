/*
 * Lets other parts of the app (the voice control) select specific children in the timetable view.
 * The timetable keeps its own child selection (`chosen`) independent from the calendar filter;
 * a request waits here until TimetableModule is mounted (or delivers immediately if already open).
 */

export interface TimetableRequest {
  /** member IDs to display; empty = show all timetables */
  memberIds: string[];
}

let pending: TimetableRequest | null = null;
const listeners = new Set<(r: TimetableRequest) => void>();

function deliver() {
  if (!pending || !listeners.size) return;
  const r = pending;
  pending = null;
  listeners.forEach((fn) => fn(r));
}

export function requestTimetable(memberIds: string[]) {
  pending = { memberIds: [...memberIds] };
  deliver();
}

/** TimetableModule listens here; a request made before mount arrives immediately. */
export function onTimetableRequest(fn: (r: TimetableRequest) => void): () => void {
  listeners.add(fn);
  deliver();
  return () => listeners.delete(fn);
}
