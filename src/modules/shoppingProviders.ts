import { useMemo, useSyncExternalStore } from 'react';
import type { BuiltInModuleId } from '../components/ModuleNav';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, miniAppsStore, useMiniApps, type ToggleableBuiltInId } from './miniAppsStore';

export type ShoppingCategoryId =
  'produce' | 'bakery' | 'dairy' | 'meat' | 'pantry' | 'breakfast' | 'drinks' | 'frozen' | 'care' | 'household' | 'other';

export interface ExternalShoppingItem {
  /** Deterministic ID prefixed by source (e.g. `ext:meds:<id>`), never colliding with built-in/custom IDs */
  id: string;
  name: string;
  emoji: string;
  cat: ShoppingCategoryId;
  sourceModuleId: BuiltInModuleId;
}

/**
 * Standardized contract for Mini-Apps (e.g. Medications, School Supplies, Meal Plan) that
 * dynamically contribute items to the Shopping pantry while they are active.
 */
export interface ShoppingCatalogProvider {
  moduleId: BuiltInModuleId;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => unknown;
  getItems: () => ExternalShoppingItem[];
}

/**
 * Standardized write capability registered by the Shopping Mini-App (or a future replacement).
 * Other Mini-Apps talk only to this sink, never directly importing `src/lib/shopping.ts`.
 */
export interface ShoppingSink {
  moduleId: ToggleableBuiltInId;
  addItem: (itemId: string, qty?: number) => void;
  isOnList: (itemId: string) => boolean;
}

const catalogProviders = new Map<BuiltInModuleId, ShoppingCatalogProvider>();
const listeners = new Set<() => void>();
let activeSink: ShoppingSink | null = null;

export function registerShoppingCatalogProvider(provider: ShoppingCatalogProvider): void {
  catalogProviders.set(provider.moduleId, provider);
  listeners.forEach((fn) => fn());
}

export function registerShoppingSink(sink: ShoppingSink): void {
  activeSink = sink;
  listeners.forEach((fn) => fn());
}

export function getShoppingCatalogProviders(): ShoppingCatalogProvider[] {
  return [...catalogProviders.values()];
}

export function isShoppingSinkAvailable(state = miniAppsStore.get()): boolean {
  return activeSink !== null && isBuiltInMiniAppEnabled(activeSink.moduleId, state, true, true);
}

export function addToShoppingSink(itemId: string, qty = 1): boolean {
  if (!activeSink || !isShoppingSinkAvailable()) return false;
  activeSink.addItem(itemId, qty);
  return true;
}

export function isItemOnShoppingSink(itemId: string): boolean {
  if (!activeSink || !isShoppingSinkAvailable()) return false;
  return activeSink.isOnList(itemId);
}

/** Reactive hook: true when a Shopping sink is registered and enabled in Mini-Apps. */
export function useHasShoppingSink(): boolean {
  const miniApps = useMiniApps();
  return activeSink !== null && isBuiltInMiniAppEnabled(activeSink.moduleId, miniApps, true, true);
}

function subscribeAll(listener: () => void): () => void {
  listeners.add(listener);
  const unsubs = [...catalogProviders.values()].map((p) => p.subscribe(listener));
  return () => {
    listeners.delete(listener);
    unsubs.forEach((u) => u());
  };
}

let tick = 0;
const lastSnaps = new Map<string, unknown>();
function getSnapshotTick(): number {
  let changed = false;
  for (const p of catalogProviders.values()) {
    const snap = p.getSnapshot();
    if (lastSnaps.get(p.moduleId) !== snap) {
      lastSnaps.set(p.moduleId, snap);
      changed = true;
    }
  }
  if (changed) tick += 1;
  return tick;
}

/** Collects dynamic pantry items from all enabled Mini-App catalog providers. */
export function useShoppingCatalogExtras(): ExternalShoppingItem[] {
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const version = useSyncExternalStore(subscribeAll, getSnapshotTick, getSnapshotTick);

  return useMemo(() => {
    void version;
    const out: ExternalShoppingItem[] = [];
    for (const p of catalogProviders.values()) {
      if (!isBuiltInMiniAppEnabled(p.moduleId, miniApps, schoolEnabled, true)) continue;
      out.push(...p.getItems());
    }
    return out;
  }, [miniApps, schoolEnabled, version]);
}
