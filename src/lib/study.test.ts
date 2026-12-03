import { beforeEach, describe, expect, it } from 'vitest';
import {
  defaultStudySettings,
  defaultStudyState,
  expandStudyEvents,
  pruneStudyMember,
  studySettingsStore,
  studyStore,
  totalCredits,
  upcomingDeadlines,
  weeklyStudyMinutes,
  type StudyState,
} from './study';

beforeEach(() => {
  studyStore.set(defaultStudyState());
  studySettingsStore.set(defaultStudySettings());
});

describe('study analytics', () => {
  it('sums ECTS credits, filters upcoming deadlines, and totals weekly focus minutes', () => {
    const today = new Date(2026, 5, 17); // Wed Jun 17
    const state: StudyState = {
      courses: [
        { id: 'c1', title: 'AuD', short: 'AuD', kind: 'lecture', color: '#2563eb', weekday: 1, start: '10:00', end: '11:30', credits: 6 },
        {
          id: 'c2',
          title: 'Analysis',
          short: 'Ana',
          kind: 'lecture',
          color: '#7c3aed',
          weekday: 3,
          start: '12:00',
          end: '13:30',
          credits: 7.5,
        },
      ],
      deadlines: [
        { id: 'd1', title: 'Done Paper', kind: 'paper', date: '2026-06-20', progress: 100, done: true },
        { id: 'd2', title: 'Exam B', kind: 'exam', date: '2026-06-28', progress: 25, done: false },
        { id: 'd3', title: 'Exam A', kind: 'exam', date: '2026-06-22', progress: 50, done: false },
      ],
      sessions: [
        { id: 's1', date: '2026-06-15', minutes: 45 },
        { id: 's2', date: '2026-06-17', minutes: 25 },
        { id: 's3', date: '2026-06-05', minutes: 60 }, // previous week
      ],
    };

    expect(totalCredits(state.courses)).toBe(13.5);
    expect(upcomingDeadlines(state.deadlines, today).map((d) => d.title)).toEqual(['Exam A', 'Exam B']);
    expect(weeklyStudyMinutes(state.sessions, today)).toBe(70);
  });
});

describe('study calendar expansion & member pruning', () => {
  it('emits timed and all-day exams/papers and prunes deleted members', () => {
    studyStore.set({
      courses: [
        {
          id: 'c1',
          title: 'AuD',
          short: 'AuD',
          kind: 'lecture',
          color: '#2563eb',
          weekday: 1,
          start: '10:00',
          end: '11:30',
          memberId: 'm-del',
        },
      ],
      deadlines: [
        { id: 'd1', title: 'Klausur AuD', kind: 'exam', date: '2026-07-10', time: '09:00', progress: 50, done: false, memberId: 'm-del' },
        { id: 'd2', title: 'Hausarbeit', kind: 'paper', date: '2026-07-12', progress: 25, done: false },
      ],
      sessions: [],
    });

    const events = expandStudyEvents(
      studyStore.get(),
      { ...defaultStudySettings(), showInCalendar: true },
      { start: new Date(2026, 6, 8), end: new Date(2026, 6, 15) },
    );
    expect(events).toHaveLength(2);
    expect(events[0].allDay).toBe(false);
    expect(events[0].start.getHours()).toBe(9);
    expect(events[1].allDay).toBe(true);

    pruneStudyMember('m-del');
    expect(studyStore.get().courses[0].memberId).toBeUndefined();
    expect(studyStore.get().deadlines[0].memberId).toBeUndefined();
  });
});
