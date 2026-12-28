import type { DayMarks, Member, Period, Subject } from '../types';
import { t } from '../i18n';
import { addDays, dayKey, fmt, fmtHHMM } from './dates';
import { minutes, schoolHours, timetableCellsForDate } from './school';
import { packHintsForSubjects, type SchoolDayOverride } from './schoolExtras';

export const SCHOOL_BREAK_MIN = 10;
/** Include the first week back after the summer holidays. */
export const SCHOOL_LOOKAHEAD = 63;

interface Lesson extends Period {
  id: string;
  first: number;
  last: number;
}

export function schoolDay(
  kid: Member,
  now: Date,
  tomorrow: boolean,
  marks: Map<string, DayMarks>,
  freeByDay: Map<string, Map<string, string>>,
  packHints?: Record<string, string>,
  dayOverrides?: readonly SchoolDayOverride[],
) {
  const plan = kid.timetable!;
  const date = tomorrow ? addDays(now, 1) : now;
  const dateKey = dayKey(date);
  function offReason(day: Date) {
    const key = dayKey(day);
    const mark = marks.get(key);
    return mark?.publicNames[0] ?? mark?.schoolNames[0] ?? freeByDay.get(key)?.get(kid.id);
  }
  const off = offReason(date);
  const override = dayOverrides?.find((o) => o.memberId === kid.id && o.date === dateKey);
  const cancelledSet = override?.cancelledPeriods?.length ? new Set(override.cancelledPeriods) : null;
  const rawCells = off === undefined ? (timetableCellsForDate(plan, date)[date.getDay() - 1] ?? []) : [];
  const cells = cancelledSet ? rawCells.map((c, idx) => (cancelledSet.has(idx) ? null : c)) : rawCells;
  const lessons: Lesson[] = [];
  cells.forEach((id, p) => {
    const period = plan.periods[p];
    if (!id || !period) return;
    const last = lessons.at(-1);
    if (last?.id === id && last.last + 1 === p && minutes(period.start) - minutes(last.end) < SCHOOL_BREAK_MIN) {
      last.end = period.end;
      last.last = p;
    } else {
      lessons.push({ id, first: p, last: p, ...period });
    }
  });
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
