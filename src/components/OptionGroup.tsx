import { useVisibleChoice } from './useVisibleChoice';
import { useCallback, useLayoutEffect, useState, type ReactNode } from 'react';

export interface OptionGroupItem<T extends string | number> {
  value: T;
  label: ReactNode;
}

/**
 * Shared accessible single-choice segmented option picker enforcing DESIGN_SYSTEM §2 & DS-07:
 * - Always uses `role="radiogroup"` / `role="radio"` / `aria-checked` and `type="button"`
 * - Neutral elevated sliding thumb matching `<ViewTabs>` across all 8 styles × light/dark
 * - Never collapses to underline tabs on phones (stays compact & tactile inside forms/cards)
 */
export function OptionGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'small',
  className = '',
}: {
  options: readonly OptionGroupItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: 'default' | 'small';
  className?: string;
}) {
  const listRef = useVisibleChoice(value, options.length);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLButtonElement>('button.active');
    if (!active) {
      setThumb(null);
      return;
    }
    setThumb({ left: active.offsetLeft, width: active.offsetWidth });
  }, [listRef]);

  useLayoutEffect(() => {
    measure();
    const raf = requestAnimationFrame(() => setReady(true));
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(raf);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [listRef, measure, value, options.length]);

  const cls = ['opt-group', size === 'small' ? 'small' : '', ready ? 'opt-group-ready' : '', className].filter(Boolean).join(' ');
  return (
    <div ref={listRef} className={cls} role="radiogroup" aria-label={label}>
      {thumb && thumb.width > 0 && (
        <span className="opt-group-thumb" aria-hidden style={{ transform: `translateX(${thumb.left}px)`, width: `${thumb.width}px` }} />
      )}
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            className={`opt-group-btn${active ? ' active' : ''}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
