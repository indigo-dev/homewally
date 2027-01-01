import { useSyncExternalStore } from 'react';
import { DEFAULT_SYMBOL_SET, type SymbolSet } from './symbols';

/**
 * The symbol set of this device, outside the React tree: symbols also appear where no provider is mounted
 * (error page, isolated previews).
 */
let current: SymbolSet = DEFAULT_SYMBOL_SET;
const listeners = new Set<() => void>();

export function setSymbolChoice(set: SymbolSet) {
  if (set === current) return;
  current = set;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const snapshot = () => current;

export const useSymbolChoice = () => useSyncExternalStore(subscribe, snapshot, snapshot);
