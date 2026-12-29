import { useLayoutEffect, useRef } from 'react';
// Scroll only this strip. A manual swipe is preserved until selection or dimensions change.
export function useVisibleChoice(value: string | number | undefined, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const edges = () => {
      el.toggleAttribute('data-more-left', el.scrollLeft > 1);
      el.toggleAttribute('data-more-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    const active = el.querySelector<HTMLElement>('[aria-checked=true],[aria-pressed=true]');
    function reveal() {
      if (!el) return;
      if (active) {
        const box = el.getBoundingClientRect(),
          a = active.getBoundingClientRect();
        const gap = Math.min(12, Math.max(0, (box.width - a.width) / 2));
        if (a.left < box.left + gap) el.scrollLeft += a.left - box.left - gap;
        else if (a.right > box.right - gap) el.scrollLeft += a.right - box.right + gap;
      }
      edges();
    }
    reveal();
    const ro = new ResizeObserver(reveal);
    ro.observe(el);
    if (active) ro.observe(active);
    el.addEventListener('scroll', edges, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', edges);
    };
  }, [value, count]);
  return ref;
}
