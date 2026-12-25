import { beforeEach, describe, expect, it } from 'vitest';
import {
  addTimer,
  adjustActiveTimer,
  cancelTimer,
  checkTimerCompletions,
  clearTimerSessions,
  deleteTimerSession,
  dismissTimer,
  extendTimer,
  finishTimer,
  fmtTimerClock,
  migrateLegacyStudyTimer,
  orderedTimers,
  parseTimerSettings,
  parseTimerState,
  pruneTimerMember,
  remainingSecondsOf,
  setActiveTimerDuration,
  setSingleTimer,
  timerSettingsStore,
  timerStore,
  toggleTimer,
} from './store';

describe('timer store & helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    timerStore.restore(undefined);
    timerSettingsStore.restore(undefined);
  });

  it('adds, starts, pauses, extends and completes a timer', () => {
    const t0 = 1_700_000_000_000;
    const item = addTimer({ label: 'Nudeln', icon: '🍝', category: 'kitchen', memberId: 'm1', minutes: 10 }, t0);
    if (!item) throw Error('Expected a timer');
    expect(item.paused).toBe(true);
    expect(item.started).toBe(false);
    expect(remainingSecondsOf(item, t0)).toBe(600);
    expect(fmtTimerClock(600)).toBe('10:00');
    expect(fmtTimerClock(3661)).toBe('1:01:01');

    // Start running
    toggleTimer(item.id, t0);
    const running = timerStore.get().activeTimers[0];
    expect(running.paused).toBe(false);
    expect(running.started).toBe(true);
    expect(remainingSecondsOf(running, t0 + 120_000)).toBe(480);

    // Extend by +5m
    extendTimer(item.id, 300);
    expect(remainingSecondsOf(timerStore.get().activeTimers[0], t0 + 120_000)).toBe(780);

    // Pause
    toggleTimer(item.id, t0 + 120_000);
    const paused = timerStore.get().activeTimers[0];
    expect(paused.paused).toBe(true);
    expect(paused.remainingSec).toBe(780);

    // Resume and let it elapse
    toggleTimer(item.id, t0 + 200_000);
    const finished = checkTimerCompletions(t0 + 200_000 + 780_000 + 1000, (id) => (id === 'm1' ? 'Anna' : undefined));
    expect(finished).toHaveLength(1);
    expect(timerStore.get().activeTimers[0].done).toBe(true);
    expect(timerStore.get().sessions).toHaveLength(1);
    expect(timerStore.get().sessions[0]).toMatchObject({ subject: 'Nudeln', memberId: 'm1', who: 'Anna', minutes: 15 });

    // Dismiss finished timer
    dismissTimer(item.id);
    expect(timerStore.get().activeTimers).toHaveLength(0);
  });

  it('finishes early, cancels timers, deletes sessions and prunes deleted members', () => {
    const t0 = 1_700_000_000_000;
    const a = addTimer({ label: 'Mathe', icon: '📐', category: 'focus', memberId: 'kid1', minutes: 25, autoStart: true }, t0);
    const b = addTimer({ label: 'Tee', icon: '🫖', category: 'kitchen', memberId: 'kid1', minutes: 3, autoStart: false }, t0);
    if (!a || !b) throw Error('Expected both timers');

    finishTimer(a.id, 'Max', t0 + 10 * 60_000);
    expect(timerStore.get().activeTimers).toHaveLength(1);
    expect(timerStore.get().sessions[0]).toMatchObject({ subject: 'Mathe', memberId: 'kid1', minutes: 10 });

    pruneTimerMember('kid1');
    expect(timerStore.get().activeTimers[0].memberId).toBe('');
    expect(timerStore.get().sessions[0].memberId).toBe('');

    cancelTimer(b.id);
    expect(timerStore.get().activeTimers).toHaveLength(0);

    deleteTimerSession(timerStore.get().sessions[0].id);
    expect(timerStore.get().sessions).toHaveLength(0);
  });

  it('clears all timer history sessions while preserving active timers', () => {
    const t0 = 1_700_000_000_000;
    const active = addTimer({ label: 'Pizza', icon: '🍕', category: 'kitchen', minutes: 12, autoStart: true }, t0);
    const done1 = addTimer({ label: 'Tee', icon: '🫖', category: 'kitchen', minutes: 3, autoStart: true }, t0);
    const done2 = addTimer({ label: 'Fokus', icon: '🍅', category: 'focus', minutes: 25, autoStart: true }, t0);
    if (!active || !done1 || !done2) throw Error('Expected three timers');

    finishTimer(done1.id, undefined, t0 + 3 * 60_000);
    finishTimer(done2.id, undefined, t0 + 25 * 60_000);
    expect(timerStore.get().sessions).toHaveLength(2);
    expect(timerStore.get().activeTimers).toHaveLength(1);

    clearTimerSessions();
    expect(timerStore.get().sessions).toHaveLength(0);
    expect(timerStore.get().activeTimers).toHaveLength(1);
    expect(timerStore.get().activeTimers[0].id).toBe(active.id);
  });

  it('shows the alert and next running countdown even with multiple alerts and a shorter pause', () => {
    const { activeTimers } = parseTimerState({
      activeTimers: [
        { id: 'paused', paused: true, remainingSec: 12 },
        { id: 'later', endsAt: 9000 },
        { id: 'done', done: true, endsAt: 1000 },
        { id: 'alsoDone', done: true, endsAt: 2000 },
        { id: 'next', endsAt: 5000 },
      ],
    });
    expect(orderedTimers(activeTimers).map((t) => t.id)).toEqual(['done', 'next', 'alsoDone', 'later', 'paused']);
  });

  it('rejects a ninth timer without evicting a running timer', () => {
    for (let i = 0; i < 8; i++) addTimer({ label: String(i), minutes: 10, autoStart: true });
    const before = timerStore.get();
    expect(addTimer({ label: 'extra', minutes: 5 })).toBeNull();
    expect(timerStore.get()).toEqual(before);
  });

  it.each([true, false])('caps actual remaining time at three hours (autoStart %s)', (autoStart) => {
    const now = Date.now();
    const item = addTimer({ minutes: 179, label: 'Long', autoStart }, now);
    if (!item) throw Error('Expected a timer');
    extendTimer(item.id);
    extendTimer(item.id);
    expect(remainingSecondsOf(timerStore.get().activeTimers[0], now)).toBe(10800);
  });

  it('parses invalid/legacy input safely and migrates fc.miniapp.study-timer', () => {
    expect(parseTimerState(null)).toEqual({ activeTimers: [], sessions: [] });
    expect(parseTimerSettings({ defaultCategory: 'invalid', autoStart: true })).toEqual({
      defaultCategory: 'kitchen',
      autoStart: true,
      announceOnFinish: true,
    });

    localStorage.clear();
    localStorage.setItem(
      'fc.miniapp.study-timer',
      JSON.stringify({
        activeTimers: [{ id: 'old-1', label: 'Pizza', icon: '🍕', category: 'kitchen', totalSec: 900, remainingSec: 900, paused: true }],
        sessions: [{ id: 'old-s1', subject: 'Pomodoro', icon: '🍅', category: 'focus', minutes: 25, at: 1_700_000_000_000 }],
      }),
    );
    expect(migrateLegacyStudyTimer()).toBe(true);
    const migrated = parseTimerState(JSON.parse(localStorage.getItem('fc.timer')!));
    expect(migrated.activeTimers).toHaveLength(1);
    expect(migrated.activeTimers[0].label).toBe('Pizza');
    expect(migrated.sessions).toHaveLength(1);
    // Second run is a no-op since fc.timer already exists
    expect(migrateLegacyStudyTimer()).toBe(false);
  });

  it('replaces the single active timer cleanly and adjusts duration on the dial', () => {
    const t0 = 1_700_000_000_000;
    const first = setSingleTimer({ label: 'Tee', minutes: 4, autoStart: false }, t0);
    expect(timerStore.get().activeTimers).toHaveLength(1);
    expect(first.started).toBe(false);

    // Turning dial on ready timer sets exact total & remaining duration
    setActiveTimerDuration(first.id, 12, t0);
    expect(timerStore.get().activeTimers[0].totalSec).toBe(720);
    expect(remainingSecondsOf(timerStore.get().activeTimers[0], t0)).toBe(720);

    // Start running and adjust by +5m / -1m
    toggleTimer(first.id, t0);
    adjustActiveTimer(first.id, 300, t0 + 30_000);
    expect(Math.round(remainingSecondsOf(timerStore.get().activeTimers[0], t0 + 30_000))).toBe(990);
    adjustActiveTimer(first.id, -60, t0 + 30_000);
    expect(Math.round(remainingSecondsOf(timerStore.get().activeTimers[0], t0 + 30_000))).toBe(930);

    // Loading a new preset replaces the active timer so only one runs
    const second = setSingleTimer({ label: 'Pizza', minutes: 15, autoStart: true }, t0 + 60_000);
    expect(timerStore.get().activeTimers).toHaveLength(1);
    expect(second.category).toBeUndefined();
    expect(second.started).toBe(true);
    finishTimer(second.id, undefined, t0 + 120_000);
    expect(timerStore.get().sessions[0].category).toBeUndefined();
  });
});
