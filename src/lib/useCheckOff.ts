import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { haptic } from './haptics';
import { playSound, withSoundMuted } from './sounds';

/** Standard duration (ms) of the satisfying check-off celebration before an item leaves or re-sorts. */
export const CHECK_OFF_MS = 440;

/**
 * Shared check-off coordinator used across Wapps and Dashboard widgets:
 * - Plays haptic + sound immediately on tap (0 ms latency, no delayed audio).
 * - Exposes `isCompleting(id)` so the UI plays a calm, elastic check-pop / glow animation (~440 ms).
 * - Commits the actual store mutation via `withSoundMuted` so there is never a duplicate chime.
 * - Respects `prefers-reduced-motion: reduce` (0 ms delay, immediate commit).
 */
export function useCheckOff(delayMs = CHECK_OFF_MS) {
  const [completing, setCompleting] = useState<ReadonlySet<string>>(() => new Set());
  const lastTap = useRef<{ id: string; when: number } | null>(null);
  const timers = useRef(new Map<string, () => void>());

  // A view change may shorten the animation, never cancel a user's action.
  useLayoutEffect(() => {
    const pending = timers.current;
    const finish = () => {
      for (const run of [...pending.values()]) run();
    };
    window.addEventListener('pagehide', finish);
    return () => {
      window.removeEventListener('pagehide', finish);
      finish();
    };
  }, []);

  const trigger = useCallback(
    (id: string, commit: () => void, opts?: { sound?: 'todoDone' | 'shopPop' }) => {
      const when = performance.now();
      if (timers.current.has(id) || (lastTap.current?.id === id && when - lastTap.current.when < 350)) return;
      lastTap.current = { id, when };
      const sound = opts?.sound ?? 'todoDone';
      haptic(sound === 'todoDone' ? 'match' : 'tap');
      playSound(sound);

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || delayMs <= 0;
      const timer = reduced ? undefined : window.setTimeout(() => run(), delayMs);
      const run = () => {
        window.clearTimeout(timer);
        timers.current.delete(id);
        setCompleting((cur) => {
          if (!cur.has(id)) return cur;
          const next = new Set(cur);
          next.delete(id);
          return next;
        });
        try {
          const result: unknown = withSoundMuted(commit);
          if (result instanceof Promise) void result.catch(reportCheckFailure);
        } catch {
          reportCheckFailure();
        }
      };

      if (reduced) {
        run();
        return;
      }

      setCompleting((cur) => {
        const next = new Set(cur);
        next.add(id);
        return next;
      });
      timers.current.set(id, run);
    },
    [delayMs],
  );

  const isCompleting = useCallback((id: string) => completing.has(id), [completing]);
  return { trigger, isCompleting, completing };
}

export function reportCheckFailure() {
  window.dispatchEvent(new Event('hw-check-failed'));
}
