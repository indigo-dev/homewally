import { EXTENDED_DOMAINS, isRecordId, openDomainJournal, samePayload } from './domain-sync.mjs';

const writable = (role) => role === 'editor' || role === 'admin';
const minute = 60000;

/** Areas whose contents must not appear on the shared settings screen, only that something differs. */
const DISCREET_DOMAINS = new Set(['health', 'meds', 'finance', 'school', 'training']);
const LABEL_KEYS = ['title', 'text', 'name', 'customTitle', 'label'];

function activeMapOf(rows) {
  const active = {};
  const removed = [];
  for (const [id, row] of Object.entries(rows ?? {})) {
    if (row?.state === 'active' && row.payload) active[id] = structuredClone(row.payload);
    else if (row?.state === 'removed') removed.push(id);
  }
  return { active, removed };
}

function sameRecords(a, b) {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => Object.hasOwn(b, id) && samePayload(a[id], b[id]));
}

function describe(domain, row) {
  if (row?.state !== 'active') return { removed: true };
  if (DISCREET_DOMAINS.has(domain) || row.payload?.masked) return { removed: false };
  const label = LABEL_KEYS.map((key) => row.payload?.[key]).find((value) => typeof value === 'string' && value.trim());
  return { removed: false, ...(label ? { label: label.trim().slice(0, 80) } : {}) };
}

function issueCode(error) {
  if (error?.code === 'resource-exhausted') return 'quota';
  if (error?.code === 'permission-denied') return 'blocked';
  return 'retry';
}

/**
 * Coordinates live bidirectional sync between HomeWally's extended local stores and Firestore via each
 * domain's IndexedDB offline journal.
 *
 * Local edits always enter the journal before a remote state is applied. The journal also keeps the local
 * state of the last sync, so edits made while no sync was running are recognized after a restart.
 *
 * All journal syncs are serialized through a single FIFO queue so every domain safely
 * shares the device's monotonic `epochs/{ep}/domainCursors/{uid}` sequence.
 */
export function createDomainSyncCoordinator({
  device,
  domains,
  storage,
  debounceMs = 120,
  retryMs = 1000,
  random = Math.random,
  onError = () => {},
  onStatus = () => {},
}) {
  if (!device || !domains) {
    return {
      reconcile: async () => {},
      flush: async () => {},
      resolve: async () => {},
      writtenBy: async () => [],
      stop: () => {},
    };
  }

  let closed = false;
  let currentRole = null;
  let queue = Promise.resolve();
  const active = new Map();

  const enqueue = (fn) => {
    const run = queue.then(() => (closed ? undefined : fn()));
    queue = run.catch(() => {});
    return run;
  };

  function report() {
    if (closed) return;
    const status = { pending: 0, issues: [], conflicts: [] };
    for (const [domain, entry] of active) {
      status.pending += entry.pending;
      status.conflicts.push(...entry.conflicts);
      if (entry.issue) status.issues.push({ domain, code: entry.issue });
    }
    onStatus(status);
  }

  function summarize(domain, entry, view) {
    entry.pending = view.pending;
    entry.conflicts = view.conflicts.map((id) => ({
      domain,
      id,
      local: describe(domain, view.rows[id]),
      remote: describe(domain, view.confirmedRows[id]),
    }));
  }

  function retryLater(domain, entry, error) {
    clearTimeout(entry.retry);
    entry.retry = undefined;
    // The `online` event starts the next attempt.
    if (globalThis.navigator?.onLine === false) return;
    const base = error?.code === 'resource-exhausted' ? Math.max(retryMs, minute) : retryMs;
    const delay = Math.min(base * 2 ** Math.min(entry.failures - 1, 8), 5 * minute);
    entry.retry = setTimeout(
      () => {
        entry.retry = undefined;
        schedule(domain);
      },
      Math.round(delay * (1 + random() * 0.25)),
    );
  }

  function failed(domain, entry, error) {
    if (closed || active.get(domain) !== entry) return;
    entry.failures++;
    const code = issueCode(error);
    // A single failure usually repairs itself unnoticed. Everything lasting becomes visible.
    if (entry.failures > 1 || code === 'quota') entry.issue = code;
    onError(domain, error);
    retryLater(domain, entry, error);
  }

  function listen(domain, entry) {
    if (entry.offRemote || !device.watchDomain) return;
    entry.offRemote = device.watchDomain(
      domain,
      () => schedule(domain),
      (error) => {
        entry.offRemote?.();
        entry.offRemote = undefined;
        failed(domain, entry, error);
        report();
      },
    );
  }

  /** Current local records. An unusable ID stays on this device and is reported, all others still sync. */
  function readLocal(entry) {
    const local = {};
    entry.invalid = false;
    for (const [id, payload] of Object.entries(entry.adapter.read())) {
      if (isRecordId(id)) local[id] = payload;
      else entry.invalid = true;
    }
    return local;
  }

  /** Local payloads with the server version they belong to. */
  function baselineOf(local, rows) {
    const seen = {};
    for (const [id, payload] of Object.entries(local)) {
      const row = rows[id];
      if (row?.state === 'active') seen[id] = { payload, revision: row.revision, generation: row.generation };
    }
    return seen;
  }

  async function saveSeen(entry, seen) {
    entry.seen = seen;
    await entry.journal.saveBaseline(seen);
  }

  /** Records local edits. Returns false if this device may not write yet. */
  async function capture(entry, local) {
    if (!writable(currentRole)) return false;
    const result = await entry.journal.capture(local, entry.seen, entry.adapter.mayWrite);
    if (result) entry.seen = result.seen;
    return !!result;
  }

  /** Areas with a single source per record decide themselves, so nobody is asked about a conflict. */
  async function settle(entry, view) {
    if (!entry.adapter.settle || !view.conflicts.length) return view;
    const state = (row) => (row?.state === 'active' ? 'active' : 'removed');
    const choice = (id) => (writable(view.role) ? entry.adapter.settle(id, state(view.rows[id]), state(view.confirmedRows[id])) : 'family');
    for (const id of view.conflicts) {
      await entry.journal.resolveConflict(id, choice(id));
    }
    return syncJournal(entry);
  }

  /** Returns the journal view, or null if this device has no access. */
  async function syncJournal(entry) {
    const status = await entry.journal.sync();
    if (status === 'disabled' || status === 'revoked') return null;
    if (status === 'busy') throw Object.assign(Error('Sender busy'), { code: 'aborted' });
    return entry.journal.view();
  }

  async function runCycle(domain, entry) {
    const gone = () => closed || active.get(domain) !== entry;
    const before = readLocal(entry);
    let captured = await capture(entry, before);
    if (gone()) return;
    let view = await syncJournal(entry);
    if (!view || gone()) return;
    // First round after an epoch change: the edits since the last sync can only be told apart now.
    if (!captured && view.carried && (await capture(entry, before))) {
      captured = true;
      view = await syncJournal(entry);
      if (!view || gone()) return;
    }
    view = await settle(entry, view);
    if (!view || gone()) return;
    summarize(domain, entry, view);
    // Edited while syncing: keep the local state and record the edit first, never overwrite it.
    if (writable(view.role) && writable(currentRole) && !sameRecords(readLocal(entry), before)) {
      if (!captured) await saveSeen(entry, baselineOf(before, view.rows));
      schedule(domain);
      return;
    }
    const { active: remoteActive, removed } = activeMapOf(view.rows);
    entry.adapter.apply(remoteActive, [...removed, ...view.gone.filter((id) => !remoteActive[id] && !removed.includes(id))]);
    // Compare later edits with what the store really kept, not with the raw remote payload.
    await saveSeen(entry, baselineOf(readLocal(entry), view.rows));
    if (gone()) return;
    entry.adapter.synced?.({ pending: view.pending, ids: Object.keys(remoteActive) });
    if (!entry.adoptLocal) return;
    if (await capture(entry, readLocal(entry))) {
      await entry.journal.sync();
      if (!gone()) summarize(domain, entry, await entry.journal.view());
    }
    entry.adoptLocal = false;
  }

  async function cycle(domain) {
    const entry = active.get(domain);
    if (!entry || closed) return;
    entry.queued = false;
    clearTimeout(entry.timer);
    entry.timer = undefined;
    try {
      listen(domain, entry);
      await runCycle(domain, entry);
      if (closed || active.get(domain) !== entry) return;
      entry.failures = 0;
      entry.issue = entry.invalid ? 'blocked' : undefined;
      clearTimeout(entry.retry);
      entry.retry = undefined;
    } catch (error) {
      if (closed || active.get(domain) !== entry) return;
      failed(domain, entry, error);
      try {
        summarize(domain, entry, await entry.journal.view());
      } catch {
        // The original error is already reported.
      }
    }
    report();
  }

  function schedule(domain) {
    const entry = active.get(domain);
    if (!entry || closed || entry.queued) return;
    entry.queued = true;
    void enqueue(() => cycle(domain));
  }

  function schedulePush(domain) {
    const entry = active.get(domain);
    if (!entry || closed || !writable(currentRole)) return;
    clearTimeout(entry.timer);
    if (debounceMs <= 0) {
      schedule(domain);
      return;
    }
    entry.timer = setTimeout(() => {
      entry.timer = undefined;
      schedule(domain);
    }, debounceMs);
  }

  function teardownDomain(domain) {
    const entry = active.get(domain);
    if (!entry) return;
    active.delete(domain);
    clearTimeout(entry.timer);
    clearTimeout(entry.retry);
    entry.offStore();
    entry.offRemote?.();
    entry.journal.close();
  }

  async function startDomain(domain, adoptLocal) {
    if (closed || active.has(domain)) return;
    const adapter = domains[domain];
    if (!adapter) return;
    const journal = await openDomainJournal(device, domain, storage ? { storage } : undefined);
    if (closed) {
      journal.close();
      return;
    }
    const entry = {
      journal,
      adapter,
      offStore: () => {},
      offRemote: undefined,
      timer: undefined,
      retry: undefined,
      queued: false,
      failures: 0,
      issue: undefined,
      pending: 0,
      conflicts: [],
      seen: null,
      invalid: false,
      adoptLocal,
    };
    active.set(domain, entry);
    entry.offStore = adapter.subscribe(() => schedulePush(domain));
    await cycle(domain);
  }

  const onOnline = () => {
    for (const domain of active.keys()) schedule(domain);
  };
  globalThis.addEventListener?.('online', onOnline);

  return {
    reconcile(enabledDomains, role, { adoptLocal = true } = {}) {
      const roleChanged = currentRole !== (role ?? null);
      currentRole = role ?? null;
      const wanted = new Set(EXTENDED_DOMAINS.filter((d) => Array.isArray(enabledDomains) && enabledDomains.includes(d)));
      return enqueue(async () => {
        for (const domain of [...active.keys()]) {
          if (!wanted.has(domain)) teardownDomain(domain);
        }
        // Always start in prerequisite order (`members` before `pinboard`/`localEvents`/`meals`/`school`)
        for (const domain of EXTENDED_DOMAINS) {
          if (!wanted.has(domain)) continue;
          const entry = active.get(domain);
          if (!entry) await startDomain(domain, adoptLocal);
          // Running domains follow their live listener. Another full round would only cost reads.
          else if (roleChanged || !device.watchDomain) await cycle(domain);
        }
        report();
      });
    },
    flush() {
      return enqueue(async () => {
        for (const domain of EXTENDED_DOMAINS) {
          if (active.has(domain)) await cycle(domain);
        }
      });
    },
    /** IDs of the active records a device wrote last. */
    writtenBy(domain, uid) {
      return enqueue(async () => {
        const entry = active.get(domain);
        if (!entry) return [];
        const { confirmedRows } = await entry.journal.view();
        return Object.keys(confirmedRows).filter((id) => confirmedRows[id]?.state === 'active' && confirmedRows[id].writer === uid);
      });
    },
    /** Settles one parked record with this device's version (`local`) or the family's (`family`). */
    resolve(domain, recordId, choice) {
      return enqueue(async () => {
        const entry = active.get(domain);
        if (!entry) throw Error('Inactive domain');
        await capture(entry, readLocal(entry));
        await entry.journal.resolveConflict(recordId, choice);
        await cycle(domain);
      });
    },
    stop() {
      closed = true;
      globalThis.removeEventListener?.('online', onOnline);
      for (const domain of [...active.keys()]) teardownDomain(domain);
    },
  };
}
