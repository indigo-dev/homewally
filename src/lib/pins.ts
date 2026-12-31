import { uid } from './id';
import { isRecord, persisted } from './persisted';
import { sha256 } from './sha256';

/**
 * Optional PIN per person for one confidential Wapp, on this device only. It keeps curious eyes out; it is no encryption:
 * whoever reads the storage of the device gets at the data. It never leaves the device, neither by sync nor by backup.
 */
export const PIN_LENGTH = 4;
/** A profile with a PIN closes by itself after this time without a touch. */
export const PIN_IDLE_MS = 2 * 60_000;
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
export type Pins = Readonly<Record<string, PinEntry>>;

const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

export function sanitizePins(raw: unknown): Pins {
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

function digest(pin: string, salt: string): string {
  let hash = salt + pin;
  for (let i = 0; i < ROUNDS; i++) hash = sha256(salt + hash);
  return hash;
}

export type PinResult = 'ok' | 'stopped-wipe' | 'wrong' | 'paused';

/** One set of PINs. `resetDelayMs` is how long a forgotten PIN has to wait; the right PIN stops it. */
export function createPins(key: string, resetDelayMs: number) {
  const store = persisted<Pins>(key, sanitizePins);

  const update = (id: string, patch: Partial<PinEntry>) => store.set((cur) => (cur[id] ? { ...cur, [id]: { ...cur[id], ...patch } } : cur));

  const hasPin = (id: string) => Boolean(store.get()[id]);

  function setPin(id: string, pin: string): void {
    const salt = uid();
    const entry: PinEntry = { salt, hash: digest(pin, salt), fails: 0 };
    store.set((cur) => ({ ...cur, [id]: entry }));
  }

  function removePin(id: string): void {
    store.set((cur) => {
      if (!cur[id]) return cur;
      const { [id]: _, ...rest } = cur;
      return rest;
    });
  }

  /** Remaining pause after too many wrong entries. A clock that was set back cannot make it longer than the longest pause. */
  function pinPause(id: string, now = Date.now()): number {
    const until = store.get()[id]?.pausedUntil ?? 0;
    return Math.min(LONGEST_PAUSE_MS, Math.max(0, until - now));
  }

  function tryPin(id: string, pin: string, now = Date.now()): PinResult {
    const entry = store.get()[id];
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

  /** Announces the way out for a forgotten PIN. Asking again does not start the waiting time anew. */
  function requestWipe(id: string, now = Date.now()): void {
    if (!store.get()[id]?.wipeAt) update(id, { wipeAt: now + resetDelayMs });
  }

  return { store, hasPin, setPin, removePin, pinPause, tryPin, requestReset: requestWipe };
}
export type PinSet = ReturnType<typeof createPins>;
