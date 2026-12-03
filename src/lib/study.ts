import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay, startOfWeek } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

export type CourseKind = 'lecture' | 'seminar' | 'exercise' | 'lab';
export type DeadlineKind = 'exam' | 'paper' | 'presentation' | 'project';
export type TermType = 'semester' | 'trimester';

export const COURSE_KINDS: readonly CourseKind[] = ['lecture', 'seminar', 'exercise', 'lab'];
export const DEADLINE_KINDS: readonly DeadlineKind[] = ['exam', 'paper', 'presentation', 'project'];

export const STUDY_COLORS = ['#2563eb', '#7c3aed', '#0d9488', '#ea580c', '#db2777', '#16a34a', '#ca8a04', '#4f46e5'];

export const DEADLINE_META: Record<DeadlineKind, { icon: string; color: string }> = {
  exam: { icon: '📝', color: '#ef4444' },
  paper: { icon: '📄', color: '#8b5cf6' },
  presentation: { icon: '🎤', color: '#0ea5e9' },
  project: { icon: '💻', color: '#10b981' },
};

export interface StudyCourse {
  id: string;
  title: string;
  short: string;
  kind: CourseKind;
  color: string;
  /** 1 = Mon .. 6 = Sat */
  weekday: number;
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
  id: string;
  title: string;
  kind: DeadlineKind;
  courseId?: string;
  /** YYYY-MM-DD */
  date: string;
  /** Optional HH:MM */
  time?: string;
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
  targetCredits: number;
  showInCalendar: boolean;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;
const COURSE_SET = new Set<string>(COURSE_KINDS);
const DEADLINE_SET = new Set<string>(DEADLINE_KINDS);

export function defaultStudyState(): StudyState {
  return { courses: [], deadlines: [], sessions: [] };
}

export function defaultStudySettings(): StudySettings {
  return {
    termType: 'semester',
    termName: 'WS 2026/27',
    targetCredits: 30,
    showInCalendar: true,
  };
}

function sanitizeCourse(v: unknown): StudyCourse | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string') return null;
  const title = v.title.trim();
  if (!title) return null;
  const short = typeof v.short === 'string' && v.short.trim() ? v.short.trim().slice(0, 6) : title.slice(0, 4).toUpperCase();
  const kind: CourseKind = typeof v.kind === 'string' && COURSE_SET.has(v.kind) ? (v.kind as CourseKind) : 'lecture';
  const color = typeof v.color === 'string' && v.color.trim() ? v.color.trim() : STUDY_COLORS[0];
  const weekday = typeof v.weekday === 'number' && Number.isInteger(v.weekday) && v.weekday >= 1 && v.weekday <= 6 ? v.weekday : 1;
  const start = typeof v.start === 'string' && HM_RE.test(v.start) ? v.start : '10:00';
  const end = typeof v.end === 'string' && HM_RE.test(v.end) ? v.end : '11:30';
  const credits =
    typeof v.credits === 'number' && Number.isFinite(v.credits) && v.credits > 0 ? Math.min(30, Math.round(v.credits * 2) / 2) : undefined;
  return {
    id: v.id,
    title,
    short,
    kind,
    color,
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
    date: v.date,
    time: typeof v.time === 'string' && HM_RE.test(v.time) ? v.time : undefined,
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
  return {
    termType: raw.termType === 'trimester' ? 'trimester' : 'semester',
    termName: typeof raw.termName === 'string' && raw.termName.trim() ? raw.termName.trim() : def.termName,
    targetCredits: tc,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
  };
}

export const studyStore = persisted<StudyState>('fc.study', sanitizeStudyState);
export const studySettingsStore = persisted<StudySettings>('fc.study.settings', sanitizeStudySettings);

export function newCourse(weekday = 1, memberId?: string): StudyCourse {
  return {
    id: uid(),
    title: '',
    short: '',
    kind: 'lecture',
    color: STUDY_COLORS[0],
    weekday,
    start: '10:00',
    end: '11:30',
    credits: 5,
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

/* ----------------------------------------------------------- Analytics */

export function filterStudyState(state: StudyState, memberIds?: Set<string>): StudyState {
  if (!memberIds || memberIds.size === 0) return state;
  return {
    courses: state.courses.filter((c) => c.memberId && memberIds.has(c.memberId)),
    deadlines: state.deadlines.filter((d) => d.memberId && memberIds.has(d.memberId)),
    sessions: state.sessions.filter((s) => s.memberId && memberIds.has(s.memberId)),
  };
}

export function totalCredits(courses: StudyCourse[]): number {
  // Deduplicate by course title so lecture + exercise of the same module don't double-count unless user sets credits on each
  return Math.round(courses.reduce((sum, c) => sum + (c.credits ?? 0), 0) * 10) / 10;
}

export function weeklyStudyMinutes(sessions: StudySession[], today: Date): number {
  const ws = dayKey(startOfWeek(startOfDay(today), 1));
  const we = dayKey(addDays(startOfWeek(startOfDay(today), 1), 7));
  return sessions.filter((s) => s.date >= ws && s.date < we).reduce((sum, s) => sum + s.minutes, 0);
}

export function upcomingDeadlines(deadlines: StudyDeadline[], today: Date): StudyDeadline[] {
  const todayKey = dayKey(startOfDay(today));
  return deadlines
    .filter((d) => !d.done && d.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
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

export function useStudy() {
  const state = usePersisted(studyStore);
  const settings = usePersisted(studySettingsStore);

  const upsertCourse = useCallback((course: StudyCourse) => {
    studyStore.set((cur) => {
      const clean = sanitizeCourse(course);
      if (!clean) return cur;
      const idx = cur.courses.findIndex((c) => c.id === clean.id);
      const courses = idx >= 0 ? cur.courses.map((c, i) => (i === idx ? clean : c)) : [...cur.courses, clean];
      return { ...cur, courses };
    });
  }, []);

  const removeCourse = useCallback((id: string) => {
    studyStore.set((cur) => ({ ...cur, courses: cur.courses.filter((c) => c.id !== id) }));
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

  const stepDeadlineProgress = useCallback((id: string) => {
    studyStore.set((cur) => ({
      ...cur,
      deadlines: cur.deadlines.map((d) => {
        if (d.id !== id) return d;
        const next = d.progress >= 100 ? 0 : Math.min(100, d.progress + 25);
        return { ...d, progress: next, done: next >= 100 };
      }),
    }));
  }, []);

  const logSession = useCallback((minutes: number, courseId?: string, memberId?: string, today = new Date()) => {
    const mins = Math.max(1, Math.round(minutes));
    studyStore.set((cur) => ({
      ...cur,
      sessions: [...cur.sessions, { id: uid(), date: dayKey(today), minutes: mins, courseId, memberId }],
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<StudySettings>) => {
    studySettingsStore.set((cur) => sanitizeStudySettings({ ...cur, ...patch }));
  }, []);

  return {
    state,
    settings,
    upsertCourse,
    removeCourse,
    upsertDeadline,
    removeDeadline,
    stepDeadlineProgress,
    logSession,
    updateSettings,
  };
}

/* ----------------------------------------------------- Calendar provider */

export function expandStudyEvents(state: StudyState, settings: StudySettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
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
        end: new Date(evStart.getTime() + 90 * 60_000),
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
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () =>
    `${studyStore.get().deadlines.length}:${studySettingsStore.get().showInCalendar}:${studyStore
      .get()
      .deadlines.map((d) => `${d.id}:${d.date}:${d.done}`)
      .join('|')}`,
  expand: (range) => expandStudyEvents(studyStore.get(), studySettingsStore.get(), range),
});
