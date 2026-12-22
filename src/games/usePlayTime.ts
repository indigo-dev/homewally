import { useLayoutEffect } from 'react';
import { addPlaySeconds, remainingSeconds, type GamesSettings } from './store';

/** Flush partial intervals when a round stops. Never charge setup, results or time in the background. */
export function usePlayTime(running: boolean, settings: GamesSettings, played: number) {
  useLayoutEffect(() => {
    if (!running) return;
    const start = new Date();
    const before = performance.now();
    const midnight = new Date(start);
    midnight.setHours(24, 0, 0, 0);
    const left = remainingSeconds(settings, start, played);
    const budget = Math.min(left * 1000, midnight.getTime() - start.getTime());
    let flushed = false;
    function flush() {
      if (flushed) return;
      flushed = true;
      const ms = Math.min(budget, performance.now() - before);
      if (ms > 0) addPlaySeconds(ms / 1000, start);
    }
    const timer = window.setTimeout(flush, Math.ceil(Math.min(budget, left <= 60 ? 1000 : Math.min(10000, (left - 60) * 1000))));
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [running, settings, played]);
}
