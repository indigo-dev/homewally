import { describe, expect, it, vi } from 'vitest';
import { BOOT_COMPLETE_MS, BOOT_FADE_MS, BOOT_MIN_MS, computeBootDelayMs, startBootDismiss, type BootElement } from './boot';

function fakeBootElement(): {
  el: BootElement;
  classes: Set<string>;
  removed: boolean;
  trigger: (type: string) => void;
} {
  const classes = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  let removed = false;
  const el: BootElement = {
    classList: {
      add: (...tokens) => {
        for (const t of tokens) classes.add(t);
      },
      contains: (token) => classes.has(token),
    },
    addEventListener: (type, fn) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    remove: () => {
      removed = true;
    },
  };
  return {
    el,
    classes,
    get removed() {
      return removed;
    },
    trigger: (type: string) => {
      for (const fn of [...(listeners.get(type) ?? [])]) fn();
    },
  };
}

describe('boot screen lifecycle', () => {
  it('computes remaining Smart Boot wait time clamped at 0', () => {
    expect(computeBootDelayMs(0)).toBe(BOOT_MIN_MS);
    expect(computeBootDelayMs(320)).toBe(BOOT_MIN_MS - 320);
    expect(computeBootDelayMs(BOOT_MIN_MS + 150)).toBe(0);
    expect(computeBootDelayMs(-20)).toBe(BOOT_MIN_MS);
    expect(computeBootDelayMs(Number.NaN)).toBe(BOOT_MIN_MS);
  });

  it('fills progress bar, fades out softly, and removes boot DOM after Smart Boot delay', async () => {
    vi.useFakeTimers();
    const fake = fakeBootElement();
    const stop = startBootDismiss({
      el: fake.el,
      elapsedMs: 200,
      fontsReady: Promise.resolve(),
      reducedMotion: false,
    });

    await Promise.resolve();
    expect(fake.classes.has('hw-boot-done')).toBe(false);

    vi.advanceTimersByTime(BOOT_MIN_MS - 200);
    expect(fake.classes.has('hw-boot-ready')).toBe(true);
    expect(fake.classes.has('hw-boot-done')).toBe(false);

    vi.advanceTimersByTime(BOOT_COMPLETE_MS);
    expect(fake.classes.has('hw-boot-done')).toBe(true);
    expect(fake.removed).toBe(false);

    vi.advanceTimersByTime(BOOT_FADE_MS);
    expect(fake.removed).toBe(true);
    stop();
    vi.useRealTimers();
  });

  it('dismisses immediately on click (not pointerdown) or when reduced-motion is enabled', async () => {
    vi.useFakeTimers();
    const tapped = fakeBootElement();
    let dismissedCount = 0;
    const stopTap = startBootDismiss({
      el: tapped.el,
      elapsedMs: 0,
      reducedMotion: false,
      onDismiss: () => dismissedCount++,
    });
    tapped.trigger('pointerdown');
    expect(tapped.removed).toBe(false);
    expect(dismissedCount).toBe(0);
    tapped.trigger('click');
    expect(tapped.classes.has('hw-boot-ready')).toBe(true);
    expect(tapped.classes.has('hw-boot-done')).toBe(true);
    expect(tapped.removed).toBe(true);
    expect(dismissedCount).toBe(1);
    stopTap();

    const reduced = fakeBootElement();
    const stopReduced = startBootDismiss({
      el: reduced.el,
      elapsedMs: BOOT_MIN_MS + 50,
      fontsReady: Promise.resolve(),
      reducedMotion: true,
    });
    await Promise.resolve();
    expect(reduced.classes.has('hw-boot-done')).toBe(true);
    expect(reduced.removed).toBe(true);
    stopReduced();
    vi.useRealTimers();
  });

  it('does not stall startup if fonts.ready never resolves', () => {
    vi.useFakeTimers();
    const fake = fakeBootElement();
    const never = new Promise<void>(() => {});
    const stop = startBootDismiss({
      el: fake.el,
      elapsedMs: 0,
      fontsReady: never,
      reducedMotion: false,
    });

    vi.advanceTimersByTime(BOOT_MIN_MS + BOOT_COMPLETE_MS + BOOT_FADE_MS);
    expect(fake.removed).toBe(true);
    stop();
    vi.useRealTimers();
  });
});
