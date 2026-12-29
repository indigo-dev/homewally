import { publicDemo } from '../lib/publicDemo';
import { isRecord, persisted, storage, usePersisted } from '../lib/persisted';
import { capabilities } from '../native/platform';
import { bundledWapp, loadBundledWapp } from '../wapps/catalog';
import type { MiniAppManifest, MiniAppPermission } from './manifest';
import type { WidgetSnapshot } from './sdk';

export type ToggleableBuiltInId =
  | 'pinboard'
  | 'shopping'
  | 'birthdays'
  | 'meds'
  | 'waste'
  | 'cycle'
  | 'meals'
  | 'training'
  | 'study'
  | 'timer'
  | 'departures'
  | 'finance'
  | 'prepping'
  | 'cleaning'
  | 'reminders'
  | 'pets'
  | 'health'
  | 'flatshare'
  | 'weather'
  | 'frame';
export const TOGGLEABLE_BUILTIN_IDS: readonly ToggleableBuiltInId[] = [
  'pinboard',
  'shopping',
  'birthdays',
  'meds',
  'waste',
  'cycle',
  'meals',
  'training',
  'study',
  'timer',
  'departures',
  'finance',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
  'flatshare',
  'weather',
  'frame',
];
/** Specialized Mini-Apps that start disabled on fresh installs until enabled or activated via a Persona Template. */
const DEFAULT_DISABLED_BUILTINS: ReadonlySet<ToggleableBuiltInId> = new Set([
  'meds',
  'waste',
  'cycle',
  'meals',
  'training',
  'study',
  'timer',
  'departures',
  'finance',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
  'flatshare',
]);

export interface InstalledMiniApp {
  manifest: MiniAppManifest;
  enabled: boolean;
  installedAt: number;
  grantedPermissions: MiniAppPermission[];
  source: 'bundled';
}

export interface MiniAppsState {
  /** Per-built-in-mini-app enable flags (`timetable` & `games` continue using `settings.schoolEnabled` & `fc.games.enabled`). */
  builtInEnabled: Partial<Record<ToggleableBuiltInId, boolean>>;
  /** Optional per-built-in-mini-app member allowlist (omitted = all household members, [] = nobody). */
  builtInMembers?: Partial<Record<ToggleableBuiltInId, string[]>>;
  installed: InstalledMiniApp[];
}

const VALID_ID = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const DB_NAME = 'homewally-miniapps';
const MAX_STATE_JSON_CHARS = 512 * 1024;

function parseInstalled(raw: unknown): InstalledMiniApp | null {
  if (!isRecord(raw) || !isRecord(raw.manifest)) return null;
  const entry = typeof raw.manifest.id === 'string' && bundledWapp(raw.manifest.id);
  if (!entry) return null;
  const { manifest } = entry;
  const trustedSource = raw.source === 'catalog' || raw.source === 'bundled';
  const permsRaw = trustedSource && Array.isArray(raw.grantedPermissions) ? raw.grantedPermissions : [];
  const granted = manifest.permissions.filter((p) => permsRaw.includes(p));
  if (!granted.includes('storage')) granted.unshift('storage');
  return {
    manifest,
    enabled: trustedSource && raw.enabled !== false,
    installedAt: typeof raw.installedAt === 'number' && Number.isFinite(raw.installedAt) ? raw.installedAt : 0,
    grantedPermissions: granted,
    source: 'bundled',
  };
}

export function parseMiniAppsState(raw: unknown): MiniAppsState {
  const r = isRecord(raw) ? raw : {};
  const builtInEnabled: Partial<Record<ToggleableBuiltInId, boolean>> = {};
  if (isRecord(r.builtInEnabled)) {
    for (const id of TOGGLEABLE_BUILTIN_IDS) {
      if (typeof r.builtInEnabled[id] === 'boolean') builtInEnabled[id] = r.builtInEnabled[id] as boolean;
    }
  }
  const builtInMembers: Partial<Record<ToggleableBuiltInId, string[]>> = {};
  if (isRecord(r.builtInMembers)) {
    for (const id of TOGGLEABLE_BUILTIN_IDS) {
      const list = r.builtInMembers[id];
      if (Array.isArray(list)) {
        const clean = [...new Set(list.filter((x): x is string => typeof x === 'string' && x.length > 0))];
        builtInMembers[id] = clean;
      }
    }
  }
  const installed: InstalledMiniApp[] = [];
  const seen = new Set<string>();
  let hadLegacyStudyTimer = false;
  if (Array.isArray(r.installed)) {
    for (const item of r.installed) {
      if (isRecord(item) && isRecord(item.manifest) && item.manifest.id === 'study-timer' && item.enabled !== false) {
        hadLegacyStudyTimer = true;
      }
      const parsed = parseInstalled(item);
      if (parsed && !seen.has(parsed.manifest.id)) {
        seen.add(parsed.manifest.id);
        installed.push(parsed);
      }
    }
  }
  if (hadLegacyStudyTimer && builtInEnabled.timer === undefined) {
    builtInEnabled.timer = true;
  }
  return Object.keys(builtInMembers).length > 0 ? { builtInEnabled, builtInMembers, installed } : { builtInEnabled, installed };
}

export const miniAppsStore = persisted<MiniAppsState>('fc.miniapps', parseMiniAppsState);
export const useMiniApps = () => usePersisted(miniAppsStore);

/** Intersects global `selectedIds` with a built-in Wapp's configured participant list (`builtInMembers[id]`). */
export function effectiveMiniAppMemberIds(miniApps: MiniAppsState, id: ToggleableBuiltInId, selectedIds: Set<string>): Set<string> {
  const allowed = miniApps.builtInMembers?.[id];
  if (!allowed) return selectedIds;
  const allowSet = new Set(allowed);
  if (selectedIds.size === 0) return allowSet;
  const both = [...selectedIds].filter((x) => allowSet.has(x));
  return both.length > 0 ? new Set(both) : allowSet;
}

/** Returns only the family members enabled for a built-in Wapp (or all members if unscoped). */
export function scopedMiniAppMembers<T extends { id: string }>(
  miniApps: MiniAppsState,
  id: ToggleableBuiltInId,
  members: readonly T[],
): T[] {
  const allowed = miniApps.builtInMembers?.[id];
  if (!allowed) return [...members];
  const allowSet = new Set(allowed);
  const filtered = members.filter((m) => allowSet.has(m.id));
  return filtered;
}

export function setBuiltInMiniAppEnabled(id: ToggleableBuiltInId, enabled: boolean) {
  miniAppsStore.set((cur) => ({
    ...cur,
    builtInEnabled: { ...cur.builtInEnabled, [id]: enabled },
  }));
}

export function setBuiltInMiniAppMembers(id: ToggleableBuiltInId, memberIds: string[] | undefined) {
  miniAppsStore.set((cur) => {
    const next = { ...(cur.builtInMembers ?? {}) };
    if (memberIds !== undefined) next[id] = [...new Set(memberIds.filter(Boolean))];
    else delete next[id];
    return Object.keys(next).length > 0
      ? { ...cur, builtInMembers: next }
      : { builtInEnabled: cur.builtInEnabled, installed: cur.installed };
  });
}

export function pruneMiniAppsMember(memberId: string) {
  miniAppsStore.set((cur) => {
    if (!cur.builtInMembers) return cur;
    let changed = false;
    const next: Partial<Record<ToggleableBuiltInId, string[]>> = {};
    for (const [k, list] of Object.entries(cur.builtInMembers) as [ToggleableBuiltInId, string[] | undefined][]) {
      if (!list) continue;
      const filtered = list.filter((id) => id !== memberId);
      if (filtered.length !== list.length) changed = true;
      next[k] = filtered;
    }
    if (!changed) return cur;
    return Object.keys(next).length > 0
      ? { ...cur, builtInMembers: next }
      : { builtInEnabled: cur.builtInEnabled, installed: cur.installed };
  });
}

export function isBuiltInMiniAppEnabled(id: string, state: MiniAppsState, schoolEnabled: boolean, gamesEnabled: boolean): boolean {
  if (id === 'dashboard' || id === 'calendar' || id === 'myday') return true;
  if (id === 'apps') return capabilities.appLauncher;
  if (id === 'timetable') return schoolEnabled;
  if (id === 'games') return gamesEnabled;
  if ((TOGGLEABLE_BUILTIN_IDS as readonly string[]).includes(id)) {
    const stored = state.builtInEnabled[id as ToggleableBuiltInId];
    return stored !== undefined ? stored : !DEFAULT_DISABLED_BUILTINS.has(id as ToggleableBuiltInId);
  }
  return true;
}

/* ---------------- per-mini-app widget snapshots */

function parseWidgetSnapshot(raw: unknown): WidgetSnapshot | null {
  if (!isRecord(raw)) return null;
  const out: WidgetSnapshot = {};
  if (typeof raw.metric === 'string') out.metric = raw.metric.slice(0, 24);
  if (typeof raw.unit === 'string') out.unit = raw.unit.slice(0, 16);
  if (typeof raw.label === 'string') out.label = raw.label.slice(0, 64);
  if (typeof raw.badge === 'string') out.badge = raw.badge.slice(0, 24);
  if (typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)) out.updatedAt = raw.updatedAt;
  if (Array.isArray(raw.items)) {
    out.items = raw.items
      .filter((x): x is Record<string, unknown> => isRecord(x) && typeof x.text === 'string' && x.text.trim().length > 0)
      .slice(0, 8)
      .map((x) => ({
        text: String(x.text).slice(0, 80),
        ...(typeof x.done === 'boolean' ? { done: x.done } : {}),
        ...(typeof x.meta === 'string' ? { meta: x.meta.slice(0, 24) } : {}),
      }));
  }
  return out;
}

export const miniAppWidgetStore = persisted<Record<string, WidgetSnapshot>>('fc.miniapps.widgets', (raw) => {
  if (!isRecord(raw)) return {};
  const out: Record<string, WidgetSnapshot> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!VALID_ID.test(k)) continue;
    const snap = parseWidgetSnapshot(v);
    if (snap) out[k] = snap;
  }
  return out;
});
export const useMiniAppWidgets = () => usePersisted(miniAppWidgetStore);

export function updateMiniAppWidget(id: string, raw: unknown) {
  const snap = parseWidgetSnapshot(raw);
  if (!snap) return;
  snap.updatedAt = Date.now();
  miniAppWidgetStore.set((cur) => ({ ...cur, [id]: snap }));
}

/* ---------------- isolated per-mini-app storage (`fc.miniapp.<id>`) */

const stateKey = (id: string) => `fc.miniapp.${id}`;

const FORBIDDEN_STATE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function readMiniAppState(id: string): Record<string, unknown> {
  if (!VALID_ID.test(id)) return {};
  const parsed = storage.read(stateKey(id));
  return isRecord(parsed) ? parsed : {};
}

export function writeMiniAppStateKey(id: string, key: string, value: unknown): void {
  if (!VALID_ID.test(id)) throw new Error('Invalid mini-app id.');
  if (FORBIDDEN_STATE_KEYS.has(key)) throw new Error('Invalid storage key.');
  const cur = readMiniAppState(id);
  const next = { ...cur, [key]: value };
  const serialized = JSON.stringify(next);
  if (serialized.length > MAX_STATE_JSON_CHARS) {
    throw new Error('Mini-app storage limit exceeded.');
  }
  storage.write(stateKey(id), next);
}

export function removeMiniAppStateKey(id: string, key: string): void {
  if (!VALID_ID.test(id) || FORBIDDEN_STATE_KEYS.has(key)) return;
  const cur = readMiniAppState(id);
  if (!Object.hasOwn(cur, key)) return;
  const next = { ...cur };
  delete next[key];
  storage.write(stateKey(id), next);
}

export function exportAllMiniAppStates(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const k of storage.keys()) {
    if (!k.startsWith('fc.miniapp.')) continue;
    const id = k.slice('fc.miniapp.'.length);
    if (VALID_ID.test(id)) out[id] = readMiniAppState(id);
  }
  return out;
}

export function restoreAllMiniAppStates(raw: unknown): void {
  if (!isRecord(raw)) return;
  const incomingIds = new Set<string>();
  for (const [id, data] of Object.entries(raw)) {
    if (!VALID_ID.test(id) || !isRecord(data)) continue;
    const json = JSON.stringify(data);
    if (json.length <= MAX_STATE_JSON_CHARS) {
      storage.write(stateKey(id), data);
      incomingIds.add(id);
    }
  }
  // Remove orphaned mini-app states from before the backup restore
  for (const k of storage.keys()) {
    if (!k.startsWith('fc.miniapp.')) continue;
    const id = k.slice('fc.miniapp.'.length);
    if (!incomingIds.has(id)) storage.remove(k);
  }
  // Prune stale widget snapshots for mini-apps not installed in this config
  const installedIds = new Set(miniAppsStore.get().installed.map((m) => m.manifest.id));
  miniAppWidgetStore.set((cur) => {
    let changed = false;
    const next: Record<string, WidgetSnapshot> = {};
    for (const [id, snap] of Object.entries(cur)) {
      if (installedIds.has(id)) next[id] = snap;
      else changed = true;
    }
    return changed ? next : cur;
  });
}

/* ---------------- installation and permissions for bundled Wapps */

function wappPermissions(manifest: MiniAppManifest, grantedPermissions: readonly MiniAppPermission[]): MiniAppPermission[] {
  return ['storage', ...manifest.permissions.filter((perm) => perm !== 'storage' && grantedPermissions.includes(perm))];
}

/** Optional permissions declared in the Wapp manifest that have not been granted yet. */
export function missingWappPermissions(app: Pick<InstalledMiniApp, 'manifest' | 'grantedPermissions'>): MiniAppPermission[] {
  return app.manifest.permissions.filter((perm) => perm !== 'storage' && !app.grantedPermissions.includes(perm));
}

export async function installBundledWapp(id: string, grantedPermissions: MiniAppPermission[]): Promise<void> {
  const pkg = await loadBundledWapp(id);
  if (!pkg) throw new Error('This Wapp is not included in the app bundle.');
  const { manifest } = pkg;
  miniAppsStore.set((cur) => {
    const previous = cur.installed.find((item) => item.manifest.id === id);
    if (previous?.enabled) return cur;
    const entry: InstalledMiniApp = {
      manifest,
      enabled: true,
      installedAt: Date.now(),
      grantedPermissions: wappPermissions(manifest, grantedPermissions),
      source: 'bundled',
    };
    return { ...cur, installed: [...cur.installed.filter((item) => item.manifest.id !== id), entry] };
  });
}

export async function loadMiniAppFiles(id: string): Promise<Map<string, Uint8Array> | null> {
  return (await loadBundledWapp(id))?.files ?? null;
}

export function updateBundledWappPermissions(id: string, permissions: MiniAppPermission[]): void {
  miniAppsStore.set((cur) => ({
    ...cur,
    installed: cur.installed.map((m) =>
      m.manifest.id === id && m.enabled ? { ...m, grantedPermissions: wappPermissions(m.manifest, permissions) } : m,
    ),
  }));
}

export function uninstallBundledWapp(id: string): void {
  miniAppsStore.set((cur) => ({
    ...cur,
    installed: cur.installed.filter((m) => m.manifest.id !== id),
  }));
  miniAppWidgetStore.set((cur) => {
    if (!(id in cur)) return cur;
    const next = { ...cur };
    delete next[id];
    return next;
  });
}

export async function deleteMiniAppsDatabase(): Promise<void> {
  if (publicDemo || typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

/** A missing scope is the legacy household default. An explicit empty or stale scope never grants access. */
export function hasNoParticipants(apps: MiniAppsState, moduleId: string, members: readonly { id: string }[]) {
  const ids = apps.builtInMembers?.[moduleId as ToggleableBuiltInId];
  return ids !== undefined && !members.some((m) => ids.includes(m.id));
}
