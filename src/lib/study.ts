import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, isoWeek, parseYmd, startOfDay, startOfWeek } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureEnabled, normalizeFeatureOrder, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';
import { playSound } from './sounds';

export type CourseKind = 'lecture' | 'seminar' | 'exercise' | 'lab';
export type CourseScheduleMode = 'weekly' | 'dates';
export type DeadlineKind = 'exam' | 'paper' | 'presentation' | 'project';
export type TermType = 'semester' | 'trimester';

export const COURSE_KINDS: readonly CourseKind[] = ['lecture', 'seminar', 'exercise', 'lab'];
export const DEADLINE_KINDS: readonly DeadlineKind[] = ['exam', 'paper', 'presentation', 'project'];

/** `deadlines` is the outlook over the whole term, `schedule` the timetable of a week. */
export const STUDY_FEATURES = ['deadlines', 'schedule', 'focus'] as const;
export type StudyFeatureId = (typeof STUDY_FEATURES)[number];

export const DEFAULT_STUDY_ENABLED_FEATURES: Record<StudyFeatureId, boolean> = {
  schedule: true,
  deadlines: true,
  focus: false,
};

export function isBasicStudyFeature(id: StudyFeatureId): boolean {
  return id !== 'focus';
}

export const STUDY_COLORS = ['#2563eb', '#7c3aed', '#0d9488', '#ea580c', '#db2777', '#16a34a', '#ca8a04', '#4f46e5'];

export const DEADLINE_META: Record<DeadlineKind, { icon: string; color: string }> = {
  exam: { icon: '📝', color: '#ef4444' },
  paper: { icon: '📄', color: '#8b5cf6' },
  presentation: { icon: '🎤', color: '#0ea5e9' },
  project: { icon: '💻', color: '#10b981' },
};

export interface StudyException {
  from: string;
  through: string;
  // No replacement means cancellation (possibly a whole break).
  replacement?: { date: string; start: string; end: string; room?: string };
}
export interface StudyCourse {
  exceptions?: StudyException[];
  id: string;
  title: string;
  short: string;
  kind: CourseKind;
  color: string;
  /** 'weekly' (recurring weekday, optionally bounded by startDate/endDate) or 'dates' (explicit sporadic/block dates) */
  scheduleMode?: CourseScheduleMode;
  /** 1 = every week (default), 2 = biweekly anchored to startDate or termStart */
  intervalWeeks?: 1 | 2;
  /** 0 = Sun .. 6 = Sat (used for weekly courses) */
  weekday: number;
  /** Optional YYYY-MM-DD start bound for weekly courses */
  startDate?: string;
  /** Optional YYYY-MM-DD end bound for weekly courses */
  endDate?: string;
  /** Explicit YYYY-MM-DD dates for sporadic or block courses (sorted, unique) */
  dates?: string[];
  /** HH:MM */
  start: string;
  /** HH:MM */
  end: string;
  room?: string;
  lecturer?: string;
  credits?: number;
  memberId?: string;
}

export interface StudyDeadline {
  formerCourse?: string;
  id: string;
  title: string;
  kind: DeadlineKind;
  courseId?: string;
  /** YYYY-MM-DD */
  date: string;
  /** Optional HH:MM */
  time?: string;
  /** YYYY-MM-DD: when one wants to start working on it. Missing: the usual lead of its kind. */
  startOn?: string;
  /** 0..100 */
  progress: number;
  done: boolean;
  memberId?: string;
  notes?: string;
}

export interface StudySession {
  id: string;
  date: string;
  minutes: number;
  courseId?: string;
  memberId?: string;
}

export interface StudyState {
  courses: StudyCourse[];
  deadlines: StudyDeadline[];
  sessions: StudySession[];
}

export interface StudySettings {
  termType: TermType;
  termName: string;
  /** YYYY-MM-DD start of the current semester/trimester */
  termStart: string;
  /** YYYY-MM-DD end of the current semester/trimester */
  termEnd: string;
  targetCredits: number;
  showInCalendar: boolean;
  featureOrder?: StudyFeatureId[];
  /** 2 = the order was saved since the outlook opens the Wapp */
  orderRev?: 2;
  enabledFeatures?: Record<StudyFeatureId, boolean>;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;
const COURSE_SET = new Set<string>(COURSE_KINDS);
const DEADLINE_SET = new Set<string>(DEADLINE_KINDS);

function normalizeStudyFeatureOrder(raw: unknown): StudyFeatureId[] {
  return normalizeFeatureOrder(raw, STUDY_FEATURES);
}

/** Written by older versions without anybody having chosen it. */
const isOldDefaultOrder = (raw: unknown) => Array.isArray(raw) && raw.join() === 'schedule,deadlines,focus';

function normalizeStudyEnabledFeatures(raw: unknown): Record<StudyFeatureId, boolean> {
  // Preserve an explicit legacy opt-out until the household re-enables deadlines.
  return normalizeFeatureEnabled(raw, STUDY_FEATURES, DEFAULT_STUDY_ENABLED_FEATURES, (id) => id === 'schedule');
}

export function studyFeatureOrderOf(settings: StudySettings): StudyFeatureId[] {
  return normalizeStudyFeatureOrder(settings.featureOrder);
}

export function isStudyFeatureEnabled(settings: StudySettings, id: StudyFeatureId): boolean {
  if (id === 'deadlines') return settings.enabledFeatures?.deadlines !== false;
  if (isBasicStudyFeature(id)) return true;
  if (!settings.enabledFeatures) return DEFAULT_STUDY_ENABLED_FEATURES[id];
  return settings.enabledFeatures[id] === true;
}

export function visibleStudyFeatures(settings: StudySettings): StudyFeatureId[] {
  const list = studyFeatureOrderOf(settings).filter((id) => isStudyFeatureEnabled(settings, id));
  return list.length > 0 ? list : ['schedule'];
}

export function defaultStudyFeature(settings: StudySettings): StudyFeatureId {
  return visibleStudyFeatures(settings)[0];
}

export function defaultTermBounds(now = new Date()): { termName: string; termStart: string; termEnd: string } {
  const y = now.getFullYear();
  const m = now.getMonth(); // 0..11
  if (m >= 3 && m <= 8) {
    return { termName: `SS ${y}`, termStart: `${y}-04-01`, termEnd: `${y}-09-30` };
  }
  if (m >= 9) {
    const nextShort = String(y + 1).slice(-2);
    return { termName: `WS ${y}/${nextShort}`, termStart: `${y}-10-01`, termEnd: `${y + 1}-03-31` };
  }
  const curShort = String(y).slice(-2);
  return { termName: `WS ${y - 1}/${curShort}`, termStart: `${y - 1}-10-01`, termEnd: `${y}-03-31` };
}

export function defaultStudyState(): StudyState {
  return { courses: [], deadlines: [], sessions: [] };
}

export function defaultStudySettings(now = new Date()): StudySettings {
  const bounds = defaultTermBounds(now);
  return {
    termType: 'semester',
    termName: bounds.termName,
    termStart: bounds.termStart,
    termEnd: bounds.termEnd,
    targetCredits: 30,
    showInCalendar: true,
    featureOrder: [...STUDY_FEATURES],
    orderRev: 2,
    enabledFeatures: { ...DEFAULT_STUDY_ENABLED_FEATURES },
  };
}

function sanitizeDatesList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<string>();
  for (const d of raw) {
    if (typeof d === 'string' && YMD_RE.test(d)) set.add(d);
  }
  if (set.size === 0) return undefined;
  return [...set].sort();
}

function sanitizeCourse(v: unknown): StudyCourse | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string') return null;
  const title = v.title.trim();
  if (!title) return null;
  const short = typeof v.short === 'string' && v.short.trim() ? v.short.trim().slice(0, 6) : title.slice(0, 4).toUpperCase();
  const kind: CourseKind = typeof v.kind === 'string' && COURSE_SET.has(v.kind) ? (v.kind as CourseKind) : 'lecture';
  const color = typeof v.color === 'string' && v.color.trim() ? v.color.trim() : STUDY_COLORS[0];
  const weekday = typeof v.weekday === 'number' && Number.isInteger(v.weekday) && v.weekday >= 0 && v.weekday <= 6 ? v.weekday : 1;
  const start = typeof v.start === 'string' && HM_RE.test(v.start) ? v.start : '10:00';
  const end = typeof v.end === 'string' && HM_RE.test(v.end) ? v.end : '11:30';
  const exceptions: StudyException[] = [];
  if (Array.isArray(v.exceptions))
    for (const ex of v.exceptions) {
      if (
        !isRecord(ex) ||
        typeof ex.from !== 'string' ||
        typeof ex.through !== 'string' ||
        !YMD_RE.test(ex.from) ||
        !YMD_RE.test(ex.through) ||
        ex.from > ex.through
      )
        continue;
      const r = ex.replacement;
      if (r === undefined) exceptions.push({ from: ex.from, through: ex.through });
      else if (
        isRecord(r) &&
        ex.from === ex.through &&
        typeof r.date === 'string' &&
        YMD_RE.test(r.date) &&
        typeof r.start === 'string' &&
        typeof r.end === 'string' &&
        HM_RE.test(r.start) &&
        HM_RE.test(r.end) &&
        r.start < r.end
      )
        exceptions.push({
          from: ex.from,
          through: ex.through,
          replacement: { date: r.date, start: r.start, end: r.end, room: typeof r.room === 'string' ? r.room : undefined },
        });
    }
  const credits =
    typeof v.credits === 'number' && Number.isFinite(v.credits) && v.credits > 0 ? Math.min(30, Math.round(v.credits * 2) / 2) : undefined;
  const dates = sanitizeDatesList(v.dates);
  const scheduleMode: CourseScheduleMode = v.scheduleMode === 'dates' && dates && dates.length > 0 ? 'dates' : 'weekly';
  const intervalWeeks: 1 | 2 | undefined = scheduleMode === 'weekly' && v.intervalWeeks === 2 ? 2 : undefined;
  let startDate = typeof v.startDate === 'string' && YMD_RE.test(v.startDate) ? v.startDate : undefined;
  let endDate = typeof v.endDate === 'string' && YMD_RE.test(v.endDate) ? v.endDate : undefined;
  if (startDate && endDate && endDate < startDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }
  return {
    id: v.id,
    title,
    short,
    ...(exceptions.length ? { exceptions } : {}),
    kind,
    color,
    ...(scheduleMode === 'dates' ? { scheduleMode: 'dates' as const, dates } : {}),
    ...(intervalWeeks === 2 ? { intervalWeeks: 2 as const } : {}),
    ...(scheduleMode === 'weekly' && startDate ? { startDate } : {}),
    ...(scheduleMode === 'weekly' && endDate ? { endDate } : {}),
    weekday,
    start,
    end,
    room: typeof v.room === 'string' && v.room.trim() ? v.room.trim() : undefined,
    lecturer: typeof v.lecturer === 'string' && v.lecturer.trim() ? v.lecturer.trim() : undefined,
    credits,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
  };
}

function sanitizeDeadline(v: unknown): StudyDeadline | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string' || typeof v.date !== 'string' || !YMD_RE.test(v.date)) {
    return null;
  }
  const title = v.title.trim();
  if (!title) return null;
  const kind: DeadlineKind = typeof v.kind === 'string' && DEADLINE_SET.has(v.kind) ? (v.kind as DeadlineKind) : 'exam';
  const progress = typeof v.progress === 'number' && Number.isFinite(v.progress) ? Math.max(0, Math.min(100, Math.round(v.progress))) : 0;
  return {
    id: v.id,
    title,
    kind,
    courseId: typeof v.courseId === 'string' && v.courseId ? v.courseId : undefined,
    ...(typeof v.formerCourse === 'string' && v.formerCourse ? { formerCourse: v.formerCourse } : {}),
    date: v.date,
    time: typeof v.time === 'string' && HM_RE.test(v.time) ? v.time : undefined,
    ...(typeof v.startOn === 'string' && YMD_RE.test(v.startOn) && v.startOn <= v.date ? { startOn: v.startOn } : {}),
    progress,
    done: typeof v.done === 'boolean' ? v.done : progress >= 100,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
  };
}

function sanitizeSession(v: unknown): StudySession | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.date !== 'string' || !YMD_RE.test(v.date)) return null;
  const minutes = typeof v.minutes === 'number' && Number.isFinite(v.minutes) ? Math.max(1, Math.min(600, Math.round(v.minutes))) : 25;
  return {
    id: v.id,
    date: v.date,
    minutes,
    courseId: typeof v.courseId === 'string' && v.courseId ? v.courseId : undefined,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
  };
}

export function sanitizeStudyState(raw: unknown): StudyState {
  if (!isRecord(raw)) return defaultStudyState();
  return {
    courses: Array.isArray(raw.courses) ? raw.courses.map(sanitizeCourse).filter((x): x is StudyCourse => Boolean(x)) : [],
    deadlines: Array.isArray(raw.deadlines) ? raw.deadlines.map(sanitizeDeadline).filter((x): x is StudyDeadline => Boolean(x)) : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions.map(sanitizeSession).filter((x): x is StudySession => Boolean(x)) : [],
  };
}

export function sanitizeStudySettings(raw: unknown): StudySettings {
  const def = defaultStudySettings();
  if (!isRecord(raw)) return def;
  const tc =
    typeof raw.targetCredits === 'number' && Number.isFinite(raw.targetCredits)
      ? Math.max(5, Math.min(90, Math.round(raw.targetCredits)))
      : def.targetCredits;
  let termStart = typeof raw.termStart === 'string' && YMD_RE.test(raw.termStart) ? raw.termStart : def.termStart;
  let termEnd = typeof raw.termEnd === 'string' && YMD_RE.test(raw.termEnd) ? raw.termEnd : def.termEnd;
  if (termEnd < termStart) {
    const tmp = termStart;
    termStart = termEnd;
    termEnd = tmp;
  }
  return {
    termType: raw.termType === 'trimester' ? 'trimester' : 'semester',
    termName: typeof raw.termName === 'string' && raw.termName.trim() ? raw.termName.trim() : def.termName,
    termStart,
    termEnd,
    targetCredits: tc,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    featureOrder: normalizeStudyFeatureOrder(raw.orderRev !== 2 && isOldDefaultOrder(raw.featureOrder) ? undefined : raw.featureOrder),
    orderRev: 2,
    enabledFeatures: normalizeStudyEnabledFeatures(raw.enabledFeatures),
  };
}

export const studyStore = persisted<StudyState>('fc.study', sanitizeStudyState);
export const studySettingsStore = persisted<StudySettings>('fc.study.settings', sanitizeStudySettings);

/** The first colour no other course uses yet, so that every lane can be told apart. */
export function freeStudyColor(courses: StudyCourse[]): string {
  return STUDY_COLORS.find((color) => !courses.some((c) => c.color === color)) ?? STUDY_COLORS[courses.length % STUDY_COLORS.length];
}

export function newCourse(weekday = 1, memberId?: string, initialDate?: string): StudyCourse {
  return {
    id: uid(),
    title: '',
    short: '',
    kind: 'lecture',
    color: STUDY_COLORS[0],
    scheduleMode: 'weekly',
    weekday,
    ...(initialDate ? { dates: [initialDate] } : {}),
    start: '10:00',
    end: '11:30',
    memberId,
  };
}

export function newDeadline(today = new Date(), memberId?: string): StudyDeadline {
  return {
    id: uid(),
    title: '',
    kind: 'exam',
    date: dayKey(addDays(today, 14)),
    progress: 0,
    done: false,
    memberId,
  };
}

/* ----------------------------------------------------------- Date-aware Schedule & Analytics */

export const parseStudyYmd = parseYmd;

export function parseHmMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function courseDurationMinutes(course: Pick<StudyCourse, 'start' | 'end'>): number {
  const diff = parseHmMinutes(course.end) - parseHmMinutes(course.start);
  return diff > 0 ? diff : 90;
}

/** Returns true if a course occurs on a specific calendar date (YYYY-MM-DD + JS weekday 0..6). */
type Bounds = { termStart?: string; termEnd?: string };
export function courseOnDate(course: StudyCourse, ymd: string, weekday: number, bounds?: Bounds): StudyCourse | undefined {
  const moved = course.exceptions?.find((e) => e.replacement?.date === ymd)?.replacement;
  if (moved) return { ...course, start: moved.start, end: moved.end, room: moved.room };
  if (course.exceptions?.some((e) => e.from <= ymd && ymd <= e.through)) return;
  return baseCourseOccurs(course, ymd, weekday, bounds) ? course : undefined;
}
export function courseOccursOnDate(course: StudyCourse, ymd: string, weekday: number, bounds?: Bounds) {
  return !!courseOnDate(course, ymd, weekday, bounds);
}
function baseCourseOccurs(course: StudyCourse, ymd: string, weekday: number, bounds?: { termStart?: string; termEnd?: string }): boolean {
  if (course.scheduleMode === 'dates') {
    return Boolean(course.dates?.includes(ymd));
  }
  if (course.weekday !== weekday) return false;
  const effStart = course.startDate ?? bounds?.termStart;
  // A prepared follow-up course can start beyond the still-active term.
  const effEnd = course.endDate ?? (course.startDate && bounds?.termEnd && course.startDate > bounds.termEnd ? undefined : bounds?.termEnd);
  if (effStart && ymd < effStart) return false;
  if (effEnd && ymd > effEnd) return false;
  if (course.intervalWeeks === 2) {
    const dateWeek = startOfWeek(parseStudyYmd(ymd), 1);
    if (effStart) {
      const anchorWeek = startOfWeek(parseStudyYmd(effStart), 1);
      const diffWeeks = Math.round((dateWeek.getTime() - anchorWeek.getTime()) / (7 * 86_400_000));
      if (Math.abs(diffWeeks) % 2 !== 0) return false;
    } else if (isoWeek(dateWeek) % 2 !== 0) {
      return false;
    }
  }
  return true;
}

export function computeWeeklySws(
  courses: StudyCourse[],
  weekStart: Date,
  bounds?: { termStart?: string; termEnd?: string },
): { sws: number; minutes: number; count: number } {
  let minutes = 0;
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const ymd = dayKey(d);
    const wd = d.getDay();
    for (const c of courses) {
      const actual = courseOnDate(c, ymd, wd, bounds);
      if (actual) {
        minutes += courseDurationMinutes(actual);
        count += 1;
      }
    }
  }
  const sws = Math.round((minutes / 45) * 10) / 10;
  return { sws, minutes, count };
}

export interface TermProgress {
  pct: number;
  elapsedDays: number;
  totalDays: number;
  remainingDays: number;
  daysUntilStart: number;
  currentWeek: number;
  totalWeeks: number;
  status: 'before' | 'active' | 'after';
}

export function computeTermProgress(settings: Pick<StudySettings, 'termStart' | 'termEnd'>, today: Date): TermProgress {
  const start = startOfDay(parseStudyYmd(settings.termStart));
  const end = startOfDay(parseStudyYmd(settings.termEnd));
  const cur = startOfDay(today);
  const msPerDay = 86_400_000;
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay) + 1);
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));

  if (cur.getTime() < start.getTime()) {
    const daysUntilStart = Math.max(1, Math.round((start.getTime() - cur.getTime()) / msPerDay));
    return {
      pct: 0,
      elapsedDays: 0,
      totalDays,
      remainingDays: totalDays,
      daysUntilStart,
      currentWeek: 0,
      totalWeeks,
      status: 'before',
    };
  }
  if (cur.getTime() > end.getTime()) {
    return {
      pct: 100,
      elapsedDays: totalDays,
      totalDays,
      remainingDays: 0,
      daysUntilStart: 0,
      currentWeek: totalWeeks,
      totalWeeks,
      status: 'after',
    };
  }
  const elapsedDays = Math.round((cur.getTime() - start.getTime()) / msPerDay) + 1;
  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const pct = Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));
  const currentWeek = Math.min(totalWeeks, Math.floor((elapsedDays - 1) / 7) + 1);
  return { pct, elapsedDays, totalDays, remainingDays, daysUntilStart: 0, currentWeek, totalWeeks, status: 'active' };
}

export interface LiveCourseStatus {
  current: { course: StudyCourse; progressPct: number; remainingMin: number } | null;
  next: { course: StudyCourse; startsInMin: number } | null;
  pastIds: Set<string>;
}

export function computeLiveCourseStatus(coursesToday: StudyCourse[], now: Date): LiveCourseStatus {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sorted = [...coursesToday].sort((a, b) => a.start.localeCompare(b.start));
  let current: LiveCourseStatus['current'] = null;
  let next: LiveCourseStatus['next'] = null;
  const pastIds = new Set<string>();

  for (const c of sorted) {
    const s = parseHmMinutes(c.start);
    const e = Math.max(s + 1, parseHmMinutes(c.end));
    if (nowMin >= e) {
      pastIds.add(c.id);
    } else if (nowMin >= s && nowMin < e && !current) {
      const progressPct = Math.max(0, Math.min(100, Math.round(((nowMin - s) / (e - s)) * 100)));
      current = { course: c, progressPct, remainingMin: e - nowMin };
    } else if (nowMin < s && !next) {
      next = { course: c, startsInMin: s - nowMin };
    }
  }
  return { current, next, pastIds };
}

export const isoWeekNumber = isoWeek;

export function filterStudyState(state: StudyState, memberIds?: Set<string>): StudyState {
  if (!memberIds || memberIds.size === 0) return state;
  return {
    courses: state.courses.filter((c) => c.memberId && memberIds.has(c.memberId)),
    deadlines: state.deadlines.filter((d) => d.memberId && memberIds.has(d.memberId)),
    sessions: state.sessions.filter((s) => s.memberId && memberIds.has(s.memberId)),
  };
}

export function visibleStudyState(state: StudyState, settings: StudySettings, allowed?: string[], selected?: Set<string>) {
  if (allowed?.length === 0) return { courses: [], deadlines: [], sessions: [] };
  const scoped = filterStudyState(filterStudyState(state, new Set(allowed)), selected);
  return {
    courses: scoped.courses,
    deadlines: isStudyFeatureEnabled(settings, 'deadlines') ? scoped.deadlines : [],
    sessions: isStudyFeatureEnabled(settings, 'focus') ? scoped.sessions : [],
  };
}

export function isOverdue(dl: StudyDeadline, now: Date) {
  const today = dayKey(now);
  return (
    !dl.done && (dl.date < today || (dl.date === today && !!dl.time && parseHmMinutes(dl.time) < now.getHours() * 60 + now.getMinutes()))
  );
}

export function studyDay(state: StudyState, date: Date, settings?: StudySettings) {
  const key = dayKey(date);
  const courses = state.courses
    .map((c) => courseOnDate(c, key, date.getDay(), settings))
    .filter((c): c is StudyCourse => !!c)
    .sort((a, b) => a.start.localeCompare(b.start));
  const deadlines = state.deadlines.filter((d) => !d.done && d.date === key);
  const entries = [...courses, ...deadlines];
  const time = (item: StudyCourse | StudyDeadline) => ('start' in item ? item.start : (item.time ?? '24:00'));
  const conflicts = new Set<string>();
  for (const c of courses) {
    if (!c.memberId) continue;
    for (const other of entries) {
      if (c === other || c.memberId !== other.memberId || (!('start' in other) && other.kind !== 'exam' && other.kind !== 'presentation'))
        continue;
      if (time(other) < c.end && ('end' in other ? other.end > c.start : time(other) >= c.start)) {
        conflicts.add(c.id);
        conflicts.add(other.id);
      }
    }
  }
  return { courses, entries: entries.sort((a, b) => time(a).localeCompare(time(b))), conflicts };
}

export function totalCredits(courses: StudyCourse[]): number {
  return Math.round(courses.reduce((sum, c) => sum + (c.credits ?? 0), 0) * 10) / 10;
}

export function weeklyStudyMinutes(sessions: StudySession[], today: Date): number {
  const ws = dayKey(startOfWeek(startOfDay(today), 1));
  const we = dayKey(addDays(startOfWeek(startOfDay(today), 1), 7));
  return sessions.filter((s) => s.date >= ws && s.date < we).reduce((sum, s) => sum + s.minutes, 0);
}

export function openDeadlines(deadlines: StudyDeadline[]): StudyDeadline[] {
  return deadlines
    .filter((d) => !d.done)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '24:00').localeCompare(b.time ?? '24:00'));
}

export function unlinkStudyCourse(state: StudyState, id: string): StudyState {
  return {
    courses: state.courses.filter((c) => c.id !== id),
    deadlines: state.deadlines.map((d) => (d.courseId === id ? { ...d, courseId: undefined } : d)),
    sessions: state.sessions.map((s) => (s.courseId === id ? { ...s, courseId: undefined } : s)),
  };
}

export function deadlineWeeks(deadlines: StudyDeadline[], today: Date) {
  const groups = new Map<string, StudyDeadline[]>();
  for (const d of openDeadlines(deadlines)) {
    if (d.date <= dayKey(today)) continue;
    const monday = dayKey(startOfWeek(parseStudyYmd(d.date), 1));
    const week = groups.get(monday) ?? [];
    week.push(d);
    groups.set(monday, week);
  }
  return [...groups].map(([key, items]) => ({ key, items, exams: items.filter((d) => d.kind === 'exam').length }));
}

export function previewStudyTerm(state: StudyState, settings: StudySettings, memberId: string) {
  const { termStart, termEnd } = settings;
  const within = (date: string) => date >= termStart && date <= termEnd;
  const courses = state.courses.filter(
    (c) =>
      c.memberId === memberId &&
      (c.scheduleMode === 'dates'
        ? !!c.dates?.length && c.dates.every(within)
        : within(c.startDate ?? termStart) && within(c.endDate ?? termEnd)) &&
      !c.exceptions?.some((e) => e.replacement && !within(e.replacement.date)),
  );
  const courseIds = new Set(courses.map((c) => c.id));
  const deadlines = isStudyFeatureEnabled(settings, 'deadlines')
    ? state.deadlines.filter((d) => d.memberId === memberId && d.done && within(d.date) && (!d.courseId || courseIds.has(d.courseId)))
    : [];
  return { state, settings, memberId, courses, deadlines };
}
export function finishStudyTerm(preview: ReturnType<typeof previewStudyTerm>) {
  const cur = studyStore.get();
  const { settings, memberId } = preview;
  const allowed = miniAppsStore.get().builtInMembers?.study;
  if (!memberId || cur !== preview.state || settings !== studySettingsStore.get() || (allowed && !allowed.includes(memberId))) return null;
  const { courses, deadlines } = previewStudyTerm(cur, settings, memberId);
  const removed = new Map(courses.map((c) => [c.id, c.title]));
  const unlink = <T extends StudyDeadline | StudySession>(item: T): T => {
    if (item.memberId !== memberId || !item.courseId || !removed.has(item.courseId)) return item;
    return { ...item, courseId: undefined, ...('done' in item ? { formerCourse: removed.get(item.courseId) } : {}) };
  };
  if (courses.length || deadlines.length)
    studyStore.set({
      courses: cur.courses.filter((c) => !removed.has(c.id)),
      deadlines: cur.deadlines.filter((d) => !deadlines.includes(d)).map(unlink),
      sessions: cur.sessions.map(unlink),
    });
  return { removedCourses: courses.length, removedDeadlines: deadlines.length };
}

export function pruneStudyMember(memberId: string): void {
  studyStore.set((cur) => {
    const has =
      cur.courses.some((c) => c.memberId === memberId) ||
      cur.deadlines.some((d) => d.memberId === memberId) ||
      cur.sessions.some((s) => s.memberId === memberId);
    if (!has) return cur;
    return {
      courses: cur.courses.map((c) => (c.memberId === memberId ? { ...c, memberId: undefined } : c)),
      deadlines: cur.deadlines.map((d) => (d.memberId === memberId ? { ...d, memberId: undefined } : d)),
      sessions: cur.sessions.map((s) => (s.memberId === memberId ? { ...s, memberId: undefined } : s)),
    };
  });
}

/* ------------------------------------------------------------------ React hook */

export function toggleStudyDeadlineDone(id: string): boolean {
  let nextDone = false;
  let found = false;
  studyStore.set((cur) => ({
    ...cur,
    deadlines: cur.deadlines.map((d) => {
      if (d.id !== id) return d;
      found = true;
      nextDone = !d.done;
      return { ...d, done: nextDone, progress: nextDone ? 100 : d.progress === 100 ? 0 : d.progress };
    }),
  }));
  if (found) playSound(nextDone ? 'todoDone' : 'shopPop');
  return nextDone;
}

export function useStudy() {
  const state = usePersisted(studyStore);
  const settings = usePersisted(studySettingsStore);

  const upsertCourse = useCallback((course: StudyCourse) => {
    studyStore.set((cur) => {
      const clean = sanitizeCourse(course);
      if (!clean) return cur;
      const idx = cur.courses.findIndex((c) => c.id === clean.id);
      const courses = idx >= 0 ? cur.courses.map((c, i) => (i === idx ? clean : c)) : [...cur.courses, clean];
      if (idx >= 0 && cur.courses[idx].memberId !== clean.memberId) return { ...unlinkStudyCourse(cur, clean.id), courses };
      return { ...cur, courses };
    });
  }, []);

  const removeCourse = useCallback((id: string) => {
    studyStore.set((cur) => unlinkStudyCourse(cur, id));
  }, []);

  const upsertDeadline = useCallback((dl: StudyDeadline) => {
    studyStore.set((cur) => {
      const clean = sanitizeDeadline(dl);
      if (!clean) return cur;
      const idx = cur.deadlines.findIndex((d) => d.id === clean.id);
      const deadlines = idx >= 0 ? cur.deadlines.map((d, i) => (i === idx ? clean : d)) : [...cur.deadlines, clean];
      return { ...cur, deadlines };
    });
  }, []);

  const removeDeadline = useCallback((id: string) => {
    studyStore.set((cur) => ({ ...cur, deadlines: cur.deadlines.filter((d) => d.id !== id) }));
  }, []);

  const updateSettings = useCallback((patch: Partial<StudySettings>) => {
    studySettingsStore.set((cur) => sanitizeStudySettings({ ...cur, ...patch }));
  }, []);

  const setFeatureEnabled = useCallback((id: StudyFeatureId, enabled: boolean) => {
    if (isBasicStudyFeature(id) && !(id === 'deadlines' && enabled)) return;
    studySettingsStore.set((cur) =>
      sanitizeStudySettings({
        ...cur,
        enabledFeatures: { ...normalizeStudyEnabledFeatures(cur.enabledFeatures), [id]: enabled },
      }),
    );
  }, []);

  const moveFeatureInOrder = useCallback((id: StudyFeatureId, by: -1 | 1) => {
    studySettingsStore.set((cur) => {
      const next = reorderFeatureBy(studyFeatureOrderOf(cur), id, by);
      return next ? sanitizeStudySettings({ ...cur, featureOrder: next }) : cur;
    });
  }, []);

  const moveFeatureToIndex = useCallback((id: StudyFeatureId, toIndex: number) => {
    studySettingsStore.set((cur) => {
      const next = reorderFeatureToIndex(studyFeatureOrderOf(cur), id, toIndex);
      return next ? sanitizeStudySettings({ ...cur, featureOrder: next }) : cur;
    });
  }, []);

  return {
    state,
    settings,
    upsertCourse,
    removeCourse,
    upsertDeadline,
    removeDeadline,
    updateSettings,
    setFeatureEnabled,
    moveFeatureInOrder,
    moveFeatureToIndex,
  };
}

/* ----------------------------------------------------- Calendar provider */

export function expandStudyEvents(state: StudyState, settings: StudySettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar || !isStudyFeatureEnabled(settings, 'deadlines')) return [];
  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const startKey = dayKey(start);
  const endKey = dayKey(end);
  const out: CalEvent[] = [];

  for (const dl of state.deadlines) {
    if (dl.done || dl.date < startKey || dl.date >= endKey) continue;
    const [y, m, d] = dl.date.split('-').map(Number);
    const meta = DEADLINE_META[dl.kind];
    if (dl.time) {
      const [hh, mm] = dl.time.split(':').map(Number);
      const evStart = new Date(y, m - 1, d, hh, mm);
      out.push({
        key: `study-dl:${dl.id}`,
        title: `${meta.icon} ${dl.title}`,
        start: evStart,
        end: new Date(evStart.getTime() + (dl.kind === 'exam' || dl.kind === 'presentation' ? 90 : 1) * 60_000),
        allDay: false,
        memberIds: dl.memberId ? [dl.memberId] : [],
        calendarName: t('titles.study'),
        sourceModuleId: 'study',
        notes: dl.notes,
      });
    } else {
      const evStart = new Date(y, m - 1, d);
      out.push({
        key: `study-dl:${dl.id}`,
        title: `${meta.icon} ${dl.title}`,
        start: evStart,
        end: addDays(evStart, 1),
        allDay: true,
        memberIds: dl.memberId ? [dl.memberId] : [],
        calendarName: t('titles.study'),
        sourceModuleId: 'study',
        notes: dl.notes,
      });
    }
  }

  return out;
}

registerCalendarProvider({
  moduleId: 'study',
  subscribe: (fn) => {
    const u1 = studyStore.subscribe(fn);
    const u2 = studySettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
    };
  },
  getSnapshot: () =>
    JSON.stringify([
      studySettingsStore.get().showInCalendar,
      isStudyFeatureEnabled(studySettingsStore.get(), 'deadlines'),
      miniAppsStore.get().builtInMembers?.study,
      studyStore.get().deadlines,
    ]),
  expand: (range) =>
    expandStudyEvents(
      visibleStudyState(studyStore.get(), studySettingsStore.get(), miniAppsStore.get().builtInMembers?.study),
      studySettingsStore.get(),
      range,
    ),
});
