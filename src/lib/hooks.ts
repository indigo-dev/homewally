import { useCallback, useEffect, useLayoutEffect, useRef, useState, type TouchEvent } from 'react';
import { capabilities } from '../native/platform';
import { setKeepAwake } from '../native/launcher';

const sessionTabs = new Map<string, string>();
const sessionTabDefaults = new Map<string, string>();
const sessionStates = new Map<string, unknown>();
const sessionScrolls = new Map<string, number>();

/** Resets all in-memory session tabs (used in tests or explicit session reset). */
export function clearSessionTabs(): void {
  sessionTabs.clear();
  sessionTabDefaults.clear();
}

/** Resets all in-memory session view states, scroll positions, and session tabs (e.g. on wall-tablet idle reset or backup restore). */
export function clearSessionState(): void {
  clearSessionTabs();
  sessionStates.clear();
  sessionScrolls.clear();
}

/** Pure resolver behind `useSessionState` so session-state behaviour is unit-testable without a DOM. */
export function resolveInitialSessionState<T>(key: string, initial: T | (() => T), override?: T): T {
  if (override !== undefined) {
    sessionStates.set(key, override);
    return override;
  }
  if (sessionStates.has(key)) {
    return sessionStates.get(key) as T;
  }
  const value = typeof initial === 'function' ? (initial as () => T)() : initial;
  sessionStates.set(key, value);
  return value;
}

/** Writes a session state value directly into the in-memory session map. */
export function writeSessionState<T>(key: string, value: T): void {
  sessionStates.set(key, value);
}

/** Reads a saved session scroll offset (0 if none recorded). */
export function readSessionScroll(key: string): number {
  return sessionScrolls.get(key) ?? 0;
}

/** Writes a session scroll offset (clamped to >= 0). */
export function writeSessionScroll(key: string, scrollTop: number): void {
  const safe = Number.isFinite(scrollTop) && scrollTop > 0 ? scrollTop : 0;
  if (safe > 0) sessionScrolls.set(key, safe);
  else sessionScrolls.delete(key);
}

/**
 * Remembers component view state (expanded cards, filters, search query, viewed date) in memory
 * for the current app session across Wapp switches, and resets on app reload or `clearSessionState()`.
 * Pass `override` (non-undefined) when an explicit deep link should take precedence over saved state.
 */
export function useSessionState<T>(key: string, initial: T | (() => T), override?: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => resolveInitialSessionState(key, initial, override));

  const setState = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        sessionStates.set(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  return [value, setState];
}

/**
 * Preserves and restores a scroll container's `scrollTop` across Wapp switches during the current session
 * without layout flicker (restores synchronously in `useLayoutEffect` before paint).
 * Pass `null` as `key` to skip restoring/recording (e.g. while a deep-link scrolls a specific card into view).
 */
export function useSessionScroll<T extends HTMLElement = HTMLDivElement>(key: string | null) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || key === null) return;
    el.scrollTop = sessionScrolls.get(key) ?? 0;
    const onScroll = () => {
      writeSessionScroll(key, el.scrollTop);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      writeSessionScroll(key, el.scrollTop);
      el.removeEventListener('scroll', onScroll);
    };
  }, [key]);
  return ref;
}

/**
 * Pure resolver behind `useSessionTab` so session-tab behaviour is unit-testable without a DOM.
 * Restores the last selected tab for `key` during the app session, unless the configured start
 * view (`initial`) changed or `allowed` no longer includes the stored tab.
 */
export function resolveInitialSessionTab<T extends string>(key: string, initial: T, allowed?: readonly T[], requested?: T): T {
  const prevDefault = sessionTabDefaults.get(key);
  sessionTabDefaults.set(key, initial);
  // An explicit deep link takes precedence even after a change of feature order.
  if (requested !== undefined && (!allowed || allowed.includes(requested))) {
    sessionTabs.set(key, requested);
    return requested;
  }
  if (prevDefault !== undefined && prevDefault !== initial) {
    sessionTabs.set(key, initial);
    return initial;
  }
  const saved = sessionTabs.get(key) as T | undefined;
  if (saved !== undefined && (!allowed || allowed.includes(saved))) {
    return saved;
  }
  sessionTabs.set(key, initial);
  return initial;
}

/** Writes a session tab directly into the in-memory session map. */
export function writeSessionTab<T extends string>(key: string, value: T): void {
  sessionTabs.set(key, value);
}

/**
 * Remembers the last selected tab of a Wapp in memory for the current app session
 * (survives switching between Wapps, resets when the app closes or reloads).
 */
export function useSessionTab<T extends string>(
  key: string,
  initial: T,
  allowed?: readonly T[],
  requested?: T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => resolveInitialSessionTab(key, initial, allowed, requested));
  const [seenInitial, setSeenInitial] = useState<T>(initial);
  if (seenInitial !== initial) {
    setSeenInitial(initial);
    sessionTabDefaults.set(key, initial);
    sessionTabs.set(key, initial);
    setValue(initial);
  }

  const setTab = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        sessionTabs.set(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  const effective = allowed && allowed.length > 0 && !allowed.includes(value) ? (allowed.includes(initial) ? initial : allowed[0]) : value;
  return [effective, setTab];
}

/** True on smartphone-sized viewports (640 CSS pixels by default). */
export function useIsPhone(maxWidth = 640): boolean {
  const [phone, setPhone] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(`(max-width: ${maxWidth}px)`).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [maxWidth]);
  return phone;
}

/** Tracks the resolved light/dark mode on `<html data-mode="...">`. */
export function useIsDarkMode(): boolean {
  const read = () => (typeof document !== 'undefined' ? document.documentElement.getAttribute('data-mode') === 'dark' : false);
  const [dark, setDark] = useState(read);
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setDark(root.getAttribute('data-mode') === 'dark');
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/** Observes an element's size. Pass `'width'` to ignore vertical height animations (e.g. expanding toolbars). */
export function useSize<T extends HTMLElement>(mode: 'both' | 'width' = 'both') {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (width: number, height: number) => {
      setSize((s) => {
        if (mode === 'width') return s.width === width ? s : { width, height };
        return s.width === width && s.height === height ? s : { width, height };
      });
    };
    // Measure synchronously before the first paint (and inside ViewTransition flushSync)
    // so layout-dependent views like Dashboard render populated on frame 1 without pop-in.
    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(el);
      const w = Math.max(0, el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
      const h = Math.max(0, el.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0));
      if (w > 0 || h > 0) update(w, h);
    }
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      update(width, height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  return [ref, size] as const;
}

/**
 * Reference-counted controller for native FLAG_KEEP_SCREEN_ON so overlapping holders
 * (e.g. App + PhotoFrame) never wipe out each other's wake lock on unmount.
 */
export function createWakeLockCounter(apply: (enabled: boolean) => void) {
  let count = 0;
  return {
    acquire() {
      count++;
      if (count === 1) apply(true);
    },
    release() {
      if (count === 0) return;
      count--;
      if (count === 0) apply(false);
    },
    /** Ensures the native window flag matches the current holder count (e.g. when a holder starts disabled). */
    sync() {
      apply(count > 0);
    },
    count: () => count,
  };
}

const nativeWakeLock = createWakeLockCounter(setKeepAwake);

/** Keeps the screen on (Screen Wake Lock API, Safari ≥ 16.4; ref-counted FLAG_KEEP_SCREEN_ON on Android). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    // in the Android app the window flag keeps the screen on (reliable, also after app switches)
    if (capabilities.keepAwake) {
      if (!enabled) {
        nativeWakeLock.sync();
        return;
      }
      nativeWakeLock.acquire();
      return () => nativeWakeLock.release();
    }
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        if (document.visibilityState === 'visible' && !cancelled) lock = await navigator.wakeLock.request('screen');
      } catch {
        /* not allowed (e.g. low power mode) */
      }
    };
    request();
    const onVis = () => {
      if (document.visibilityState === 'visible') request();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
}

/** Horizontal swipe detection for touch navigation. */
export function useSwipe(onSwipe: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  // a second finger (pinch) cancels the swipe until all fingers are lifted
  const multi = useRef(false);
  return {
    onTouchStart: (e: TouchEvent) => {
      if (e.touches.length > 1) {
        multi.current = true;
        start.current = null;
        return;
      }
      multi.current = false;
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY, t: Date.now() };
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current;
      if (e.touches.length === 0) start.current = null;
      if (!s || multi.current) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t < 600) {
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
  };
}

const LONG_PRESS_MS = 450;

/**
 * Tap vs. long press on one button (filter chips): returns the handlers to spread onto it.
 * A finger that moves (scrolling the chip bar) cancels the long press; the click after a long press is swallowed.
 */
export function useTapOrLongPress(onTap: () => void, onLongPress: () => void, delayMs = LONG_PRESS_MS) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };

  return {
    onPointerDown: (e: { clientX: number; clientY: number }) => {
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        fired.current = true;
        timer.current = undefined;
        window.getSelection?.()?.removeAllRanges();
        onLongPress();
      }, delayMs);
    },
    onPointerMove: (e: { clientX: number; clientY: number }) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      onTap();
    },
  };
}
