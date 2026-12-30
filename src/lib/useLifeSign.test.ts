import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIFE_QUIET_MS, LIFE_SHOW_MS, startLifeSigns } from './useLifeSign';

describe('life signs', () => {
  let target: EventTarget;
  let blocked: boolean;
  const show = vi.fn();
  const hide = vi.fn();
  const start = () => startLifeSigns({ show, hide, blocked: () => blocked, random: () => 0, target });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    target = new EventTarget();
    blocked = false;
  });
  afterEach(() => vi.useRealTimers());

  it('appears after a quiet while, stays under three seconds and pauses at least a minute', () => {
    const stop = start();
    vi.advanceTimersByTime(LIFE_QUIET_MS - 1);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(LIFE_SHOW_MS).toBeLessThanOrEqual(3000);
    vi.advanceTimersByTime(LIFE_SHOW_MS);
    expect(hide).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(59_999);
    expect(show).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenCalledTimes(2);
    stop();
  });

  it('waits again after every interaction and ends a visible sign at once', () => {
    const stop = start();
    vi.advanceTimersByTime(15_000);
    target.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(LIFE_QUIET_MS - 1);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenCalledTimes(1);
    target.dispatchEvent(new Event('keydown'));
    expect(hide).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(59_000);
    expect(show).toHaveBeenCalledTimes(1);
    stop();
  });

  it('never appears while it would disturb, and stops completely', () => {
    blocked = true;
    const stop = start();
    vi.advanceTimersByTime(10 * 60_000);
    expect(show).not.toHaveBeenCalled();
    blocked = false;
    vi.advanceTimersByTime(LIFE_QUIET_MS);
    expect(show).toHaveBeenCalledTimes(1);
    stop();
    expect(hide).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10 * 60_000);
    expect(show).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
