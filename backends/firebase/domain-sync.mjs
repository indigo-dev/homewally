// Multi-domain offline journal & conflict engine for HomeWally Milestone 3 family domains.
// Zero React dependencies; works identically in Node tests, browsers, and Capacitor WebViews.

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

export function validateRecordId(id) {
  if (
    typeof id !== 'string' ||
    !RECORD_ID_RE.test(id) ||
    id.startsWith('demo-') ||
    id === '__proto__' ||
    id === 'constructor' ||
    id === 'prototype'
  )
    throw Error('Invalid record ID');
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
  if (action.baseRevision === 0) {
    if (!active && oldRev === 0) return { status: 'write', state: 'active', payload: action.payload };
    if (!active) return { status: 'write', state: 'active', payload: action.payload };
    return { status: 'conflict' };
  }
  if (!active || oldRev !== action.baseRevision || oldGen !== action.baseGeneration) return { status: 'conflict' };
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

function reconcile(state, snapshot, domain) {
  const { rows, cursor, role } = snapshot;
  const head = state.pending[0];
  const seq = cursor?.seq ?? 0;
  if (Object.keys(state.rows).some((id) => revisionOf(rows[id]) < revisionOf(state.rows[id])) || seq < state.seq)
    throw Error('Stale snapshot');
  if (seq !== state.seq) {
    if (cursor?.domain !== domain && (!head || head.action.seq === undefined)) {
      // Another domain on the same device advanced the shared `domainCursors/{uid}` sequence cleanly.
      state.seq = seq;
    } else {
      const row = rows[cursor.recordId];
      if (
        head?.action.seq !== seq ||
        head.action.id !== cursor.actionId ||
        cursor.domain !== domain ||
        head.action.recordId !== cursor.recordId ||
        cursor.revision > revisionOf(row)
      ) {
        state.conflict = 'sequence-conflict';
        return;
      }
      state.pending.shift();
      state.seq = seq;
    }
  }
  state.rows = rows;
  state.role = role;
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
  state.pending.push({ action, result });
  return id;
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
          if (!state.role && !state.pending.length) state.seq = snapshot.cursor?.seq ?? 0;
          reconcile(state, snapshot, domain);
          let head = state.pending[0];
          if (previous && head?.action.id === previous.id) {
            if (previous.status === 'conflict') park(state, head.action.recordId);
            else if (previous.status === 'satisfied') state.pending.shift();
            else if (previous.status === 'sequence-conflict') state.conflict = previous.status;
            else throw Error('Missing confirmation');
          }
          if (state.conflict) return state.conflict;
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
          pending: state.pending.length + Object.values(state.blocked).reduce((s, list) => s + list.length, 0),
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
