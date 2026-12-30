import type { PinboardNote } from '../lib/pinboard';

/** Notes that already introduced themselves. Lives as long as the app is open. */
const greeted = new Set<string>();

/** Notes written since the app was opened, here or on another device, that nobody has seen on the board yet. */
export function takeNewNotes(visible: readonly PinboardNote[], since = performance.timeOrigin): string[] {
  const fresh = visible.filter((n) => n.createdAt > since && !greeted.has(n.id)).map((n) => n.id);
  for (const id of fresh) greeted.add(id);
  return fresh;
}
