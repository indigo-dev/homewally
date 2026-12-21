import type { Subject, Timetable } from '../types';
import { addDays, dayKey, startOfDay, startOfWeek } from './dates';
import { parseIcs } from './ics';
import { uid } from './id';
import { minutes, newSubject, SUBJECT_COLORS } from './school';
import { STUDY_COLORS, type CourseKind, type DeadlineKind, type StudyCourse, type StudyDeadline, type StudyState } from './study';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function hmOf(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const DEADLINE_RE =
  /(klausur|prüfung|pruefung|exam|test|quiz|abgabe|deadline|due|assignment|hausarbeit|essay|paper|referat|vortrag|presentation|projekt|project|submission|einreichung)/i;

function guessDeadlineKind(title: string): DeadlineKind {
  if (/(projekt|project|praktikum|abgabe|assignment|submission)/i.test(title)) return 'project';
  if (/(hausarbeit|essay|paper|thesis|bericht|ausarbeitung)/i.test(title)) return 'paper';
  if (/(referat|vortrag|presentation|kolloquium|talk)/i.test(title)) return 'presentation';
  return 'exam';
}

function guessCourseKind(title: string): CourseKind {
  if (/(seminar|\bsem\b)/i.test(title)) return 'seminar';
  if (/(übung|uebung|tutorium|exercise|tutorial)/i.test(title)) return 'exercise';
  if (/(praktikum|labor|\blab\b)/i.test(title)) return 'lab';
  return 'lecture';
}

function makeShort(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9ÄÖÜäöüß\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2)
    return words
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join('');
  return (words[0] ?? 'KRS').slice(0, 4).toUpperCase();
}

export interface StudyIcsImportPlan {
  deadlines: StudyDeadline[];
  courses: StudyCourse[];
  skipped: number;
}

/**
 * Parses a Moodle / Canvas / ILIAS / university ICS feed into Study deadlines and recurring weekly courses.
 * Deduplicates against existing courses and deadlines so repeated imports stay clean.
 */
export function parseStudyIcs(icsText: string, existing: StudyState, memberId?: string, now = new Date()): StudyIcsImportPlan {
  const start = addDays(startOfDay(now), -7);
  const end = addDays(startOfDay(now), 240);
  const events = parseIcs(icsText, start, end);
  if (!events.length) return { deadlines: [], courses: [], skipped: 0 };

  const existingDlKeys = new Set(existing.deadlines.map((d) => `${d.title.trim().toLowerCase()}|${d.date}`));
  const existingCourseKeys = new Set(existing.courses.map((c) => `${c.title.trim().toLowerCase()}|${c.weekday}|${c.start}`));

  const deadlines: StudyDeadline[] = [];
  const seenDl = new Set<string>();
  const timedBuckets = new Map<string, { title: string; weekday: number; start: string; end: string; room?: string; count: number }>();
  let skipped = 0;

  for (const ev of events) {
    const title = ev.title.trim();
    if (!title) continue;
    const date = dayKey(ev.start);
    const durMin = Math.round((ev.end.getTime() - ev.start.getTime()) / 60_000);
    const lateDue = !ev.allDay && ev.start.getHours() >= 23 && ev.start.getMinutes() >= 50;
    const isDeadline = DEADLINE_RE.test(title) || ev.allDay || durMin <= 15 || lateDue;

    if (isDeadline) {
      const key = `${title.toLowerCase()}|${date}`;
      if (existingDlKeys.has(key) || seenDl.has(key)) {
        skipped += 1;
        continue;
      }
      seenDl.add(key);
      const matchedCourse = existing.courses.find((c) => {
        const lower = title.toLowerCase();
        return lower.includes(c.title.toLowerCase()) || (c.short.length >= 2 && lower.includes(c.short.toLowerCase()));
      });
      deadlines.push({
        id: uid(),
        title,
        kind: guessDeadlineKind(title),
        ...(matchedCourse ? { courseId: matchedCourse.id } : {}),
        date,
        ...(!ev.allDay ? { time: hmOf(ev.start) } : {}),
        progress: 0,
        done: false,
        ...(memberId ? { memberId } : {}),
        ...(ev.notes ? { notes: ev.notes.slice(0, 240) } : {}),
      });
      continue;
    }

    const weekday = ev.start.getDay();
    const startHm = hmOf(ev.start);
    const endHm = hmOf(ev.end);
    const bucketKey = `${title.toLowerCase()}|${weekday}|${startHm}`;
    const bucket = timedBuckets.get(bucketKey);
    if (bucket) {
      bucket.count += 1;
    } else {
      timedBuckets.set(bucketKey, {
        title,
        weekday,
        start: startHm,
        end: endHm > startHm ? endHm : hmOf(new Date(ev.start.getTime() + 90 * 60_000)),
        room: ev.location?.trim() || undefined,
        count: 1,
      });
    }
  }

  const courses: StudyCourse[] = [];
  let colorIdx = existing.courses.length;
  for (const [key, b] of timedBuckets) {
    if (b.count < 2) continue;
    if (existingCourseKeys.has(key)) {
      skipped += 1;
      continue;
    }
    courses.push({
      id: uid(),
      title: b.title,
      short: makeShort(b.title),
      kind: guessCourseKind(b.title),
      color: STUDY_COLORS[colorIdx++ % STUDY_COLORS.length],
      scheduleMode: 'weekly',
      weekday: b.weekday,
      start: b.start,
      end: b.end,
      ...(b.room ? { room: b.room } : {}),
      ...(memberId ? { memberId } : {}),
    });
  }

  return { deadlines, courses, skipped };
}

export interface TimetableIcsImportPlan {
  cells: (string | null)[][];
  matchedLessons: number;
  newSubjects: Subject[];
}

function matchSubject(title: string, subjects: readonly Subject[]): Subject | undefined {
  const clean = title.trim().toLowerCase();
  if (!clean) return undefined;
  const exact = subjects.find((s) => s.name.toLowerCase() === clean || s.short.toLowerCase() === clean);
  if (exact) return exact;
  const token = clean.split(/[\s\-–:/(,]+/)[0];
  return subjects.find(
    (s) =>
      clean.includes(s.name.toLowerCase()) ||
      (s.short.length >= 2 && token === s.short.toLowerCase()) ||
      (token.length >= 4 && s.name.toLowerCase().startsWith(token)),
  );
}

/**
 * Maps timed Mon–Fri events from a school ICS feed onto the closest periods of a child's timetable.
 * Existing cells without matching ICS events are kept intact; unknown subjects create clean custom subjects.
 */
export function parseTimetableIcs(
  icsText: string,
  timetable: Timetable,
  subjects: readonly Subject[],
  now = new Date(),
): TimetableIcsImportPlan {
  const monday = startOfWeek(startOfDay(now), 1);
  const events = parseIcs(icsText, monday, addDays(monday, 28));
  const cells = timetable.cells.map((row) => [...row]);
  if (!events.length || timetable.periods.length === 0) {
    return { cells, matchedLessons: 0, newSubjects: [] };
  }

  const periodStarts = timetable.periods.map((p) => minutes(p.start));
  const known: Subject[] = [...subjects];
  const newSubjects: Subject[] = [];
  let matchedLessons = 0;
  const filled = new Set<string>();

  for (const ev of events) {
    if (ev.allDay) continue;
    const jsDay = ev.start.getDay();
    if (jsDay < 1 || jsDay > 5) continue;
    const schoolDay = jsDay - 1;
    const evStartMin = ev.start.getHours() * 60 + ev.start.getMinutes();

    let bestP = -1;
    let bestDiff = 21; // ±20 minutes tolerance
    for (let p = 0; p < periodStarts.length; p++) {
      const diff = Math.abs(periodStarts[p] - evStartMin);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestP = p;
      }
    }
    if (bestP < 0) continue;

    const rawTitle = ev.title.trim();
    if (!rawTitle) continue;
    let subj = matchSubject(rawTitle, known);
    if (!subj) {
      const cleanName = rawTitle.split(/\s+[-–|]\s+/)[0].trim() || rawTitle;
      subj = newSubject(cleanName, SUBJECT_COLORS[(known.length + newSubjects.length) % SUBJECT_COLORS.length]);
      known.push(subj);
      newSubjects.push(subj);
    }

    const slotKey = `${schoolDay}:${bestP}`;
    if (!filled.has(slotKey)) {
      filled.add(slotKey);
      cells[schoolDay][bestP] = subj.id;
      matchedLessons += 1;
    }
  }

  return { cells, matchedLessons, newSubjects };
}
