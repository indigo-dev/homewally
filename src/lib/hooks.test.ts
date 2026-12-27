import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSessionState,
  clearSessionTabs,
  createWakeLockCounter,
  readSessionScroll,
  resolveInitialSessionState,
  resolveInitialSessionTab,
  writeSessionScroll,
  writeSessionState,
  writeSessionTab,
} from './hooks';

describe('createWakeLockCounter', () => {
  it('keeps native wake lock enabled until every holder releases it (regression: PhotoFrame unmount)', () => {
    const apply = vi.fn();
    const lock = createWakeLockCounter(apply);

    // App acquires wake lock
    lock.acquire();
    expect(apply).toHaveBeenLastCalledWith(true);
    expect(lock.count()).toBe(1);

    // PhotoFrame mounts and acquires a second wake lock
    lock.acquire();
    expect(lock.count()).toBe(2);
    expect(apply).toHaveBeenCalledTimes(1);

    // PhotoFrame closes: must NOT clear FLAG_KEEP_SCREEN_ON while App still holds it
    lock.release();
    expect(lock.count()).toBe(1);
    expect(apply).toHaveBeenCalledTimes(1);

    // App enters sleep mode and releases its lock: now FLAG_KEEP_SCREEN_ON is cleared
    lock.release();
    expect(lock.count()).toBe(0);
    expect(apply).toHaveBeenLastCalledWith(false);
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it('never drops below zero and syncs accurately when idle', () => {
    const apply = vi.fn();
    const lock = createWakeLockCounter(apply);

    lock.release();
    expect(lock.count()).toBe(0);
    expect(apply).not.toHaveBeenCalled();

    lock.sync();
    expect(apply).toHaveBeenLastCalledWith(false);

    lock.acquire();
    lock.sync();
    expect(apply).toHaveBeenLastCalledWith(true);
  });
});

describe('session tab persistence (useSessionTab helpers)', () => {
  beforeEach(() => clearSessionTabs());

  it('remembers the last selected tab across Wapp switches in the same session', () => {
    expect(resolveInitialSessionTab('meds', 'today', ['today', 'plan', 'stock'])).toBe('today');
    writeSessionTab('meds', 'plan');

    // Switching away to another Wapp and back restores the previously picked tab
    expect(resolveInitialSessionTab('calendar', 'week')).toBe('week');
    writeSessionTab('calendar', 'month');
    expect(resolveInitialSessionTab('meds', 'today', ['today', 'plan', 'stock'])).toBe('plan');
    expect(resolveInitialSessionTab('calendar', 'week')).toBe('month');
  });

  it('honors widget links across a reordered start view and rejects disabled destinations', () => {
    resolveInitialSessionTab('meds', 'today');
    expect(resolveInitialSessionTab('meds', 'plan', ['today', 'plan'], 'today')).toBe('today');
    expect(resolveInitialSessionTab('meds', 'plan', ['today', 'plan'])).toBe('today');
    expect(resolveInitialSessionTab('meds', 'today', ['today'], 'plan')).toBe('today');
  });

  it('falls back to the start view when a previously selected tab is disabled in Settings', () => {
    expect(resolveInitialSessionTab('meds', 'today', ['today', 'plan', 'stock'])).toBe('today');
    writeSessionTab('meds', 'stock');

    expect(resolveInitialSessionTab('meds', 'today', ['today', 'plan'])).toBe('today');
  });

  it('adopts a newly configured start view when feature order changes in Settings', () => {
    expect(resolveInitialSessionTab('waste', 'upcoming')).toBe('upcoming');
    writeSessionTab('waste', 'bins');

    // User drags calendar to first position in Settings
    expect(resolveInitialSessionTab('waste', 'calendar')).toBe('calendar');
  });

  it('resets cleanly when the session ends (clearSessionTabs)', () => {
    resolveInitialSessionTab('pinboard', 'open');
    writeSessionTab('pinboard', 'done');
    expect(resolveInitialSessionTab('pinboard', 'open')).toBe('done');

    clearSessionTabs();
    expect(resolveInitialSessionTab('pinboard', 'open')).toBe('open');
  });
});

describe('session view state & scroll persistence', () => {
  beforeEach(() => clearSessionState());

  it('remembers arbitrary view states across Wapp switches and supports deep-link overrides', () => {
    expect(resolveInitialSessionState<string | null>('cleaning:expanded', null)).toBeNull();
    writeSessionState('cleaning:expanded', 'task-42');
    expect(resolveInitialSessionState<string | null>('cleaning:expanded', null)).toBe('task-42');

    // Deep-link override wins and becomes the new saved state
    expect(resolveInitialSessionState<string | null>('cleaning:expanded', null, 'task-99')).toBe('task-99');
    expect(resolveInitialSessionState<string | null>('cleaning:expanded', null)).toBe('task-99');

    // Lazy initializer runs only when no saved value exists
    const factory = vi.fn(() => 2026);
    expect(resolveInitialSessionState('birthdays:year', factory)).toBe(2026);
    expect(resolveInitialSessionState('birthdays:year', factory)).toBe(2026);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('tracks scroll offsets and clears tabs, states, and scroll offsets together on clearSessionState', () => {
    writeSessionTab('prepping', 'checklist');
    writeSessionState('prepping:activeSlotId', 'chk-water-store');
    writeSessionScroll('prepping:scroll', 320);

    expect(readSessionScroll('prepping:scroll')).toBe(320);
    writeSessionScroll('prepping:scroll', -10);
    expect(readSessionScroll('prepping:scroll')).toBe(0);
    writeSessionScroll('prepping:scroll', 180);

    clearSessionState();
    expect(readSessionScroll('prepping:scroll')).toBe(0);
    expect(resolveInitialSessionTab('prepping', 'dashboard')).toBe('dashboard');
    expect(resolveInitialSessionState<string | null>('prepping:activeSlotId', null)).toBeNull();
  });
});
