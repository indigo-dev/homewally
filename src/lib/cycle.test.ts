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

    const summary = analyzeCycle(logs, { ...defaultCycleSettings(), showFertileWindow: true }, new Date(2026, 5, 13)); // Jun 13 = day 15 of 29 -> ovulation
    expect(summary.avgCycleLength).toBe(29);
    expect(summary.avgPeriodLength).toBe(4);
    expect(summary.currentDay).toBe(15);
    expect(summary.phase).toBe('ovulation');
    expect(summary.nextPeriodStart).toBe('2026-06-28');
    expect(summary.daysUntilNextPeriod).toBe(15);
    expect(analyzeCycle(logs, defaultCycleSettings(), new Date(2026, 5, 13)).phase).toBeNull();
  });

  it('classifies logged period, predicted period, fertile window, and ovulation days', () => {
    const logs: CycleDayLog[] = [
      { date: '2026-06-01', flow: 'medium' },
      { date: '2026-06-02', flow: 'light' },
    ];
    const settings = defaultCycleSettings(); // 28d cycle, 5d period, fertile window opt-in (false by default)
    const summary = analyzeCycle(logs, settings, new Date(2026, 5, 10));

    expect(settings.showFertileWindow).toBe(false);
    expect(classifyCycleDay('2026-06-01', logs, summary, settings)).toBe('loggedPeriod');
    expect(classifyCycleDay('2026-06-14', logs, summary, settings)).toBeNull();
    expect(classifyCycleDay('2026-06-12', logs, summary, settings)).toBeNull();
    expect(classifyCycleDay('2026-06-29', logs, summary, settings)).toBe('predictedPeriod');

    const withFertile = { ...settings, showFertileWindow: true };
    expect(classifyCycleDay('2026-06-14', logs, summary, withFertile)).toBe('ovulation');
    expect(classifyCycleDay('2026-06-12', logs, summary, withFertile)).toBe('fertile');
  });
});

describe('cycle calendar opt-in & privacy', () => {
  it('excludes future observations and stops projecting after an unconfirmed start', () => {
    const settings = defaultCycleSettings();
    const today = new Date(2026, 11, 22);
    const future: CycleDayLog = { date: '2026-12-23', flow: 'medium' };
    expect(analyzeCycle([future], settings, today).nextPeriodStart).toBeNull();
    const logs: CycleDayLog[] = [{ date: '2026-11-20', flow: 'heavy' }, future];
    const summary = analyzeCycle(logs, settings, today);
    expect(summary.daysUntilNextPeriod).toBe(-4);
    expect(summary.phase).toBeNull();
    expect(summary.ovulationDate).toBeNull();
    expect(classifyCycleDay('2027-01-15', logs, summary, settings)).toBeNull();
  });

  it('only shares neutral dates for opted-in participants outside discreet mode', () => {
    const state = { logs: [{ date: '2026-06-01', flow: 'medium' as const, memberId: 'm1' }] };
    const range = { start: new Date(2026, 5, 25), end: new Date(2026, 6, 5) };

    const participants = new Set(['m1']);
    const today = new Date(2026, 5, 10);
    expect(expandCycleEvents(state, defaultCycleSettings(), range, today, participants)).toHaveLength(0);

    const discreetEvents = expandCycleEvents(
      state,
      { ...defaultCycleSettings(), showInCalendar: true, discreetMode: true },
      range,
      today,
      participants,
    );
    expect(discreetEvents).toEqual([]);
    const settings = { ...defaultCycleSettings(), showInCalendar: true };
    expect(expandCycleEvents(state, settings, range, today, new Set(['m2']))).toEqual([]);
    const events = expandCycleEvents(state, settings, range, today, participants);
    expect(events).toHaveLength(1);
    expect(events[0].memberIds).toEqual([]);
    expect(events[0].calendarName).toBeUndefined();
    expect(events[0].title).not.toMatch(/period|cycle|zyklus/i);
    expect(events[0].key).not.toContain('m1');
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
