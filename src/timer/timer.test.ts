import { beforeEach, describe, expect, it } from 'vitest';
import { beginPull, discArea, extraHours, minuteAt, turnBy } from './disc';
import {
  adjustActiveTimer,
  busyTimer,
  checkTimerCompletions,
  clearTimer,
  clearTimerSessions,
  deleteTimerFavorite,
  fmtTimerClock,
  migrateLegacyStudyTimer,
  parseTimerSettings,
  parseTimerState,
  pruneTimerMember,
  recentTimers,
  remainingSecondsOf,
  renameTimer,
  restoreActiveTimer,
  restoreTimerSessions,
  saveTimerFavorite,
  setActiveTimerDuration,
  startTimer,
  startTimerIfFree,
  timerSettingsStore,
  timerStore,
  toggleTimer,
} from './store';

const t0 = Date.now();
const current = () => timerStore.get().activeTimers[0];

describe('timer store', () => {
  beforeEach(() => {
    localStorage.clear();
    timerStore.restore(undefined);
    timerSettingsStore.restore(undefined);
  });

  it('starts at once, pauses, continues and finishes', () => {
    const item = startTimer({ label: 'Nudeln', icon: '🍝', category: 'kitchen', memberId: 'm1', minutes: 10 }, t0);
    expect(remainingSecondsOf(item, t0 + 120_000)).toBe(480);
    adjustActiveTimer(item.id, 300, t0 + 120_000);
    expect(remainingSecondsOf(current(), t0 + 120_000)).toBe(780);
    toggleTimer(item.id, t0 + 120_000);
    expect(current()).toMatchObject({ paused: true, remainingSec: 780, endsAt: null });
    toggleTimer(item.id, t0 + 200_000);

    const end = t0 + 200_000 + 780_000;
    expect(checkTimerCompletions(end - 1)).toHaveLength(0);
    expect(checkTimerCompletions(end + 1000, (id) => (id === 'm1' ? 'Anna' : undefined))).toHaveLength(1);
    // the end stays known, so that the page can show how long ago it was
    expect(current()).toMatchObject({ done: true, endsAt: end });
    expect(timerStore.get().sessions[0]).toMatchObject({ subject: 'Nudeln', who: 'Anna' });
    clearTimer(item.id);
    expect(current()).toBeUndefined();
  });

  it('keeps a single timer and never replaces one that counts without asking', () => {
    const oven = startTimer({ label: 'Ofen', minutes: 28 }, t0);
    expect(busyTimer()?.id).toBe(oven.id);
    expect(startTimerIfFree({ label: 'Tee', minutes: 3 })).toBeNull();
    toggleTimer(oven.id, t0);
    expect(startTimerIfFree({ label: 'Tee', minutes: 3 })).toBeNull();
    expect(current().label).toBe('Ofen');

    startTimer({ label: 'Tee', minutes: 3 }, t0);
    expect(timerStore.get().activeTimers.map((x) => x.label)).toEqual(['Tee']);
    checkTimerCompletions(t0 + 181_000);
    expect(busyTimer()).toBeNull();
    expect(startTimerIfFree({ label: 'Ei', minutes: 6 })?.label).toBe('Ei');
  });

  it('brings a cancelled timer back with the time it had left', () => {
    const item = startTimer({ label: 'Pizza', minutes: 15 }, t0);
    clearTimer(item.id);
    restoreActiveTimer({ ...item, remainingSec: 300 }, t0 + 60_000);
    expect(remainingSecondsOf(current(), t0 + 60_000)).toBe(300);
  });

  it('turns and renames the running timer within one minute and three hours', () => {
    const item = startTimer({ label: '', minutes: 500 }, t0);
    expect(item.totalSec).toBe(10_800);
    expect(item.label).not.toBe('');
    adjustActiveTimer(item.id, 300, t0);
    expect(remainingSecondsOf(current(), t0)).toBe(10_800);
    setActiveTimerDuration(item.id, 0, t0);
    expect(remainingSecondsOf(current(), t0)).toBe(60);
    renameTimer(item.id, ' Reis ');
    expect(current().label).toBe('Reis');
  });

  it('lists the last times without repetitions and can undo emptying them', () => {
    const at = (id: string, subject: string, minutes: number, time: number) => ({
      id,
      subject,
      icon: '🍝',
      memberId: 'kid',
      minutes,
      at: time,
    });
    timerStore.set((cur) => ({
      ...cur,
      sessions: [at('a', 'Tee', 3, 5), at('b', 'tee', 3, 9), at('c', 'Tee', 4, 7), at('d', 'Ei', 6, 1)],
    }));
    expect(recentTimers(timerStore.get().sessions, 5).map((s) => s.id)).toEqual(['b', 'c', 'd']);
    expect(recentTimers(timerStore.get().sessions, 2)).toHaveLength(2);
    pruneTimerMember('kid');
    expect(timerStore.get().sessions.every((s) => s.memberId === '')).toBe(true);
    const removed = clearTimerSessions();
    expect(timerStore.get().sessions).toHaveLength(0);
    restoreTimerSessions(removed);
    expect(timerStore.get().sessions).toHaveLength(4);
  });

  it('keeps own times', () => {
    expect(saveTimerFavorite({ label: ' ', icon: '🪟', minutes: 8 })).toBe(false);
    expect(saveTimerFavorite({ label: 'Stoßlüften', icon: '🪟', minutes: 8 })).toBe(true);
    const [fav] = timerStore.get().favorites;
    saveTimerFavorite({ ...fav, minutes: 5 });
    expect(timerStore.get().favorites).toEqual([{ ...fav, minutes: 5 }]);
    startTimer({ label: 'Tee', minutes: 3 });
    pruneTimerMember('x');
    expect(timerStore.get().favorites).toHaveLength(1);
    deleteTimerFavorite(fav.id);
    for (let i = 0; i < 24; i++) saveTimerFavorite({ label: `F${i}`, icon: '', minutes: 1 });
    expect(saveTimerFavorite({ label: 'zu viel', icon: '', minutes: 1 })).toBe(false);
  });

  it('reads older data: several timers, loaded but unstarted ones, former settings', () => {
    expect(parseTimerState(null)).toEqual({ activeTimers: [], sessions: [], favorites: [] });
    const read = (activeTimers: unknown[]) => parseTimerState({ activeTimers }).activeTimers.map((x) => x.id);
    expect(
      read([
        { id: 'done', done: true, endsAt: 1000 },
        { id: 'paused', paused: true, remainingSec: 12 },
        { id: 'later', endsAt: 9000 },
        { id: 'next', endsAt: 5000 },
      ]),
    ).toEqual(['next']);
    expect(read([{ id: 'loaded', paused: true, started: false }])).toEqual([]);
    expect(parseTimerSettings({ defaultCategory: 'nope', autoStart: true })).toEqual({
      defaultCategory: 'kitchen',
      announceOnFinish: true,
    });

    localStorage.clear();
    localStorage.setItem(
      'fc.miniapp.study-timer',
      JSON.stringify({ sessions: [{ id: 's', subject: 'Pomodoro', icon: '🍅', category: 'focus', minutes: 25, at: 1 }] }),
    );
    expect(migrateLegacyStudyTimer()).toBe(true);
    expect(parseTimerState(JSON.parse(localStorage.getItem('fc.timer')!)).sessions).toHaveLength(1);
    expect(migrateLegacyStudyTimer()).toBe(false);
  });

  it('writes the time', () => {
    expect(fmtTimerClock(600)).toBe('10:00');
    expect(fmtTimerClock(3661)).toBe('1:01:01');
  });
});

describe('time disc', () => {
  it('reads minutes clockwise from noon', () => {
    expect(minuteAt(0, -10)).toBe(0);
    expect(minuteAt(10, 0)).toBe(15);
    expect(minuteAt(0, 10)).toBe(30);
    expect(minuteAt(-10, 0)).toBe(45);
  });

  it('keeps counting past noon', () => {
    expect(turnBy(58, 2)).toBe(4);
    expect(turnBy(2, 58)).toBe(-4);
  });

  it('jumps anywhere while idle but needs the handle while a timer counts', () => {
    expect(beginPull(40, 15, true)).toBe(40);
    expect(beginPull(40, 15, false)).toBeNull();
    expect(beginPull(17, 15, false)).toBe(15);
    expect(beginPull(58, 61, false)).toBe(61);
  });

  it('fills the disc for an hour and counts further hours on the ring', () => {
    expect(discArea(0, 160)).toBeNull();
    expect(discArea(15, 160)).toBe('M200 200V40A160 160 0 0 1 360.00 200.00Z');
    expect(discArea(75, 160)).toBe('full');
    expect(extraHours(45)).toEqual([0, 0]);
    expect(extraHours(150)).toEqual([1, 0.5]);
  });
});
