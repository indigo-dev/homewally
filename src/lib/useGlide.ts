import { useLayoutEffect, useRef, type RefObject } from 'react';

const STILL = '(prefers-reduced-motion: reduce)';

/**
 * Lets everything marked with `data-glide` move to its new place when `layout` changes, and fades in what is new.
 * The places are noted after every render: a cleanup would come too late, the page has changed by then.
 */
export function useGlide(room: RefObject<HTMLElement | null>, layout: string, ms = 420) {
  const places = useRef(new Map<string, DOMRect>());
  const seen = useRef(layout);
  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    const before = places.current;
    const now = new Map<string, DOMRect>();
    const parts = [...el.querySelectorAll<HTMLElement>('[data-glide]')];
    for (const part of parts) now.set(part.dataset.glide!, part.getBoundingClientRect());
    places.current = now;
    if (seen.current === layout) return;
    seen.current = layout;
    if (window.matchMedia?.(STILL).matches) return;
    for (const part of parts) {
      if (!part.animate) continue;
      const to = now.get(part.dataset.glide!)!;
      const from = before.get(part.dataset.glide!);
      if (!to.width || !to.height) continue;
      if (!from?.width) {
        part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-out' });
        continue;
      }
      // things that only move keep their shape, `data-glide-size` also grows
      const grow = part.dataset.glideSize !== undefined;
      const dx = grow ? from.left - to.left : from.left + from.width / 2 - to.left - to.width / 2;
      const dy = grow ? from.top - to.top : from.top + from.height / 2 - to.top - to.height / 2;
      const scale = grow ? ` scale(${from.width / to.width}, ${from.height / to.height})` : '';
      part.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)${scale}`, transformOrigin: grow ? '0 0' : '50% 50%' },
          { transform: 'none', transformOrigin: grow ? '0 0' : '50% 50%' },
        ],
        { duration: ms, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
      );
    }
  });
}
