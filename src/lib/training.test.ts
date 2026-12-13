import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildStarterPlan,
  computeTrainingStats,
  defaultTrainingFeature,
  defaultTrainingSettings,
  defaultTrainingState,
  expandTrainingEvents,
  isBasicTrainingFeature,
  isTrainingFeatureEnabled,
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

describe('training analytics & adherence', () => {
  it('calculates weekly progress, 28-day plan adherence, streak, and 30-day weight delta', () => {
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
    expect(stats.adherencePlanned).toBe(8); // 4 Mondays + 4 Wednesdays in 28d
    expect(stats.adherenceDone).toBe(4);
    expect(stats.adherencePct).toBe(50);
    expect(stats.weekStreak).toBe(2);
    expect(stats.minutes28d).toBe(150);
    expect(stats.latestWeight?.kg).toBe(77.1);
    expect(stats.weightDelta30d).toBe(-1.4);
    expect(stats.latestBodyFat).toEqual({ date: '2026-06-17', pct: 18.4 });
    expect(stats.bodyFatDelta30d).toBe(-1.2);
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
});
