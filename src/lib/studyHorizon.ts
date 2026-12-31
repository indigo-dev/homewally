import { addDays, dayKey, startOfDay, startOfWeek } from './dates';
import {
  isOverdue,
  openDeadlines,
  parseStudyYmd,
  type DeadlineKind,
  type StudyCourse,
  type StudyDeadline,
  type StudySettings,
} from './study';

/** How long before the due date one usually starts. Only a suggestion until somebody sets `startOn`. */
export const LEAD_DAYS: Record<DeadlineKind, number> = { exam: 21, project: 28, presentation: 10, paper: 7 };

const MAX_WEEKS = 40;
const DAY = 86_400_000;

/** Whole calendar days between two dates, also across a clock change. */
export const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY);

export function startOfWork(d: Pick<StudyDeadline, 'date' | 'kind' | 'startOn'>): string {
  return d.startOn && d.startOn <= d.date ? d.startOn : dayKey(addDays(parseStudyYmd(d.date), -LEAD_DAYS[d.kind]));
}

export interface Horizon {
  /** Monday of the first week */
  start: Date;
  weeks: number;
  /** index of the week that contains today */
  today: number;
  /** open entries further away than the strip reaches: they must be named, never dropped */
  beyond: StudyDeadline[];
}

/** The weeks of the term, stretched so that today and every open entry are part of them. */
export function buildHorizon(deadlines: StudyDeadline[], settings: Pick<StudySettings, 'termStart' | 'termEnd'>, now: Date): Horizon {
  const today = dayKey(now);
  const over = today > settings.termEnd;
  const first = over ? dayKey(addDays(now, -14)) : settings.termStart < today ? settings.termStart : today;
  let start = startOfWeek(parseStudyYmd(first), 1);
  const week = (date: string) => Math.floor(daysBetween(start, parseStudyYmd(date)) / 7);
  // A very long "term" must not push today out of the strip.
  if (week(today) > MAX_WEEKS - 12) start = addDays(startOfWeek(now, 1), -7 * 4);
  const open = openDeadlines(deadlines);
  let last = Math.max(week(today) + 7, over ? 0 : week(settings.termEnd));
  for (const d of open) last = Math.max(last, week(d.date));
  const weeks = Math.min(MAX_WEEKS, last + 1);
  return { start, weeks, today: week(today), beyond: open.filter((d) => week(d.date) >= weeks) };
}

export const mondayOf = (h: Horizon, week: number) => addDays(h.start, week * 7);
export const weekOf = (h: Horizon, date: string) => Math.floor(daysBetween(h.start, parseStudyYmd(date)) / 7);
/** Position in weeks from the start of the strip. An entry sits in the middle of its day. */
export const posOf = (h: Horizon, date: string) => (daysBetween(h.start, parseStudyYmd(date)) + 0.5) / 7;
export const dateAt = (h: Horizon, pos: number) => dayKey(addDays(h.start, Math.floor(pos * 7 + 1e-6)));

/* ------------------------------------------------- The strip folds like an accordion */

export interface Fold {
  weeks: number;
  /** weeks before this one are over and take less room */
  today: number;
  /** extra room of the open week, measured in ordinary weeks */
  open: number;
}

/** Left edges of all weeks (0..1), with the week around `focus` unfolded. */
export function foldWeeks({ weeks, today, open }: Fold, focus: number): number[] {
  const out = [0];
  for (let i = 0; i < weeks; i++) {
    const d = (i + 0.5 - focus) / 0.62;
    out.push(out[i] + (i < today ? 0.45 : 1) + open * Math.exp(-d * d));
  }
  return out.map((v) => v / out[weeks]);
}

export function toShare(edges: number[], pos: number): number {
  const p = Math.max(0, Math.min(edges.length - 1, pos));
  const i = Math.min(edges.length - 2, Math.floor(p));
  return edges[i] + (edges[i + 1] - edges[i]) * (p - i);
}

export function toPos(edges: number[], share: number): number {
  const s = Math.max(0, Math.min(1, share));
  let i = 0;
  while (i < edges.length - 2 && edges[i + 1] <= s) i++;
  return i + (s - edges[i]) / (edges[i + 1] - edges[i]);
}

/** The focus that brings its own unfolded week under the finger. */
export function focusAt(fold: Fold, share: number): number {
  let lo = 0.5;
  let hi = fold.weeks - 0.5;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (toShare(foldWeeks(fold, mid), mid) < share) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------- What a week asks for */

export const dueInWeek = (h: Horizon, deadlines: StudyDeadline[], week: number) =>
  deadlines.filter((d) => weekOf(h, d.date) === week).sort((a, b) => a.date.localeCompare(b.date));

/** Open entries one works on in that week: begun by its Sunday and not due before it (or before today). */
export function activeInWeek(h: Horizon, deadlines: StudyDeadline[], week: number, today: string): StudyDeadline[] {
  const from = dayKey(mondayOf(h, week));
  const to = dayKey(addDays(mondayOf(h, week), 6));
  const since = from < today && today <= to ? today : from;
  return openDeadlines(deadlines).filter((d) => d.date >= since && startOfWork(d) <= to);
}

/** Which week to show for a picked entry, as its Monday (undefined = this week). Stays put where its card already is. */
export function weekForPick(d: StudyDeadline, now: Date, shown?: string): string | undefined {
  // What is late has its card on today's page, wherever its mark sits.
  if (isOverdue(d, now) || (d.done && !shown)) return undefined;
  const monday = (date: Date) => dayKey(startOfWeek(date, 1));
  const from = shown ?? monday(now);
  if (!d.done && d.date >= from && startOfWork(d) <= dayKey(addDays(parseStudyYmd(from), 6))) return shown;
  const own = monday(parseStudyYmd(d.date));
  return own === monday(now) ? undefined : own;
}

export interface Crunch {
  week: number;
  /** 1 or 2 */
  span: number;
  n: number;
  memberId?: string;
}

/** The fullest one or two weeks ahead of one person. Fewer than three entries are ordinary student life. */
export function findCrunch(h: Horizon, deadlines: StudyDeadline[], today: string): Crunch | undefined {
  let best: Crunch | undefined;
  for (const memberId of new Set(deadlines.map((d) => d.memberId))) {
    const count = new Array<number>(h.weeks + 1).fill(0);
    for (const d of deadlines) {
      const w = weekOf(h, d.date);
      if (!d.done && d.memberId === memberId && d.date >= today && w < h.weeks) count[w]++;
    }
    for (let week = h.today; week < h.weeks; week++)
      for (const span of [1, 2]) {
        const n = count[week] + (span === 2 ? count[week + 1] : 0);
        if (n >= 3 && n > (best?.n ?? 0) && (span === 1 || (count[week] && count[week + 1]))) best = { week, span, n, memberId };
      }
  }
  return best;
}

/* ------------------------------------------------- One lane per course, or per person */

export interface Lane {
  key: string;
  title: string;
  color?: string;
  memberId?: string;
  courseIds: Set<string>;
  deadlines: StudyDeadline[];
}

/** Lecture and exercise of the same course are separate entries but share one lane. */
export function courseLanes(courses: StudyCourse[], deadlines: StudyDeadline[], otherLabel: string): Lane[] {
  const lanes = new Map<string, Lane>();
  const byCourse = new Map<string, Lane>();
  for (const c of courses) {
    const key = c.title.trim().toLocaleLowerCase();
    const lane = lanes.get(key) ?? { key, title: c.title, color: c.color, courseIds: new Set<string>(), deadlines: [] };
    lane.courseIds.add(c.id);
    lanes.set(key, lane);
    byCourse.set(c.id, lane);
  }
  const other: Lane = { key: ':other', title: otherLabel, courseIds: new Set(), deadlines: [] };
  for (const d of deadlines) ((d.courseId && byCourse.get(d.courseId)) || other).deadlines.push(d);
  return [...lanes.values(), ...(other.deadlines.length ? [other] : [])];
}

export function personLanes(
  courses: StudyCourse[],
  deadlines: StudyDeadline[],
  people: { id: string; name: string; color: string }[],
  otherLabel: string,
): Lane[] {
  const lane = (memberId: string | undefined, title: string, color?: string): Lane => ({
    key: memberId ?? ':none',
    title,
    color,
    memberId,
    courseIds: new Set(courses.filter((c) => c.memberId === memberId).map((c) => c.id)),
    deadlines: deadlines.filter((d) => d.memberId === memberId),
  });
  return [...people.map((p) => lane(p.id, p.name, p.color)), lane(undefined, otherLabel)].filter(
    (l) => l.courseIds.size > 0 || l.deadlines.length > 0,
  );
}

/** Side by side columns for classes that overlap in time. */
export function splitOverlaps<T extends { start: string; end: string }>(items: T[]): { item: T; col: number; cols: number }[] {
  const out: { item: T; col: number; cols: number }[] = [];
  let group: { item: T; col: number; cols: number }[] = [];
  let until = '';
  const close = () => {
    const cols = Math.max(0, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    group = [];
  };
  for (const item of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    if (group.length && item.start >= until) {
      close();
      until = '';
    }
    let col = 0;
    while (group.some((g) => g.col === col && g.item.end > item.start)) col++;
    const entry = { item, col, cols: 1 };
    group.push(entry);
    out.push(entry);
    if (item.end > until) until = item.end;
  }
  close();
  return out;
}
