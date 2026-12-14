import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ android: false }));

vi.mock('../native/platform', () => ({
  get platform() {
    return state.android ? 'android' : 'web';
  },
}));

import { softly, switchModule } from './transition';

describe('transition', () => {
  const startViewTransition = vi.fn();
  const skipTransition = vi.fn();
  const animate = vi.fn();
  const querySelector = vi.fn();

  beforeEach(() => {
    state.android = false;
    startViewTransition.mockReset();
    skipTransition.mockReset();
    animate.mockReset();
    querySelector.mockReset();

    startViewTransition.mockImplementation((cb: () => void) => {
      cb();
      return {
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        finished: new Promise<void>(() => {}),
        skipTransition,
      };
    });

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      documentElement: { dataset: {} as Record<string, string | undefined> },
      startViewTransition,
      querySelector,
      addEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('skips document.startViewTransition on native Android WebView and uses WAAPI fade', () => {
    state.android = true;
    querySelector.mockReturnValue({ animate });

    const update = vi.fn();
    switchModule(update, 1);

    expect(update).toHaveBeenCalledTimes(1);
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(querySelector).toHaveBeenCalledWith('.shell > .app');
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('skips startViewTransition in softly() on native Android and fades [data-vt-section]', () => {
    state.android = true;
    querySelector.mockReturnValue({ animate });

    const update = vi.fn();
    softly(update);

    expect(update).toHaveBeenCalledTimes(1);
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(querySelector).toHaveBeenCalledWith('[data-vt-section]');
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('uses startViewTransition on web and skips an in-flight module transition on rapid taps', () => {
    state.android = false;
    const update1 = vi.fn();
    const update2 = vi.fn();

    switchModule(update1, 1);
    switchModule(update2, 1);

    expect(update1).toHaveBeenCalledTimes(1);
    expect(update2).toHaveBeenCalledTimes(1);
    expect(startViewTransition).toHaveBeenCalledTimes(2);
    expect(skipTransition).toHaveBeenCalledTimes(1);
  });
});
