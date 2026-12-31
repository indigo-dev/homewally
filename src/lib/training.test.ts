import { beforeEach, describe, expect, it } from 'vitest';
import { getCalendarProviders } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import {
  buildStarter,
  completePlannedWorkout,
  defaultTrainingSettings,
  defaultTrainingState,
  expandTrainingEvents,
  isTrainingPlanPaused,
  lastMatchingWorkoutLog,
  mergeHealthConnectData,
  participantTraining,
  pruneTrainingMember,
  sanitizeTrainingSettings,
  sanitizeTrainingState,
  trainingFocus,
  nextDueDate,
  dueTrainingNudges,
  trainingSettingsStore,
  trainingStore,
  type TrainingState,
  type WorkoutLog,
  type WorkoutPlanItem,
} from './training';
import { dayKey } from './dates';

beforeEach(() => {
  trainingStore.set(defaultTrainingState());
  trainingSettingsStore.set(defaultTrainingSettings());
});

const threeDays = (memberId?: string): WorkoutPlanItem[] =>
  [1, 3, 5].map((weekday) => ({ ...buildStarter('back', memberId), id: `${memberId}-${weekday}`, perWeek: undefined, weekday }));

describe('when something is due', () => {
  // Wed 2026-06-17
  const today = new Date(2026, 5, 17);
  const base: WorkoutPlanItem = { id: 'p', title: 'Rücken', category: 'mobility', weekday: 1, durationMin: 10, active: true };
  const log = (date: string, more: Partial<WorkoutLog> = {}): WorkoutLog => ({
    id: date,
    date,
    planId: 'p',
    title: 'Rücken',
    category: 'mobility',
    durationMin: 10,
    loggedAt: 1,
    ...more,
  });
  const due = (item: WorkoutPlanItem, logs: WorkoutLog[]) => dayKey(nextDueDate(item, logs, today));

  it('follows several fixed days and does not catch up on a missed one', () => {
    const item = { ...base, weekdays: [1, 5] };
    expect(due(item, [])).toBe('2026-06-19');
    expect(due({ ...item, weekdays: [3, 5] }, [])).toBe('2026-06-17');
    expect(due({ ...item, weekdays: [3, 5] }, [log('2026-06-17')])).toBe('2026-06-19');
    expect(due({ ...base, weekday: 3 }, [log('2026-06-17')])).toBe('2026-06-24');
  });

  it('spreads "any day" items over the week and lets them wait instead of getting late', () => {
    const item = { ...base, perWeek: 2 };
    expect(due(item, [])).toBe('2026-06-17');
    expect(due(item, [log('2026-05-01')])).toBe('2026-06-17');
    expect(due(item, [log('2026-06-16')])).toBe('2026-06-19');
    // twice this week is enough
    expect(due(item, [log('2026-06-15'), log('2026-06-17')])).toBe('2026-06-22');
    expect(due({ ...base, perWeek: 7 }, [log('2026-06-17')])).toBe('2026-06-18');
    // someone else's entry changes nothing
    expect(due(item, [log('2026-06-16', { memberId: 'x' })])).toBe('2026-06-17');
  });

  it('nudges at the chosen time, for three hours, until it is done or answered', () => {
    const state = { plan: [{ ...base, perWeek: 2, remindAt: '18:00' }], logs: [] };
    const at = (h: number, answered = {}, logs: WorkoutLog[] = []) =>
      dueTrainingNudges({ ...state, logs }, defaultTrainingSettings(), answered, new Date(2026, 5, 17, h)).length;
    expect([17, 18, 20, 21].map((h) => at(h))).toEqual([0, 1, 1, 0]);
    expect(at(18, { p: '2026-06-17' })).toBe(0);
    expect(at(18, { p: '2026-06-16' })).toBe(1);
    expect(at(18, {}, [log('2026-06-17')])).toBe(0);
    expect(dueTrainingNudges(state, { showInCalendar: true, pausedMembers: { all: true } }, {}, new Date(2026, 5, 17, 18))).toEqual([]);
  });

  it('keeps the new fields only when they make sense', () => {
    const read = (more: object) => sanitizeTrainingState({ plan: [{ ...base, ...more }], logs: [] }).plan[0];
    expect(read({ weekdays: [5, 1, 1, 9], remindAt: '07:30' })).toMatchObject({ weekday: 1, weekdays: [1, 5], remindAt: '07:30' });
    expect(read({ weekdays: [4], perWeek: 9, remindAt: '25:00' })).toEqual({ ...base, weekday: 4, memberId: undefined, notes: undefined });
    expect(read({ perWeek: 3 }).perWeek).toBe(3);
  });
});

describe('training plan and entries', () => {
  it('matches a completion only by person, plan and day, never by imported title or future date', () => {
    const today = new Date(2026, 5, 17);
    const [a] = threeDays('a');
    const first = { ...a, weekday: 3 };
    const second = { ...first, id: 'second', memberId: 'b' };
    const later = { ...second, id: 'later', weekday: 4 };
    const log = { ...first, id: 'log', planId: first.id, loggedAt: 1, date: '2026-06-17' };
    const state: TrainingState = {
      plan: [first, second, later],
      logs: [
        log,
        { ...log, id: 'other', planId: 'second' },
        { ...log, id: 'import', memberId: 'b', planId: undefined, source: 'health_connect' },
        { ...log, id: 'future', date: '2026-06-18', memberId: 'b', planId: 'later' },
      ],
    };
    expect(trainingFocus(state, today).open).toEqual([second]);
    expect(trainingFocus(state, today).next?.item).toBe(later);
    expect(participantTraining(state, ['a'], 'b')).toEqual(defaultTrainingState());
  });

  it('finds last matching workout log, saves distance/notes on completion, and respects plan pause', () => {
    const item = {
      id: 'p-run',
      title: '5 km Lauf',
      category: 'cardio' as const,
      weekday: 3,
      durationMin: 30,
      active: true,
      memberId: 'm1',
    };
    const prevLog = {
      id: 'l-prev',
      date: '2026-06-10',
      planId: 'p-run',
      title: '5 km Lauf',
      category: 'cardio' as const,
      durationMin: 32,
      distanceKm: 5.1,
      feeling: 'good' as const,
      notes: 'Gute Beine',
      memberId: 'm1',
      loggedAt: 10,
    };
    trainingStore.set({ plan: [item], logs: [prevLog] });
    expect(lastMatchingWorkoutLog([prevLog], item, '2026-06-17')?.id).toBe('l-prev');
    expect(lastMatchingWorkoutLog([prevLog], item, '2026-06-10')).toBeUndefined();

    const saved = completePlannedWorkout(item, '2026-06-17', {
      durationMin: 29,
      distanceKm: 5.3,
      feeling: 'great',
      notes: 'Neuer Schnitt',
    });
    expect(saved).toMatchObject({ durationMin: 29, distanceKm: 5.3, feeling: 'great', notes: 'Neuer Schnitt' });

    const pausedSettings = sanitizeTrainingSettings({ showInCalendar: true, pausedMembers: { m1: true } });
    expect(isTrainingPlanPaused(pausedSettings, 'm1')).toBe(true);
    expect(trainingFocus(trainingStore.get(), new Date(2026, 5, 17), pausedSettings).planned).toEqual([]);
    expect(expandTrainingEvents(trainingStore.get(), pausedSettings, { start: new Date(2026, 5, 15), end: new Date(2026, 5, 22) })).toEqual(
      [],
    );
  });

  it('safely ignores legacy weight fields in older backups', () => {
    const cleanState = sanitizeTrainingState({
      plan: [{ id: 'p1', title: 'Lauf', category: 'cardio', weekday: 1, durationMin: 30, active: true }],
      logs: [{ id: 'l1', date: '2026-06-15', title: 'Lauf', category: 'cardio', durationMin: 30, distanceKm: 6.25, loggedAt: 1 }],
      weights: [{ date: '2026-06-15', kg: 75, bodyFatPct: 18 }],
    });
    expect(cleanState.plan).toHaveLength(1);
    expect(cleanState.logs[0].distanceKm).toBe(6.3);
    expect('weights' in cleanState).toBe(false);

    const cleanSettings = sanitizeTrainingSettings({
      showInCalendar: false,
      goalWeightKg: 70,
      trackBodyFat: true,
      featureOrder: ['weight', 'plan'],
      enabledFeatures: { plan: true, weight: true },
    });
    expect(cleanSettings).toEqual({ showInCalendar: false, pausedMembers: {} });
  });

  it('builds a small start for one person', () => {
    expect(buildStarter('physio', 'm1')).toMatchObject({ memberId: 'm1', perWeek: 5, durationMin: 10, active: true });
  });
});

describe('training calendar expansion & member pruning', () => {
  it('refreshes calendar entries on participant and title changes without deleting plans', () => {
    const provider = getCalendarProviders().find((p) => p.moduleId === 'training')!;
    const saved = miniAppsStore.get();
    const range = { start: new Date(2026, 5, 15), end: new Date(2026, 5, 22) };
    const plan = [...threeDays('a'), ...threeDays('b'), buildStarter('walk', 'a')];
    trainingStore.set({ ...defaultTrainingState(), plan });
    try {
      const all = provider.getSnapshot();
      miniAppsStore.set({ ...saved, builtInMembers: { training: ['a'] } });
      const scoped = provider.getSnapshot();
      expect(scoped).not.toBe(all);
      expect(provider.expand(range).map((e) => e.memberIds)).toEqual([['a'], ['a'], ['a']]);
      trainingStore.set((cur) => ({ ...cur, plan: cur.plan.map((p) => ({ ...p, title: 'Yoga' })) }));
      expect(provider.getSnapshot()).not.toBe(scoped);
      expect(trainingStore.get().plan).toHaveLength(7);
    } finally {
      miniAppsStore.set(saved);
    }
  });

  it('emits planned sessions in calendar and prunes deleted members', () => {
    trainingStore.set({
      plan: [{ id: 'p1', title: 'Kraft', category: 'strength', weekday: 1, durationMin: 45, active: true, memberId: 'm-del' }],
      logs: [],
    });
    trainingSettingsStore.set({ showInCalendar: true, pausedMembers: { 'm-del': true } });

    const events = expandTrainingEvents(
      trainingStore.get(),
      { ...defaultTrainingSettings(), showInCalendar: true },
      { start: new Date(2026, 5, 1), end: new Date(2026, 5, 15) },
    );
    expect(events).toHaveLength(2);
    expect(events[0].memberIds).toEqual(['m-del']);

    pruneTrainingMember('m-del');
    expect(trainingStore.get().plan[0].memberId).toBeUndefined();
    expect(trainingSettingsStore.get().pausedMembers?.['m-del']).toBeUndefined();
  });

  it('merges Android Health Connect workouts idempotently with deduplication', () => {
    const payload = {
      workouts: [
        {
          externalId: 'hc-1',
          date: '2026-06-15',
          title: 'Morning Run',
          category: 'cardio' as const,
          durationMin: 35,
          distanceKm: 6.4,
          loggedAt: 100,
        },
        { externalId: 'hc-2', date: '2026-06-16', title: 'Kraft', category: 'strength' as const, durationMin: 50, loggedAt: 200 },
      ],
    };

    const first = mergeHealthConnectData(defaultTrainingState(), payload, 'm1');
    expect(first.workoutsAdded).toBe(2);
    expect(first.next.logs[0]).toMatchObject({ source: 'health_connect', externalId: 'hc-1', memberId: 'm1', distanceKm: 6.4 });

    const second = mergeHealthConnectData(first.next, payload, 'm1');
    expect(second.workoutsAdded).toBe(0);
    expect(second.next.logs).toHaveLength(2);
    expect(second.next).toBe(first.next);
  });

  it('counts an imported workout for the plan and never twice for one ticked off by hand', () => {
    const run: WorkoutPlanItem = { ...buildStarter('run', 'm1'), id: 'run' };
    const workout = {
      externalId: 'hc-1',
      date: '2026-06-15',
      title: 'Morning Run',
      category: 'cardio' as const,
      durationMin: 35,
      distanceKm: 6.4,
    };
    const imported = mergeHealthConnectData({ plan: [run], logs: [] }, { workouts: [workout] }, 'm1');
    expect(imported.next.logs[0]).toMatchObject({ planId: 'run', source: 'health_connect' });

    const byHand: WorkoutLog = {
      id: 'l1',
      date: '2026-06-15',
      planId: 'run',
      title: 'Laufen',
      category: 'cardio',
      durationMin: 30,
      notes: 'Schön war es',
      memberId: 'm1',
      loggedAt: 1,
    };
    const joined = mergeHealthConnectData({ plan: [run], logs: [byHand] }, { workouts: [workout] }, 'm1');
    expect(joined.workoutsAdded).toBe(0);
    expect(joined.next.logs).toEqual([
      expect.objectContaining({ id: 'l1', title: 'Laufen', durationMin: 35, distanceKm: 6.4, externalId: 'hc-1', notes: 'Schön war es' }),
    ]);
    // a second run on the same day is a second workout
    const again = mergeHealthConnectData(joined.next, { workouts: [workout, { ...workout, externalId: 'hc-2', durationMin: 20 }] }, 'm1');
    expect(again.next.logs).toHaveLength(2);
    expect(again.next.logs[1].planId).toBeUndefined();
  });
});
