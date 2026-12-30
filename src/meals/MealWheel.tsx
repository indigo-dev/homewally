import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { calm } from '../lib/flight';

export interface WheelDay {
  key: string;
  label: string;
  date: string;
  /** what is planned; a free day is only its name */
  dish?: ReactNode;
}

/** where the mark sits in the list: above the middle, as mostly the coming days matter (see --mark in meal-plan.css) */
const MARK = 0.32;

/** The days roll through a fixed mark. Whatever rests in it is shown large next to the list. */
export function MealWheel({
  days,
  value,
  ariaLabel,
  onChange,
  onOpen,
}: {
  days: readonly WheelDay[];
  value: string;
  ariaLabel: string;
  onChange: (key: string) => void;
  /** tap on the day that already rests in the mark */
  onOpen: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);
  /** the day in the mark, also between two renders */
  const here = useRef(value);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  }, [onChange]);

  const roll = useCallback((key: string, smooth: boolean) => {
    const el = list.current;
    const row = el?.querySelector<HTMLElement>(`[data-day="${key}"]`);
    if (!el || !row) return false;
    el.scrollTo({
      top: row.offsetTop + row.offsetHeight / 2 - el.clientHeight * MARK,
      behavior: smooth && !calm() ? 'smooth' : 'instant',
    });
    return true;
  }, []);

  /** Written straight to the elements, so that scrolling only renders when another day arrives. */
  const follow = useCallback(() => {
    const el = list.current;
    if (!el?.clientHeight) return;
    const middle = el.scrollTop + el.clientHeight * MARK;
    let best: HTMLElement | undefined;
    let least = Infinity;
    for (const row of el.children as Iterable<Element> as Iterable<HTMLElement>) {
      const off = Math.abs(row.offsetTop + row.offsetHeight / 2 - middle);
      row.style.setProperty('--away', Math.min(1, off / (el.clientHeight * (1 - MARK))).toFixed(2));
      if (off < least) {
        least = off;
        best = row;
      }
    }
    if (!best) return;
    mark.current?.style.setProperty('height', `${best.offsetHeight}px`);
    const key = best.dataset.day!;
    if (key === here.current) return;
    here.current = key;
    report.current(key);
  }, []);

  const keys = days.map((d) => d.key).join();
  useLayoutEffect(() => {
    if (!roll(here.current, false)) list.current?.scrollTo({ top: 0, behavior: 'instant' });
    follow();
  }, [keys, roll, follow]);
  // Chosen elsewhere, e.g. "Heute"
  useEffect(() => {
    if (value !== here.current) roll(value, true);
  }, [value, roll]);

  // A day grows once something is planned: it stays in the mark meanwhile.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const sizes = new Map<Element, number>();
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const { target } of entries) {
        const height = (target as HTMLElement).offsetHeight;
        const before = sizes.get(target);
        sizes.set(target, height);
        changed ||= before !== undefined && before !== height;
      }
      if (!changed) return;
      roll(here.current, false);
      follow();
    });
    observer.observe(el);
    for (const row of el.children) observer.observe(row);
    return () => observer.disconnect();
  }, [keys, roll, follow]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return (
    <div className="meal-wheel">
      <span className="meal-wheel-mark" ref={mark} aria-hidden />
      <ul
        ref={list}
        aria-label={ariaLabel}
        onScroll={() => {
          cancelAnimationFrame(frame.current);
          frame.current = requestAnimationFrame(follow);
        }}
      >
        {days.map(({ key, label, date, dish }) => (
          <li key={key} data-day={key} className={dish ? 'planned' : undefined}>
            <button
              type="button"
              aria-current={key === value || undefined}
              onFocus={() => {
                if (key !== here.current) roll(key, true);
              }}
              onClick={() => (key === here.current ? onOpen() : roll(key, true))}
            >
              <span className="meal-wheel-day">
                <strong>{label}</strong>
                <small>{date}</small>
              </span>
              {dish}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
