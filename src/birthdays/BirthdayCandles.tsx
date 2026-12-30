import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { LifeYear } from '../lib/birthdays';
import { haptic } from '../lib/haptics';

/** Widest distance between two candles; a long life moves them closer together. */
const MAX_STEP = 56;

/**
 * One candle per year of life. Before the birthday a finger moves along the years; on the day itself the candles burn
 * and the same movement blows them out. Buttons and arrow keys next to it do the same.
 */
export function BirthdayCandles({
  years,
  color,
  selected,
  lit,
  out,
  spark,
  label,
  valueText,
  onSelect,
  onBlow,
}: {
  years: readonly LifeYear[];
  color?: string;
  selected: number;
  /** the birthday is today */
  lit: boolean;
  /** candles that no longer burn, by index */
  out: ReadonlySet<number>;
  spark: boolean;
  label: string;
  valueText: string;
  onSelect: (index: number) => void;
  onBlow: (indexes: number[]) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const n = years.length;
  const burning = lit && out.size < n;

  const indexAt = (x: number) => {
    const box = row.current!.getBoundingClientRect();
    const step = Math.min(box.width / n, MAX_STEP);
    return Math.max(0, Math.min(n - 1, Math.round((x - box.left - box.width / 2) / step + (n - 1) / 2)));
  };
  const touch = (event: PointerEvent<HTMLDivElement>, first: boolean) => {
    const index = indexAt(event.clientX);
    const from = first || last.current === null ? index : last.current;
    if (burning) {
      const hit: number[] = [];
      for (let i = Math.min(from, index); i <= Math.max(from, index); i++) if (!out.has(i)) hit.push(i);
      if (hit.length) {
        haptic('tap');
        onBlow(hit);
      }
      // The flames lean away from the hand and swing back.
      row.current!.style.setProperty('--lean', `${Math.max(-28, Math.min(28, event.movementX * 3))}deg`);
      clearTimeout(settle.current);
      settle.current = setTimeout(() => row.current?.style.setProperty('--lean', '0deg'), 90);
    } else if (index !== selected) {
      haptic('tap');
      onSelect(index);
    }
    last.current = index;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const to = {
      ArrowLeft: selected - 1,
      ArrowDown: selected - 1,
      ArrowRight: selected + 1,
      ArrowUp: selected + 1,
      Home: 0,
      End: n - 1,
    }[event.key];
    if (to === undefined || burning) return;
    event.preventDefault();
    onSelect(Math.max(0, Math.min(n - 1, to)));
  };

  return (
    <div
      ref={row}
      className={`bday-candles ${lit ? 'lit' : ''} ${spark ? 'spark' : ''}`}
      style={{ '--n': n, ...(color ? { '--c': color } : {}) } as CSSProperties}
      {...(burning || n === 1
        ? { role: 'img', 'aria-label': label }
        : {
            role: 'slider',
            tabIndex: 0,
            'aria-label': label,
            'aria-valuemin': 1,
            'aria-valuemax': n,
            'aria-valuenow': selected + 1,
            'aria-valuetext': valueText,
            onKeyDown,
          })}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        touch(event, true);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) touch(event, false);
      }}
      onPointerUp={() => {
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
    >
      {years.map((year, i) => (
        <span
          key={i}
          className={`bday-candle ${n > 20 && year.age && year.age % 10 === 0 ? 'decade' : ''} ${i === n - 1 ? 'new' : ''} ${
            i === selected && !burning ? 'on' : ''
          } ${out.has(i) ? 'out' : ''}`}
          style={{ '--i': i } as CSSProperties}
          aria-hidden
        >
          <i>
            <b />
          </i>
        </span>
      ))}
    </div>
  );
}
