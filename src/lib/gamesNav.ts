import type { GameId } from '../games/store';

/*
 * Lets other parts of the app (the voice control) open a specific game directly inside GamesModule.
 * A request waits here until GamesModule is mounted (or delivers immediately if already open).
 */

let hasPending = false;
type GameTarget = GameId | 'records' | null;
let pending: { target: GameTarget; player?: string } = { target: null };
type GameListener = (id: GameTarget, player?: string) => void;
const listeners = new Set<GameListener>();

function deliver() {
  if (!hasPending || !listeners.size) return;
  const { target, player } = pending;
  hasPending = false;
  pending = { target: null };
  listeners.forEach((fn) => fn(target, player));
}

export function requestGame(gameId: GameTarget, player?: string) {
  hasPending = true;
  pending = { target: gameId, player };
  deliver();
}

/** GamesModule listens here; a request made before mount arrives right away. */
export function onGameRequest(fn: GameListener): () => void {
  listeners.add(fn);
  deliver();
  return () => listeners.delete(fn);
}
