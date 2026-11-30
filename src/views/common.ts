import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { addDays, dayKey, startOfDay } from '../lib/dates';
import type { CalEvent, DayMarks, Member, ViewMode } from '../types';

export interface ViewProps {
  date: Date;
  now: Date;
  events: CalEvent[];
  onEvent: (e: CalEvent) => void;
  onOpen: (view: ViewMode, date: Date) => void;
  /** public / school holidays per dayKey */
  marks: Map<string, DayMarks>;
  /** called when continuous snap-scrolling settles at a new anchor date */
  onAnchorChange?: (date: Date) => void;
  /** called while scrolling to preview the live scrolled anchor without committing yet */
  onLiveDate?: (date: Date | null) => void;
  /** creates a new local event (or birthday if local calendar is disabled) via long-press */
  onCreateEvent?: (date: Date, startTime?: string, endTime?: string) => void;
}

export function markClass(m: DayMarks | undefined): string {
  if (!m) return '';
  return `${m.publicNames.length ? 'holiday' : ''} ${m.schoolNames.length ? 'school' : ''}`;
}

export function membersOf(e: CalEvent, byId: Map<string, Member>): Member[] {
  return e.memberIds.map((id) => byId.get(id)).filter((m): m is Member => !!m);
}

/** Tinted background for an event block based on its first member colour. */
export function tint(color: string, pct = 22): string {
  return `color-mix(in srgb, ${color} ${pct}%, var(--tint-base, var(--surface)))`;
}

export function stripe(members: Member[]): string {
  if (members.length <= 1) return members[0]?.color ?? '#888';
  const step = 100 / members.length;
  return `linear-gradient(180deg, ${members.map((m, i) => `${m.color} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
}

/** Pure helper: calculates how many snapped units (`delta`) a scroll offset shifted relative to `before * stepPx`. */
export function snapDelta(scrollPos: number, stepPx: number, before: number): number {
  if (stepPx <= 0 || !Number.isFinite(scrollPos)) return 0;
  return Math.round(scrollPos / stepPx) - before;
}

/**
 * Keeps a continuously scrollable buffer container (`scroll-snap-type`) centered at `before * stepPx`
 * and notifies `onShift(delta)` once scrolling / momentum settles onto a snapped unit.
 * Uses only passive listeners so compositor scrolling stays off the main thread.
 */
export function useSnapScroll({
  ref,
  axis,
  before,
  stepPx,
  anchorKey,
  paused = false,
  onShift,
  onLiveShift,
}: {
  ref: RefObject<HTMLElement | null>;
  axis: 'x' | 'y';
  before: number;
  stepPx: number;
  anchorKey: string | number;
  paused?: boolean;
  onShift?: (delta: number) => void;
  onLiveShift?: (delta: number) => void;
}) {
  const onShiftRef = useRef(onShift);
  const onLiveShiftRef = useRef(onLiveShift);
  const liveRef = useRef({ before, stepPx, paused });
  useLayoutEffect(() => {
    onShiftRef.current = onShift;
    onLiveShiftRef.current = onLiveShift;
    liveRef.current = { before, stepPx, paused };
  });

  const touchingRef = useRef(false);
  const ignoreUntilRef = useRef(0);
  const idleTimerRef = useRef<number | undefined>(undefined);
  const lastLiveDeltaRef = useRef(0);
  const rafRef = useRef<number | undefined>(undefined);

  // Synchronously recenter the scroll container whenever the anchor commits or step width/height changes.
  useLayoutEffect(() => {
    lastLiveDeltaRef.current = 0;
    const el = ref.current;
    if (!el || stepPx <= 0) return;
    const rest = before * stepPx;
    const prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    if (Math.abs(el[prop] - rest) > 0.5) {
      window.clearTimeout(idleTimerRef.current);
      ignoreUntilRef.current = performance.now() + 90;
      el[prop] = rest;
    }
  }, [ref, axis, before, stepPx, anchorKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const emitLive = () => {
      rafRef.current = undefined;
      const { before: b, stepPx: s, paused: p } = liveRef.current;
      if (p || s <= 0 || performance.now() < ignoreUntilRef.current) return;
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const delta = snapDelta(pos, s, b);
      if (delta !== lastLiveDeltaRef.current) {
        lastLiveDeltaRef.current = delta;
        onLiveShiftRef.current?.(delta);
      }
    };

    const scheduleLive = () => {
      if (!onLiveShiftRef.current || rafRef.current !== undefined) return;
      rafRef.current = window.requestAnimationFrame(emitLive);
    };

    const commit = () => {
      window.clearTimeout(idleTimerRef.current);
      if (rafRef.current !== undefined) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = undefined;
      }
      const { before: b, stepPx: s, paused: p } = liveRef.current;
      if (p || touchingRef.current || s <= 0 || performance.now() < ignoreUntilRef.current) return;
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const delta = snapDelta(pos, s, b);
      if (delta !== 0) onShiftRef.current?.(delta);
    };

    const scheduleIdle = () => {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(commit, 150);
    };

    const onDown = () => {
      touchingRef.current = true;
      ignoreUntilRef.current = 0;
      window.clearTimeout(idleTimerRef.current);
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchingRef.current = true;
        ignoreUntilRef.current = 0;
        window.clearTimeout(idleTimerRef.current);
      }
    };
    const onUp = () => {
      touchingRef.current = false;
      scheduleIdle();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        touchingRef.current = false;
        scheduleIdle();
      }
    };
    const onScroll = () => {
      if (performance.now() < ignoreUntilRef.current) return;
      scheduleLive();
      scheduleIdle();
    };

    el.addEventListener('pointerdown', onDown, { passive: true });
    el.addEventListener('pointerup', onUp, { passive: true });
    el.addEventListener('pointercancel', onUp, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', commit, { passive: true });
    return () => {
      window.clearTimeout(idleTimerRef.current);
      if (rafRef.current !== undefined) window.cancelAnimationFrame(rafRef.current);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', commit);
    };
  }, [ref, axis]);
}

export const CREATE_LONG_PRESS_MS = 400;

/**
 * Shared long-press handler for day cells (Month / Year / Agenda / TimeGrid all-day headers).
 * Cancels cleanly if the finger moves > 10px so scrolling stays effortless, and swallows the trailing click.
 */
export function useLongPressCreate(onCreate?: (date: Date) => void) {
  const timerRef = useRef<number | undefined>(undefined);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const onCreateRef = useRef(onCreate);
  useLayoutEffect(() => {
    onCreateRef.current = onCreate;
  });

  const clear = () => {
    window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
    startRef.current = null;
  };

  useEffect(() => clear, []);

  return {
    onPointerDown: (d: Date, e: { clientX: number; clientY: number; button?: number; target: EventTarget | null }) => {
      if (!onCreateRef.current) return;
      if (typeof e.button === 'number' && e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest('.chip-event, .more, .agenda-item')) return;
      suppressClickRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = undefined;
        startRef.current = null;
        suppressClickRef.current = true;
        window.getSelection?.()?.removeAllRanges();
        onCreateRef.current?.(d);
      }, CREATE_LONG_PRESS_MS);
    },
    onPointerMove: (e: { clientX: number; clientY: number }) => {
      const s = startRef.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: { preventDefault: () => void }) => {
      if (onCreateRef.current) e.preventDefault();
    },
    shouldIgnoreClick: () => {
      if (!suppressClickRef.current) return false;
      suppressClickRef.current = false;
      return true;
    },
  };
}

/**
 * Buckets events into each visible day `[start, addDays(start, days))` in a single pass
 * and sorts each day's list (all-day events first, then ascending by start time).
 */
export function bucketEventsByDay(events: readonly CalEvent[], start: Date, days: number): Map<string, CalEvent[]> {
  const map = new Map<string, CalEvent[]>();
  if (days <= 0) return map;
  const end = addDays(start, days);
  for (const e of events) {
    if (e.end <= start || e.start >= end) continue;
    let d = e.start > start ? startOfDay(e.start) : start;
    const limit = e.end < end ? e.end : end;
    for (; d < limit; d = addDays(d, 1)) {
      const k = dayKey(d);
      let list = map.get(k);
      if (!list) {
        list = [];
        map.set(k, list);
      }
      list.push(e);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
  }
  return map;
}
