import { useLayoutEffect, useRef, type RefObject } from 'react';
import { calm } from './flight';

/**
 * Lets heads (`data-head`) hop from where they were to where they are now, whenever `key` changes.
 * With a `[data-door]` in the same frame, whoever changes sides (`data-place`) goes through it.
 */
export function useHops(root: RefObject<HTMLElement | null>, key: string) {
  const before = useRef(new Map<string, { x: number; y: number; place?: string }>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const door = el.querySelector<HTMLElement>('[data-door]');
    const next = new Map<string, { x: number; y: number; place?: string }>();
    for (const head of el.querySelectorAll<HTMLElement>('[data-head]')) {
      const id = head.dataset.head!;
      const at = { x: head.offsetLeft, y: head.offsetTop, place: head.dataset.place };
      const from = before.current.get(id);
      next.set(id, at);
      const dx = from ? from.x - at.x : 0;
      const dy = from ? from.y - at.y : 0;
      if ((!dx && !dy) || calm()) continue;
      const through = door && from?.place !== at.place && (from?.place === 'in' || at.place === 'in');
      const middle = through
        ? { x: door.offsetLeft - at.x - head.offsetWidth / 2, y: door.offsetTop + door.offsetHeight - at.y - head.offsetHeight }
        : { x: dx * 0.45, y: dy * 0.45 - (dy ? 20 : 0) };
      head.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${middle.x}px, ${middle.y}px)`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: through ? 560 : 340, easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)' },
      );
    }
    before.current = next;
  }, [root, key]);
}
