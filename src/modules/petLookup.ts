import { useMemo, useSyncExternalStore } from 'react';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, useMiniApps } from './miniAppsStore';

export interface PetLookupEntry {
  id: string;
  name: string;
  species: string;
  icon: string;
  /** Optional YYYY-MM-DD birth or adoption date */
  birthDate?: string;
}

export interface PetLookupProvider {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => readonly PetLookupEntry[];
}

const EMPTY: readonly PetLookupEntry[] = [];
let provider: PetLookupProvider | null = null;
const registryListeners = new Set<() => void>();

/** Registers a decoupled read-only pet lookup provider (used by Birthdays without importing Pets). */
export function registerPetLookup(next: PetLookupProvider | null): void {
  provider = next;
  registryListeners.forEach((fn) => fn());
}

function subscribe(listener: () => void): () => void {
  registryListeners.add(listener);
  const offProvider = provider?.subscribe(listener);
  return () => {
    registryListeners.delete(listener);
    offProvider?.();
  };
}

function getSnapshot(): readonly PetLookupEntry[] {
  return provider ? provider.getSnapshot() : EMPTY;
}

/**
 * Returns live pet entries when the Pets Wapp is installed/enabled, or an empty array otherwise.
 */
export function usePetLookup(): readonly PetLookupEntry[] {
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const enabled = isBuiltInMiniAppEnabled('pets', miniApps, schoolEnabled, true);
  const entries = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => (enabled ? entries : EMPTY), [enabled, entries]);
}
