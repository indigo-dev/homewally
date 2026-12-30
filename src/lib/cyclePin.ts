import { uid } from './id';
import { isRecord, persisted } from './persisted';
import { sha256 } from './sha256';

/**
 * Optional PIN per person for the cycle Wapp, on this device only. It keeps curious eyes out; it is no encryption:
 * whoever reads the storage of the device gets at the data. It never leaves the device, neither by sync nor by backup.
 */
export const PIN_LENGTH = 4;
/** A profile with a PIN closes by itself after this time without a touch. */
export const PIN_IDLE_MS = 2 * 60_000;
/** Nobody can delete a protected history in passing: it takes a day, and the right PIN stops it. */
export const WIPE_DELAY_MS = 24 * 60 * 60_000;
const TRIES = 5;
const FIRST_PAUSE_MS = 30_000;
const LONGEST_PAUSE_MS = 15 * 60_000;
/** Makes trying all PINs at least tedious, stays unnoticeable for one. */
const ROUNDS = 2000;

interface PinEntry {
  salt: string;
  hash: string;
  /** wrong entries since the last right one */
  fails: number;
  pausedUntil?: number;
  wipeAt?: number;
}
export type CyclePins = Readonly<Record<string, PinEntry>>;

const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

export function sanitizePins(raw: unknown): CyclePins {
  if (!isRecord(raw)) return {};
  const out: Record<string, PinEntry> = {};
  for (const [id, e] of Object.entries(raw)) {
    if (!isRecord(e) || typeof e.salt !== 'string' || typeof e.hash !== 'string' || !/^[0-9a-f]{64}$/.test(e.hash)) continue;
    out[id] = {
      salt: e.salt,
      hash: e.hash,
      fails: typeof e.fails === 'number' && e.fails > 0 ? Math.floor(e.fails) : 0,
      pausedUntil: time(e.pausedUntil),
      wipeAt: time(e.wipeAt),
    };
  }
  return out;
}

export const cyclePinStore = persisted<CyclePins>('fc.cycle.pins', sanitizePins);

function digest(pin: string, salt: string): string {
  let hash = salt + pin;
  for (let i = 0; i < ROUNDS; i++) hash = sha256(salt + hash);
  return hash;
}

const update = (id: string, patch: Partial<PinEntry>) =>
  cyclePinStore.set((cur) => (cur[id] ? { ...cur, [id]: { ...cur[id], ...patch } } : cur));

export const hasPin = (id: string) => Boolean(cyclePinStore.get()[id]);

export function setPin(id: string, pin: string): void {
  const salt = uid();
  const entry: PinEntry = { salt, hash: digest(pin, salt), fails: 0 };
  cyclePinStore.set((cur) => ({ ...cur, [id]: entry }));
}

export function removePin(id: string): void {
  cyclePinStore.set((cur) => {
    if (!cur[id]) return cur;
    const { [id]: _, ...rest } = cur;
    return rest;
  });
}

/** Remaining pause after too many wrong entries. A clock that was set back cannot make it longer than the longest pause. */
export function pinPause(id: string, now = Date.now()): number {
  const until = cyclePinStore.get()[id]?.pausedUntil ?? 0;
  return Math.min(LONGEST_PAUSE_MS, Math.max(0, until - now));
}

export type PinResult = 'ok' | 'stopped-wipe' | 'wrong' | 'paused';

export function tryPin(id: string, pin: string, now = Date.now()): PinResult {
  const entry = cyclePinStore.get()[id];
  if (!entry) return 'ok';
  if (pinPause(id, now) > 0) return 'paused';
  if (digest(pin, entry.salt) === entry.hash) {
    if (entry.fails || entry.pausedUntil || entry.wipeAt) update(id, { fails: 0, pausedUntil: undefined, wipeAt: undefined });
    return entry.wipeAt ? 'stopped-wipe' : 'ok';
  }
  const fails = entry.fails + 1;
  const pause = fails < TRIES ? 0 : Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** (fails - TRIES));
  update(id, { fails, pausedUntil: pause ? now + pause : undefined });
  return pause ? 'paused' : 'wrong';
}

/** Asking again does not start the day anew. */
export function requestWipe(id: string, now = Date.now()): void {
  if (!cyclePinStore.get()[id]?.wipeAt) update(id, { wipeAt: now + WIPE_DELAY_MS });
}
