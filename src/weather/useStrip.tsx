import { useLayoutEffect, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';

/** Keep the selected item in view on a date change or rotation. Never scroll the page. */
export function useStrip(active: number, kind: 'days' | 'hours' | 'places', count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || active < 0) return;
    const update = () => {
      const before = el.scrollLeft > 1,
        after = el.scrollWidth - el.scrollLeft - el.clientWidth > 1;
      setEdges((before ? 1 : 0) + (after ? 2 : 0));
    };
    const show = () => {
      const item = el.querySelectorAll('button')[active];
      if (item) {
        const box = item.getBoundingClientRect(),
          frame = el.getBoundingClientRect();
        if (box.left < frame.left || box.right > frame.right) {
          el.scrollLeft += box.left - frame.left - (frame.width - box.width) / 2;
        }
      }
      update();
    };
    show();
    const ro = new ResizeObserver(show);
    ro.observe(el);
    if (kind === 'places') el.querySelectorAll('button').forEach((button) => ro.observe(button));
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [active, count, kind]);
  const arrow = (dir: -1 | 1) => {
    const prev = dir === -1;
    const label =
      kind === 'hours'
        ? prev
          ? t('weather.earlierHours')
          : t('weather.laterHours')
        : kind === 'days'
          ? prev
            ? t('weather.earlierDays')
            : t('weather.laterDays')
          : t('weather.places');
    return (
      <button
        type="button"
        className="wx-step"
        disabled={!(edges & (prev ? 1 : 2))}
        aria-label={label}
        onClick={() => {
          const el = ref.current;
          if (el)
            el.scrollBy({
              left: dir * el.clientWidth * 0.9,
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            });
        }}
      >
        <GlyphIcon name={prev ? 'wappLeft' : 'wappRight'} glyph={prev ? '‹' : '›'} />
      </button>
    );
  };
  return { ref, edges, arrow };
}
