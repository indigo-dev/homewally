import { expect, it, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import {
  EXCLUDED_DOMAINS,
  EXTENDED_DOMAINS,
  openDomainJournal,
  planDomainChange,
  validateDomain,
  validateRecordId,
} from '../backends/firebase/domain-sync.mjs';

function fixture(domain = 'pinboard', epoch = 1) {
  const storage = new IDBFactory();
  const snapshot = { role: 'editor', rows: {}, disabled: false, revoked: false };
  const device = {
    uid: 'dev-1',
    projectId: 'family-sync-box',
    epoch,
    domainSnapshot: vi.fn(async () => structuredClone(snapshot)),
    applyDomain: vi.fn(async (dom, a) => {
      const change = planDomainChange(snapshot.rows[a.recordId], a);
      if (change.status !== 'write') return change;
      const revision = (snapshot.rows[a.recordId]?.revision ?? 0) + 1;
      snapshot.rows[a.recordId] = {
        revision,
        generation: snapshot.rows[a.recordId]?.state === 'active' ? snapshot.rows[a.recordId].generation : a.id,
        state: change.state,
        ...(change.state === 'active' ? { payload: structuredClone(change.payload) } : {}),
      };
      snapshot.cursor = { seq: a.seq, actionId: a.id, domain: dom, recordId: a.recordId, revision };
      return { status: 'confirmed', revision };
    }),
  };
  let time = 0;
  const open = (overrides = {}) => openDomainJournal({ ...device, ...overrides }, domain, { storage, now: () => time });
  return { storage, device, snapshot, open, expire: () => (time += 31000) };
}

it('rejects excluded local domains and invalid or demo record IDs', () => {
  for (const forbidden of EXCLUDED_DOMAINS) {
    expect(() => validateDomain(forbidden)).toThrow('Unsupported domain');
  }
  for (const badId of ['demo-123', '__proto__', 'a/b', '', 'x'.repeat(97)]) {
    expect(() => validateRecordId(badId)).toThrow('Invalid record ID');
  }
});

it.each(EXTENDED_DOMAINS)('supports offline queue, restart persistence, dropped-ack dedup, deletion and export for %s', async (domain) => {
  const { open, device } = fixture(domain, 2);
  const a = await open();
  expect(await a.sync()).toBe('synced');

  await a.put('rec-1', { title: 'One', v: 1 });
  await a.put('rec-2', { title: 'Two', v: 1 });
  expect(device.applyDomain).not.toHaveBeenCalled();

  // Simulate dropped acknowledgement after server commit on rec-1
  const commit = device.applyDomain.getMockImplementation();
  device.applyDomain.mockImplementationOnce(async (dom, action) => {
    await commit(dom, action);
    throw Error('offline');
  });
  await expect(a.sync()).rejects.toThrow('offline');
  a.close();

  // Reopen after restart: rec-1 is recognized via cursor, rec-2 gets seq 2 (no duplicate!)
  const b = await open();
  expect(await b.sync()).toBe('synced');
  expect(device.applyDomain.mock.calls.map(([, act]) => [act.recordId, act.seq])).toEqual([
    ['rec-1', 1],
    ['rec-2', 2],
  ]);

  // Delete rec-2 via tombstone and verify diagnostics + clean export (excludes tombstones)
  await b.remove('rec-2');
  expect(await b.sync()).toBe('synced');
  const view = await b.view();
  expect(view.diagnostics).toEqual({ epoch: 2, domain, active: 1, tombstones: 1, totalRows: 2 });
  expect(JSON.parse(await b.exportBackup())).toEqual({
    format: 'homewally-family-domain',
    version: 1,
    domain,
    records: [{ id: 'rec-1', payload: { title: 'One', v: 1 } }],
  });
  b.close();
});

it('parks per-record conflicts independently and supports both discard and local re-base resolution', async () => {
  const { open, snapshot } = fixture('localEvents');
  const j = await open();
  await j.sync();
  await j.put('ev-a', { title: 'Klavier', timeZone: 'Europe/Berlin' });
  await j.put('ev-b', { title: 'Sport', timeZone: 'Europe/Berlin' });
  await j.sync();

  // Queue edits to both ev-a and ev-b while offline; another device concurrently edits ev-a
  await j.put('ev-a', { title: 'Klavier 16:00', timeZone: 'Europe/Berlin' });
  await j.put('ev-b', { title: 'Sport 18:00', timeZone: 'Europe/Berlin' });
  snapshot.rows['ev-a'] = {
    ...snapshot.rows['ev-a'],
    revision: 2,
    payload: { title: 'Klavier abgesagt', timeZone: 'Europe/Berlin' },
  };

  expect(await j.sync()).toBe('conflict');
  const mid = await j.view();
  expect(mid.conflicts).toEqual(['ev-a']);
  // ev-b synced cleanly despite ev-a conflict!
  expect(mid.confirmedRows['ev-b'].payload.title).toBe('Sport 18:00');

  // Resolve ev-a with local override re-based onto revision 2
  await j.resolveConflictWithLocal('ev-a', { title: 'Klavier 16:30', timeZone: 'Europe/Berlin' });
  expect(await j.sync()).toBe('synced');
  expect((await j.view()).confirmedRows['ev-a']).toMatchObject({ revision: 3, payload: { title: 'Klavier 16:30' } });

  // Concurrent edit vs delete also conflicts and can be discarded
  await j.remove('ev-a');
  snapshot.rows['ev-a'] = { ...snapshot.rows['ev-a'], revision: 4, payload: { title: 'Klavier 17:00', timeZone: 'Europe/Berlin' } };
  expect(await j.sync()).toBe('conflict');
  await j.discardConflict('ev-a');
  expect(await j.sync()).toBe('synced');
  expect((await j.view()).rows['ev-a'].payload.title).toBe('Klavier 17:00');
  j.close();
});

it('handles disabled domains, reader mode, multi-tab leases, quota errors and revocation cleanup', async () => {
  const { open, snapshot, device } = fixture('meals');
  const j = await open();
  snapshot.disabled = true;
  expect(await j.sync()).toBe('disabled');
  snapshot.disabled = false;
  expect(await j.sync()).toBe('synced');

  // Quota rollback
  const fail = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  try {
    await expect(j.put('slot:2026-12-20:dinner', { kind: 'slot', customTitle: 'Suppe' })).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });
  } finally {
    fail.mockRestore();
  }
  expect((await j.view()).pending).toBe(0);

  // Reader cannot write
  snapshot.role = 'reader';
  expect(await j.sync()).toBe('reader');
  await expect(j.put('slot:2026-12-20:dinner', { kind: 'slot', customTitle: 'Suppe' })).rejects.toThrow('blocked');

  // Multi-tab lease fencing
  snapshot.role = 'editor';
  await j.sync();
  const gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const slow = await open({
    domainSnapshot: async () => {
      entered.resolve();
      await gate.promise;
      return device.domainSnapshot('meals');
    },
  });
  const running = slow.sync();
  await entered.promise;
  expect(await j.sync()).toBe('busy');
  gate.resolve();
  expect(await running).toBe('synced');

  // Revocation erases local domain journal
  await j.put('slot:2026-12-20:dinner', { kind: 'slot', customTitle: 'Pizza' });
  snapshot.revoked = true;
  expect(await j.sync()).toBe('revoked');
  expect((await j.view()).pending).toBe(0);
  slow.close();
  j.close();
});

it('shares one monotonic domainCursors/{uid} cleanly across multiple domains on the same device', async () => {
  const storage = new IDBFactory();
  const rowsByDomain = { pinboard: {}, birthdays: {} };
  let sharedCursor;
  const device = {
    uid: 'dev-shared',
    projectId: 'family-sync-box',
    epoch: 1,
    domainSnapshot: vi.fn(async (dom) => ({
      role: 'editor',
      rows: structuredClone(rowsByDomain[dom]),
      cursor: sharedCursor ? structuredClone(sharedCursor) : undefined,
      disabled: false,
      revoked: false,
    })),
    applyDomain: vi.fn(async (dom, a) => {
      const change = planDomainChange(rowsByDomain[dom][a.recordId], a);
      if (change.status !== 'write') return change;
      const revision = (rowsByDomain[dom][a.recordId]?.revision ?? 0) + 1;
      rowsByDomain[dom][a.recordId] = {
        revision,
        generation: rowsByDomain[dom][a.recordId]?.state === 'active' ? rowsByDomain[dom][a.recordId].generation : a.id,
        state: change.state,
        ...(change.state === 'active' ? { payload: structuredClone(change.payload) } : {}),
      };
      sharedCursor = { seq: a.seq, actionId: a.id, domain: dom, recordId: a.recordId, revision };
      return { status: 'confirmed', revision };
    }),
  };

  const todosJ = await openDomainJournal(device, 'pinboard', { storage });
  const bdaysJ = await openDomainJournal(device, 'birthdays', { storage });
  expect(await todosJ.sync()).toBe('synced');
  expect(await bdaysJ.sync()).toBe('synced');

  await todosJ.put('t-1', { text: 'Milch holen', memberIds: [], done: false });
  expect(await todosJ.sync()).toBe('synced');
  expect(sharedCursor).toMatchObject({ seq: 1, domain: 'pinboard', recordId: 't-1' });

  // Second domain picks up sharedCursor.seq === 1 without false sequence-conflict and commits seq === 2
  await bdaysJ.put('b-1', { name: 'Oma', month: 5, day: 12 });
  expect(await bdaysJ.sync()).toBe('synced');
  expect(sharedCursor).toMatchObject({ seq: 2, domain: 'birthdays', recordId: 'b-1' });

  // First domain writes again with seq === 3
  await todosJ.put('t-1', { text: 'Milch holen', memberIds: [], done: true });
  expect(await todosJ.sync()).toBe('synced');
  expect(sharedCursor).toMatchObject({ seq: 3, domain: 'pinboard', recordId: 't-1' });

  todosJ.close();
  bdaysJ.close();
});
