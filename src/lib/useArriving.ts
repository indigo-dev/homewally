import { useEffect, useLayoutEffect, useState } from 'react';

const still = () => typeof window === 'undefined' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** How long a Wapp counts as just opened. */
const ARRIVING_MS = 900;
let again: (() => void) | undefined;

/** Marks `.app` while a Wapp opens, see arriving.css. Mount it next to the Wapp, so that it waits for its code. */
export function Arrival({ wapp }: { wapp: string }) {
  useLayoutEffect(() => {
    const app = document.querySelector<HTMLElement>('.app');
    if (!app) return;
    let id = 0;
    const start = () => {
      window.clearTimeout(id);
      app.dataset.arriving = wapp;
      id = window.setTimeout(() => delete app.dataset.arriving, ARRIVING_MS);
    };
    again = start;
    start();
    return () => {
      window.clearTimeout(id);
      delete app.dataset.arriving;
      if (again === start) again = undefined;
    };
  }, [wapp]);
  return null;
}

/** The actual content came only now, for example behind a PIN. */
export const arriveNow = () => again?.();

/** True for the first moment after a Wapp was opened. Tabs and new data never bring it back. */
export function useArriving(ms = 1000): boolean {
  const [arriving, setArriving] = useState(() => !still());
  useEffect(() => {
    const id = window.setTimeout(() => setArriving(false), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  return arriving;
}

/** Runs once from 0 to 1 after opening, for drawings that grow. Stands at 1 with reduced motion. */
export function useGrowing(ms = 600): number {
  const [share, setShare] = useState(() => (still() ? 1 : 0));
  useEffect(() => {
    let id = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = still() ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
      setShare(1 - (1 - t) ** 3);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [ms]);
  return share;
}
