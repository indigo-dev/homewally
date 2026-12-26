import catalog from './familyCatalog.json';
import type { ListEntry } from './shoppingTypes';

export type ShoppingRole = 'reader' | 'editor' | 'admin';
export interface FamilySnapshot {
  readonly role: ShoppingRole;
  readonly list: ListEntry[];
}

/** commit accepts a draft. Await saved before giving feedback for journal-backed changes. */
export interface FamilyShopping {
  get(): FamilySnapshot;
  subscribe(listener: () => void): () => void;
  draft?: () => ListEntry[] | undefined;
  saved?: () => Promise<boolean>;
  commit(expected: FamilySnapshot, list: ListEntry[]): boolean;
}

const products = new Set(catalog);
export const namedProduct = (id: string) => /^f-[a-f0-9]{32}$/.test(id);
export const pilotItem = (id: string) => products.has(id) || namedProduct(id);
export function validFamilyList(list: ListEntry[]) {
  const ids = new Set<string>();
  for (const entry of list) {
    if (
      !entry ||
      !pilotItem(entry.itemId) ||
      (namedProduct(entry.itemId)
        ? !entry.label?.trim() || entry.label.length > 80 || /\p{Cc}/u.test(entry.label)
        : entry.label !== undefined) ||
      entry.demo ||
      ids.has(entry.itemId) ||
      !Number.isSafeInteger(entry.qty) ||
      entry.qty < 1 ||
      entry.qty > 99 ||
      !Number.isSafeInteger(entry.addedAt) ||
      entry.addedAt < 0
    )
      return false;
    ids.add(entry.itemId);
  }
  return true;
}
export const writable = (role: ShoppingRole) => role === 'editor' || role === 'admin';

/** Simulates an independent household and remote changes without any network or storage. */
export function localFamilyShopping(initial: FamilySnapshot) {
  const listeners = new Set<() => void>();
  function snapshot({ role, list }: FamilySnapshot): FamilySnapshot {
    if ((!writable(role) && role !== 'reader') || !validFamilyList(list)) throw Error('Invalid family snapshot');
    const entries = list.map((entry) => Object.freeze({ ...entry }));
    Object.freeze(entries);
    return Object.freeze({ role, list: entries });
  }
  let state = snapshot(initial);
  function receive(next: FamilySnapshot) {
    state = snapshot(next);
    listeners.forEach((fn) => fn());
  }
  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    receive,
    commit(expected: FamilySnapshot, list: ListEntry[]) {
      if (expected !== state || !writable(state.role) || !validFamilyList(list)) return false;
      receive({ role: state.role, list });
      return true;
    },
  };
}
