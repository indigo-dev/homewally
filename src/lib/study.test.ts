import { beforeEach, describe, expect, it } from 'vitest';
import { dayKey } from './dates';
import {
  deadlineWeeks,
  sanitizeStudyState,
  computeLiveCourseStatus,
  computeTermProgress,
  computeWeeklySws,
  courseOccursOnDate,
  defaultStudyFeature,
  defaultStudySettings,
  defaultStudyState,
  expandStudyEvents,
  finishStudyTerm,
  previewStudyTerm,
  isBasicStudyFeature,
  isStudyFeatureEnabled,
  pruneStudyMember,
  sanitizeStudySettings,
  studySettingsStore,
  studyStore,
  totalCredits,
  openDeadlines,
  isOverdue,
  visibleStudyState,
  unlinkStudyCourse,
  studyDay,
  newCourse,
  newDeadline,
  visibleStudyFeatures,
  weeklyStudyMinutes,
  type StudyCourse,
  type StudyState,
} from './study';
import { finishStudyFocus, studyFocusStore } from './studyFocus';
import { miniAppsStore } from '../modules/miniAppsStore';
import { configStore, newMember } from './config';
import { createDomainStoreAdapters } from './familyDomainBridge';

beforeEach(() => {
  miniAppsStore.set((cur) => ({ ...cur, builtInMembers: {} }));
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
    expect(openDeadlines(state.deadlines).map((d) => d.title)).toEqual(['Exam A', 'Exam B']);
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
    expect(visibleStudyFeatures(def)).toEqual(['deadlines', 'schedule']);
    expect(defaultStudyFeature(def)).toBe('deadlines');
    // The former default was saved without anybody choosing it. A choice made since then stays.
    const old = { featureOrder: ['schedule', 'deadlines', 'focus'] };
    expect(defaultStudyFeature(sanitizeStudySettings(old))).toBe('deadlines');
    expect(defaultStudyFeature(sanitizeStudySettings({ ...old, orderRev: 2 }))).toBe('schedule');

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
  it('keeps overdue work actionable, respects exact times and hides disabled features', () => {
    const now = new Date(2026, 11, 22, 10, 0);
    const dl = { ...newDeadline(now, 'a'), title: 'Paper', kind: 'paper' as const, date: '2026-12-22' };
    const state = {
      courses: [],
      sessions: [],
      deadlines: [dl, { ...dl, time: '09:59' }, { ...dl, date: '2026-12-21' }, { ...dl, time: '10:00' }],
    };
    expect(openDeadlines(state.deadlines).map((d) => isOverdue(d, now))).toEqual([true, true, false, false]);
    const settings = { ...defaultStudySettings(now), showInCalendar: true };
    const range = { start: now, end: new Date(2026, 11, 23) };
    const timed = expandStudyEvents(state, settings, range)[1];
    expect(timed.end.getTime() - timed.start.getTime()).toBe(60000);
    expect(visibleStudyState(state, settings, ['a'], new Set(['b'])).deadlines).toHaveLength(0);
    const disabled = { ...settings, enabledFeatures: { schedule: true, deadlines: false, focus: false } };
    expect(visibleStudyState(state, disabled).deadlines).toHaveLength(0);
    expect(expandStudyEvents(state, disabled, range)).toHaveLength(0);
  });
  it('flags only same-person collisions and keeps work after unlinking a Sunday course', () => {
    const date = new Date(2026, 11, 27);
    const course = { ...newCourse(0, 'a'), start: '09:00', end: '10:00' };
    const exam = { ...newDeadline(date, 'a'), date: dayKey(date), time: '09:00', courseId: course.id, kind: 'exam' as const };
    const state = {
      courses: [course],
      deadlines: [exam, { ...exam, id: 'other', memberId: 'b' }],
      sessions: [{ id: 's', courseId: course.id, date: dayKey(date), minutes: 25 }],
    };
    expect(studyDay(state, date).conflicts).toEqual(new Set([course.id, exam.id]));
    const result = unlinkStudyCourse(state, course.id);
    expect(result.deadlines[0].courseId).toBeUndefined();
    expect(result.sessions).toEqual([{ id: 's', date: dayKey(date), minutes: 25 }]);
  });
  it('restores the focus owner, logs once at expiry and never books pauses or revoked runs', () => {
    const person = newMember([]);
    configStore.set((cur) => ({ ...cur, members: [person] }));
    miniAppsStore.set((cur) => ({ ...cur, builtInEnabled: { ...cur.builtInEnabled, study: true } }));
    studySettingsStore.set({ ...defaultStudySettings(), enabledFeatures: { schedule: true, deadlines: true, focus: true } });
    const run = {
      id: 'r',
      memberId: person.id,
      minutes: 25,
      pause: false,
      remaining: 1500000,
      end: new Date(2026, 11, 22, 23, 55).getTime(),
    };
    studyFocusStore.restore({ ...run, end: null });
    expect(finishStudyFocus(run.end + 1)).toBe(false);
    studyFocusStore.restore(run);
    expect(finishStudyFocus(run.end - 1)).toBe(false);
    expect(finishStudyFocus(run.end + 600000)).toBe(true);
    studyFocusStore.restore(run);
    finishStudyFocus(run.end);
    studyFocusStore.restore({ ...run, id: 'break', pause: true, minutes: 5, remaining: 300000 });
    finishStudyFocus(run.end);
    studyFocusStore.restore({ ...run, id: 'revoked' });
    miniAppsStore.set((cur) => ({ ...cur, builtInMembers: { study: ['other'] } }));
    expect(finishStudyFocus(run.end)).toBe(false);
    expect(studyStore.get().sessions).toEqual([{ id: 'r', date: '2026-12-22', minutes: 25, memberId: person.id }]);
  });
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

  it('supports biweekly courses and scoped term wrap-up without touching other students or open deadlines', () => {
    const bounds = { termStart: '2026-10-05', termEnd: '2027-03-31' };
    const biweekly: StudyCourse = {
      id: 'bw1',
      title: 'Tutorium',
      short: 'TUT',
      kind: 'exercise',
      color: '#0d9488',
      scheduleMode: 'weekly',
      intervalWeeks: 2,
      weekday: 2, // Tuesday
      startDate: '2026-10-06',
      start: '14:00',
      end: '15:30',
      memberId: 'lea',
    };
    expect(courseOccursOnDate(biweekly, '2026-10-06', 2, bounds)).toBe(true);
    expect(courseOccursOnDate(biweekly, '2026-10-13', 2, bounds)).toBe(false);
    expect(courseOccursOnDate(biweekly, '2026-10-20', 2, bounds)).toBe(true);

    studyStore.set({
      courses: [biweekly, { ...biweekly, id: 'c-ben', memberId: 'ben' }],
      deadlines: [
        {
          id: 'd-done-lea',
          title: 'Abgabe 1',
          kind: 'paper',
          courseId: 'bw1',
          date: '2026-11-01',
          progress: 100,
          done: true,
          memberId: 'lea',
        },
        {
          id: 'd-open-lea',
          title: 'Nachklausur',
          kind: 'exam',
          courseId: 'bw1',
          date: '2027-04-10',
          progress: 20,
          done: false,
          memberId: 'lea',
        },
        {
          id: 'd-done-ben',
          title: 'Bens Abgabe',
          kind: 'paper',
          courseId: 'c-ben',
          date: '2026-11-01',
          progress: 100,
          done: true,
          memberId: 'ben',
        },
      ],
      sessions: [{ id: 's1', date: '2026-10-10', minutes: 45, courseId: 'bw1', memberId: 'lea' }],
    });

    studySettingsStore.set({ ...defaultStudySettings(), ...bounds });
    const res = finishStudyTerm(previewStudyTerm(studyStore.get(), studySettingsStore.get(), 'lea'));
    expect(res).toEqual({ removedCourses: 1, removedDeadlines: 1 });
    const after = studyStore.get();
    expect(after.courses.map((c) => c.id)).toEqual(['c-ben']);
    expect(after.deadlines.map((d) => ({ id: d.id, courseId: d.courseId }))).toEqual([
      { id: 'd-open-lea', courseId: undefined },
      { id: 'd-done-ben', courseId: 'c-ben' },
    ]);
    expect(after.sessions[0].courseId).toBeUndefined();
  });

  it('uses Monday weeks across years and keeps later deadlines grouped', () => {
    const list = [4, 5, 6, 7, 19].map((date, i) => ({
      ...newDeadline(),
      date: '2027-01-' + String(date).padStart(2, '0'),
      kind: i === 3 ? ('exam' as const) : ('paper' as const),
    }));
    const weeks = deadlineWeeks(list, new Date(2026, 11, 29));
    expect(weeks.map((w) => [w.key, w.items.length, w.exams])).toEqual([
      ['2027-01-04', 4, 1],
      ['2027-01-18', 1, 0],
    ]);
    expect(newCourse().credits).toBeUndefined();
    expect(isBasicStudyFeature('deadlines')).toBe(true);
    expect(visibleStudyFeatures(sanitizeStudySettings({ enabledFeatures: { deadlines: false } }))).toEqual(['schedule']);
  });
  it('keeps moved classes and breaks after restore without shifting the biweekly anchor', () => {
    const course = {
      ...newCourse(2),
      title: 'Lab',
      room: 'H3',
      intervalWeeks: 2,
      startDate: '2027-01-05',
      exceptions: [
        { from: '2027-01-05', through: '2027-01-05', replacement: { date: '2027-01-06', start: '15:00', end: '16:00', room: 'Online' } },
        { from: '2027-01-18', through: '2027-01-25' },
      ],
    };
    const state = sanitizeStudyState({ courses: [course] });
    const day = (month: number, date: number) => studyDay(state, new Date(2027, month, date)).courses;
    expect(day(0, 5)).toHaveLength(0);
    expect(day(0, 6)[0]).toMatchObject({ room: 'Online', start: '15:00' });
    expect(day(0, 19)).toHaveLength(0);
    expect(day(0, 26)).toHaveLength(0);
    expect(day(1, 2)[0].room).toBe('H3');
  });
  it('rejects stale or revoked term confirmations and preserves future courses, hidden deadlines and subject names', () => {
    const s = sanitizeStudySettings({ termStart: '2026-10-01', termEnd: '2027-03-31', enabledFeatures: { deadlines: false } });
    studySettingsStore.set(s);
    const c = { ...newCourse(2, 'lea'), title: 'Math' };
    studyStore.set({
      courses: [c, { ...c, id: 'future', startDate: '2027-04-01' }],
      deadlines: [{ ...newDeadline(undefined, 'lea'), title: 'Exam', date: '2027-01-04', courseId: c.id, done: true }],
      sessions: [],
    });
    const preview = previewStudyTerm(studyStore.get(), s, 'lea');
    miniAppsStore.set((cur) => ({ ...cur, builtInMembers: { study: [] } }));
    expect(finishStudyTerm(preview)).toBeNull();
    miniAppsStore.set((cur) => ({ ...cur, builtInMembers: { study: ['lea'] } }));
    studyStore.set((cur) => ({ ...cur }));
    expect(finishStudyTerm(preview)).toBeNull();
    expect(finishStudyTerm(previewStudyTerm(studyStore.get(), s, 'lea'))).toEqual({ removedCourses: 1, removedDeadlines: 0 });
    expect(studyStore.get().courses.map((x) => x.id)).toEqual(['future']);
    expect(studyDay(studyStore.get(), new Date(2027, 3, 6), s).courses.map((c) => c.id)).toEqual(['future']);
    expect(studyStore.get().deadlines[0].formerCourse).toBe('Math');
  });
  it('syncs custom term bounds via study domain adapter while preserving local UI preferences', () => {
    const adapter = createDomainStoreAdapters().study;
    // Default term metadata does not emit an unnecessary record
    expect(adapter.read()).toEqual({});

    studySettingsStore.set((cur) => ({
      ...cur,
      termName: 'SS 2027',
      termStart: '2027-04-12',
      termEnd: '2027-07-31',
      showInCalendar: false,
    }));
    const exported = adapter.read();
    expect(exported['term:meta']).toMatchObject({
      termName: 'SS 2027',
      termStart: '2027-04-12',
      termEnd: '2027-07-31',
    });

    // Apply on another device with different local showInCalendar preference
    studySettingsStore.set({ ...defaultStudySettings(), showInCalendar: true });
    adapter.apply(exported, []);
    expect(studySettingsStore.get()).toMatchObject({
      termName: 'SS 2027',
      termStart: '2027-04-12',
      termEnd: '2027-07-31',
      showInCalendar: true,
    });
  });
});
