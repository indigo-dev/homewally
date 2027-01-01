import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { addDays, dayKey, startOfDay } from '../lib/dates';
import type { CalEvent, DayMarks, Member, ViewMode } from '../types';

export interface ViewProps {
  date: Date;
  now: Date;
  events: CalEvent[];
  onEvent: (e: CalEvent) => void;
  onOpen: (view: ViewMode, date: Date) => void;
  /** unfolds this day in the overview */
  onDay?: (date: Date) => void;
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

/** Pure helper: scales the current scroll offset when `stepPx` changes without an anchor change (e.g. mobile viewport resize). */
export function scaledScrollPos(currentPos: number, prevStepPx: number, nextStepPx: number): number {
  if (prevStepPx <= 0 || nextStepPx <= 0 || !Number.isFinite(currentPos)) return currentPos;
  return Math.max(0, (currentPos * nextStepPx) / prevStepPx);
}

/**
 * Keeps a continuously scrollable buffer container (`scroll-snap-type`) centered at `before * stepPx`
 * and notifies `onShift(delta)` once scrolling / momentum settles onto a snapped unit.
 * Separates touch (`touchstart`/`touchend`) from non-touch pointers so `pointercancel` during
 * native touch scrolling never commits prematurely, and clears any post-rebase ignore immediately on new input.
 */
export function useSnapScroll({
  ref,
  axis,
  before,
  stepPx,
  anchorKey,
  paused = false,
  edgeMargin = 0,
  onShift,
  onLiveShift,
}: {
  ref: RefObject<HTMLElement | null>;
  axis: 'x' | 'y';
  before: number;
  stepPx: number;
  anchorKey: string | number;
  paused?: boolean;
  /**
   * When > 0, scrolling inside the inner tape `[edgeMargin .. 2*before - edgeMargin]` NEVER triggers
   * a React re-render or scrollLeft rebase – it behaves like a continuous native wallpaper.
   * Only when the scroll settles within `edgeMargin` steps of either end does it silently recenter.
   */
  edgeMargin?: number;
  onShift?: (delta: number) => void;
  onLiveShift?: (delta: number) => void;
}) {
  const onShiftRef = useRef(onShift);
  const onLiveShiftRef = useRef(onLiveShift);
  const liveRef = useRef({ before, stepPx, paused, edgeMargin });
  useLayoutEffect(() => {
    onShiftRef.current = onShift;
    onLiveShiftRef.current = onLiveShift;
    liveRef.current = { before, stepPx, paused, edgeMargin };
  });

  const touchCountRef = useRef(0);
  const mouseDownRef = useRef(false);
  const ignoreUntilRef = useRef(0);
  const idleTimerRef = useRef<number | undefined>(undefined);
  const lastLiveDeltaRef = useRef(0);
  const rafRef = useRef<number | undefined>(undefined);
  const subPixelCarryRef = useRef(0);
  const prevSyncRef = useRef<{ anchorKey: string | number; before: number; stepPx: number; axis: 'x' | 'y' } | null>(null);

  // Recenter when the anchor commits; scale proportionally when only stepPx changes (e.g. mobile viewport height resize)
  // so ongoing or off-center scrolling never snaps back to the buffer center.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || stepPx <= 0) return;
    const prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const prev = prevSyncRef.current;
    const anchorChanged = !prev || prev.anchorKey !== anchorKey || prev.before !== before || prev.axis !== axis;
    prevSyncRef.current = { anchorKey, before, stepPx, axis };

    if (anchorChanged) {
      if (lastLiveDeltaRef.current !== 0) onLiveShiftRef.current?.(0);
      lastLiveDeltaRef.current = 0;
      const rest = before * stepPx + subPixelCarryRef.current;
      subPixelCarryRef.current = 0;
      if (Math.abs(el[prop] - rest) > 0.5) {
        window.clearTimeout(idleTimerRef.current);
        ignoreUntilRef.current = performance.now() + 50;
        el[prop] = rest;
      }
    } else if (prev.stepPx > 0 && Math.abs(prev.stepPx - stepPx) > 0.5) {
      const nextPos = scaledScrollPos(el[prop], prev.stepPx, stepPx);
      if (Math.abs(el[prop] - nextPos) > 0.5) {
        ignoreUntilRef.current = performance.now() + 50;
        el[prop] = nextPos;
      }
    }
  }, [ref, axis, before, stepPx, anchorKey]);

  useEffect(
    () => () => {
      if (lastLiveDeltaRef.current !== 0) onLiveShiftRef.current?.(0);
      lastLiveDeltaRef.current = 0;
    },
    [],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const isInteracting = () => touchCountRef.current > 0 || mouseDownRef.current;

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
        emitLive();
      }
      const { before: b, stepPx: s, paused: p, edgeMargin: margin } = liveRef.current;
      if (p || isInteracting() || s <= 0 || performance.now() < ignoreUntilRef.current) return;
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const delta = snapDelta(pos, s, b);
      if (delta === 0) return;
      // Continuous wallpaper mode: stay on the native tape without re-rendering until near an edge
      if (margin > 0 && Math.abs(delta) < Math.max(1, b - margin)) return;
      // Preserve exact sub-pixel position across recenter so the tape never visibly jumps
      subPixelCarryRef.current = margin > 0 ? pos - (b + delta) * s : 0;
      onShiftRef.current?.(delta);
    };

    const scheduleIdle = () => {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(commit, liveRef.current.edgeMargin > 0 ? 220 : 140);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseDownRef.current = true;
      ignoreUntilRef.current = 0;
      window.clearTimeout(idleTimerRef.current);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseDownRef.current = false;
      scheduleIdle();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchCountRef.current = e.touches.length;
      ignoreUntilRef.current = 0;
      window.clearTimeout(idleTimerRef.current);
    };
    const onTouchEnd = (e: TouchEvent) => {
      touchCountRef.current = e.touches.length;
      if (touchCountRef.current === 0) scheduleIdle();
    };
    const onWheel = () => {
      ignoreUntilRef.current = 0;
    };
    const onScroll = () => {
      if (performance.now() < ignoreUntilRef.current) return;
      scheduleLive();
      scheduleIdle();
    };

    el.addEventListener('pointerdown', onPointerDown, { passive: true });
    el.addEventListener('pointerup', onPointerUp, { passive: true });
    el.addEventListener('pointercancel', onPointerUp, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: true });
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
      el.removeEventListener('wheel', onWheel);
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
      if ((e.target as HTMLElement | null)?.closest('.chip-event, .more, .agenda-item, .ov-chip, .ov-hours, .ov-aside')) return;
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
