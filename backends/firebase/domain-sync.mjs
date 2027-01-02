// Multi-domain offline journal & conflict engine for HomeWally Milestone 3 family domains.
// Zero React dependencies; works identically in Node tests, browsers, and Capacitor WebViews.

import { adoptPreviousEpoch } from './epoch-carry.mjs';

export const EXTENDED_DOMAINS = Object.freeze([
  'members',
  'pinboard',
  'localEvents',
  'meals',
  'birthdays',
  'school',
  'waste',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
  'flatshare',
  'games',
  'weather',
  'departures',
  'study',
  'timer',
  'finance',
  'meds',
  'training',
  'myday',
  'sharedCalendars',
]);
export const ALL_SYNC_DOMAINS = Object.freeze(['shopping', ...EXTENDED_DOMAINS]);
export const EXCLUDED_DOMAINS = Object.freeze(['cycle', 'photos', 'calendars', 'voice', 'launcher', 'reminderSnoozes']);

const RECORD_ID_RE = /^[a-zA-Z0-9:_-]{1,96}$/;
const leaseMs = 30000;
const writable = (role) => role === 'editor' || role === 'admin';
const revisionOf = (row) => row?.revision ?? 0;
const generationOf = (row) => (row?.state === 'active' ? row.generation : null);

export function validateDomain(domain) {
  if (typeof domain !== 'string' || !EXTENDED_DOMAINS.includes(domain)) throw Error('Unsupported domain');
}

export function isRecordId(id) {
  return (
    typeof id === 'string' && RECORD_ID_RE.test(id) && !id.startsWith('demo-') && !['__proto__', 'constructor', 'prototype'].includes(id)
  );
}

export function validateRecordId(id) {
  if (!isRecordId(id)) throw Error('Invalid record ID');
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

export function samePayload(a, b) {
  return stableStringify(a) === stableStringify(b);
}

/**
 * Pure conflict planner for one domain record action (`put` or `delete`).
 * Never uses blind Last-Write-Wins: concurrent modifications always surface as explicit `conflict`.
 */
export function planDomainChange(oldRow, action) {
  validateRecordId(action.recordId);
  if (!['put', 'delete'].includes(action.type)) throw Error('Invalid domain action');
  const active = oldRow?.state === 'active';
  const oldRev = revisionOf(oldRow);
  const oldGen = generationOf(oldRow);

  if (action.type === 'delete') {
    if (!active) return { status: 'satisfied' };
    if (oldRev !== action.baseRevision || oldGen !== action.baseGeneration) return { status: 'conflict' };
    return { status: 'write', state: 'removed' };
  }

  // type === 'put'
  if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) throw Error('Invalid payload');
  if (active && samePayload(oldRow.payload, action.payload)) return { status: 'satisfied' };
  if (!active) {
    // A new record, or one deliberately created again after its known deletion (e.g. the same meal slot).
    const known = action.baseGeneration === null && (action.baseRevision === 0 || action.baseRevision === oldRev);
    return known ? { status: 'write', state: 'active', payload: action.payload } : { status: 'conflict' };
  }
  if (oldRev !== action.baseRevision || oldGen !== action.baseGeneration) return { status: 'conflict' };
  return { status: 'write', state: 'active', payload: action.payload };
}

function draft(state, recordId) {
  return (
    state.blocked[recordId]?.at(-1)?.result ??
    state.pending.findLast((entry) => entry.action.recordId === recordId)?.result ??
    state.rows[recordId]
  );
}

function park(state, recordId) {
  state.blocked[recordId] = state.pending.filter((entry) => entry.action.recordId === recordId);
  state.pending = state.pending.filter((entry) => entry.action.recordId !== recordId);
  if (state.blocked[recordId][0]) delete state.blocked[recordId][0].action.seq;
}

/** Lets follow-up edits of the same record continue from the version the server actually holds. */
function rebase(state, recordId, row) {
  const next = state.pending.find((entry) => entry.action.recordId === recordId);
  if (!next || !row) return;
  next.action.baseRevision = revisionOf(row);
  next.action.baseGeneration = generationOf(row);
}

const openCount = (state) => state.pending.length + Object.values(state.blocked).reduce((sum, list) => sum + list.length, 0);

function sameState(a, b) {
  if (a?.state !== 'active' || b?.state !== 'active') return a?.state !== 'active' && b?.state !== 'active';
  return samePayload(a.payload, b.payload);
}

function reconcile(state, snapshot, domain, uid) {
  const { rows, cursor, role } = snapshot;
  const seq = cursor?.seq ?? 0;
  if (Object.keys(state.rows).some((id) => revisionOf(rows[id]) < revisionOf(state.rows[id])) || seq < state.seq)
    throw Error('Stale snapshot');
  // Earlier versions stopped a domain for good here. Its queued edits are still valid and are sent again.
  delete state.conflict;
  if (seq !== state.seq) {
    const head = state.pending[0];
    const row = head && rows[head.action.recordId];
    if (head && cursor.domain === domain && head.action.id === cursor.actionId) {
      if (cursor.revision > revisionOf(row)) throw Error('Stale snapshot');
      state.pending.shift();
      if (cursor.revision === revisionOf(row)) rebase(state, head.action.recordId, row);
    } else if (head?.action.seq !== undefined) {
      // The reply got lost and another domain advanced the shared cursor meanwhile.
      if (row?.writer === uid && row.seq === head.action.seq) {
        state.pending.shift();
        rebase(state, head.action.recordId, row);
      } else {
        // Safe to repeat: an applied edit is `satisfied`, a competing one becomes a visible conflict.
        delete head.action.seq;
      }
    }
    state.seq = seq;
  }
  state.rows = rows;
  state.role = role;
  for (const id of Object.keys(state.blocked)) {
    if (sameState(draft(state, id), rows[id])) delete state.blocked[id];
  }
}

function append(state, uid, domain, type, recordId, payload, overrideBase) {
  validateDomain(domain);
  validateRecordId(recordId);
  if (!['put', 'delete'].includes(type)) throw Error('Invalid action');
  if (!writable(state.role) || state.conflict || state.blocked[recordId]) throw Error('Writing blocked');
  const base = overrideBase ?? draft(state, recordId);
  if (type === 'put') {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Invalid payload');
    if (base?.state === 'active' && samePayload(base.payload, payload)) return null;
  } else if (base?.state !== 'active') {
    return null;
  }
  const entry = entryFor(uid, domain, type, recordId, payload, base);
  state.pending.push(entry);
  return entry.action.id;
}

function entryFor(uid, domain, type, recordId, payload, base) {
  const id = crypto.randomUUID();
  const baseRevision = revisionOf(base);
  const baseGeneration = generationOf(base);
  const action = {
    uid,
    id,
    domain,
    recordId,
    type,
    ...(type === 'put' ? { payload: structuredClone(payload) } : {}),
    baseRevision,
    baseGeneration,
  };
  const result = {
    revision: baseRevision + 1,
    generation: baseGeneration ?? id,
    state: type === 'delete' ? 'removed' : 'active',
    ...(type === 'put' ? { payload: structuredClone(payload) } : {}),
  };
  return { action, result };
}

const versionOf = (row) => ({ revision: revisionOf(row), generation: generationOf(row) });

/**
 * Queues everything the user changed since `seen`, the local state after the last sync, based on the version
 * they actually saw. Edits to a parked record update its draft, so one conflict never stops other records.
 * `mayWrite(type, id)` keeps records untouched that this device must not change, whatever its store contains.
 */
function captureLocal(state, uid, domain, local, seen, mayWrite) {
  const next = Object.create(null);
  let queued = 0;
  const edit = (type, id, payload) => {
    const parked = state.blocked[id];
    if (parked) {
      const { revision, generation } = parked.at(-1).result;
      const result = { revision, generation };
      parked.at(-1).result =
        type === 'put' ? { ...result, state: 'active', payload: structuredClone(payload) } : { ...result, state: 'removed' };
      return;
    }
    const current = draft(state, id);
    if (type === 'put' ? current?.state === 'active' && samePayload(current.payload, payload) : current?.state !== 'active') return;
    let base = current;
    if (!state.pending.some((entry) => entry.action.recordId === id)) {
      const prior = seen[id];
      if (prior && (prior.revision !== revisionOf(current) || prior.generation !== generationOf(current)))
        base = { state: 'active', revision: prior.revision, generation: prior.generation };
      else if (!prior && current?.state === 'active') base = { state: 'removed', revision: 0 };
    }
    if (append(state, uid, domain, type, id, payload, base)) queued++;
  };
  for (const [id, payload] of Object.entries(local)) {
    const prior = seen[id];
    if (prior && samePayload(prior.payload, payload)) {
      next[id] = prior;
      continue;
    }
    if (!mayWrite('put', id)) {
      if (prior) next[id] = prior;
      continue;
    }
    edit('put', id, payload);
    next[id] = { payload: structuredClone(payload), ...versionOf(draft(state, id)) };
  }
  for (const id of Object.keys(seen)) {
    if (Object.hasOwn(local, id)) continue;
    if (mayWrite('delete', id)) edit('delete', id);
    else next[id] = seen[id];
  }
  return { seen: next, queued };
}

/** Without a stored baseline, today's local state counts as already seen. Only later edits are changes. */
function initialBaseline(state, local) {
  const seen = Object.create(null);
  const ids = new Set([...Object.keys(state.rows), ...Object.keys(state.blocked), ...state.pending.map((e) => e.action.recordId)]);
  for (const id of ids) {
    const row = draft(state, id);
    if (row?.state === 'active' && Object.hasOwn(local, id)) seen[id] = { payload: structuredClone(local[id]), ...versionOf(row) };
  }
  return seen;
}

/**
 * Moves the open edits of the previous epoch (`state.carry`) onto the first snapshot of the new one. A compaction
 * copies active records with their generation and writer, restarts revisions and drops deleted records.
 */
function carryOver(state, snapshot, domain, uid) {
  const { rows } = snapshot;
  const old = state.carry;
  delete state.carry;
  state.rows = rows;
  state.role = snapshot.role;
  state.seq = snapshot.cursor?.seq ?? 0;
  state.blocked = old.blocked;
  const continued = (id) =>
    sameState(old.rows[id], rows[id]) && (rows[id]?.state !== 'active' || rows[id].generation === old.rows[id].generation);
  const moved = new Set();
  for (const id of new Set(old.pending.map((entry) => entry.action.recordId))) {
    const entries = old.pending.filter((entry) => entry.action.recordId === id);
    const mine = entries.at(-1).result;
    // The last edit may have arrived although its confirmation got lost.
    const arrived = rows[id]
      ? rows[id].writer === uid && entries.some((entry) => sameState(entry.result, rows[id]))
      : entries.some((entry) => entry.result.state === 'removed');
    const clean = continued(id) || arrived;
    if (sameState(mine, rows[id])) {
      moved.add(id);
      continue;
    }
    const entry = entryFor(uid, domain, mine.state === 'active' ? 'put' : 'delete', id, mine.payload, rows[id]);
    if (clean) {
      state.pending.push(entry);
      moved.add(id);
    } else state.blocked[id] = [entry];
  }
  if (old.baseline) {
    state.baseline = Object.create(null);
    for (const [id, prior] of Object.entries(old.baseline)) {
      const known = prior.revision === revisionOf(old.rows[id]) && prior.generation === generationOf(old.rows[id]);
      const valid =
        rows[id]?.state === 'active' && (moved.has(id) || (known && continued(id)) || samePayload(prior.payload, rows[id].payload));
      // An edit of a version the family has replaced meanwhile must become a conflict.
      state.baseline[id] = { payload: prior.payload, ...(valid ? versionOf(draft(state, id)) : { revision: 0, generation: 'replaced' }) };
    }
    state.carried = true;
  }
  // Their tombstones are gone, so this device has to be told once that the family deleted these records.
  const known = new Set([...Object.keys(old.baseline ?? {}), ...Object.keys(old.rows), ...(old.gone ?? [])]);
  state.gone = [...known].filter((id) => rows[id]?.state !== 'active');
}

export async function openDomainJournal(device, domain, { storage = globalThis.indexedDB, now = Date.now } = {}) {
  validateDomain(domain);
  const { uid, projectId, epoch } = device;
  if (!uid || !projectId || !Number.isSafeInteger(epoch) || epoch < 1) throw Error('Missing binding');
  const key = [projectId, epoch, uid, domain];
  const db = await new Promise((resolve, reject) => {
    const req = storage.open('fc.family.domains', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('journals')) req.result.createObjectStore('journals');
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  db.onversionchange = () => db.close();
  await adoptPreviousEpoch(db, key, (state) => ({ pending: [], seq: 0, rows: {}, blocked: {}, carry: state.carry ?? state }));

  function access(change, mode = 'readwrite') {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('journals', mode);
      const store = tx.objectStore('journals');
      let result, failure;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error ?? Error('Storage aborted'));
      const read = store.get(key);
      read.onsuccess = () => {
        try {
          const state = read.result ?? { pending: [], seq: 0, rows: {}, blocked: {} };
          result = change(state);
          if (mode === 'readwrite') {
            if (state.erase) store.delete(key);
            else store.put(state, key);
          }
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  }

  function checkBinding() {
    if (device.isCurrent?.() === false || device.uid !== uid || device.projectId !== projectId || device.epoch !== epoch)
      throw Error('Binding changed');
  }

  async function sync(signal) {
    signal?.throwIfAborted();
    const token = crypto.randomUUID();
    const acquired = await access((state) => {
      if (state.lease?.until > now() && state.lease.until <= now() + leaseMs) return false;
      state.instance ??= crypto.randomUUID();
      state.lease = { token, until: now() + leaseMs };
      return true;
    });
    if (!acquired) return 'busy';
    const owned = (fn) =>
      access((state) => {
        if (state.lease?.token !== token || state.lease.until <= now()) throw Object.assign(Error('Sender expired'), { code: 'aborted' });
        state.lease.until = now() + leaseMs;
        return fn(state);
      });
    try {
      let previous;
      let resequenced = 0;
      for (;;) {
        signal?.throwIfAborted();
        checkBinding();
        const snapshot = await device.domainSnapshot(domain);
        const next = await owned((state) => {
          signal?.throwIfAborted();
          checkBinding();
          if (snapshot.revoked) {
            state.erase = true;
            return 'revoked';
          }
          if (snapshot.disabled) return 'disabled';
          if (state.carry) carryOver(state, snapshot, domain, uid);
          if (!state.role && !state.pending.length) state.seq = snapshot.cursor?.seq ?? 0;
          reconcile(state, snapshot, domain, uid);
          let head = state.pending[0];
          if (previous && head?.action.id === previous.id) {
            if (previous.status === 'conflict') park(state, head.action.recordId);
            else if (previous.status === 'satisfied') {
              state.pending.shift();
              rebase(state, head.action.recordId, state.rows[head.action.recordId]);
            } else if (previous.status === 'sequence-conflict') {
              // Another tab or domain was faster. Take the next free number instead of giving up.
              if (++resequenced > 3) throw Object.assign(Error('Sequence busy'), { code: 'aborted' });
              delete head.action.seq;
            } else throw Error('Missing confirmation');
          }
          if (!writable(state.role)) return 'reader';
          head = state.pending[0];
          if (!head) return Object.keys(state.blocked).length ? 'conflict' : 'synced';
          head.action.seq ??= state.seq + 1;
          return { ...head.action };
        });
        if (typeof next === 'string') return next;
        signal?.throwIfAborted();
        checkBinding();
        const result = await device.applyDomain(domain, next);
        previous = { id: next.id, status: result.status };
      }
    } finally {
      try {
        await access((state) => {
          if (state.lease?.token === token) delete state.lease;
          else if (!state.role && !state.lease) state.erase = true;
        });
      } catch {
        // Ignore lease cleanup errors (e.g. closed IndexedDB during teardown) so the original error surfaces.
      }
    }
  }

  return {
    domain,
    sync,
    close: () => db.close(),
    clear: () =>
      access((state) => {
        state.erase = true;
      }),
    put: (recordId, payload) => access((state) => append(state, uid, domain, 'put', recordId, payload)),
    remove: (recordId) => access((state) => append(state, uid, domain, 'delete', recordId)),
    /**
     * Records local edits atomically with the state they were compared to. `seen` is null after a start and
     * then comes from the last session. Returns null while this device may not write.
     */
    capture: (local, seen = null, mayWrite = () => true) =>
      access((state) => {
        if (!writable(state.role)) return null;
        let base = seen ?? state.baseline;
        // A completely empty store after a start means lost storage, not that the family deleted everything.
        if (!seen && base && Object.keys(local).length === 0 && Object.keys(base).length > 1) base = null;
        const result = captureLocal(state, uid, domain, local, base ?? initialBaseline(state, local), mayWrite);
        state.baseline = result.seen;
        delete state.carried;
        return result;
      }),
    saveBaseline: (seen) =>
      access((state) => {
        state.baseline = seen;
        delete state.carried;
        delete state.gone;
      }),
    resolveConflict: (recordId, choice) =>
      access((state) => {
        validateRecordId(recordId);
        if (!['local', 'family'].includes(choice)) throw Error('Invalid choice');
        if (!state.blocked[recordId]) throw Error('No confirmed conflict');
        const mine = draft(state, recordId);
        delete state.blocked[recordId];
        if (choice === 'family') {
          // Deleted before a compaction: no tombstone tells this device to remove its copy.
          if (!state.rows[recordId]) state.gone = [...(state.gone ?? []), recordId];
          return null;
        }
        return append(state, uid, domain, mine.state === 'active' ? 'put' : 'delete', recordId, mine.payload, state.rows[recordId]);
      }),
    discardConflict: (recordId) =>
      access((state) => {
        validateRecordId(recordId);
        if (!state.blocked[recordId] || state.lease || state.conflict) throw Error('No confirmed conflict');
        delete state.blocked[recordId];
      }),
    resolveConflictWithLocal: (recordId, payload) =>
      access((state) => {
        validateRecordId(recordId);
        if (!state.blocked[recordId] || state.lease || state.conflict) throw Error('No confirmed conflict');
        delete state.blocked[recordId];
        const latest = state.rows[recordId];
        return append(state, uid, domain, 'put', recordId, payload, latest);
      }),
    view: () =>
      access((state) => {
        const keys = new Set([...Object.keys(state.rows), ...Object.keys(state.blocked), ...state.pending.map((e) => e.action.recordId)]);
        const rows = {};
        for (const id of keys) rows[id] = draft(state, id);
        const confirmedValues = Object.values(state.rows);
        const active = confirmedValues.filter((r) => r?.state === 'active').length;
        const tombstones = confirmedValues.filter((r) => r?.state === 'removed').length;
        return {
          domain,
          rows,
          confirmedRows: state.rows,
          pending: openCount(state) + (state.carry ? openCount(state.carry) : 0),
          carried: state.carried === true,
          gone: state.gone ?? [],
          conflicts: Object.keys(state.blocked),
          conflict: state.conflict,
          role: state.role,
          seq: state.seq,
          diagnostics: { epoch, domain, active, tombstones, totalRows: confirmedValues.length },
        };
      }, 'readonly'),
    exportBackup: () =>
      access((state) => {
        if (!['reader', 'editor', 'admin'].includes(state.role)) throw Error('Access denied');
        const records = Object.entries(state.rows)
          .filter(([, row]) => row?.state === 'active' && row.payload)
          .map(([id, row]) => ({ id, payload: structuredClone(row.payload) }));
        return JSON.stringify({ format: 'homewally-family-domain', version: 1, domain, records });
      }, 'readonly'),
  };
}
