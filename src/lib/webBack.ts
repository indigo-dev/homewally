import { useEffect, useRef, useState } from 'react';

const depthOf = (state: unknown): number => {
  const depth = (state as { hwBack?: unknown } | null)?.hwBack;
  return typeof depth === 'number' && depth > 0 ? depth : 0;
};

/**
 * Browser and PWA back button on phones: keeps one history entry per open step (view, overlay), so going back
 * closes the latest step and only leaves the app from the overview.
 * `level` is the number of steps that can be undone; `onBack` undoes one.
 */
export function useWebBack(level: number, onBack: () => void): void {
  const pushed = useRef<number | null>(null);
  const adjusting = useRef(false);
  const back = useRef(onBack);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    back.current = onBack;
  });

  useEffect(() => {
    let timer = 0;
    const onPop = (e: PopStateEvent) => {
      const depth = depthOf(e.state);
      const before = pushed.current ?? 0;
      pushed.current = depth;
      if (adjusting.current) adjusting.current = false;
      else if (depth < before) back.current();
      // Compare again once closing animations are over: an inner step or a guarded view may still be open.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTick((n) => n + 1), 400);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  useEffect(() => {
    if (adjusting.current) return;
    try {
      pushed.current ??= depthOf(window.history.state);
      if (level < pushed.current) {
        adjusting.current = true;
        window.history.go(level - pushed.current);
        return;
      }
      while (pushed.current < level) {
        window.history.pushState({ hwBack: pushed.current + 1 }, '');
        pushed.current += 1;
      }
    } catch {
      // history can be blocked in embedded contexts
    }
  }, [level, tick]);
}
