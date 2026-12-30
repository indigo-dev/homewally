import type { Member } from '../types';
import { addDays, dayKey } from './dates';
import { minutes, timetableCellsForDate } from './school';
import { mergeLessons, type Lesson } from './schoolDay';
import { packCheckKey, type SchoolDayOverride, type SchoolExam, type SchoolHomework } from './schoolExtras';

export interface BandLesson extends Lesson {
  cancelled: boolean;
  homework: SchoolHomework[];
  exams: SchoolExam[];
  /** packing hint, shown once per subject and day */
  pack?: string;
}

export interface SchoolBand {
  kid: Member;
  date: Date;
  ymd: string;
  off?: string;
  note?: string;
  start?: string;
  end?: string;
  lessons: BandLesson[];
  /** due on this day, but without a lesson it could hang on */
  loose: { homework: SchoolHomework[]; exams: SchoolExam[] };
  pack: { subjectId: string; hint: string; done: boolean }[];
}

export interface SchoolBandSource {
  homework: readonly SchoolHomework[];
  exams: readonly SchoolExam[];
  packHints: Record<string, string>;
  packChecked?: Record<string, string[]>;
  dayOverrides?: readonly SchoolDayOverride[];
}

const concerns = (memberId: string | undefined, kid: Member) => !memberId || memberId === kid.id;

/** One school day of a child with everything that belongs to its lessons. */
export function schoolBand(kid: Member, date: Date, off: string | undefined, source: SchoolBandSource): SchoolBand {
  const plan = kid.timetable!;
  const ymd = dayKey(date);
  const override = source.dayOverrides?.find((o) => o.memberId === kid.id && o.date === ymd);
  const cancelled = new Set(override?.cancelledPeriods);
  const cells = off === undefined ? (timetableCellsForDate(plan, date)[date.getDay() - 1] ?? []) : [];
  const taught = mergeLessons(
    cells.map((id, p) => (cancelled.has(p) ? null : id)),
    plan.periods,
  );
  const dropped = mergeLessons(
    cells.map((id, p) => (cancelled.has(p) ? id : null)),
    plan.periods,
  );
  const end = override?.endTime ?? taught.at(-1)?.end;
  const homework = source.homework.filter((h) => h.dueDate === ymd && concerns(h.memberId, kid));
  const exams = source.exams.filter((e) => e.date === ymd && concerns(e.memberId, kid));

  const linked = new Set<string>();
  const seen = new Set<string>();
  const pack: SchoolBand['pack'] = [];
  const checked = new Set(source.packChecked?.[packCheckKey(kid.id, ymd)]);
  const toBand = (lesson: Lesson, isCancelled: boolean): BandLesson => {
    const first = !isCancelled && !seen.has(lesson.id);
    if (!first) return { ...lesson, cancelled: isCancelled, homework: [], exams: [] };
    seen.add(lesson.id);
    const own = <T extends { id: string; subjectId?: string }>(items: T[]) => {
      const mine = items.filter((item) => item.subjectId === lesson.id);
      mine.forEach((item) => linked.add(item.id));
      return mine;
    };
    const hint = source.packHints[lesson.id];
    if (hint) pack.push({ subjectId: lesson.id, hint, done: checked.has(lesson.id) });
    return { ...lesson, cancelled: false, homework: own(homework), exams: own(exams), pack: hint };
  };
  // An early end removes the lessons after it and shortens the running one.
  const lessons = [
    ...taught
      .filter((l) => !end || minutes(l.start) < minutes(end))
      .map((l) => toBand(end && minutes(l.end) > minutes(end) ? { ...l, end } : l, false)),
    ...dropped.map((l) => toBand(l, true)),
  ].sort((a, b) => minutes(a.start) - minutes(b.start));

  return {
    kid,
    date,
    ymd,
    off,
    note: override?.note,
    start: taught[0]?.start,
    end,
    lessons,
    loose: { homework: homework.filter((h) => !linked.has(h.id)), exams: exams.filter((e) => !linked.has(e.id)) },
    pack,
  };
}

const lessonsOn = (kid: Member, date: Date, overrides?: readonly SchoolDayOverride[]) => {
  const ymd = dayKey(date);
  const cancelled = new Set(overrides?.find((o) => o.memberId === kid.id && o.date === ymd)?.cancelledPeriods);
  const cells = kid.timetable ? (timetableCellsForDate(kid.timetable, date)[date.getDay() - 1] ?? []) : [];
  return cells.map((id, p) => (cancelled.has(p) ? null : id));
};

/** Days after `after` on which this subject is really taught (any subject without one): that is when homework is due. */
export function subjectDates(
  kid: Member,
  subjectId: string | undefined,
  after: Date,
  isOff: (date: Date) => boolean,
  overrides?: readonly SchoolDayOverride[],
  limit = 63,
): string[] {
  const dates: string[] = [];
  for (let i = 1; i <= limit; i++) {
    const date = addDays(after, i);
    if (lessonsOn(kid, date, overrides).some((id) => (subjectId ? id === subjectId : id)) && !isOff(date)) dates.push(dayKey(date));
  }
  return dates;
}

/** Subjects of the latest school day so far: homework is nearly always about one of them. */
export function recentSubjects(
  kid: Member,
  now: Date,
  isOff: (date: Date) => boolean,
  overrides?: readonly SchoolDayOverride[],
): { date: string; ids: string[] } | null {
  const minute = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i <= 14; i++) {
    const date = addDays(now, -i);
    if (isOff(date)) continue;
    const taught = lessonsOn(kid, date, overrides).filter((_, p) => {
      const start = kid.timetable?.periods[p]?.start;
      return start && (i > 0 || minutes(start) <= minute);
    });
    const ids = [...new Set(taught.filter((id) => id !== null))];
    if (ids.length) return { date: dayKey(date), ids };
  }
  return null;
}

/** Common time axis in minutes, so that the days of several children can be compared. */
export function bandAxis(bands: readonly SchoolBand[]): { from: number; to: number } | null {
  const lessons = bands.flatMap((b) => b.lessons);
  if (!lessons.length) return null;
  return {
    from: Math.min(...lessons.map((l) => minutes(l.start))),
    to: Math.max(...lessons.map((l) => minutes(l.end))),
  };
}

export type AgendaEntry =
  { type: 'homework'; id: string; date: string; item: SchoolHomework } | { type: 'exam'; id: string; date: string; item: SchoolExam };

export interface AgendaGroup {
  /** 'overdue' or YYYY-MM-DD */
  key: string;
  entries: AgendaEntry[];
}

/** Everything still open, by due date: overdue homework first, exams before homework within a day. */
export function schoolAgenda(
  kids: readonly Member[],
  { homework, exams }: Pick<SchoolBandSource, 'homework' | 'exams'>,
  today: string,
): AgendaGroup[] {
  const mine = (memberId?: string) => !memberId || kids.some((k) => k.id === memberId);
  const entries: AgendaEntry[] = [
    ...exams
      .filter((e) => e.date >= today && mine(e.memberId))
      .map((item): AgendaEntry => ({ type: 'exam', id: item.id, date: item.date, item })),
    ...homework
      .filter((h) => !h.done && mine(h.memberId))
      .map((item): AgendaEntry => ({ type: 'homework', id: item.id, date: item.dueDate, item })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const groups: AgendaGroup[] = [];
  for (const entry of entries) {
    const key = entry.date < today ? 'overdue' : entry.date;
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, entries: [entry] });
  }
  return groups;
}

/** Next day in the given direction on which at least one child has lessons. */
export function stepSchoolDay(from: Date, by: 1 | -1, hasSchool: (date: Date) => boolean, limit = 63): Date | undefined {
  for (let i = 1; i <= limit; i++) {
    const date = addDays(from, i * by);
    if (hasSchool(date)) return date;
  }
  return undefined;
}

/**
 * Places the attachment cards below their lessons: as close to the lesson as possible, never overlapping.
 * Returns the left edges, or null when the cards do not fit side by side.
 */
export function placeCards(centers: readonly number[], card: number, gap: number, width: number): number[] | null {
  if (centers.length * card + Math.max(0, centers.length - 1) * gap > width) return null;
  const left: number[] = [];
  centers.forEach((c, i) => left.push(Math.max(c - card / 2, i ? left[i - 1] + card + gap : 0)));
  for (let i = left.length - 1; i >= 0; i--) {
    const max = i === left.length - 1 ? width - card : left[i + 1] - card - gap;
    left[i] = Math.min(left[i], max);
  }
  return left;
}
