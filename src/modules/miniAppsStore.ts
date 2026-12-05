import { isRecord, persisted, storage, usePersisted } from '../lib/persisted';
import { isNative } from '../native/launcher';
import { bundledWapp, isOlderWapp, loadBundledWapp } from '../wapps/catalog';
import { parseManifest, type MiniAppManifest, type MiniAppPermission } from './manifest';
import type { WidgetSnapshot } from './sdk';

export type ToggleableBuiltInId =
  | 'todos'
  | 'shopping'
  | 'birthdays'
  | 'meds'
  | 'waste'
  | 'cycle'
  | 'meals'
  | 'training'
  | 'study'
  | 'departures'
  | 'finance'
  | 'weather'
  | 'frame'
  | 'apps';
export const TOGGLEABLE_BUILTIN_IDS: readonly ToggleableBuiltInId[] = [
  'todos',
  'shopping',
  'birthdays',
  'meds',
  'waste',
  'cycle',
  'meals',
  'training',
  'study',
  'departures',
  'finance',
  'weather',
  'frame',
  'apps',
];
/** Specialized Mini-Apps that start disabled on fresh installs until enabled or activated via a Persona Template. */
const DEFAULT_DISABLED_BUILTINS: ReadonlySet<ToggleableBuiltInId> = new Set([
  'meds',
  'waste',
  'cycle',
  'meals',
  'training',
  'study',
  'departures',
  'finance',
]);

export interface InstalledMiniApp {
  manifest: MiniAppManifest;
  enabled: boolean;
  installedAt: number;
  grantedPermissions: MiniAppPermission[];
  source?: 'catalog' | 'bundled';
}

export interface MiniAppsState {
  /** Per-built-in-mini-app enable flags (`timetable` & `games` continue using `settings.schoolEnabled` & `fc.games.enabled`). */
  builtInEnabled: Partial<Record<ToggleableBuiltInId, boolean>>;
  /** Optional per-built-in-mini-app member allowlist (empty/omitted = all household members). */
  builtInMembers?: Partial<Record<ToggleableBuiltInId, string[]>>;
  installed: InstalledMiniApp[];
}

const VALID_ID = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const DB_NAME = 'homewally-miniapps';
const STORE_NAME = 'packages';
const MAX_STATE_JSON_CHARS = 512 * 1024;

function parseInstalled(raw: unknown): InstalledMiniApp | null {
  if (!isRecord(raw) || !isRecord(raw.manifest)) return null;
  const source = raw.source === 'catalog' || raw.source === 'bundled' ? raw.source : undefined;
  let manifest: MiniAppManifest;
  try {
    manifest = parseManifest(raw.manifest);
  } catch {
    return null;
  }
  if (isNative) {
    const entry = source === 'bundled' && bundledWapp(manifest.id);
    if (!entry) return null;
    manifest = entry.manifest;
  } else if (source === 'bundled') {
    return null;
  }
  const permsRaw = Array.isArray(raw.grantedPermissions) ? raw.grantedPermissions : source ? ['storage'] : manifest.permissions;
  const granted = manifest.permissions.filter((p) => permsRaw.includes(p));
  if (!granted.includes('storage')) granted.unshift('storage');
  return {
    manifest,
    enabled: raw.enabled !== false,
    installedAt: typeof raw.installedAt === 'number' && Number.isFinite(raw.installedAt) ? raw.installedAt : 0,
    grantedPermissions: granted,
    ...(source ? { source } : {}),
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
        if (clean.length > 0) builtInMembers[id] = clean;
      }
    }
  }
  const installed: InstalledMiniApp[] = [];
  const seen = new Set<string>();
  if (Array.isArray(r.installed)) {
    for (const item of r.installed) {
      const parsed = parseInstalled(item);
      if (parsed && !seen.has(parsed.manifest.id)) {
        seen.add(parsed.manifest.id);
        installed.push(parsed);
      }
    }
  }
  return Object.keys(builtInMembers).length > 0 ? { builtInEnabled, builtInMembers, installed } : { builtInEnabled, installed };
}

export const miniAppsStore = persisted<MiniAppsState>('fc.miniapps', parseMiniAppsState);
export const useMiniApps = () => usePersisted(miniAppsStore);

export function setBuiltInMiniAppEnabled(id: ToggleableBuiltInId, enabled: boolean) {
  miniAppsStore.set((cur) => ({
    ...cur,
    builtInEnabled: { ...cur.builtInEnabled, [id]: enabled },
  }));
}

export function setBuiltInMiniAppMembers(id: ToggleableBuiltInId, memberIds: string[]) {
  miniAppsStore.set((cur) => {
    const next = { ...(cur.builtInMembers ?? {}) };
    const clean = [...new Set(memberIds.filter(Boolean))];
    if (clean.length > 0) next[id] = clean;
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
      if (filtered.length > 0) next[k] = filtered;
    }
    if (!changed) return cur;
    return Object.keys(next).length > 0
      ? { ...cur, builtInMembers: next }
      : { builtInEnabled: cur.builtInEnabled, installed: cur.installed };
  });
}

export function isBuiltInMiniAppEnabled(id: string, state: MiniAppsState, schoolEnabled: boolean, gamesEnabled: boolean): boolean {
  if (id === 'dashboard' || id === 'calendar') return true;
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

export function readMiniAppState(id: string): Record<string, unknown> {
  if (!VALID_ID.test(id)) return {};
  const parsed = storage.read(stateKey(id));
  return isRecord(parsed) ? parsed : {};
}

export function writeMiniAppStateKey(id: string, key: string, value: unknown): void {
  if (!VALID_ID.test(id)) throw new Error('Invalid mini-app id.');
  const cur = readMiniAppState(id);
  const next = { ...cur, [key]: value };
  const serialized = JSON.stringify(next);
  if (serialized.length > MAX_STATE_JSON_CHARS) {
    throw new Error('Mini-app storage limit exceeded.');
  }
  storage.write(stateKey(id), next);
}

export function removeMiniAppStateKey(id: string, key: string): void {
  if (!VALID_ID.test(id)) return;
  const cur = readMiniAppState(id);
  if (!(key in cur)) return;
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

/* ---------------- IndexedDB storage for `.wma` file bundles */

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB unavailable'));
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function serializeFiles(files: Map<string, Uint8Array>): Promise<[string, Uint8Array][]> {
  return [...files.entries()];
}

export async function installMiniAppPackage(
  manifest: MiniAppManifest,
  files: Map<string, Uint8Array>,
  grantedPermissions: MiniAppPermission[],
  source?: 'catalog',
): Promise<void> {
  if (isNative) throw new Error('Only bundled Wapps can be installed in the native app.');
  const existing = miniAppsStore.get().installed.find((item) => item.manifest.id === manifest.id);
  if (!canInstallWebWapp(existing, manifest, source)) throw new Error('This Wapp cannot replace the installed version.');
  const db = await openDb();
  try {
    const payload = await serializeFiles(files);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, manifest.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }

  saveInstalledWapp(manifest, grantedPermissions, source);
}

export function canInstallWebWapp(existing: InstalledMiniApp | undefined, manifest: MiniAppManifest, source?: 'catalog') {
  if (!existing) return true;
  return existing.source === source && (!source || !isOlderWapp(manifest.version, existing.manifest.version));
}

export async function activateBundledWapp(id: string, grantedPermissions: MiniAppPermission[]): Promise<void> {
  if (!isNative) throw new Error('Bundled Wapps are only available in the native app.');
  const pkg = await loadBundledWapp(id);
  if (!pkg) throw new Error('This Wapp is not included in the app bundle.');
  saveInstalledWapp(pkg.manifest, grantedPermissions, 'bundled');
}

function saveInstalledWapp(manifest: MiniAppManifest, grantedPermissions: MiniAppPermission[], source?: InstalledMiniApp['source']) {
  miniAppsStore.set((cur) => {
    const entry: InstalledMiniApp = {
      manifest,
      enabled: true,
      installedAt: Date.now(),
      grantedPermissions: ['storage', ...manifest.permissions.filter((perm) => perm !== 'storage' && grantedPermissions.includes(perm))],
      ...(source ? { source } : {}),
    };
    const exists = cur.installed.some((x) => x.manifest.id === manifest.id);
    return {
      ...cur,
      installed: exists ? cur.installed.map((x) => (x.manifest.id === manifest.id ? entry : x)) : [...cur.installed, entry],
    };
  });
}

export async function loadMiniAppFiles(id: string): Promise<Map<string, Uint8Array> | null> {
  if (isNative) return (await loadBundledWapp(id))?.files ?? null;
  const db = await openDb();
  let raw: unknown;
  try {
    raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
  if (!Array.isArray(raw)) return null;
  const map = new Map<string, Uint8Array>();
  for (const item of raw) {
    if (Array.isArray(item) && typeof item[0] === 'string' && item[1] instanceof Uint8Array) {
      map.set(item[0], item[1]);
    }
  }
  return map;
}

export function setInstalledMiniAppEnabled(id: string, enabled: boolean) {
  miniAppsStore.set((cur) => ({
    ...cur,
    installed: cur.installed.map((m) => (m.manifest.id === id ? { ...m, enabled } : m)),
  }));
}

export async function uninstallMiniApp(id: string): Promise<void> {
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
  storage.remove(stateKey(id));
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // IndexedDB may be unavailable in Node unit tests
  }
}

export async function deleteMiniAppsDatabase(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}
