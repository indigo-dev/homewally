import { useMemo, useSyncExternalStore } from 'react';
import type { BuiltInModuleId } from '../lib/moduleIds';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, miniAppsStore, useMiniApps, type ToggleableBuiltInId } from './miniAppsStore';

export type CoreShoppingCategoryId =
  'produce' | 'bakery' | 'dairy' | 'meat' | 'pantry' | 'breakfast' | 'drinks' | 'frozen' | 'care' | 'household' | 'other';

/** Open category ID: core grocery departments plus any custom categories contributed by Mini-App plugins (e.g. `'school'`). */
export type ShoppingCategoryId = CoreShoppingCategoryId | (string & {});

export interface ExternalShoppingCategory {
  id: string;
  label: string;
  short: string;
  icon: string;
  color: string;
  sourceModuleId: BuiltInModuleId;
}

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
 * dynamically contribute custom categories and/or items to the Shopping collector while active.
 */
export interface ShoppingCatalogProvider {
  moduleId: BuiltInModuleId;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => unknown;
  getItems: () => ExternalShoppingItem[];
  /** Optional custom categories plugged into Shopping (e.g. School supplies department). */
  getCategories?: () => ExternalShoppingCategory[];
}

/**
 * Standardized write capability registered by the Shopping Mini-App (or a future replacement).
 * Other Mini-Apps talk only to this sink, never directly importing `src/lib/shopping.ts`.
 */
export interface ShoppingSink {
  moduleId: ToggleableBuiltInId;
  saved?: () => Promise<boolean>;
  canWrite?: () => boolean;
  acceptsExternal?: () => boolean;
  subscribe?: (fn: () => void) => () => void;
  addItem: (itemId: string, qty?: number) => boolean | void;
  /** Adds a named item directly (creates a family-synced `f-` item or local custom item when no catalog ID matches). Returns the added shopping item ID. */
  addNamedItem?: (name: string, qty?: number, meta?: { emoji?: string; cat?: ShoppingCategoryId }) => string | null;
  removeItem?: (itemId: string) => boolean | void;
  isOnList: (itemId: string) => boolean;
  /** Look of an item in Shopping (own symbol, department) and how many are on the list. */
  describeItem?: (itemId: string, cat?: ShoppingCategoryId) => ShoppingItemLook;
  /** Resolves a grocery name to an existing core/custom Shopping catalog item ID (prevents duplicates & keeps exact icons). */
  resolveItemId?: (name: string) => string | null;
  /** Fires whenever an item is checked off as bought in Shopping. */
  onItemChecked?: (listener: (itemId: string, qty: number) => void) => () => void;
  /** Fires whenever a previously checked-off item is restored (Undo) back onto the list. */
  onItemRestored?: (listener: (itemId: string, qty: number) => void) => () => void;
}

export interface ShoppingItemLook {
  emoji?: string;
  cat?: { icon: string; color: string };
  qty: number;
}

const catalogProviders = new Map<BuiltInModuleId, ShoppingCatalogProvider>();
const listeners = new Set<() => void>();
const checkedListeners = new Set<(itemId: string, qty: number) => void>();
const restoredListeners = new Set<(itemId: string, qty: number) => void>();
let activeSink: ShoppingSink | null = null;
let offActiveChecked: (() => void) | undefined;
let offActiveRestored: (() => void) | undefined;
let sinkVersion = 0;
let offActiveSinkSub: (() => void) | undefined;

export function registerShoppingCatalogProvider(provider: ShoppingCatalogProvider): void {
  catalogProviders.set(provider.moduleId, provider);
  listeners.forEach((fn) => fn());
}

export function registerShoppingSink(sink: ShoppingSink): void {
  offActiveChecked?.();
  offActiveRestored?.();
  offActiveSinkSub?.();
  activeSink = sink;
  sinkVersion += 1;
  offActiveSinkSub = sink.subscribe?.(() => {
    sinkVersion += 1;
    listeners.forEach((fn) => fn());
  });
  offActiveChecked = sink.onItemChecked?.((itemId, qty) => {
    checkedListeners.forEach((fn) => fn(itemId, qty));
  });
  offActiveRestored = sink.onItemRestored?.((itemId, qty) => {
    restoredListeners.forEach((fn) => fn(itemId, qty));
  });
  listeners.forEach((fn) => fn());
}

export function getShoppingCatalogProviders(): ShoppingCatalogProvider[] {
  return [...catalogProviders.values()];
}

export function isShoppingSinkAvailable(state = miniAppsStore.get()): boolean {
  return activeSink !== null && activeSink.canWrite?.() !== false && isBuiltInMiniAppEnabled(activeSink.moduleId, state, true, true);
}

export function shoppingSinkSaved() {
  return activeSink?.saved?.() ?? Promise.resolve(true);
}
export function addToShoppingSink(itemId: string, qty = 1): boolean {
  if (!activeSink || !isShoppingSinkAvailable() || !itemId || !Number.isSafeInteger(qty) || qty < 1) return false;
  return activeSink.addItem(itemId, qty) !== false;
}

export function addNamedToShoppingSink(name: string, qty = 1, meta?: { emoji?: string; cat?: ShoppingCategoryId }): string | null {
  if (!activeSink?.addNamedItem || !isShoppingSinkAvailable() || !name.trim() || !Number.isSafeInteger(qty) || qty < 1) return null;
  return activeSink.addNamedItem(name.trim(), qty, meta);
}

export function acceptsExternalShoppingItems(): boolean {
  return activeSink !== null && activeSink.acceptsExternal?.() !== false;
}

export function subscribeShoppingItemChecked(listener: (itemId: string, qty: number) => void): () => void {
  checkedListeners.add(listener);
  return () => {
    checkedListeners.delete(listener);
  };
}

export function subscribeShoppingItemRestored(listener: (itemId: string, qty: number) => void): () => void {
  restoredListeners.add(listener);
  return () => {
    restoredListeners.delete(listener);
  };
}

export function useShoppingSinkVersion(): number {
  return useSyncExternalStore(
    subscribeSink,
    () => sinkVersion,
    () => sinkVersion,
  );
}

export function removeFromShoppingSink(itemId: string): boolean {
  if (!activeSink?.removeItem || !isShoppingSinkAvailable()) return false;
  return activeSink.removeItem(itemId) !== false;
}

export function resolveShoppingItemId(name: string): string | null {
  if (!activeSink?.resolveItemId) return null;
  return activeSink.resolveItemId(name);
}

export function isItemOnShoppingSink(itemId: string): boolean {
  if (!activeSink || !isBuiltInMiniAppEnabled(activeSink.moduleId, miniAppsStore.get(), true, true)) return false;
  return activeSink.isOnList(itemId);
}

export function describeShoppingItem(itemId: string, cat?: ShoppingCategoryId): ShoppingItemLook {
  return activeSink?.describeItem?.(itemId, cat) ?? { qty: 0 };
}

/** Reactive hook: true when a Shopping sink is registered and enabled in Mini-Apps. */
function subscribeSink(fn: () => void) {
  listeners.add(fn);
  const off = activeSink?.subscribe?.(fn);
  return () => {
    listeners.delete(fn);
    off?.();
  };
}
export function useHasShoppingSink(external = false): boolean {
  const miniApps = useMiniApps();
  return useSyncExternalStore(
    subscribeSink,
    () => isShoppingSinkAvailable(miniApps) && (!external || activeSink?.acceptsExternal?.() !== false),
  );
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

export function shoppingCatalogExtras(miniApps = miniAppsStore.get(), schoolEnabled = configStore.get().settings.schoolEnabled) {
  return [...catalogProviders.values()].flatMap((p) =>
    isBuiltInMiniAppEnabled(p.moduleId, miniApps, schoolEnabled, true) ? p.getItems() : [],
  );
}

/** Collects dynamic pantry items from all enabled Mini-App catalog providers. */
export function useShoppingCatalogExtras(): ExternalShoppingItem[] {
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const version = useSyncExternalStore(subscribeAll, getSnapshotTick, getSnapshotTick);

  return useMemo(() => {
    void version;
    return shoppingCatalogExtras(miniApps, schoolEnabled);
  }, [miniApps, schoolEnabled, version]);
}

/** Collects dynamic custom categories contributed by enabled Mini-App catalog providers. */
export function useShoppingCategoryExtras(): ExternalShoppingCategory[] {
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const version = useSyncExternalStore(subscribeAll, getSnapshotTick, getSnapshotTick);

  return useMemo(() => {
    void version;
    const seen = new Set<string>();
    const out: ExternalShoppingCategory[] = [];
    for (const p of catalogProviders.values()) {
      if (!p.getCategories || !isBuiltInMiniAppEnabled(p.moduleId, miniApps, schoolEnabled, true)) continue;
      for (const cat of p.getCategories()) {
        if (seen.has(cat.id)) continue;
        seen.add(cat.id);
        out.push(cat);
      }
    }
    return out;
  }, [miniApps, schoolEnabled, version]);
}
