import { useCallback, useEffect, useRef, useState } from 'react';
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
  const timers = useRef<Map<string, number>>(new Map());

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  const trigger = useCallback(
    (id: string, commit: () => void, opts?: { sound?: 'todoDone' | 'shopPop' }) => {
      if (timers.current.has(id)) return;
      const sound = opts?.sound ?? 'todoDone';
      haptic(sound === 'todoDone' ? 'match' : 'tap');
      playSound(sound);

      const run = () => {
        timers.current.delete(id);
        setCompleting((cur) => {
          if (!cur.has(id)) return cur;
          const next = new Set(cur);
          next.delete(id);
          return next;
        });
        withSoundMuted(commit);
      };

      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced || delayMs <= 0) {
        run();
        return;
      }

      setCompleting((cur) => {
        const next = new Set(cur);
        next.add(id);
        return next;
      });
      timers.current.set(id, window.setTimeout(run, delayMs));
    },
    [delayMs],
  );

  const isCompleting = useCallback((id: string) => completing.has(id), [completing]);
  return { trigger, isCompleting, completing };
}
