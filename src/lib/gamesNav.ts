import type { GameId } from '../games/store';

/*
 * Lets other parts of the app (the voice control) open a specific game directly inside GamesModule.
 * A request waits here until GamesModule is mounted (or delivers immediately if already open).
 */

let pending: GameId | null = null;
const listeners = new Set<(id: GameId) => void>();

function deliver() {
  if (!pending || !listeners.size) return;
  const id = pending;
  pending = null;
  listeners.forEach((fn) => fn(id));
}

export function requestGame(gameId: GameId) {
  pending = gameId;
  deliver();
}

/** GamesModule listens here; a request made before mount arrives right away. */
export function onGameRequest(fn: (gameId: GameId) => void): () => void {
  listeners.add(fn);
  deliver();
  return () => listeners.delete(fn);
}
