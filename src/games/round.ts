import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { t } from '../i18n';
import { accentInk, relativeLuminance } from '../lib/colors';
import { useStore } from '../store';
import type { Scope } from './leaderboard';

export type Phase = 'setup' | 'playing' | 'result';
export type Side = 'left' | 'right';
export interface Round {
  paused: boolean;
  phase: Phase;
  setPhase: (phase: Phase) => void;
  pause: () => void;
  leave: () => void;
  /** the round was opened from the records, and leaving leads back there */
  fromRecords: boolean;
  /** who plays, and which records the rail compares with */
  player: string;
  scope: Scope;
  /** true once after "play" or "again": the setup page then starts the round by itself */
  takeAuto: () => boolean;
  /** plays again – as the next person if one is given */
  again: (restart: () => void, player?: string) => void;
  /** who sits next to the player, if there is somebody */
  next?: { id: string; name: string };
  rival: string;
  setRival: (id: string) => void;
  /** names on the left and right of a duel, and how often each of them has won since they sat down */
  names: [string, string];
  tally: [number, number];
  countWin: (side: Side) => void;
}
export const RoundContext = createContext<Round | null>(null);

/** The two names of a duel; without a round around it simply the sides. */
export function useDuelNames(): [string, string] {
  return useContext(RoundContext)?.names ?? [t('games.duel.left'), t('games.duel.right')];
}

/** The colours of the two at the table. Without a person (guest, tablet) the game takes its own. */
export function useDuelColors(solo: boolean): [string | undefined, string | undefined] {
  const round = useContext(RoundContext);
  const { members } = useStore();
  const of = (id?: string) => members.find((m) => m.id === id)?.color;
  const left = of(round?.player);
  const right = solo ? undefined : of(round?.rival);
  return [left, right === left ? undefined : right];
}

/** A person's colour, lifted where the playing field is dark so that it stays easy to see. */
export const litColor = (color: string, field: string) => (relativeLuminance(field) < 0.2 ? accentInk(color, true) : color);

export function useRound(started: boolean, finished: boolean) {
  const round = useContext(RoundContext);
  const setPhase = round?.setPhase;
  const takeAuto = round?.takeAuto;
  useLayoutEffect(() => {
    // the wish to start at once is used up as soon as something runs
    if (started) takeAuto?.();
    setPhase?.(!started ? 'setup' : finished ? 'result' : 'playing');
  }, [started, finished, setPhase, takeAuto]);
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
