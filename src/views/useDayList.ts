import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { addDays } from '../lib/dates';
import { calm } from '../lib/flight';

const WEEK_MS = 7 * 86_400_000;
/** weeks rendered before and after the one that is shown */
const BEFORE = 5;
const AFTER = 4;
/** more weeks than this are cut back once the list rests */
const MOST = 16;
const weeksBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / WEEK_MS);

/** The weeks around `week` that the list renders, within the weeks that are loaded. */
export function weeksAround(week: Date, loaded: { from: Date; weeks: number }): { from: Date; weeks: number } {
  const at = weeksBetween(loaded.from, week);
  const first = Math.min(at, Math.max(0, at - BEFORE));
  const last = Math.max(at, Math.min(loaded.weeks - 1, at + AFTER));
  return { from: addDays(loaded.from, first * 7), weeks: last - first + 1 };
}

interface DayList {
  /** contains the `.agenda` with one `[data-day]` per day */
  ref: RefObject<HTMLDivElement | null>;
  week: Date;
  /** key of the day that belongs at the top */
  target: string;
  /** changes when the list has to go to `target` even if it is there already */
  jump: number;
  /** everything there is to scroll through at the moment */
  loaded: { from: Date; weeks: number };
  /** changes when days may have become taller or shorter */
  content: unknown;
  /** another day has reached the top by scrolling */
  onDay: (key: string) => void;
}

/**
 * The endless list of days. Later weeks are added while it moves. Earlier ones would push everything down,
 * so they only follow once it rests, and the day at the top stays exactly where it is.
 */
export function useDayList({ ref, week, target, jump, loaded, content, onDay }: DayList): { from: Date; days: number } {
  const [shown, setShown] = useState(() => weeksAround(week, loaded));
  const index = weeksBetween(shown.from, week);
  // a jump to somewhere else: start afresh around that week
  if (index < 0 || index >= shown.weeks) setShown(weeksAround(week, loaded));

  /** the day at the top and how far it is scrolled in */
  const top = useRef<{ key: string; into: number } | null>(null);
  const last = useRef<{ target: string; jump: number } | null>(null);
  /** a smooth jump is on its way */
  const gliding = useRef(false);
  /** the day a jump leads to, until the list rests there or a hand takes over */
  const held = useRef<string | null>(null);
  const settle = useRef<(() => void) | null>(null);
  /** when it last scrolled */
  const moved = useRef(-1000);
  const now = useRef({ shown, loaded, week, target, onDay });
  useLayoutEffect(() => {
    now.current = { shown, loaded, week, target, onDay };
  });

  const fromMs = shown.from.getTime();
  useLayoutEffect(() => {
    const box = ref.current?.querySelector<HTMLElement>('.agenda');
    if (!box) return;
    const offset = (key: string) => {
      const day = box.querySelector(`[data-day="${key}"]`);
      return day ? day.getBoundingClientRect().top - box.getBoundingClientRect().top : null;
    };
    const was = last.current;
    last.current = { target, jump };
    const scrolledThere = top.current?.key === target;
    if (!was || was.jump !== jump || (was.target !== target && !scrolledThere)) {
      const by = offset(target);
      if (by === null) return;
      const rolling = performance.now() - moved.current < 400;
      const near = !!was && !rolling && Math.abs(by) < box.clientHeight * 2 && !calm();
      top.current = { key: target, into: 0 };
      gliding.current = near && Math.abs(by) > 1;
      box.scrollTo({ top: box.scrollTop + by, behavior: near ? 'smooth' : 'auto' });
      if (was) held.current = target;
      settle.current?.();
      if (!rolling) return;
      // A list that is still rolling would carry on from the new place: hold it until the browser has let go.
      box.style.overflowY = 'hidden';
      let frames = 3;
      const release = () => {
        if (frames-- > 0) window.requestAnimationFrame(release);
        else box.style.overflowY = '';
      };
      window.requestAnimationFrame(release);
    } else if (top.current && !gliding.current) {
      const by = offset(top.current.key);
      if (by !== null && Math.abs(by + top.current.into) > 1) box.scrollTop += by + top.current.into;
    }
  }, [ref, target, jump, fromMs, shown.weeks, content]);

  useEffect(() => {
    const box = ref.current?.querySelector<HTMLElement>('.agenda');
    if (!box) return;
    let raf = 0;
    let idle: number | undefined;
    let touches = 0;

    /** leads back to the held day, true if it was there already */
    const pinned = () => {
      const day = box.querySelector(`[data-day="${held.current}"]`);
      const by = day ? day.getBoundingClientRect().top - box.getBoundingClientRect().top : 0;
      const end = by > 0 && box.scrollHeight - box.scrollTop - box.clientHeight < 2;
      if (Math.abs(by) <= 1 || end) return true;
      box.scrollTop += by;
      return false;
    };
    const read = () => {
      raf = 0;
      if (gliding.current) return;
      if (held.current) {
        pinned();
        return;
      }
      const edge = box.getBoundingClientRect().top;
      const day = [...box.querySelectorAll<HTMLElement>('[data-day]')].find((d) => d.getBoundingClientRect().bottom > edge + 40);
      const key = day?.dataset.day;
      if (!day || !key) return;
      top.current = { key, into: edge - day.getBoundingClientRect().top };
      const { shown: s, loaded: l, target: t, onDay: tell } = now.current;
      if (key !== t) tell(key);
      if (box.scrollHeight - box.scrollTop - box.clientHeight < box.clientHeight * 2) {
        const room = l.weeks - weeksBetween(l.from, s.from);
        const weeks = Math.min(room, s.weeks + AFTER);
        if (weeks > s.weeks) setShown({ from: s.from, weeks });
      }
    };
    const rest = () => {
      window.clearTimeout(idle);
      if (touches) return;
      gliding.current = false;
      if (held.current) {
        if (!pinned()) return;
        held.current = null;
        read();
      }
      const { shown: s, loaded: l, week: w } = now.current;
      const before = weeksBetween(l.from, s.from);
      if ((box.scrollTop < box.clientHeight * 3 && before > 0) || s.weeks > MOST) setShown(weeksAround(w, l));
    };
    const wait = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(rest, 160);
    };
    const onScroll = () => {
      moved.current = performance.now();
      if (!raf) raf = window.requestAnimationFrame(read);
      wait();
    };
    const onTouch = (e: TouchEvent) => {
      touches = e.touches.length;
      if (touches) {
        gliding.current = false;
        held.current = null;
      }
      wait();
    };
    const onWheel = () => {
      gliding.current = false;
      held.current = null;
    };
    settle.current = wait;
    const passive = { passive: true } as const;
    box.addEventListener('scroll', onScroll, passive);
    box.addEventListener('wheel', onWheel, passive);
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) box.addEventListener(type, onTouch, passive);
    return () => {
      settle.current = null;
      window.clearTimeout(idle);
      if (raf) window.cancelAnimationFrame(raf);
      box.removeEventListener('scroll', onScroll);
      box.removeEventListener('wheel', onWheel);
      for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) box.removeEventListener(type, onTouch);
    };
  }, [ref]);

  return useMemo(() => ({ from: new Date(fromMs), days: shown.weeks * 7 }), [fromMs, shown.weeks]);
}
