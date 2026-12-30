import { useEffect, useRef } from 'react';
import { drawDust } from './dust';

/** Keeps a canvas dusty. `look` changes with style and mode: the dust is drawn in the text colour. */
export function useDust(level: number, seed: string, look: string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(() => drawDust(el, level, seed));
    observer.observe(el);
    return () => observer.disconnect();
  }, [level, seed, look]);
  return canvas;
}
