import { adoptPreviousEpoch } from './epoch-carry.mjs';
import { compareLists, selection, validatePreview } from './first-sync.mjs';
import { items, itemKeys, named, validLabel, validateItem, validateChange } from './shopping.mjs';
// Laboratory journal. No Firebase dependency or application stores.
const leaseMs = 30000;
const writable = (role) => role === 'editor' || role === 'admin';
const revision = (row) => row?.revision ?? 0;
const generation = (row) => (row?.state === 'active' ? row.generation : null);

function draft(state, itemId) {
  return (
    state.blocked[itemId]?.at(-1).result ?? state.pending.findLast((entry) => entry.action.itemId === itemId)?.result ?? state.rows[itemId]
  );
}

function park(state, itemId) {
  state.blocked[itemId] = state.pending.filter((entry) => entry.action.itemId === itemId);
  state.pending = state.pending.filter((entry) => entry.action.itemId !== itemId);
  delete state.blocked[itemId][0].action.seq;
}

function reconcile(state, snapshot) {
  const { rows, cursor, role } = snapshot;
  const head = state.pending[0];
  const seq = cursor?.seq ?? 0;
  if (Object.keys(state.rows).some((id) => revision(rows[id]) < revision(state.rows[id])) || seq < state.seq) throw Error('Stale snapshot');
  if (seq !== state.seq) {
    const row = rows[cursor.itemId];
    if (
      head?.action.seq !== seq ||
      head.action.id !== cursor.actionId ||
      head.action.itemId !== cursor.itemId ||
      cursor.revision > revision(row)
    ) {
      state.conflict = 'sequence-conflict';
      return;
    }
    state.pending.shift();
    state.seq = seq;
    if (head.action.type === 'add' && head.action.baseGeneration === null && row.createdRevision <= cursor.revision) {
      for (const entry of state.pending) {
        if (entry.action.itemId === cursor.itemId && entry.action.baseGeneration === head.action.id) {
          entry.action.baseGeneration = row.generation;
          if (entry.result.generation === head.action.id) entry.result.generation = row.generation;
        }
      }
    }
  }
  state.rows = rows;
  state.role = role;
}

function append(state, uid, type, itemId, qty, label) {
  validateItem(itemId);
  validateChange(type, qty);
  if (!writable(state.role) || state.conflict || state.blocked[itemId]) throw Error('Writing blocked');
  const base = draft(state, itemId);
  const old = base?.qty ?? 0;
  if (type !== 'adopt' && (type === 'add' ? old >= 99 : !old)) throw Error('Invalid action');
  if (type === 'set' && qty === old) return null;
  const entry = entryFor(uid, type, itemId, qty, label, base);
  state.pending.push(entry);
  return entry.action.id;
}

function entryFor(uid, type, itemId, qty, label, base) {
  const old = base?.qty ?? 0;
  const id = crypto.randomUUID();
  const action = { uid, id, itemId, type, qty, baseGeneration: generation(base), baseRevision: revision(base) };
  const target = type === 'add' ? old + 1 : type === 'check' ? 0 : qty;
  const result = { revision: revision(base) + 1, generation: generation(base) ?? id, state: target ? 'active' : 'removed', qty: target };
  if (named(itemId) && target) {
    const name = base?.label ?? label;
    if (!validLabel(name)) throw Error('Missing product name');
    action.label = name;
    result.label = name;
  }
  return { action, result };
}

const openCount = (state) => state.pending.length + Object.values(state.blocked).reduce((sum, list) => sum + list.length, 0);
const sameItem = (a, b) => (a?.qty ?? 0) === (b?.qty ?? 0) && generation(a) === generation(b);

/**
 * Moves the open edits of the previous epoch (`state.carry`) onto the first snapshot of the new one. A compaction
 * copies active items with their generation, restarts revisions and drops checked-off items.
 */
function carryOver(state, snapshot, uid) {
  const { rows, cursor } = snapshot;
  const old = state.carry;
  delete state.carry;
  state.rows = rows;
  state.role = snapshot.role;
  state.seq = cursor?.seq ?? 0;
  state.blocked = old.blocked;
  if (old.joined) state.joined = true;
  const head = old.pending[0];
  // The last edit may have arrived although its confirmation got lost. Nobody else writes as this device.
  const arrived =
    head?.action.seq !== undefined &&
    (cursor?.actionId === head.action.id ||
      (rows[head.action.itemId]?.writer === uid &&
        !sameItem(old.rows[head.action.itemId], rows[head.action.itemId]) &&
        rows[head.action.itemId].qty === head.result.qty));
  const open = arrived ? old.pending.slice(1) : old.pending;
  for (const itemId of new Set(open.map((entry) => entry.action.itemId))) {
    const entries = open.filter((entry) => entry.action.itemId === itemId);
    const row = rows[itemId];
    const before = arrived && head.action.itemId === itemId ? row : old.rows[itemId];
    if (!row && entries.at(-1).result.state === 'removed') continue;
    const additions = entries.every(({ action }) => action.type === 'add');
    const compatible = generation(before) === null || generation(before) === generation(row);
    if (sameItem(before, row) || (additions && row && compatible && row.qty + entries.length <= 99)) {
      for (const { action } of entries) {
        const next = entryFor(uid, action.type, itemId, action.qty, action.label, draft(state, itemId));
        state.pending.push(next);
      }
    } else {
      delete entries[0].action.seq;
      state.blocked[itemId] = entries;
    }
  }
}

function upgrade(req) {
  if (!req.result.objectStoreNames.contains('journals')) {
    req.result.createObjectStore('journals');
    return;
  }
  // v1 used an item-scoped key and stored only milk.
  const store = req.transaction.objectStore('journals');
  const scan = store.openCursor();
  scan.onsuccess = () => {
    const cursor = scan.result;
    if (!cursor) return;
    const { key, value } = cursor;
    if (key.length === 4 && key[3] === 'milk') {
      const { row, ...state } = value;
      state.rows = { milk: row };
      state.blocked = {};
      for (const entry of state.pending) entry.action.itemId = 'milk';
      if (state.conflict === 'conflict') {
        park(state, 'milk');
        delete state.conflict;
      }
      delete state.lease;
      store.add(state, key.slice(0, 3));
      cursor.delete();
    }
    cursor.continue();
  };
}

export async function openJournal(device, { storage = globalThis.indexedDB, now = Date.now } = {}) {
  const { uid, projectId, epoch } = device;
  if (!uid || !projectId || !Number.isSafeInteger(epoch) || epoch < 1) throw Error('Missing binding');
  const key = [projectId, epoch, uid];
  const db = await new Promise((resolve, reject) => {
    const req = storage.open('fc.family.pilot', 2);
    req.onupgradeneeded = () => upgrade(req);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  db.onversionchange = () => db.close();
  await adoptPreviousEpoch(db, key, (state) => ({ pending: [], seq: 0, rows: {}, blocked: {}, carry: state.carry ?? state }));

  // Keep the entire read/modify/write synchronous inside one IDB transaction.
  // Never report success on a request before the transaction itself commits.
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
        const snapshot = await device.shoppingSnapshot();
        const next = await owned((state) => {
          signal?.throwIfAborted();
          checkBinding();
          if (snapshot.revoked) {
            state.erase = true;
            return 'revoked';
          }
          if (state.carry) carryOver(state, snapshot, uid);
          if (!state.role && !state.pending.length) state.seq = snapshot.cursor?.seq ?? 0;
          reconcile(state, snapshot);
          let head = state.pending[0];
          if (previous && head?.action.id === previous.id) {
            if (previous.status === 'conflict') park(state, head.action.itemId);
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
        const result = await device.applyShopping(next);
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

  async function previewFirst(readPrivate, signal) {
    const check = () => {
      signal?.throwIfAborted();
      checkBinding();
    };
    check();
    const { instance, seen } = await access((state) => {
      if (!state.role || state.conflict || state.pending.length || Object.keys(state.blocked).length) throw Error('Journal not ready');
      if (state.joined) throw Error('Already joined');
      return { instance: state.instance, seen: { canWrite: writable(state.role), ...compareLists(readPrivate(), state.rows) } };
    }, 'readonly');
    check();
    const preview = Object.freeze(seen);
    let cancelled = false;
    const checkActive = () => {
      check();
      if (cancelled) throw Error('Cancelled');
    };
    return Object.freeze({
      ...preview,
      cancel: () => {
        cancelled = true;
      },
      async confirm(choices = []) {
        checkActive();
        const changes = selection(preview, choices);
        if (choices.length && !preview.canWrite) throw Error('Read only');
        const latest = await device.shoppingSnapshot(true);
        checkActive();
        if (latest.revoked) throw Error('Revoked');
        if (changes.length && !writable(latest.role)) throw Error('Read only');
        return access((state) => {
          checkActive();
          if (instance !== state.instance) throw Error('Stale preview');
          if (state.joined) throw Error('Already joined');
          if (
            !state.role ||
            state.conflict ||
            state.pending.length ||
            Object.keys(state.blocked).length ||
            (latest.cursor?.seq ?? 0) !== state.seq
          )
            throw Error('Journal not ready');
          if (changes.length && !writable(state.role)) throw Error('Read only');
          const source = readPrivate();
          validatePreview(compareLists(source, latest.rows), changes);
          validatePreview(compareLists(source, state.rows), changes);
          for (const { itemId, qty } of changes) append(state, uid, 'adopt', itemId, qty);
          state.joined = true;
          return changes.map((line) => line.itemId);
        });
      },
    });
  }

  async function prepareRemoval() {
    checkBinding();
    // Check the concrete actions, not just their count. A tab may replace one
    // pending change with another while the confirmation is visible.
    const fingerprint = ({ instance, role, joined, seq, pending, blocked, conflict, carry }) =>
      JSON.stringify([instance, role, joined, seq, pending, blocked, conflict, carry?.pending, carry?.blocked]);
    const preview = await access(
      (state) => ({
        fingerprint: fingerprint(state),
        role: state.role,
        pending: openCount(state) + (state.carry ? openCount(state.carry) : 0),
        conflicts: Object.keys(state.blocked).length,
        uncertain: (state.carry ?? state).pending[0]?.action.seq !== undefined || !!state.conflict,
      }),
      'readonly',
    );
    const { fingerprint: expected, ...summary } = preview;
    return {
      ...summary,
      remove: () =>
        access((state) => {
          checkBinding();
          if (fingerprint(state) !== expected) throw Error('Stale exit');
          state.erase = true;
        }),
    };
  }

  return {
    prepareRemoval,
    previewFirst,
    sync,
    close: () => db.close(),
    clear: () =>
      access((state) => {
        state.erase = true;
      }),
    view: (itemId = 'milk') =>
      access((state) => {
        validateItem(itemId);
        const conflicts = Object.keys(state.blocked);
        const rows = Object.fromEntries(
          itemKeys(state.rows, state.blocked, Object.fromEntries(state.pending.map((e) => [e.action.itemId, 1]))).map((id) => [
            id,
            draft(state, id),
          ]),
        );
        const confirmedValues = Object.values(state.rows);
        const active = confirmedValues.filter((r) => r?.state === 'active').length;
        const tombstones = confirmedValues.filter((r) => r?.state === 'removed').length;
        return {
          joined: state.joined === true,
          row: rows[itemId],
          rows,
          confirmed: state.rows[itemId],
          confirmedRows: state.rows,
          pending: openCount(state) + (state.carry ? openCount(state.carry) : 0),
          conflict: state.conflict ?? (state.blocked[itemId] ? 'conflict' : undefined),
          conflicts,
          role: state.role,
          seq: state.seq,
          diagnostics: { epoch, active, tombstones, totalRows: confirmedValues.length },
        };
      }, 'readonly'),
    enqueue: (type, itemId = 'milk', qty) =>
      access((state) => {
        if (type === 'adopt') throw Error('Preview required');
        return append(state, uid, type, itemId, qty);
      }),
    // Apply the UI batch atomically against the exact visible versions.
    replaceVisible: (visible, targets, labels = {}) =>
      access((state) => {
        checkBinding();
        if (!state.joined || !writable(state.role)) throw Error('Not joined');
        for (const [itemId, qty] of Object.entries(targets)) {
          validateItem(itemId);
          validateChange('set', qty);
          const base = visible[itemId];
          const current = draft(state, itemId);
          if (revision(base) !== revision(current) || generation(base) !== generation(current) || base?.qty !== current?.qty)
            throw Error('Stale list');
          const old = current?.qty ?? 0;
          if (qty === old) continue;
          if (!qty) append(state, uid, 'check', itemId);
          else if (qty === old + 1) append(state, uid, 'add', itemId, undefined, labels[itemId]);
          else {
            if (!old) append(state, uid, 'add', itemId, undefined, labels[itemId]);
            append(state, uid, 'set', itemId, qty);
          }
        }
      }),
    clearList: (visible) =>
      access((state) => {
        if (!writable(state.role) || state.conflict) throw Error('Writing blocked');
        const queued = [],
          skipped = [];
        for (const itemId of [...items, ...Object.keys(visible).filter(named)]) {
          const seen = visible[itemId];
          if (seen?.state !== 'active') continue;
          const current = draft(state, itemId);
          if (
            state.blocked[itemId] ||
            generation(current) !== seen.generation ||
            revision(current) !== seen.revision ||
            current.qty !== seen.qty
          ) {
            skipped.push(itemId);
            continue;
          }
          append(state, uid, 'check', itemId);
          queued.push(itemId);
        }
        return { queued, skipped };
      }),
    discardConflict: (itemId = 'milk') =>
      access((state) => {
        validateItem(itemId);
        if (!state.blocked[itemId] || state.lease || state.conflict) throw Error('No confirmed conflict');
        delete state.blocked[itemId];
      }),
  };
}
