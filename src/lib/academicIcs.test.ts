import { describe, expect, it } from 'vitest';
import type { Paint } from './colors';
import { newTimetable, subjectsFor, DEFAULT_SCHOOL } from './school';
import { defaultStudyState } from './study';
import { parseStudyIcs, parseTimetableIcs } from './academicIcs';

describe('academic ICS import (study & timetable)', () => {
  it('extracts Moodle/Canvas deadlines and recurring weekly lectures for Study', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:dl-1',
      'DTSTART:20260515T235500',
      'DTEND:20260515T235500',
      'SUMMARY:Abgabe Projektbericht Algorithmen',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:dl-2',
      'DTSTART;VALUE=DATE:20260620',
      'DTEND;VALUE=DATE:20260621',
      'SUMMARY:Klausur Lineare Algebra',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:lec-1',
      'DTSTART:20260504T100000',
      'DTEND:20260504T113000',
      'RRULE:FREQ=WEEKLY;COUNT=4',
      'SUMMARY:Algorithmen Vorlesung',
      'LOCATION:Hörsaal B',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const now = new Date(2026, 4, 1);
    const plan = parseStudyIcs(ics, defaultStudyState(), 'm1', now);
    expect(plan.deadlines).toHaveLength(2);
    expect(plan.deadlines.map((d) => d.kind)).toEqual(['project', 'exam']);
    expect(plan.deadlines[0].memberId).toBe('m1');
    expect(plan.courses).toHaveLength(1);
    expect(plan.courses[0]).toMatchObject({
      scheduleMode: 'dates',
      dates: ['2026-05-04', '2026-05-11', '2026-05-18', '2026-05-25'],
      title: 'Algorithmen Vorlesung',
      weekday: 1,
      start: '10:00',
      end: '11:30',
      room: 'Hörsaal B',
      kind: 'lecture',
    });

    // Re-importing against saved items skips duplicates
    const repeat = parseStudyIcs(ics, { courses: plan.courses, deadlines: plan.deadlines, sessions: [] }, 'm1', now);
    expect(repeat.deadlines).toHaveLength(0);
    expect(repeat.courses).toHaveLength(0);
    expect(repeat.skipped).toBeGreaterThanOrEqual(3);
    const other = parseStudyIcs(ics.replace('RRULE:FREQ=WEEKLY;COUNT=4\r\n', ''), { ...plan, sessions: [] }, 'm2', now);
    expect(other.courses[0].dates).toEqual(['2026-05-04']);
    expect(other.deadlines).toHaveLength(2);
    expect(other.deadlines[0].courseId).toBeUndefined();
  });

  it('maps school ICS lessons onto timetable periods and creates custom subjects when needed', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:s1',
      'DTSTART:20260504T080000',
      'DTEND:20260504T084500',
      'SUMMARY:Mathematik 5a',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:s2',
      'DTSTART:20260504T085000',
      'DTEND:20260504T093500',
      'SUMMARY:Deutsch',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:s3',
      'DTSTART:20260505T095500',
      'DTEND:20260505T104000',
      'SUMMARY:Robotik-Werkstatt',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const tt = newTimetable('gymnasium');
    const identityPaint = Object.assign((c: string | undefined) => c, { shade: (c: string) => c }) as Paint;
    const subs = subjectsFor('gymnasium', DEFAULT_SCHOOL, identityPaint);
    const res = parseTimetableIcs(ics, tt, subs, new Date(2026, 4, 4));
    expect(res.matchedLessons).toBe(3);
    expect(res.cells[0][0]).toBe('ma');
    expect(res.cells[0][1]).toBe('de');
    expect(res.newSubjects).toHaveLength(1);
    expect(res.newSubjects[0].name).toBe('Robotik-Werkstatt');
    expect(res.cells[1][2]).toBe(res.newSubjects[0].id);
  });
});
