import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

/** Undisturbed time before the first sign and after every interaction. */
export const LIFE_QUIET_MS = 20_000;
export const LIFE_SHOW_MS = 2_600;
const PAUSE_MIN_MS = 60_000;
const PAUSE_MAX_MS = 180_000;

interface LifeSignTimer {
  show: () => void;
  hide: () => void;
  /** true while a sign would disturb: open dialog, hidden page, reduced motion */
  blocked: () => boolean;
  random?: () => number;
  target?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}

const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel'] as const;

/** Schedules rare signs with a single timer. Returns a function that ends everything. */
export function startLifeSigns({ show, hide, blocked, random = Math.random, target = window }: LifeSignTimer): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visible = false;
  let due = Date.now() + LIFE_QUIET_MS;

  const arm = (delay: number, run: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  };
  const appear = () => {
    // An interaction only moves `due`: one timer, no matter how much someone scrolls.
    const left = due - Date.now();
    if (left > 0) return arm(left, appear);
    if (blocked()) {
      due = Date.now() + LIFE_QUIET_MS;
      return arm(LIFE_QUIET_MS, appear);
    }
    visible = true;
    show();
    arm(LIFE_SHOW_MS, vanish);
  };
  const vanish = () => {
    visible = false;
    hide();
    due = Date.now() + PAUSE_MIN_MS + random() * (PAUSE_MAX_MS - PAUSE_MIN_MS);
    arm(due - Date.now(), appear);
  };
  const onInput = () => {
    if (visible) vanish();
    else due = Math.max(due, Date.now() + LIFE_QUIET_MS);
  };

  arm(LIFE_QUIET_MS, appear);
  for (const event of INPUT_EVENTS) target.addEventListener(event, onInput, { capture: true, passive: true });
  return () => {
    clearTimeout(timer);
    if (visible) hide();
    for (const event of INPUT_EVENTS) target.removeEventListener(event, onInput, { capture: true });
  };
}

const wouldDisturb = () =>
  document.visibilityState !== 'visible' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
  document.querySelector('[role="dialog"], dialog[open]') !== null;

/**
 * Small, rare surprises (DESIGN_SYSTEM.md §7 “Lebenszeichen”). `pick` chooses what happens each time.
 * Use it once per view, on its main object. Never carry information with it.
 */
export function useLifeSign<T>(active: boolean, pick: () => T): T | null {
  const { settings } = useStore();
  const on = active && settings.surprises;
  const [sign, setSign] = useState<T | null>(null);
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  useEffect(() => {
    if (!on) return;
    return startLifeSigns({ show: () => setSign(() => pickRef.current()), hide: () => setSign(null), blocked: wouldDisturb });
  }, [on]);
  return on ? sign : null;
}
