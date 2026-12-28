import type { AppConfig, Subject, Timetable } from '../types';

export interface TimetableDraft {
  memberId: string;
  original: Timetable;
  cells: Timetable['cells'];
  cellsB?: Timetable['cells'];
  /** which grid is currently painted in edit mode */
  activeWeek?: 'A' | 'B';
  added: Subject[];
}

export function paintLesson(draft: TimetableDraft, day: number, period: number, value: string | null): TimetableDraft {
  if (draft.activeWeek === 'B' && draft.cellsB) {
    if (draft.cellsB[day][period] === value) return draft;
    const cellsB = draft.cellsB.slice();
    cellsB[day] = cellsB[day].slice();
    cellsB[day][period] = value;
    return { ...draft, cellsB };
  }
  if (draft.cells[day][period] === value) return draft;
  const cells = draft.cells.slice();
  cells[day] = cells[day].slice();
  cells[day][period] = value;
  return { ...draft, cells };
}

export function hasDraftChanges(draft: TimetableDraft): boolean {
  const bChanged = JSON.stringify(draft.cellsB ?? null) !== JSON.stringify(draft.original.cellsB ?? null);
  return draft.added.length > 0 || bChanged || draft.cells.some((row, d) => row.some((value, p) => value !== draft.original.cells[d][p]));
}

/** Commit the grid and any new family subjects together, never a stale snapshot of other children. */
export function applyTimetableDraft(config: AppConfig, draft: TimetableDraft): AppConfig | null {
  const current = config.members.find((m) => m.id === draft.memberId)?.timetable;
  const { original } = draft;
  if (
    !current ||
    current.schoolType !== original.schoolType ||
    JSON.stringify(current.periods) !== JSON.stringify(original.periods) ||
    JSON.stringify(current.cells) !== JSON.stringify(original.cells) ||
    JSON.stringify(current.cellsB ?? null) !== JSON.stringify(original.cellsB ?? null)
  ) {
    return null;
  }
  const nextTt: Timetable = { ...current, cells: draft.cells };
  if (draft.cellsB) nextTt.cellsB = draft.cellsB;
  else delete nextTt.cellsB;
  return {
    ...config,
    members: config.members.map((m) => (m.id === draft.memberId ? { ...m, timetable: nextTt } : m)),
    school: draft.added.length ? { ...config.school, custom: [...config.school.custom, ...draft.added] } : config.school,
  };
}
