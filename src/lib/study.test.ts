import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeLiveCourseStatus,
  computeTermProgress,
  computeWeeklySws,
  courseOccursOnDate,
  defaultStudyFeature,
  defaultStudySettings,
  defaultStudyState,
  expandStudyEvents,
  isBasicStudyFeature,
  isStudyFeatureEnabled,
  pruneStudyMember,
  sanitizeStudySettings,
  studySettingsStore,
  studyStore,
  totalCredits,
  upcomingDeadlines,
  visibleStudyFeatures,
  weeklyStudyMinutes,
  type StudyCourse,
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

  it('evaluates date-bounded weekly courses, sporadic dates, SWS, term progress and live status', () => {
    const bounds = { termStart: '2026-10-01', termEnd: '2027-03-31' };
    const weeklyBounded: StudyCourse = {
      id: 'c-w',
      title: 'Seminar',
      short: 'SEM',
      kind: 'seminar',
      color: '#2563eb',
      scheduleMode: 'weekly',
      weekday: 1, // Monday
      startDate: '2026-11-01',
      endDate: '2026-12-20',
      start: '10:00',
      end: '11:30',
    };
    const sporadic: StudyCourse = {
      id: 'c-d',
      title: 'Blockkurs',
      short: 'BLK',
      kind: 'lab',
      color: '#7c3aed',
      scheduleMode: 'dates',
      weekday: 3,
      dates: ['2026-11-11', '2026-11-25'],
      start: '14:00',
      end: '17:00',
    };

    // Weekly bounded course only appears inside startDate..endDate
    expect(courseOccursOnDate(weeklyBounded, '2026-10-26', 1, bounds)).toBe(false);
    expect(courseOccursOnDate(weeklyBounded, '2026-11-09', 1, bounds)).toBe(true);
    expect(courseOccursOnDate(weeklyBounded, '2026-12-28', 1, bounds)).toBe(false);

    // Sporadic course only appears on its explicit dates
    expect(courseOccursOnDate(sporadic, '2026-11-11', 3, bounds)).toBe(true);
    expect(courseOccursOnDate(sporadic, '2026-11-18', 3, bounds)).toBe(false);

    // Weekly SWS for Mon 2026-11-09..Sun 2026-11-15: 90m (2 SWS) + 180m (4 SWS) = 6 SWS
    const sws = computeWeeklySws([weeklyBounded, sporadic], new Date(2026, 10, 9), bounds);
    expect(sws).toEqual({ sws: 6, minutes: 270, count: 2 });

    // Term progress before, during and after
    expect(computeTermProgress(bounds, new Date(2026, 8, 25)).status).toBe('before');
    const mid = computeTermProgress(bounds, new Date(2026, 11, 31));
    expect(mid.status).toBe('active');
    expect(mid.pct).toBeGreaterThan(45);
    expect(mid.pct).toBeLessThan(55);
    expect(computeTermProgress(bounds, new Date(2027, 4, 1)).pct).toBe(100);

    // Live course status: 10:45 -> weeklyBounded is 50% active, sporadic is next
    const live = computeLiveCourseStatus([weeklyBounded, sporadic], new Date(2026, 10, 11, 10, 45));
    expect(live.current?.course.id).toBe('c-w');
    expect(live.current?.progressPct).toBe(50);
    expect(live.current?.remainingMin).toBe(45);
    expect(live.next?.course.id).toBe('c-d');
    expect(live.next?.startsInMin).toBe(195);
    expect(live.pastIds.size).toBe(0);
  });

  it('defaults schedule & deadlines on, focus off, and protects basic schedule', () => {
    const def = defaultStudySettings(new Date(2026, 11, 13));
    expect(def.termStart).toBe('2026-10-01');
    expect(def.termEnd).toBe('2027-03-31');
    expect(isBasicStudyFeature('schedule')).toBe(true);
    expect(isStudyFeatureEnabled(def, 'deadlines')).toBe(true);
    expect(isStudyFeatureEnabled(def, 'focus')).toBe(false);
    expect(visibleStudyFeatures(def)).toEqual(['schedule', 'deadlines']);
    expect(defaultStudyFeature(def)).toBe('schedule');

    const custom = sanitizeStudySettings({
      enabledFeatures: { schedule: false, deadlines: true, focus: true },
      featureOrder: ['deadlines', 'focus', 'schedule'],
    });
    expect(isStudyFeatureEnabled(custom, 'schedule')).toBe(true);
    expect(visibleStudyFeatures(custom)).toEqual(['deadlines', 'focus', 'schedule']);
    expect(defaultStudyFeature(custom)).toBe('deadlines');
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
