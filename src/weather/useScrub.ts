import { useEffect, useRef, useState, type RefObject } from 'react';

const START = 6;
const EDGE = 44;

/**
 * Drag through the hours of the strip. On a wide board a finger can start anywhere; where the strip shows
 * only a part of the day, swiping keeps scrolling it and only the marked hour can be dragged.
 */
export function useScrub(
  strip: RefObject<HTMLDivElement | null>,
  count: number,
  onScrub: ((pos: number, done: boolean) => void) | undefined,
) {
  const [wide, setWide] = useState(false);
  const report = useRef(onScrub);
  useEffect(() => {
    report.current = onScrub;
  });
  const enabled = !!onScrub;
  useEffect(() => {
    const el = strip.current;
    const grid = el?.querySelector<HTMLElement>('.wx-tl-grid');
    if (!el || !grid || !enabled || !count) return;
    let id: number | null = null;
    let from = { x: 0, y: 0 };
    let x = 0;
    let dragging = false;
    let frame = 0;
    const all = () => el.clientWidth >= grid.scrollWidth * 0.6;
    const pos = () => {
      const box = grid.getBoundingClientRect();
      return Math.max(0, Math.min(count - 1, ((x - box.left) / Math.max(1, box.width)) * count - 0.5));
    };
    const roll = () => {
      const box = el.getBoundingClientRect();
      const over = x > box.right - EDGE ? x - (box.right - EDGE) : x < box.left + EDGE ? x - (box.left + EDGE) : 0;
      if (over) {
        const before = el.scrollLeft;
        el.scrollLeft += Math.max(-9, Math.min(9, over / 4));
        if (el.scrollLeft !== before) report.current?.(pos(), false);
      }
      frame = requestAnimationFrame(roll);
    };
    const down = (e: PointerEvent) => {
      const col = e.target instanceof Element ? e.target.closest('.wx-tl-col') : null;
      if (e.button !== 0 || !col || id !== null) return;
      if (e.pointerType === 'touch' && !all() && !col.classList.contains('on')) return;
      id = e.pointerId;
      from = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      x = e.clientX;
      if (!dragging) {
        if (Math.abs(x - from.x) < START || Math.abs(x - from.x) < Math.abs(e.clientY - from.y)) return;
        dragging = true;
        // The click that follows belongs to the drag, not to the hour under the finger.
        grid.setPointerCapture(e.pointerId);
        frame = requestAnimationFrame(roll);
      }
      report.current?.(pos(), false);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!dragging) return;
      dragging = false;
      cancelAnimationFrame(frame);
      report.current?.(pos(), true);
    };
    const observer = new ResizeObserver(() => setWide(all()));
    observer.observe(el);
    grid.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      grid.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [strip, count, enabled]);
  return wide;
}
