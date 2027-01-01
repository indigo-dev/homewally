import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { calm } from '../lib/flight';
import { openRowOffset, rowAt, rowHeight, rowTop, type TapeShape } from '../lib/tapeShape';

const WEEK_MS = 7 * 86_400_000;
/** Weeks from the end of the tape at which it is quietly extended. */
const EDGE = 6;
export const UNFOLD_MS = 340;
export const UNFOLD_EASE = 'cubic-bezier(.22,.9,.3,1)';

interface Tape {
  ref: RefObject<HTMLDivElement | null>;
  /** start of the week that belongs at the top */
  first: Date;
  /** rows above `first` and rows in total */
  before: number;
  total: number;
  shape: TapeShape;
  /** start of the open week, also when it is no longer on the tape */
  openWeek: number | null;
  viewH: number;
  /** changes when the tape has to go to `first` */
  jump: number;
  onShift?: (weeks: number) => void;
  onLive?: (weeks: number) => void;
}

/**
 * The endless band of weeks. Scrolling is left to the browser alone; React only hears about it when another
 * week reaches the top, and the tape is extended only after it has come to rest.
 *
 * Opening a week sets the new heights at once. What is seen moving are finished pictures of the rows
 * (transform only), so it stays smooth on slow tablets, too.
 *
 * Returns `prepare`, to be called right before a change that should be seen moving.
 */
export function useWeekTape({ ref, first, before, total, shape, openWeek, viewH, jump, onShift, onLive }: Tape): () => void {
  const firstMs = first.getTime();
  const calls = useRef({ onShift, onLive });
  const now = useRef({ shape, before, total, viewH });
  useLayoutEffect(() => {
    calls.current = { onShift, onLive };
  });

  /** what is at the top: row and how far it is scrolled in */
  const keep = useRef({ row: before, into: 0 });
  const last = useRef<{ shape: TapeShape; firstMs: number; jump: number; openWeek: number | null } | null>(null);
  const shifted = useRef<number | null>(null);
  const live = useRef(0);
  const start = useRef<{ scroll: number; ghost: HTMLElement | null } | null>(null);

  const prepare = useCallback(() => {
    const el = ref.current;
    if (!el || calm()) return;
    const open = el.querySelector<HTMLElement>('.ov-row.is-open');
    const ghost = (open?.cloneNode(true) as HTMLElement | undefined) ?? null;
    start.current = { scroll: el.scrollTop, ghost };
  }, [ref]);

  const { base, openIdx, openH } = shape;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || viewH <= 0) return;
    const next: TapeShape = { base, openIdx, openH };
    now.current = { shape: next, before, total, viewH };
    const prev = last.current;
    const from = start.current;
    start.current = null;
    last.current = { shape: next, firstMs, jump, openWeek };
    const moved = prev ? Math.round((firstMs - prev.firstMs) / WEEK_MS) : 0;
    const own = moved !== 0 && shifted.current === moved;
    shifted.current = null;

    let top: number;
    if (!prev || prev.jump !== jump || (moved !== 0 && !own)) top = rowTop(next, before);
    else if (prev.openWeek !== openWeek && openIdx >= 0) {
      const was = rowTop(prev.shape, openIdx + moved) - (from?.scroll ?? el.scrollTop);
      top = rowTop(next, openIdx) - openRowOffset(was, next, viewH);
    } else {
      const row = keep.current.row - moved;
      top = rowTop(next, row) + Math.min(keep.current.into, rowHeight(next, row) - 1);
    }
    el.scrollTop = Math.max(0, top);
    const y = el.scrollTop;
    const row = rowAt(next, y);
    keep.current = { row, into: y - rowTop(next, row) };
    if (row - before !== live.current) {
      live.current = row - before;
      calls.current.onLive?.(live.current);
    }

    if (!prev || !from) return;
    const rows = el.querySelectorAll<HTMLElement>(':scope > .ov-row');
    const running: Animation[] = [];
    rows.forEach((node, i) => {
      const old = i + moved;
      if (old < 0 || old >= total) return;
      const a = rowTop(prev.shape, old) - from.scroll;
      const b = rowTop(next, i) - y;
      const seen = (t: number, h: number) => t < viewH && t + h > 0;
      if (Math.abs(a - b) < 1 || !(seen(a, rowHeight(prev.shape, old)) || seen(b, rowHeight(next, i)))) return;
      running.push(
        node.animate([{ transform: `translateY(${a - b}px)` }, { transform: 'none' }], { duration: UNFOLD_MS, easing: UNFOLD_EASE }),
      );
    });
    if (!running.length) return;
    el.classList.add('is-moving');
    const { ghost } = from;
    if (ghost && prev.shape.openIdx >= 0) {
      ghost.classList.add('ov-ghost');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      ghost.style.top = `${rowTop(prev.shape, prev.shape.openIdx) - from.scroll + y}px`;
      el.append(ghost);
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: UNFOLD_MS * 0.8, fill: 'forwards' });
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      ghost?.remove();
      el.classList.remove('is-moving');
    };
    void Promise.allSettled(running.map((a) => a.finished)).then(finish);
    return () => {
      running.forEach((a) => a.cancel());
      finish();
    };
  }, [ref, firstMs, before, total, base, openIdx, openH, openWeek, viewH, jump]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let touches = 0;
    let raf = 0;
    let idle: number | undefined;

    const settle = () => {
      window.clearTimeout(idle);
      const { shape: s, before: b, total: n, viewH: h } = now.current;
      if (touches > 0 || h <= 0) return;
      const row = rowAt(s, el.scrollTop);
      const bottom = rowAt(s, el.scrollTop + h);
      if (row >= EDGE && bottom < n - EDGE) return;
      keep.current = { row, into: el.scrollTop - rowTop(s, row) };
      if (row === b) return;
      shifted.current = row - b;
      live.current = 0;
      calls.current.onShift?.(row - b);
    };
    const wait = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(settle, 220);
    };
    const read = () => {
      raf = 0;
      const { shape: s, before: b } = now.current;
      const y = el.scrollTop;
      const row = rowAt(s, y);
      keep.current = { row, into: y - rowTop(s, row) };
      if (row - b === live.current) return;
      live.current = row - b;
      calls.current.onLive?.(row - b);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(read);
      wait();
    };
    const onTouch = (e: TouchEvent) => {
      touches = e.touches.length;
      if (touches) window.clearTimeout(idle);
      else wait();
    };
    const passive = { passive: true } as const;
    el.addEventListener('scroll', onScroll, passive);
    el.addEventListener('scrollend', settle, passive);
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) el.addEventListener(type, onTouch, passive);
    return () => {
      window.clearTimeout(idle);
      if (raf) window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', settle);
      for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) el.removeEventListener(type, onTouch);
    };
  }, [ref]);

  return prepare;
}
