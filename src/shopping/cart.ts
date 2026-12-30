import { useMemo, useSyncExternalStore } from 'react';
import type { ListEntry } from '../lib/shopping';

/** After this long without checking anything off, the shopping trip is over and the cart is empty again. */
export const TRIP_MS = 3 * 60 * 60 * 1000;

interface Checked {
  scope: number;
  entry: ListEntry;
}

/** What was checked off on this device during the current trip. Only in memory: the list itself holds the truth. */
let cart: readonly Checked[] = [];
let tripEnd: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: readonly Checked[]) {
  cart = next;
  listeners.forEach((fn) => fn());
}

export function putInCart(scope: number, entry: ListEntry): void {
  // Another list (e.g. the family's instead of the own one) starts another trip.
  set([...cart.filter((c) => c.scope === scope), { scope, entry }]);
  clearTimeout(tripEnd);
  tripEnd = setTimeout(() => set([]), TRIP_MS);
}

export function takeOutOfCart(entry: ListEntry): void {
  if (cart.some((c) => c.entry === entry)) set(cart.filter((c) => c.entry !== entry));
}

export const cartNow = () => cart;

export function useCart(scope: number): ListEntry[] {
  const all = useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, cartNow);
  return useMemo(() => all.filter((c) => c.scope === scope).map((c) => c.entry), [all, scope]);
}
