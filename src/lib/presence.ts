import { PRESENCES, placeOf, type PresenceEntries, type PresenceEntry, type PresenceStatus } from '../modules/presence';
import { isRecord, persisted, storage } from './persisted';

/** Who is at home and who is out. Belongs to "Mein Tag", which offers it to everyone as the data source `presence`. */
const KEY = 'fc.presence';
const STATUSES = new Set<unknown>(PRESENCES);

export function parsePresence(raw: unknown): PresenceEntries {
  if (!isRecord(raw)) return {};
  const out: Record<string, PresenceEntry> = {};
  for (const [id, value] of Object.entries(raw)) {
    // the flatshare board used to store the bare status
    const entry = isRecord(value) ? value : { status: value };
    if (!id || !STATUSES.has(entry.status)) continue;
    const since = typeof entry.since === 'number' && Number.isFinite(entry.since) && entry.since > 0 ? entry.since : undefined;
    out[id] = { status: entry.status as PresenceStatus, ...(since ? { since } : {}) };
  }
  return out;
}

export const presenceStore = persisted<PresenceEntries>(KEY, parsePresence);

/** `null` takes the statement back. Naming where exactly somebody went keeps the time they left. */
export function setPresence(memberId: string, status: PresenceStatus | null, now = Date.now()): void {
  if (!memberId || (status !== null && !STATUSES.has(status))) return;
  presenceStore.set((cur) => {
    const before = cur[memberId];
    if ((before?.status ?? null) === status) return cur;
    const { [memberId]: _old, ...others } = cur;
    if (!status) return others;
    const since = before?.since && placeOf(before.status) === placeOf(status) ? before.since : now;
    return { ...others, [memberId]: { status, since } };
  });
}

export function prunePresenceMember(memberId: string): void {
  setPresence(memberId, null);
}

/** Until version 0.31 the flatshare board kept this. Runs once at startup, before the board writes again. */
export function adoptFlatsharePresence(): void {
  if (storage.read(KEY) !== undefined) return;
  const board = storage.read('fc.flatshare');
  const old = parsePresence(isRecord(board) ? board.presence : undefined);
  if (Object.keys(old).length) presenceStore.set(old);
}
adoptFlatsharePresence();
