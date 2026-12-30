import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { createDomainSyncCoordinator } from '../backends/firebase/domain-bridge.mjs';
import { openDomainJournal, planDomainChange } from '../backends/firebase/domain-sync.mjs';
import { openJournal } from '../backends/firebase/journal.mjs';
import { planChange } from '../backends/firebase/shopping.mjs';

/** One family backend with epochs. `compact` does to the documents what the setup tool does. */
function family() {
  const cloud = { epoch: 1, rows: {}, cursors: {}, items: {}, itemCursors: {}, role: 'editor', loseReply: false, offline: false };
  const check = (epoch) => {
    if (cloud.offline) throw Object.assign(Error('offline'), { code: 'unavailable' });
    if (epoch !== cloud.epoch) throw Object.assign(Error('Wrong epoch'), { code: 'epoch-changed' });
  };
  const reply = (value) => {
    if (!cloud.loseReply) return value;
    cloud.loseReply = false;
    throw Object.assign(Error('lost'), { code: 'unavailable' });
  };
  const write = (rows, cursors, uid, action, id, fields) => {
    const old = rows[id];
    const revision = (old?.revision ?? 0) + 1;
    const active = old?.state === 'active';
    rows[id] = { revision, generation: active ? old.generation : action.id, writer: uid, seq: action.seq, ...fields };
    cursors[uid] = { seq: action.seq, actionId: action.id, itemId: id, recordId: id, domain: action.domain, revision };
    return reply({ status: 'confirmed', revision });
  };
  const guard = (cursors, uid, action) => {
    const last = cursors[uid];
    if (last?.seq === action.seq && last.actionId === action.id) return { status: 'duplicate' };
    if (action.seq !== (last?.seq ?? 0) + 1) return { status: 'sequence-conflict' };
  };
  cloud.device = (uid, epoch = cloud.epoch) => ({
    uid,
    projectId: 'epochs',
    epoch,
    async domainSnapshot(domain) {
      check(epoch);
      return structuredClone({ role: cloud.role, cursor: cloud.cursors[uid], rows: cloud.rows[domain] ?? {} });
    },
    async applyDomain(domain, action) {
      check(epoch);
      const early = guard(cloud.cursors, uid, action);
      if (early) return early;
      const rows = (cloud.rows[domain] ??= {});
      const change = planDomainChange(rows[action.recordId], action);
      if (change.status !== 'write') return change;
      const { state, payload } = structuredClone(change);
      return write(rows, cloud.cursors, uid, action, action.recordId, { state, ...(payload ? { payload } : {}) });
    },
    async shoppingSnapshot() {
      check(epoch);
      return structuredClone({ role: cloud.role, cursor: cloud.itemCursors[uid], rows: cloud.items });
    },
    async applyShopping(action) {
      check(epoch);
      const early = guard(cloud.itemCursors, uid, action);
      if (early) return early;
      const old = cloud.items[action.itemId];
      const change = planChange(old, action);
      if (change.status !== 'write') return change;
      const createdRevision = old?.state === 'active' ? old.createdRevision : (old?.revision ?? 0) + 1;
      return write(cloud.items, cloud.itemCursors, uid, action, action.itemId, {
        state: change.qty ? 'active' : 'removed',
        qty: change.qty,
        createdRevision,
      });
    },
  });
  cloud.compact = () => {
    const copy = (rows) =>
      Object.fromEntries(
        Object.entries(rows)
          .filter(([, row]) => row.state === 'active')
          .map(([id, row]) => [id, { ...row, revision: 1, seq: 0, ...(row.createdRevision ? { createdRevision: 1 } : {}) }]),
      );
    cloud.items = copy(cloud.items);
    cloud.rows = Object.fromEntries(Object.entries(cloud.rows).map(([domain, rows]) => [domain, copy(rows)]));
    cloud.cursors = {};
    cloud.itemCursors = Object.fromEntries(
      Object.entries(cloud.itemCursors)
        .filter(([, cursor]) => cloud.items[cursor.itemId])
        .map(([uid, cursor]) => [uid, { ...cursor, revision: 1 }]),
    );
    cloud.epoch++;
  };
  cloud.texts = (domain = 'pinboard') =>
    Object.fromEntries(Object.entries(cloud.rows[domain]).flatMap(([id, r]) => (r.state === 'active' ? [[id, r.payload.text]] : [])));
  return cloud;
}

function store(records = {}) {
  let current = Object.fromEntries(Object.entries(records).map(([id, text]) => [id, { text }]));
  return {
    read: () => structuredClone(current),
    apply(active, removed) {
      current = { ...current, ...structuredClone(active) };
      for (const id of removed) delete current[id];
    },
    subscribe: () => () => {},
    set(id, text) {
      if (text) current[id] = { text };
      else delete current[id];
    },
    texts: () => Object.fromEntries(Object.entries(current).map(([id, r]) => [id, r.text])),
  };
}
async function run(cloud, uid, local, storage, work = async () => {}) {
  const onStatus = vi.fn();
  const sync = createDomainSyncCoordinator({ device: cloud.device(uid), domains: { pinboard: local }, storage, onStatus, retryMs: 1e6 });
  await sync.reconcile(['pinboard'], cloud.role);
  await work(sync);
  sync.stop();
  return onStatus.mock.lastCall[0];
}

it('takes offline edits, new records and deletions into the new epoch', async () => {
  const cloud = family();
  const storage = new IDBFactory();
  const mine = store();
  await run(cloud, 'admin', store({ a: 'A', b: 'B', c: 'C', gone: 'alt' }), new IDBFactory());
  await run(cloud, 'me', mine, storage);
  expect(Object.keys(mine.texts())).toEqual(['a', 'b', 'c', 'gone']);

  // One edit reaches the journal only, the others happen while no sync runs at all.
  const journal = await openDomainJournal(cloud.device('me'), 'pinboard', { storage });
  await journal.put('a', { text: 'A offline' });
  journal.close();
  mine.set('a', 'A offline');
  mine.set('b');
  mine.set('neu', 'N');

  const others = store({ a: 'A', b: 'B', c: 'C', gone: 'alt' });
  await run(cloud, 'admin', others, new IDBFactory(), async (sync) => {
    others.set('gone');
    others.set('c', 'C Familie');
    await sync.flush();
  });
  cloud.compact();
  const status = await run(cloud, 'me', mine, storage);
  expect(status).toEqual({ pending: 0, issues: [], conflicts: [] });
  expect(cloud.texts()).toEqual({ a: 'A offline', c: 'C Familie', neu: 'N' });
  expect(mine.texts()).toEqual(cloud.texts());
});

it('turns competing edits into a conflict and never revives what the family deleted', async () => {
  const cloud = family();
  const storage = new IDBFactory();
  const mine = store();
  const others = store({ a: 'A', b: 'B', c: 'C' });
  const theirs = new IDBFactory();
  await run(cloud, 'admin', others, theirs);
  await run(cloud, 'me', mine, storage);
  for (const id of ['a', 'b', 'c']) mine.set(id, 'mein ' + id);
  others.set('a', 'Familie a');
  others.set('b');
  await run(cloud, 'admin', others, theirs);
  cloud.compact();
  let conflicts;
  await run(cloud, 'me', mine, storage, async (sync) => {
    await sync.flush();
    expect(cloud.texts()).toEqual({ a: 'Familie a', c: 'mein c' });
    expect(mine.texts()).toEqual({ a: 'mein a', b: 'mein b', c: 'mein c' });
    await sync.resolve('pinboard', 'a', 'local');
    await sync.resolve('pinboard', 'b', 'family');
    await sync.flush();
  }).then((status) => (conflicts = status.conflicts));
  expect(conflicts).toEqual([]);
  expect(cloud.texts()).toEqual({ a: 'mein a', c: 'mein c' });
  expect(mine.texts()).toEqual(cloud.texts());
});

it('recognizes an edit that arrived although its reply got lost, and survives two epoch changes', async () => {
  const cloud = family();
  const storage = new IDBFactory();
  let journal = await openDomainJournal(cloud.device('me'), 'pinboard', { storage });
  await journal.sync();
  await journal.put('a', { text: 'eins' });
  cloud.loseReply = true;
  await expect(journal.sync()).rejects.toThrow('lost');
  await journal.put('a', { text: 'zwei' });
  journal.close();
  cloud.compact();
  cloud.offline = true;
  journal = await openDomainJournal(cloud.device('me'), 'pinboard', { storage });
  await expect(journal.sync()).rejects.toThrow('offline');
  expect((await journal.view()).pending).toBe(2);
  journal.close();
  cloud.offline = false;
  cloud.compact();
  journal = await openDomainJournal(cloud.device('me'), 'pinboard', { storage });
  expect(await journal.sync()).toBe('synced');
  expect(cloud.texts()).toEqual({ a: 'zwei' });
  journal.close();
  // Another identity never sees these edits.
  const other = await openDomainJournal(cloud.device('other'), 'pinboard', { storage });
  expect((await other.view()).pending).toBe(0);
});

it('takes the shopping list along: additions merge, nothing is counted twice, stale checks become conflicts', async () => {
  const cloud = family();
  const storage = new IDBFactory();
  const admin = await openJournal(cloud.device('admin'), { storage: new IDBFactory() });
  await admin.sync();
  for (const id of ['milk', 'bread', 'apples', 'eggs']) await admin.enqueue('add', id);
  await admin.sync();

  let me = await openJournal(cloud.device('me'), { storage });
  await me.sync();
  await (await me.previewFirst(() => ({ list: [], custom: [] }))).confirm([]);
  await me.enqueue('add', 'milk');
  cloud.loseReply = true;
  await expect(me.sync()).rejects.toThrow('lost');
  expect(cloud.items.milk.qty).toBe(2);
  await me.enqueue('add', 'milk');
  await me.enqueue('add', 'bread');
  await me.enqueue('check', 'apples');
  await me.enqueue('check', 'eggs');
  await me.enqueue('add', 'tea');
  me.close();

  await admin.sync();
  await admin.enqueue('add', 'bread');
  await admin.enqueue('add', 'apples');
  await admin.enqueue('check', 'eggs');
  await admin.sync();
  cloud.compact();

  me = await openJournal(cloud.device('me'), { storage });
  expect((await me.prepareRemoval()).pending).toBe(6);
  expect(await me.sync()).toBe('conflict');
  const view = await me.view();
  expect(view).toMatchObject({ joined: true, pending: 1, conflicts: ['apples'] });
  const amounts = Object.fromEntries(Object.entries(cloud.items).map(([id, row]) => [id, row.qty]));
  expect(amounts).toEqual({ milk: 3, bread: 3, apples: 2, tea: 1 });
  await me.discardConflict('apples');
  expect(await me.sync()).toBe('synced');
});
