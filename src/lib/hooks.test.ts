import { describe, expect, it, vi } from 'vitest';
import { createWakeLockCounter } from './hooks';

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
