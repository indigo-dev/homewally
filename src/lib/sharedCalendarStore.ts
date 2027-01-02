import { publicDemo } from './publicDemo';
import { isRecord, persisted } from './persisted';
import { uid } from './id';
import { headId, indexShared, parseSharedRecord, sameRecords, shareOf, type SharedIndex, type SharedRecords } from './sharedCalendars';
import { configStore } from './config';
import { getLanguage } from '../i18n';

/**
 * What the family shares (kept in IndexedDB, it is too large for localStorage) and which calendars this device shares.
 * Nothing of it is part of a backup: restoring the tablet's backup on a phone must not start sharing there.
 */

/** `ics:<id>` or `android:<id>`, the calendar on this device */
export type CalendarKey = string;

interface Shares {
  /** makes ids that only this device can connect with an event, never sent */
  secret: string;
  /** calendar on this device -> id under which the family sees it */
  active: Record<CalendarKey, string>;
  /** ended by another device, shown at the calendar until it is shared again */
  ended: CalendarKey[];
  /** shared ids that still have to be deleted for everyone, with the calendar they belonged to */
  removing: Record<string, CalendarKey>;
}

function parseShares(raw: unknown): Shares {
  const r = isRecord(raw) ? raw : {};
  const strings = (value: unknown) =>
    Object.fromEntries(
      Object.entries(isRecord(value) ? value : {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0),
    );
  return {
    secret: typeof r.secret === 'string' && r.secret ? r.secret : uid(),
    active: strings(r.active),
    ended: Array.isArray(r.ended) ? r.ended.filter((x): x is string => typeof x === 'string') : [],
    removing: Object.fromEntries(
      Object.entries(isRecord(r.removing) ? r.removing : {}).filter((e): e is [string, string] => typeof e[1] === 'string'),
    ),
  };
}

export const calendarShares = persisted<Shares>('fc.calendarShares', parseShares);

/** Whether the family area has answered at least once since the start. Before that, sharing cannot be promised. */
let ready = false;
let records: SharedRecords = {};
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export const sharedCalendars = {
  get: () => records,
  isLoaded: () => loaded,
  isReady: () => ready,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  set(next: SharedRecords) {
    if (next === records) return;
    records = next;
    emit();
    save();
  },
};

export function setSharedReady(value: boolean) {
  if (ready === value) return;
  ready = value;
  emit();
}

/* ── IndexedDB ───────────────────────────────────────────────────────────────────── */

export const SHARED_CALENDARS_DB = 'fc.sharedCalendars';
const BINDING = 'fc.family.pilot.binding';
const memoryOnly = () => publicDemo || typeof indexedDB === 'undefined';

/** One short connection per access, so deleting the database is never blocked by this tab. */
function access<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(SHARED_CALENDARS_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('state');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('state', mode);
      const request = run(tx.objectStore('state'));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<unknown> = Promise.resolve();
function save() {
  if (memoryOnly() || !loaded) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flushSharedCalendars(), 300);
}
export function flushSharedCalendars(): Promise<unknown> {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  if (memoryOnly() || !loaded) return Promise.resolve();
  const snapshot = records;
  // Without storage the calendars come from the family again at the next start.
  writing = writing.then(() => access('readwrite', (store) => store.put(snapshot, 'records'))).catch(() => {});
  return writing;
}

let loading: Promise<void> | undefined;
/** Sync must wait for this, otherwise an empty start would look like deleted calendars. */
export function loadSharedCalendars(): Promise<void> {
  loading ??= (async () => {
    if (!memoryOnly() && localStorage.getItem(BINDING) !== null) {
      try {
        const raw: unknown = await access('readonly', (store) => store.get('records') as IDBRequest<unknown>);
        const stored: Record<string, NonNullable<ReturnType<typeof parseSharedRecord>>> = {};
        for (const [id, value] of Object.entries(isRecord(raw) ? raw : {})) {
          const record = parseSharedRecord(id, value);
          if (record) stored[id] = record;
        }
        records = { ...stored, ...records };
      } catch {
        // Unreadable storage: the family area delivers everything again.
      }
    }
    loaded = true;
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => saveTimer && void flushSharedCalendars());
    emit();
  })();
  return loading;
}

/** Leaves nothing behind: after joining, disconnecting, a revocation or a reset. */
export function resetSharedCalendars(): void {
  setSharedReady(false);
  calendarShares.set((cur) => ({ ...cur, active: {}, ended: [], removing: {} }));
  sharedCalendars.set({});
}

/* ── Sharing and ending ──────────────────────────────────────────────────────────── */

/** Every start gets a new id, so late answers to an ended share can never bring it back. */
export function startSharing(key: CalendarKey): string {
  const current = calendarShares.get().active[key];
  if (current) return current;
  const share = uid();
  calendarShares.set((cur) => ({ ...cur, active: { ...cur.active, [key]: share }, ended: cur.ended.filter((k) => k !== key) }));
  return share;
}

/** Removes a shared calendar for everyone. Remembered until the family area has confirmed it. */
export function removeShared(shares: readonly string[]): void {
  if (!shares.length) return;
  calendarShares.set((cur) => {
    const active = { ...cur.active };
    const removing = { ...cur.removing };
    for (const share of shares) {
      const key = Object.keys(active).find((k) => active[k] === share);
      if (key) delete active[key];
      removing[share] = key ?? removing[share] ?? '';
    }
    return { ...cur, active, removing };
  });
  if (Object.keys(records).some((id) => shares.includes(shareOf(id))))
    sharedCalendars.set(Object.fromEntries(Object.entries(records).filter(([id]) => !shares.includes(shareOf(id)))));
}

export function stopSharing(key: CalendarKey): void {
  const share = calendarShares.get().active[key];
  if (share) removeShared([share]);
}

/** Names of the calendars this device shares. */
export const ownCalendarNames = (): string[] =>
  Object.values(calendarShares.get().active).flatMap((share) => {
    const head = records[headId(share)];
    return head?.kind === 'calendar' ? [head.name] : [];
  });

/** Ends everything this device shares. `false` if the family area could not confirm it in time. */
export async function stopSharingAll(timeoutMs = 8000): Promise<boolean> {
  removeShared(Object.values(calendarShares.get().active));
  const done = () => Object.values(calendarShares.get().removing).every((key) => !key);
  if (done()) return true;
  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      clearTimeout(timer);
      off();
      resolve(value);
    };
    const off = calendarShares.subscribe(() => done() && finish(true));
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}

/* ── Family sync ─────────────────────────────────────────────────────────────────── */

const isOwn = (share: string) => Object.values(calendarShares.get().active).includes(share);
const isLeaving = (share: string) => Object.hasOwn(calendarShares.get().removing, share);

/**
 * Differs from the other areas in one point: only the device that loads a calendar may change it. Everybody else can
 * just remove it. So there are never conflicts to ask the user about.
 */
export function createSharedCalendarsAdapter() {
  let applying = false;
  return {
    // The calendar comes before its months: others see it at once and never mistake months for leftovers.
    read: (): Record<string, Record<string, unknown>> =>
      Object.fromEntries(
        Object.entries(records)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, record]) => [id, { ...record }]),
      ),
    apply(active: Record<string, Record<string, unknown>>, removedIds: readonly string[]) {
      applying = true;
      try {
        const removed = new Set(removedIds);
        const endedKeys = Object.entries(calendarShares.get().active)
          .filter(([, share]) => removed.has(headId(share)))
          .map(([key, share]) => ({ key, share }));
        if (endedKeys.length) {
          calendarShares.set((cur) => ({
            ...cur,
            active: Object.fromEntries(Object.entries(cur.active).filter(([key]) => !endedKeys.some((e) => e.key === key))),
            ended: [...new Set([...cur.ended, ...endedKeys.map((e) => e.key)])],
            removing: { ...cur.removing, ...Object.fromEntries(endedKeys.map((e) => [e.share, ''])) },
          }));
        }
        const next: Record<string, SharedRecords[string]> = {};
        // What this device shares stays as it is here, also if it has not been uploaded yet.
        for (const [id, record] of Object.entries(records)) if (isOwn(shareOf(id))) next[id] = record;
        const stillThere = new Set<string>();
        for (const [id, raw] of Object.entries(active)) {
          const share = shareOf(id);
          if (isLeaving(share)) stillThere.add(share);
          const record = parseSharedRecord(id, raw);
          if (record && !next[id] && !(isOwn(share) && records[headId(share)])) next[id] = record;
        }
        if (!sameRecords(next, records)) sharedCalendars.set(next);
        // Deleting needs the records to have been here first. Only then does the journal notice that they are gone.
        if (stillThere.size) setTimeout(() => removeShared([...stillThere].filter(isLeaving)), 0);
      } finally {
        applying = false;
      }
    },
    subscribe: (listener: () => void) => sharedCalendars.subscribe(() => !applying && listener()),
    mayWrite(type: 'put' | 'delete', id: string) {
      const share = shareOf(id);
      if (type === 'put') return isOwn(share);
      return isLeaving(share) || (isOwn(share) && !!records[headId(share)]);
    },
    /** Deleting wins. Otherwise only the loading device knows the truth. */
    settle: (id: string, local: 'active' | 'removed', remote: 'active' | 'removed'): 'local' | 'family' =>
      local === 'removed' || (remote === 'active' && isOwn(shareOf(id))) ? 'local' : 'family',
    /** After every complete round with the server. */
    synced({ pending, ids }: { pending: number; ids: readonly string[] }) {
      setSharedReady(true);
      if (pending) return;
      const stillThere = new Set(ids.map(shareOf));
      const gone = Object.keys(calendarShares.get().removing).filter((share) => !stillThere.has(share) && !records[headId(share)]);
      if (!gone.length) return;
      calendarShares.set((cur) => ({
        ...cur,
        removing: Object.fromEntries(Object.entries(cur.removing).filter(([share]) => !gone.includes(share))),
      }));
    },
    stopSharingAll,
    removeShared: (ids: readonly string[]) => removeShared([...new Set(ids.map(shareOf))]),
    reset: resetSharedCalendars,
  };
}

/* ── Index for display ───────────────────────────────────────────────────────────── */

/** Everything the shown calendars depend on. */
export function subscribeShared(listener: () => void): () => void {
  const offs = [sharedCalendars, calendarShares, configStore].map((store) => store.subscribe(listener));
  return () => offs.forEach((off) => off());
}

let indexed: { records: SharedRecords; removing: Shares['removing']; language: string; people: string; index: SharedIndex } | undefined;
export function sharedIndex(): SharedIndex {
  const { removing } = calendarShares.get();
  const language = getLanguage();
  const ids = configStore.get().members.map((m) => m.id);
  const people = ids.join();
  if (
    !indexed ||
    indexed.records !== records ||
    indexed.removing !== removing ||
    indexed.language !== language ||
    indexed.people !== people
  )
    indexed = { records, removing, language, people, index: indexShared(records, new Set(Object.keys(removing)), new Set(ids)) };
  return indexed.index;
}

let ownShares: { active: Shares['active']; set: ReadonlySet<string> } | undefined;
export function ownShareIds(): ReadonlySet<string> {
  const { active } = calendarShares.get();
  if (ownShares?.active !== active) ownShares = { active, set: new Set(Object.values(active)) };
  return ownShares.set;
}

/** Drops months whose calendar has been gone for a while, e.g. after an interrupted removal. */
const orphans = new Map<string, number>();
export function cleanOrphans(now: number): void {
  const lost = new Set(
    Object.keys(records)
      .map(shareOf)
      .filter((share) => !records[headId(share)] && !isLeaving(share)),
  );
  for (const share of orphans.keys()) if (!lost.has(share)) orphans.delete(share);
  for (const share of lost) if (!orphans.has(share)) orphans.set(share, now);
  const old = [...orphans].filter(([, since]) => now - since > 10 * 60_000).map(([share]) => share);
  removeShared(old);
}
