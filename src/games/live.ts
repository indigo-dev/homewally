import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';

/*
 * The running result of the round on screen. A tiny store of its own: a new point must move one face on
 * the rail, not render the whole module (and the game with it) again.
 */

export interface Live {
  board: string;
  value: number;
}
type Listener = (now: Live | null, before: Live | null) => void;

let live: Live | null = null;
const listeners = new Set<Listener>();

export function setLive(next: Live | null) {
  if (live?.board === next?.board && live?.value === next?.value) return;
  const before = live;
  live = next;
  listeners.forEach((fn) => fn(next, before));
}

export function onLive(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const useLive = () =>
  useSyncExternalStore(
    onLive,
    () => live,
    () => null,
  );

/** Every game reports its running result here; `null` as board: this round is not ranked (duel, setup). */
export function useLiveScore(board: string | null, value: number) {
  useLayoutEffect(() => setLive(board === null ? null : { board, value }), [board, value]);
  useEffect(() => () => setLive(null), []);
}
