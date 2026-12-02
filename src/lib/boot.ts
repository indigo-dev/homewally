export const BOOT_MIN_MS = 1500;
export const BOOT_FONT_CAP_MS = 850;
export const BOOT_COMPLETE_MS = 140;
export const BOOT_FADE_MS = 300;

export interface BootElement {
  classList: {
    add: (...tokens: string[]) => void;
    contains?: (token: string) => boolean;
  };
  addEventListener: (type: string, listener: () => void, options?: { once?: boolean }) => void;
  removeEventListener: (type: string, listener: () => void) => void;
  remove: () => void;
}

export interface BootDismissOptions {
  el?: BootElement | null;
  elapsedMs?: number;
  fontsReady?: Promise<unknown>;
  reducedMotion?: boolean;
  minMs?: number;
  fontCapMs?: number;
  onDismiss?: () => void;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof globalThis.setTimeout>;
  clearTimer?: (id: ReturnType<typeof globalThis.setTimeout>) => void;
}

/** Remaining wait time (ms) so the boot screen stays visible at least `minMs` total since navigation start. */
export function computeBootDelayMs(elapsedMs: number, minMs = BOOT_MIN_MS): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return minMs;
  return Math.max(0, Math.round(minMs - elapsedMs));
}

/**
 * Coordinates fading out the pre-React `#hw-boot` screen once React mounts and fonts settle
 * (capped at `BOOT_FONT_CAP_MS`), keeping a gentle 1500ms minimum Smart Boot presentation
 * while supporting instant tap-to-skip (on `click`, avoiding ghost tap-through) and `prefers-reduced-motion`.
 */
export function startBootDismiss(opts: BootDismissOptions = {}): () => void {
  const el: BootElement | null =
    opts.el !== undefined ? opts.el : typeof document !== 'undefined' ? document.getElementById('hw-boot') : null;
  if (!el) return () => {};

  const setT = opts.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const clearT = opts.clearTimer ?? ((id) => globalThis.clearTimeout(id));
  const reduced =
    opts.reducedMotion ?? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);

  let disposed = false;
  let dismissed = false;
  const timers = new Set<ReturnType<typeof globalThis.setTimeout>>();

  const schedule = (fn: () => void, ms: number) => {
    const id = setT(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const cleanupDom = () => {
    el.removeEventListener('click', onSkip);
    el.remove();
  };

  const finish = (immediate: boolean) => {
    if (disposed || dismissed) return;
    dismissed = true;
    opts.onDismiss?.();
    el.classList.add('hw-boot-ready');
    if (immediate || reduced) {
      el.classList.add('hw-boot-done');
      cleanupDom();
      return;
    }
    schedule(() => {
      el.classList.add('hw-boot-done');
      schedule(cleanupDom, BOOT_FADE_MS);
    }, BOOT_COMPLETE_MS);
  };

  // Skip on `click` (not `pointerdown`) so removing the overlay never lets a synthetic follow-up click hit the UI underneath
  const onSkip = () => finish(true);
  el.addEventListener('click', onSkip, { once: true });

  const elapsed = opts.elapsedMs ?? (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0);
  const minDelay = computeBootDelayMs(elapsed, opts.minMs);

  let minDone = minDelay === 0;
  let fontsDone = false;
  const checkReady = () => {
    if (minDone && fontsDone) finish(false);
  };

  if (!minDone) {
    schedule(() => {
      minDone = true;
      checkReady();
    }, minDelay);
  }

  const fontPromise = opts.fontsReady ?? (typeof document !== 'undefined' ? document.fonts?.ready : undefined);
  if (fontPromise) {
    let settled = false;
    const markFonts = () => {
      if (settled || disposed) return;
      settled = true;
      fontsDone = true;
      checkReady();
    };
    void fontPromise.then(markFonts, markFonts);
    schedule(markFonts, opts.fontCapMs ?? BOOT_FONT_CAP_MS);
  } else {
    fontsDone = true;
  }

  checkReady();

  return () => {
    disposed = true;
    for (const id of timers) clearT(id);
    timers.clear();
    el.removeEventListener('click', onSkip);
  };
}
