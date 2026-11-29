import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FakeComp = () => null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lazyNamed & preloadWhenIdle', () => {
  it('deduplicates concurrent preload calls and exposes loaded state', async () => {
    const { lazyNamed } = await import('./lazy');
    let resolveLoad!: (m: { TestMod: typeof FakeComp }) => void;
    const loader = vi.fn(
      () =>
        new Promise<{ TestMod: typeof FakeComp }>((res) => {
          resolveLoad = res;
        }),
    );

    const mod = lazyNamed(loader, 'TestMod');
    expect(mod.isLoaded()).toBe(false);

    const p1 = mod.preload();
    const p2 = mod.preload();
    expect(loader).toHaveBeenCalledTimes(1);

    resolveLoad({ TestMod: FakeComp });
    await Promise.all([p1, p2]);
    expect(mod.isLoaded()).toBe(true);
  });

  it('retries cleanly when a module load fails', async () => {
    const { lazyNamed } = await import('./lazy');
    const loader = vi
      .fn<() => Promise<{ TestMod: typeof FakeComp }>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ TestMod: FakeComp });

    const mod = lazyNamed(loader, 'TestMod');
    await expect(mod.preload()).rejects.toThrow('network');
    expect(mod.isLoaded()).toBe(false);

    await mod.preload();
    expect(mod.isLoaded()).toBe(true);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('preloads modules sequentially, skips loaded ones, and stops on cancel', async () => {
    const { preloadWhenIdle } = await import('./lazy');
    const order: string[] = [];
    const mods = [
      {
        isLoaded: () => false,
        preload: vi.fn(async () => {
          order.push('a');
        }),
      },
      {
        isLoaded: () => true,
        preload: vi.fn(async () => {
          order.push('b');
        }),
      },
      {
        isLoaded: () => false,
        preload: vi.fn(async () => {
          order.push('c');
          throw new Error('offline');
        }),
      },
      {
        isLoaded: () => false,
        preload: vi.fn(async () => {
          order.push('d');
        }),
      },
    ];

    const cancel = preloadWhenIdle(mods, 300, 100);
    expect(order).toEqual([]);

    await vi.advanceTimersByTimeAsync(300);
    expect(order).toEqual(['a']);
    // 'b' is skipped because isLoaded() is true
    await vi.advanceTimersByTimeAsync(100);
    expect(order).toEqual(['a', 'c']);

    cancel();
    await vi.advanceTimersByTimeAsync(500);
    expect(mods[1].preload).not.toHaveBeenCalled();
    expect(mods[3].preload).not.toHaveBeenCalled();
  });
});
