import { useEffect, useState } from 'react';
import { remainingSecondsOf } from './store';
import type { ActiveTimer } from './types';

/** Current time, renewed exactly when the shown second of the timer changes and not more often. */
export function useCountdown(timer: ActiveTimer | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (!timer || (timer.paused && !timer.done)) return;
      const rest = timer.done ? 0 : (remainingSecondsOf(timer, at) * 1000) % 1000;
      id = window.setTimeout(tick, (rest || 1000) + 8);
    };
    tick();
    return () => window.clearTimeout(id);
  }, [timer]);
  return now;
}
