import type { DayMarks, Member, Period, Subject } from '../types';
import { t } from '../i18n';
import type { DaysOff, SchoolHours } from '../modules/dataSources';
import { addDays, dayKey, fmt, fmtHHMM } from './dates';
import { minutes, schoolHours, timetableCellsForDate } from './school';
import { packHintsForSubjects, type SchoolDayOverride } from './schoolExtras';

export const SCHOOL_BREAK_MIN = 10;
/** Include the first week back after the summer holidays. */
export const SCHOOL_LOOKAHEAD = 63;

export const NO_DAYS_OFF: DaysOff = new Map();

export interface Lesson extends Period {
  id: string;
  first: number;
  last: number;
}

/** Consecutive periods of the same subject become one lesson. */
export function mergeLessons(cells: readonly (string | null)[], periods: readonly Period[]): Lesson[] {
  const lessons: Lesson[] = [];
  cells.forEach((id, p) => {
    const period = periods[p];
    if (!id || !period) return;
    const last = lessons.at(-1);
    if (last?.id === id && last.last + 1 === p && minutes(period.start) - minutes(last.end) < SCHOOL_BREAK_MIN) {
      last.end = period.end;
      last.last = p;
    } else {
      lessons.push({ id, first: p, last: p, ...period });
    }
  });
  return lessons;
}

/** Name of the holiday or day off for this child, undefined on a normal day. */
export function schoolOffReason(kid: Member, day: Date, marks: Map<string, DayMarks>, freeByDay: DaysOff): string | undefined {
  const key = dayKey(day);
  const mark = marks.get(key);
  return mark?.publicNames[0] ?? mark?.schoolNames[0] ?? freeByDay.get(key)?.get(kid.id);
}

/**
 * Until when this day is about school for the child, null when it is not. A day whose lessons are all cancelled still
 * counts when it carries a note or an end time (trip, sports day): that is exactly what one needs to know beforehand.
 */
export function schoolDayEnd(kid: Member, day: Date, override?: SchoolDayOverride): string | null {
  const plan = kid.timetable;
  const hours = plan && schoolHours(plan, day.getDay() - 1, day);
  if (!hours) return null;
  const cancelled = new Set(override?.cancelledPeriods);
  const cells = timetableCellsForDate(plan, day)[day.getDay() - 1].map((id, p) => (cancelled.has(p) ? null : id));
  const last = mergeLessons(cells, plan.periods).at(-1);
  if (!last && !override?.note && !override?.endTime) return null;
  return override?.endTime ?? last?.end ?? hours.end;
}

export function schoolDay(
  kid: Member,
  now: Date,
  tomorrow: boolean,
  marks: Map<string, DayMarks>,
  freeByDay: DaysOff,
  packHints?: Record<string, string>,
  dayOverrides?: readonly SchoolDayOverride[],
) {
  const plan = kid.timetable!;
  const date = tomorrow ? addDays(now, 1) : now;
  const dateKey = dayKey(date);
  const offReason = (day: Date) => schoolOffReason(kid, day, marks, freeByDay);
  const off = offReason(date);
  const override = dayOverrides?.find((o) => o.memberId === kid.id && o.date === dateKey);
  const cancelledSet = override?.cancelledPeriods?.length ? new Set(override.cancelledPeriods) : null;
  const rawCells = off === undefined ? (timetableCellsForDate(plan, date)[date.getDay() - 1] ?? []) : [];
  const cells = cancelledSet ? rawCells.map((c, idx) => (cancelledSet.has(idx) ? null : c)) : rawCells;
  const lessons = mergeLessons(cells, plan.periods);
  const minute = tomorrow ? -1 : now.getHours() * 60 + now.getMinutes();
  const current = lessons.find((lesson) => minutes(lesson.start) <= minute && minute < minutes(lesson.end));
  const next = lessons.find((lesson) => minutes(lesson.start) > minute);
  const end = override?.endTime ?? lessons.at(-1)?.end;
  const paused = !current && !!next && next !== lessons[0];
  let following: Date | undefined;
  const hasAnyLesson = plan.cells.some((row) => row.some(Boolean)) || Boolean(plan.cellsB?.some((row) => row.some(Boolean)));
  if (!current && !next && hasAnyLesson) {
    for (let i = tomorrow ? 2 : 1; i < SCHOOL_LOOKAHEAD; i++) {
      const day = addDays(now, i);
      if (offReason(day) === undefined && schoolHours(plan, day.getDay() - 1, day)) {
        following = day;
        break;
      }
    }
  }
  const packs = packHints && (current || next) ? packHintsForSubjects(cells, packHints) : [];
  return { kid, tomorrow, cells, off, overrideNote: override?.note, end, current, next, paused, following, packs, minute };
}

/** School of all children from `from` on, by day. Only days on which it takes place, trips included. */
export function schoolHoursByDay(
  members: readonly Member[],
  from: Date,
  days: number,
  marks: Map<string, DayMarks>,
  freeByDay: DaysOff = NO_DAYS_OFF,
  overrides: readonly SchoolDayOverride[] | undefined,
  subjects: ReadonlyMap<string, Subject>,
): Map<string, SchoolHours[]> {
  const out = new Map<string, SchoolHours[]>();
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const key = dayKey(date);
    const list = members.flatMap((kid) => {
      const plan = kid.timetable;
      const hours = plan && schoolHours(plan, date.getDay() - 1, date);
      if (!hours || schoolOffReason(kid, date, marks, freeByDay) !== undefined) return [];
      const override = overrides?.find((o) => o.memberId === kid.id && o.date === key);
      const end = schoolDayEnd(kid, date, override);
      if (end === null) return [];
      const cells = timetableCellsForDate(plan, date)[date.getDay() - 1].map((id, p) =>
        override?.cancelledPeriods?.includes(p) ? null : id,
      );
      const lessons = mergeLessons(cells, plan.periods).map((l) => ({
        title: subjects.get(l.id)?.name ?? '',
        start: l.start,
        end: l.end,
      }));
      return [{ memberId: kid.id, start: lessons[0]?.start ?? hours.start, end, lessons }];
    });
    if (list.length) out.set(key, list);
  }
  return out;
}

export function schoolDayText(day: ReturnType<typeof schoolDay>, subjects: Map<string, Subject>, compact = false) {
  const { current, next, paused, end, following, tomorrow } = day;
  const subject = (lesson: Lesson) => subjects.get(lesson.id)?.name ?? lesson.id;
  const upcoming = next ? `${fmtHHMM(next.start)} ${subject(next)}` : '';
  if (current) {
    const title = t(compact ? 'schoolDay.current' : 'schoolDay.now', { subject: subject(current), time: fmtHHMM(current.end) });
    return { title, detail: upcoming };
  }
  if (paused) return { title: t('schoolDay.pause'), detail: upcoming };
  if (next) return { title: upcoming, detail: '' };
  const title = end ? t('schoolDay.finished') : t(tomorrow ? 'schoolDay.freeTomorrow' : 'schoolDay.freeToday');
  return {
    title,
    detail: following ? t('schoolDay.next', { day: fmt(following, { weekday: 'short', day: 'numeric', month: 'numeric' }) }) : '',
  };
}
