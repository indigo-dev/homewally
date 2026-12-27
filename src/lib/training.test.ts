import { beforeEach, describe, expect, it } from 'vitest';
import { getCalendarProviders } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import {
  buildStarterPlan,
  computeTrainingStats,
  defaultTrainingFeature,
  defaultTrainingSettings,
  defaultTrainingState,
  expandTrainingEvents,
  isBasicTrainingFeature,
  isTrainingFeatureEnabled,
  mergeHealthConnectData,
  participantTraining,
  trainingFocus,
  trainingRollingDays,
  pruneTrainingMember,
  sanitizeTrainingSettings,
  trainingSettingsStore,
  trainingStore,
  visibleTrainingFeatures,
  type TrainingState,
} from './training';

beforeEach(() => {
  trainingStore.set(defaultTrainingState());
  trainingSettingsStore.set(defaultTrainingSettings());
});

describe('training analytics', () => {
  it('calculates weekly progress, active days, streak, and 30-day weight delta', () => {
    // Wed 2026-06-17 (getDay() === 3)
    const today = new Date(2026, 5, 17);
    const state: TrainingState = {
      plan: [
        { id: 'p-mon', title: 'Kraft A', category: 'strength', weekday: 1, durationMin: 45, active: true },
        { id: 'p-wed', title: 'Lauf', category: 'cardio', weekday: 3, durationMin: 30, active: true },
      ],
      logs: [
        { id: 'l1', date: '2026-06-15', planId: 'p-mon', title: 'Kraft A', category: 'strength', durationMin: 45, loggedAt: 1 },
        { id: 'l2', date: '2026-06-17', planId: 'p-wed', title: 'Lauf', category: 'cardio', durationMin: 30, loggedAt: 2 },
        { id: 'l3', date: '2026-06-08', planId: 'p-mon', title: 'Kraft A', category: 'strength', durationMin: 45, loggedAt: 3 },
        { id: 'l4', date: '2026-06-10', planId: 'p-wed', title: 'Lauf', category: 'cardio', durationMin: 30, loggedAt: 4 },
      ],
      weights: [
        { date: '2026-05-25', kg: 78.5, bodyFatPct: 19.6 },
        { date: '2026-06-17', kg: 77.1, bodyFatPct: 18.4 },
      ],
    };

    const stats = computeTrainingStats(state, today);
    expect(stats.weekPlanned).toBe(2);
    expect(stats.weekDone).toBe(2);
    expect(stats.weekMinutes).toBe(75);
    expect(stats.weekPlannedMinutes).toBe(75);
    expect(stats.activeDays).toBe(2);
    expect(stats.weekStreak).toBe(2);
    expect(stats.weekByCategory).toEqual([
      { category: 'strength', doneMinutes: 45, totalMinutes: 45, doneCount: 1, totalCount: 1 },
      { category: 'cardio', doneMinutes: 30, totalMinutes: 30, doneCount: 1, totalCount: 1 },
    ]);
    expect(stats.consistency12w).toEqual({
      sessions: 4,
      minutes: 150,
      activeDays: 4,
      avgDaysPerWeek: 0.3,
    });
    expect(stats.minutes28d).toBe(150);
    expect(stats.latestWeight?.kg).toBe(77.1);
    expect(stats.weightDelta30d).toBe(-1.4);
    expect(stats.latestBodyFat).toEqual({ date: '2026-06-17', pct: 18.4 });
    expect(stats.bodyFatDelta30d).toBe(-1.2);
  });

  it('builds a centered rolling day window and aggregates open + done + ad-hoc weekly categories', () => {
    // Sun 2026-06-21
    const today = new Date(2026, 5, 21);
    const state: TrainingState = {
      plan: [
        { id: 'p-mon', title: 'Kraft A', category: 'strength', weekday: 1, durationMin: 45, active: true },
        { id: 'p-sun', title: 'Kraft B', category: 'strength', weekday: 0, durationMin: 40, active: true },
      ],
      logs: [
        { id: 'l1', date: '2026-06-15', planId: 'p-mon', title: 'Kraft A', category: 'strength', durationMin: 45, loggedAt: 1 },
        { id: 'l2', date: '2026-06-19', title: 'Spontan Yoga', category: 'mobility', durationMin: 20, loggedAt: 2 },
      ],
      weights: [],
    };
    const rolling = trainingRollingDays(state, today, 5, 5);
    expect(rolling).toHaveLength(11);
    expect(rolling[5].isToday).toBe(true);
    expect(rolling[5].planned).toHaveLength(1);
    expect(rolling[6].isFuture).toBe(true);
    expect(rolling[6].planned).toHaveLength(1); // Next Monday already visible on the right!

    const stats = computeTrainingStats(state, today);
    expect(stats.weekPlannedMinutes).toBe(105);
    expect(stats.weekByCategory).toEqual([
      { category: 'strength', doneMinutes: 45, totalMinutes: 85, doneCount: 1, totalCount: 2 },
      { category: 'mobility', doneMinutes: 20, totalMinutes: 20, doneCount: 1, totalCount: 1 },
    ]);
  });

  it('matches a completion only by person, plan and day, never by imported title or future date', () => {
    const today = new Date(2026, 5, 17);
    const [a] = buildStarterPlan('fullbody', 'a');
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
      weights: [
        { kg: 71, date: '2026-06-16', memberId: 'a' },
        { kg: 82, date: '2026-06-17', memberId: 'b' },
      ],
    };
    expect(computeTrainingStats(state, today)).toMatchObject({
      weekDone: 1,
      weekTotalLogged: 3,
      activeDays: 1,
      latestWeight: null,
      weightDelta30d: null,
    });
    expect(trainingFocus(state, today).open).toEqual([second]);
    expect(trainingFocus(state, today).next?.item).toBe(later);
    expect(participantTraining(state, ['a'], 'b')).toEqual(defaultTrainingState());
  });

  it('defaults weight & body fat off and enforces basic plan feature', () => {
    const def = defaultTrainingSettings();
    expect(isBasicTrainingFeature('plan')).toBe(true);
    expect(isBasicTrainingFeature('weight')).toBe(false);
    expect(isTrainingFeatureEnabled(def, 'plan')).toBe(true);
    expect(isTrainingFeatureEnabled(def, 'weight')).toBe(false);
    expect(def.trackBodyFat).toBe(false);
    expect(visibleTrainingFeatures(def)).toEqual(['plan']);
    expect(defaultTrainingFeature(def)).toBe('plan');

    // Plan cannot be turned off, weight can be enabled and moved first
    const custom = sanitizeTrainingSettings({
      enabledFeatures: { plan: false, weight: true },
      featureOrder: ['weight', 'plan'],
      trackBodyFat: true,
      goalBodyFatPct: 16.5,
    });
    expect(isTrainingFeatureEnabled(custom, 'plan')).toBe(true);
    expect(isTrainingFeatureEnabled(custom, 'weight')).toBe(true);
    expect(visibleTrainingFeatures(custom)).toEqual(['weight', 'plan']);
    expect(defaultTrainingFeature(custom)).toBe('weight');
    expect(custom.trackBodyFat).toBe(true);
    expect(custom.goalBodyFatPct).toBe(16.5);
  });

  it('builds starter templates cleanly', () => {
    const plan = buildStarterPlan('fullbody', 'm1');
    expect(plan).toHaveLength(3);
    expect(plan.every((p) => p.memberId === 'm1')).toBe(true);
  });
});

describe('training calendar expansion & member pruning', () => {
  it('refreshes calendar entries on participant and title changes without deleting plans', () => {
    const provider = getCalendarProviders().find((p) => p.moduleId === 'training')!;
    const saved = miniAppsStore.get();
    const range = { start: new Date(2026, 5, 15), end: new Date(2026, 5, 22) };
    const plan = [...buildStarterPlan('fullbody', 'a'), ...buildStarterPlan('fullbody', 'b')];
    trainingStore.set({ ...defaultTrainingState(), plan });
    try {
      const all = provider.getSnapshot();
      miniAppsStore.set({ ...saved, builtInMembers: { training: ['a'] } });
      const scoped = provider.getSnapshot();
      expect(scoped).not.toBe(all);
      expect(provider.expand(range).map((e) => e.memberIds)).toEqual([['a'], ['a'], ['a']]);
      trainingStore.set((cur) => ({ ...cur, plan: cur.plan.map((p) => ({ ...p, title: 'Yoga' })) }));
      expect(provider.getSnapshot()).not.toBe(scoped);
      expect(trainingStore.get().plan).toHaveLength(6);
    } finally {
      miniAppsStore.set(saved);
    }
  });
  it('emits planned sessions in calendar and prunes deleted members', () => {
    trainingStore.set({
      plan: [{ id: 'p1', title: 'Kraft', category: 'strength', weekday: 1, durationMin: 45, active: true, memberId: 'm-del' }],
      logs: [],
      weights: [{ date: '2026-06-01', kg: 75, memberId: 'm-del' }],
    });

    const events = expandTrainingEvents(
      trainingStore.get(),
      { ...defaultTrainingSettings(), showInCalendar: true },
      { start: new Date(2026, 5, 1), end: new Date(2026, 5, 15) }, // 2 Mondays: Jun 1, Jun 8
    );
    expect(events).toHaveLength(2);
    expect(events[0].memberIds).toEqual(['m-del']);

    pruneTrainingMember('m-del');
    expect(trainingStore.get().plan[0].memberId).toBeUndefined();
    expect(trainingStore.get().weights).toHaveLength(0);
  });

  it('merges Android Health Connect workouts and weights idempotently with deduplication', () => {
    const payload = {
      workouts: [
        { externalId: 'hc-1', date: '2026-06-15', title: 'Morning Run', category: 'cardio' as const, durationMin: 35, loggedAt: 100 },
        { externalId: 'hc-2', date: '2026-06-16', title: 'Kraft', category: 'strength' as const, durationMin: 50, loggedAt: 200 },
      ],
      weights: [{ date: '2026-06-15', kg: 76.4, bodyFatPct: 18.2 }],
    };

    const first = mergeHealthConnectData(defaultTrainingState(), payload, 'm1');
    expect(first.workoutsAdded).toBe(2);
    expect(first.weightsUpdated).toBe(1);
    expect(first.next.logs[0]).toMatchObject({ source: 'health_connect', externalId: 'hc-1', memberId: 'm1' });
    expect(first.next.weights[0]).toEqual({ date: '2026-06-15', kg: 76.4, bodyFatPct: 18.2, memberId: 'm1' });

    const second = mergeHealthConnectData(first.next, payload, 'm1');
    expect(second.workoutsAdded).toBe(0);
    expect(second.weightsUpdated).toBe(0);
    expect(second.next.logs).toHaveLength(2);
  });
});
