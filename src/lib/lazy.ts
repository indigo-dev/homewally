import { lazy, type ComponentType } from 'react';

export interface Preloadable {
  preload: () => Promise<void>;
  isLoaded?: () => boolean;
}

/**
 * `React.lazy` for a named export, sharing one cached import promise between React render and
 * `preload()`, plus `isLoaded()` so callers know whether switching needs a loading fallback.
 */
export function lazyNamed<K extends string, P extends object>(load: () => Promise<{ [k in K]: ComponentType<P> }>, name: K) {
  let ready = false;
  let modPromise: Promise<{ [k in K]: ComponentType<P> }> | null = null;
  const fetchMod = () => {
    if (!modPromise) {
      modPromise = load().then(
        (m) => {
          ready = true;
          return m;
        },
        (err) => {
          modPromise = null;
          throw err;
        },
      );
    }
    return modPromise;
  };
  return Object.assign(
    lazy(() => fetchMod().then((m) => ({ default: m[name] }))),
    {
      preload: () => fetchMod().then(() => undefined),
      isLoaded: () => ready,
    },
  );
}

/**
 * Fetches the given modules sequentially during idle pauses shortly after start.
 * Staggering keeps network and main-thread parsing calm on slower tablets while ensuring
 * every module is cached before the user taps it.
 */
export function preloadWhenIdle(modules: Preloadable[], delayMs = 350, stepMs = 120): () => void {
  let cancelled = false;
  let timer: number | undefined;
  let idleId: number | undefined;
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  const scheduleStep = (fn: () => void, wait: number) => {
    if (cancelled) return;
    timer = window.setTimeout(() => {
      if (cancelled) return;
      if (w.requestIdleCallback) idleId = w.requestIdleCallback(fn, { timeout: 600 });
      else fn();
    }, wait);
  };

  let index = 0;
  const next = () => {
    while (index < modules.length && modules[index].isLoaded?.()) index++;
    if (cancelled || index >= modules.length) return;
    const mod = modules[index++];
    mod
      .preload()
      .catch(() => {}) // offline: tried again on first use
      .finally(() => scheduleStep(next, stepMs));
  };

  scheduleStep(next, delayMs);
  return () => {
    cancelled = true;
    if (timer !== undefined) window.clearTimeout(timer);
    if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
  };
}
