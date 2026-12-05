import { useMemo, useSyncExternalStore } from 'react';
import type { CalEvent, DateRange } from '../types';
import type { BuiltInModuleId } from '../components/ModuleNav';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, useMiniApps } from './miniAppsStore';
import { useLanguage } from '../i18n';

/**
 * Standardized contract for self-contained Mini-Apps that contribute events to the Calendar.
 * When a Mini-App is disabled in Settings -> Mini-Apps, its calendar events automatically disappear.
 */
export interface MiniAppCalendarProvider {
  /** Built-in Mini-App ID that owns these calendar events */
  moduleId: BuiltInModuleId;
  /** Subscribe to store changes that affect expanded events */
  subscribe: (listener: () => void) => () => void;
  /** Returns a snapshot reference that changes whenever the underlying store changes */
  getSnapshot: () => unknown;
  /** Expands current store data into calendar events overlapping `range` */
  expand: (range: DateRange) => CalEvent[];
}

const providers = new Map<BuiltInModuleId, MiniAppCalendarProvider>();
const registryListeners = new Set<() => void>();

/** Registers (or replaces) a Mini-App calendar event provider. */
export function registerCalendarProvider(provider: MiniAppCalendarProvider): void {
  providers.set(provider.moduleId, provider);
  registryListeners.forEach((fn) => fn());
}

/** Returns all currently registered Mini-App calendar providers (useful for tests). */
export function getCalendarProviders(): MiniAppCalendarProvider[] {
  return [...providers.values()];
}

function subscribeAll(listener: () => void): () => void {
  registryListeners.add(listener);
  const unsubs = [...providers.values()].map((p) => p.subscribe(listener));
  return () => {
    registryListeners.delete(listener);
    unsubs.forEach((u) => u());
  };
}

let cachedSig = '';
let cachedTick = 0;
function getCombinedTick(): number {
  let sig = `${providers.size}:`;
  for (const p of providers.values()) {
    const snap = p.getSnapshot();
    sig += `${p.moduleId}=${Array.isArray(snap) ? snap.length : typeof snap};`;
  }
  // Also bump whenever any snapshot reference changes
  if (sig !== cachedSig) {
    cachedSig = sig;
    cachedTick += 1;
  }
  return cachedTick;
}

// Track exact snapshot references so in-place array length edits still trigger re-render
const lastSnaps = new Map<string, unknown>();
function getSnapshotTick(): number {
  let changed = false;
  for (const p of providers.values()) {
    const snap = p.getSnapshot();
    if (lastSnaps.get(p.moduleId) !== snap) {
      lastSnaps.set(p.moduleId, snap);
      changed = true;
    }
  }
  if (changed) cachedTick += 1;
  return getCombinedTick();
}

/**
 * React hook used by the Calendar (`useEvents`) to collect events from all enabled Mini-App providers.
 */
export function useMiniAppCalendarEvents(range: DateRange): CalEvent[] {
  const language = useLanguage();
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const tick = useSyncExternalStore(subscribeAll, getSnapshotTick, getSnapshotTick);

  return useMemo(() => {
    void tick;
    void language;
    const out: CalEvent[] = [];
    for (const p of providers.values()) {
      if (!isBuiltInMiniAppEnabled(p.moduleId, miniApps, schoolEnabled, true)) continue;
      const expanded = p.expand(range);
      if (expanded.length) out.push(...expanded);
    }
    return out;
  }, [miniApps, schoolEnabled, tick, range, language]);
}
