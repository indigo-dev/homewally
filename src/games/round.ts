import { createContext, useContext, useLayoutEffect, useState } from 'react';

export type Phase = 'setup' | 'playing' | 'result';
export const RoundContext = createContext<{
  paused: boolean;
  phase: Phase;
  setPhase: (phase: Phase) => void;
  pause: () => void;
  leave: () => void;
} | null>(null);

export function useRound(started: boolean, finished: boolean) {
  const round = useContext(RoundContext);
  const setPhase = round?.setPhase;
  useLayoutEffect(() => {
    setPhase?.(!started ? 'setup' : finished ? 'result' : 'playing');
  }, [started, finished, setPhase]);
  return round?.paused ?? false;
}

/** Only active time advances. In-flight gem cascades wait for the same clock. */
export function useGameClock(paused: boolean) {
  const [clock] = useState(createGameClock);
  useLayoutEffect(() => {
    clock.setPaused(paused);
    return () => clock.cancel();
  }, [clock, paused]);
  return clock;
}

export function createGameClock() {
  let stopped: number | undefined;
  let offset = 0;
  let pending: { until: number; resolve: () => void } | undefined;
  let timer: number | undefined;
  const now = () => (stopped ?? performance.now()) - offset;
  function cancel() {
    window.clearTimeout(timer);
  }
  function schedule() {
    if (!pending || stopped !== undefined) return;
    const task = pending;
    timer = window.setTimeout(
      () => {
        pending = undefined;
        task.resolve();
      },
      Math.max(0, task.until - now()),
    );
  }
  return {
    now,
    cancel,
    setPaused(paused: boolean) {
      cancel();
      if (paused) stopped ??= performance.now();
      else if (stopped !== undefined) {
        offset += performance.now() - stopped;
        stopped = undefined;
      }
      schedule();
    },
    sleep(ms: number) {
      return new Promise<void>((resolve) => {
        pending = { until: now() + ms, resolve };
        schedule();
      });
    },
  };
}
