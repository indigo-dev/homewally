import { beforeEach, describe, expect, it } from 'vitest';
import {
  analyzeCycle,
  classifyCycleDay,
  cycleSettingsStore,
  cycleStore,
  defaultCycleSettings,
  defaultCycleState,
  expandCycleEvents,
  extractPeriods,
  pruneCycleMember,
  type CycleDayLog,
} from './cycle';

beforeEach(() => {
  cycleStore.set(defaultCycleState());
  cycleSettingsStore.set(defaultCycleSettings());
});

describe('cycle extraction & phase analysis', () => {
  it('groups consecutive bleed days (with <=2d gap) into periods and computes averages', () => {
    const logs: CycleDayLog[] = [
      { date: '2026-05-01', flow: 'medium' },
      { date: '2026-05-02', flow: 'heavy' },
      { date: '2026-05-04', flow: 'light' }, // 2-day gap -> same period (4 days)
      { date: '2026-05-30', flow: 'medium' },
      { date: '2026-05-31', flow: 'medium' },
      { date: '2026-06-01', flow: 'light' }, // 3 days; cycle length = 29 days
    ];
    const periods = extractPeriods(logs);
    expect(periods).toHaveLength(2);
    expect(periods[0]).toEqual({ start: '2026-05-01', end: '2026-05-04', length: 4 });
    expect(periods[1]).toEqual({ start: '2026-05-30', end: '2026-06-01', length: 3 });

    const summary = analyzeCycle(logs, defaultCycleSettings(), new Date(2026, 5, 13)); // Jun 13 = day 15 of 29 -> ovulation
    expect(summary.avgCycleLength).toBe(29);
    expect(summary.avgPeriodLength).toBe(4);
    expect(summary.currentDay).toBe(15);
    expect(summary.phase).toBe('ovulation');
    expect(summary.nextPeriodStart).toBe('2026-06-28');
    expect(summary.daysUntilNextPeriod).toBe(15);
  });

  it('classifies logged period, predicted period, fertile window, and ovulation days', () => {
    const logs: CycleDayLog[] = [
      { date: '2026-06-01', flow: 'medium' },
      { date: '2026-06-02', flow: 'light' },
    ];
    const settings = defaultCycleSettings(); // 28d cycle, 5d period
    const summary = analyzeCycle(logs, settings, new Date(2026, 5, 10));

    expect(classifyCycleDay('2026-06-01', logs, summary, settings)).toBe('loggedPeriod');
    expect(classifyCycleDay('2026-06-14', logs, summary, settings)).toBe('ovulation');
    expect(classifyCycleDay('2026-06-12', logs, summary, settings)).toBe('fertile');
    expect(classifyCycleDay('2026-06-29', logs, summary, settings)).toBe('predictedPeriod');
  });
});

describe('cycle calendar opt-in & privacy', () => {
  it('emits nothing by default and respects discreetMode when enabled', () => {
    const state = { logs: [{ date: '2026-06-01', flow: 'medium' as const, memberId: 'm1' }] };
    const range = { start: new Date(2026, 5, 25), end: new Date(2026, 6, 5) };

    expect(expandCycleEvents(state, defaultCycleSettings(), range, new Date(2026, 5, 10))).toHaveLength(0);

    const discreetEvents = expandCycleEvents(
      state,
      { ...defaultCycleSettings(), showInCalendar: true, discreetMode: true },
      range,
      new Date(2026, 5, 10),
    );
    expect(discreetEvents).toHaveLength(1);
    expect(discreetEvents[0].memberIds).toEqual(['m1']);
    expect(discreetEvents[0].title).not.toMatch(/period|periode/i);
  });

  it('prunes logs of deleted family members', () => {
    cycleStore.set({
      logs: [
        { date: '2026-06-01', flow: 'medium', memberId: 'm-del' },
        { date: '2026-06-01', flow: 'light' },
      ],
    });
    pruneCycleMember('m-del');
    expect(cycleStore.get().logs).toHaveLength(1);
    expect(cycleStore.get().logs[0].memberId).toBeUndefined();
  });
});
