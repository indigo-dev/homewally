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

/** Pure helper: computes the rebased scroll position after shifting the anchor by `delta` steps, preserving residual motion. */
export function rebasedScrollPos(currentPos: number, delta: number, stepPx: number, before: number): number {
  const rest = before * stepPx;
  if (stepPx <= 0 || !Number.isFinite(currentPos) || delta === 0) return rest;
  return Math.max(0, currentPos - delta * stepPx);
}

/**
 * Keeps a continuously scrollable buffer container (`scroll-snap-type`) centered around `before * stepPx`
 * and notifies `onShift(delta)` once scrolling settles or nears the buffer edge.
 * Rebases relatively (`scrollPos - delta * stepPx`) so consecutive fast scrolls never get snapped back or locked.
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

  const touchCountRef = useRef(0);
  const mouseDownRef = useRef(false);
  const pendingShiftRef = useRef(0);
  const rebasedPosRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | undefined>(undefined);
  const lastLiveDeltaRef = useRef(0);
  const rafRef = useRef<number | undefined>(undefined);

  // Synchronously rebase the scroll container whenever the anchor commits or step width/height changes.
  // Relative rebase preserves any ongoing scroll offset from a rapid second gesture instead of snapping back.
  useLayoutEffect(() => {
    lastLiveDeltaRef.current = 0;
    const el = ref.current;
    const shift = pendingShiftRef.current;
    pendingShiftRef.current = 0;
    if (!el || stepPx <= 0) return;
    const prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const target = shift !== 0 ? rebasedScrollPos(el[prop], shift, stepPx, before) : before * stepPx;
    if (Math.abs(el[prop] - target) > 0.5) {
      window.clearTimeout(idleTimerRef.current);
      rebasedPosRef.current = target;
      el[prop] = target;
    }
  }, [ref, axis, before, stepPx, anchorKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const isInteracting = () => touchCountRef.current > 0 || mouseDownRef.current;

    const commit = () => {
      window.clearTimeout(idleTimerRef.current);
      if (rafRef.current !== undefined) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = undefined;
      }
      const { before: b, stepPx: s, paused: p } = liveRef.current;
      if (p || isInteracting() || s <= 0 || pendingShiftRef.current !== 0) return;
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const delta = snapDelta(pos, s, b);
      if (delta !== 0) {
        pendingShiftRef.current = delta;
        onShiftRef.current?.(delta);
      }
    };

    const emitLive = () => {
      rafRef.current = undefined;
      const { before: b, stepPx: s, paused: p } = liveRef.current;
      if (p || s <= 0) return;
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const delta = snapDelta(pos, s, b);
      if (delta !== lastLiveDeltaRef.current) {
        lastLiveDeltaRef.current = delta;
        onLiveShiftRef.current?.(delta);
      }
      // If a rapid momentum fling nears the buffer boundary, rebase proactively instead of hitting a dead-end wall
      if (!isInteracting() && pendingShiftRef.current === 0 && Math.abs(delta) >= Math.max(1, b - 1)) {
        commit();
      }
    };

    const scheduleLive = () => {
      if (rafRef.current !== undefined) return;
      rafRef.current = window.requestAnimationFrame(emitLive);
    };

    const scheduleIdle = () => {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(commit, 120);
    };

    // Track touch and mouse separately: browsers fire `pointercancel` on touch when native scrolling begins,
    // which must NEVER falsely mark the finger as lifted while it is still on screen.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseDownRef.current = true;
      rebasedPosRef.current = null;
      window.clearTimeout(idleTimerRef.current);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseDownRef.current = false;
      scheduleIdle();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchCountRef.current = e.touches.length;
      rebasedPosRef.current = null;
      window.clearTimeout(idleTimerRef.current);
    };
    const onTouchEnd = (e: TouchEvent) => {
      touchCountRef.current = e.touches.length;
      if (touchCountRef.current === 0) scheduleIdle();
    };
    const onScroll = () => {
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      if (rebasedPosRef.current !== null) {
        const expected = rebasedPosRef.current;
        rebasedPosRef.current = null;
        if (Math.abs(pos - expected) < 1.5) return;
      }
      scheduleLive();
      scheduleIdle();
    };

    el.addEventListener('pointerdown', onPointerDown, { passive: true });
    el.addEventListener('pointerup', onPointerUp, { passive: true });
    el.addEventListener('pointercancel', onPointerUp, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', commit, { passive: true });
    return () => {
      window.clearTimeout(idleTimerRef.current);
      if (rafRef.current !== undefined) window.cancelAnimationFrame(rafRef.current);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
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
