import { EXTENDED_DOMAINS, openDomainJournal, samePayload } from './domain-sync.mjs';

const writable = (role) => role === 'editor' || role === 'admin';

function activeMapOf(rows) {
  const active = {};
  const removed = [];
  for (const [id, row] of Object.entries(rows ?? {})) {
    if (row?.state === 'active' && row.payload) active[id] = structuredClone(row.payload);
    else if (row?.state === 'removed') removed.push(id);
  }
  return { active, removed };
}

/**
 * Coordinates live bidirectional sync between HomeWally's 6 extended local stores
 * (`members`, `pinboard`, `localEvents`, `meals`, `birthdays`, `school`) and Firestore
 * via each domain's IndexedDB offline journal.
 *
 * All journal syncs are serialized through a single FIFO queue so every domain safely
 * shares the device's monotonic `epochs/{ep}/domainCursors/{uid}` sequence.
 */
export function createDomainSyncCoordinator({ device, domains, storage, debounceMs = 120, onError = () => {} }) {
  if (!device || !domains) {
    return {
      reconcile: async () => {},
      flush: async () => {},
      stop: () => {},
    };
  }

  let closed = false;
  let currentRole = null;
  let queue = Promise.resolve();
  /** @type {Map<string, { journal: any; adapter: any; offStore: () => void; offRemote: () => void; timer?: any; lastSynced: Record<string, any> }>} */
  const active = new Map();

  const enqueue = (fn) => {
    const run = queue.then(() => (closed ? undefined : fn()));
    queue = run.catch(() => {});
    return run;
  };

  async function pullAndApply(domain, adoptLocal) {
    const entry = active.get(domain);
    if (!entry || closed) return;
    try {
      const status = await entry.journal.sync();
      if (status === 'disabled' || status === 'revoked' || closed) return;
      let view = await entry.journal.view();
      let { active: remoteActive, removed } = activeMapOf(view.rows);
      entry.adapter.apply(remoteActive, removed);

      if (adoptLocal && writable(currentRole)) {
        const localNow = entry.adapter.read();
        let queued = false;
        for (const [id, payload] of Object.entries(localNow)) {
          if (view.rows[id]) continue; // Already on server (active or tombstoned)
          const res = await entry.journal.put(id, payload);
          if (res) queued = true;
        }
        if (queued) {
          await entry.journal.sync();
          view = await entry.journal.view();
          ({ active: remoteActive, removed } = activeMapOf(view.rows));
          entry.adapter.apply(remoteActive, removed);
        }
      }

      entry.lastSynced = remoteActive;
    } catch (err) {
      onError(domain, err);
    }
  }

  async function pushLocalDiff(domain) {
    const entry = active.get(domain);
    if (!entry || closed || !writable(currentRole)) return;
    try {
      const localNow = entry.adapter.read();
      const prev = entry.lastSynced;
      let queued = false;

      for (const [id, payload] of Object.entries(localNow)) {
        if (!prev[id] || !samePayload(prev[id], payload)) {
          const res = await entry.journal.put(id, payload);
          if (res) queued = true;
        }
      }
      for (const id of Object.keys(prev)) {
        if (!(id in localNow)) {
          const res = await entry.journal.remove(id);
          if (res) queued = true;
        }
      }

      if (!queued) return;
      entry.lastSynced = structuredClone(localNow);
      const status = await entry.journal.sync();
      if (status === 'disabled' || status === 'revoked' || closed) return;
      const view = await entry.journal.view();
      const { active: remoteActive, removed } = activeMapOf(view.rows);
      entry.adapter.apply(remoteActive, removed);
      entry.lastSynced = remoteActive;
    } catch (err) {
      onError(domain, err);
    }
  }

  function schedulePush(domain) {
    const entry = active.get(domain);
    if (!entry || closed || !writable(currentRole)) return;
    if (entry.timer) clearTimeout(entry.timer);
    if (debounceMs <= 0) {
      void enqueue(() => pushLocalDiff(domain));
      return;
    }
    entry.timer = setTimeout(() => {
      entry.timer = undefined;
      void enqueue(() => pushLocalDiff(domain));
    }, debounceMs);
  }

  function schedulePull(domain) {
    if (!active.has(domain) || closed) return;
    void enqueue(() => pullAndApply(domain, false));
  }

  function teardownDomain(domain) {
    const entry = active.get(domain);
    if (!entry) return;
    active.delete(domain);
    if (entry.timer) clearTimeout(entry.timer);
    entry.offStore();
    entry.offRemote();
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
      offRemote: () => {},
      timer: undefined,
      lastSynced: {},
    };
    active.set(domain, entry);
    await pullAndApply(domain, adoptLocal);
    if (closed || !active.has(domain)) return;
    entry.offStore = adapter.subscribe(() => schedulePush(domain));
    entry.offRemote = device.watchDomain
      ? device.watchDomain(
          domain,
          () => schedulePull(domain),
          (err) => onError(domain, err),
        )
      : () => {};
  }

  const onOnline = () => {
    for (const domain of EXTENDED_DOMAINS) {
      if (active.has(domain)) schedulePull(domain);
    }
  };
  globalThis.addEventListener?.('online', onOnline);

  return {
    reconcile(enabledDomains, role, { adoptLocal = true } = {}) {
      currentRole = role ?? null;
      const wanted = new Set(EXTENDED_DOMAINS.filter((d) => Array.isArray(enabledDomains) && enabledDomains.includes(d)));
      return enqueue(async () => {
        if (closed) return;
        for (const domain of [...active.keys()]) {
          if (!wanted.has(domain)) teardownDomain(domain);
        }
        // Always start in prerequisite order (`members` before `pinboard`/`localEvents`/`meals`/`school`)
        for (const domain of EXTENDED_DOMAINS) {
          if (wanted.has(domain)) {
            if (!active.has(domain)) await startDomain(domain, adoptLocal);
            else await pullAndApply(domain, false);
          }
        }
      });
    },
    flush() {
      return enqueue(async () => {
        if (closed) return;
        for (const domain of EXTENDED_DOMAINS) {
          const entry = active.get(domain);
          if (!entry) continue;
          if (entry.timer) {
            clearTimeout(entry.timer);
            entry.timer = undefined;
          }
          await pushLocalDiff(domain);
          await pullAndApply(domain, false);
        }
      });
    },
    stop() {
      closed = true;
      globalThis.removeEventListener?.('online', onOnline);
      for (const domain of [...active.keys()]) teardownDomain(domain);
    },
  };
}
