import { useEffect, useRef, type RefObject } from 'react';
import type { Scene } from '../lib/weatherScene';
import { createSkyWindow, type SkyWindow } from './skyWindow';

/** The living pane behind the reading (skyWindow.ts). Purely visual: the text next to it says the same. */
export function SkyCanvas({ scene, dragging, skyRef }: { scene: Scene; dragging: boolean; skyRef: RefObject<SkyWindow | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const win = createSkyWindow(canvas, host, matchMedia('(prefers-reduced-motion: reduce)').matches);
    skyRef.current = win;
    const strip = host.querySelector<HTMLElement>('.wx-nc');
    const measure = () => {
      if (strip) win.ledge(strip.offsetTop, strip.offsetLeft, strip.offsetLeft + strip.offsetWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    measure();
    return () => {
      observer.disconnect();
      win.dispose();
      skyRef.current = null;
    };
  }, [skyRef]);
  useEffect(() => {
    // While a finger drags through the day the timeline drives the window itself.
    if (!dragging) skyRef.current?.show(scene);
  }, [scene, dragging, skyRef]);
  return <canvas ref={ref} className="wx-sky" aria-hidden />;
}
