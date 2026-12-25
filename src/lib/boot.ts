export const BOOT_MIN_MS = 2900;
export const BOOT_FONT_CAP_MS = 850;
export const BOOT_FADE_MS = 200;

/**
 * Visible time (ms) the boot screen has actually been on screen.
 * Measures from `first-contentful-paint` so Android WebView cold-start overhead before frame 1
 * does not swallow the boot screen's display duration.
 */
export function readBootElapsedMs(
  now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0,
  paints?: readonly { name: string; startTime: number }[],
): number {
  const entries =
    paints ??
    (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('paint') : []);
  const fcp = entries.find((e) => e.name === 'first-contentful-paint');
  if (!fcp || !Number.isFinite(fcp.startTime) || !Number.isFinite(now)) return 0;
  return Math.max(0, now - fcp.startTime);
}

export function removeBootScreen() {
  const boot = document.getElementById('hw-boot');
  if (!boot) return;
  boot.dispatchEvent(new Event('boot-ready'));
  boot.remove();
  document.getElementById('hw-boot-color')?.remove();
  document.getElementById('root')?.removeAttribute('inert');
}

// A second tap in the same spot must not activate the newly revealed dashboard.
function guardDoubleTap(x: number, y: number) {
  const guard = new AbortController();
  const block = (event: MouseEvent) => {
    if (event.type === 'click' && event.detail === 0) return;
    if (Math.hypot(event.clientX - x, event.clientY - y) > 32) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const options = { capture: true, signal: guard.signal };
  window.addEventListener('pointerdown', block, options);
  window.addEventListener('pointerup', block, options);
  window.addEventListener('click', block, options);
  window.setTimeout(() => guard.abort(), 350);
}

export interface BootElement {
  dispatchEvent?: (event: Event) => boolean;
  classList: {
    add: (...tokens: string[]) => void;
    contains?: (token: string) => boolean;
  };
  addEventListener: (type: string, listener: (event?: Event) => void, options?: { once?: boolean }) => void;
  removeEventListener: (type: string, listener: (event?: Event) => void) => void;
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

/** Only expose the mounted app once its cover has actually disappeared. */
export function startBootDismiss(opts: BootDismissOptions = {}): () => void {
  const el: BootElement | null =
    opts.el !== undefined ? opts.el : typeof document !== 'undefined' ? document.getElementById('hw-boot') : null;
  if (!el) return () => {};
  el.dispatchEvent?.(new Event('boot-ready'));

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
    if (opts.el === undefined) removeBootScreen();
    else el.remove();
    opts.onDismiss?.();
  };

  const finish = (immediate: boolean) => {
    if (disposed || dismissed) return;
    dismissed = true;
    el.classList.add('hw-boot-done');
    if (immediate || reduced) cleanupDom();
    else schedule(cleanupDom, BOOT_FADE_MS);
  };

  // Skip on `click` (not `pointerdown`) so removing the overlay never lets a synthetic follow-up click hit the UI underneath
  const onSkip = (event?: Event) => {
    if (event && event instanceof MouseEvent && event.detail > 0) guardDoubleTap(event.clientX, event.clientY);
    finish(true);
  };
  el.addEventListener('click', onSkip, { once: true });

  const elapsed = opts.elapsedMs ?? readBootElapsedMs();
  const minDelay = reduced ? 0 : computeBootDelayMs(elapsed, opts.minMs);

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
