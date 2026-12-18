import { planChange } from '../backends/firebase/shopping.mjs';
import { it, expect, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { openJournal } from '../backends/firebase/journal.mjs';

function fixture() {
  const storage = new IDBFactory();
  const snapshot = { role: 'editor', rows: {} };
  const device = {
    uid: 'uid',
    projectId: 'demo-one',
    epoch: 1,
    shoppingSnapshot: async () => structuredClone(snapshot),
    applyShopping: vi.fn(async (a) => {
      const change = planChange(snapshot.rows[a.itemId], a);
      if (change.status !== 'write') return change;
      const revision = (snapshot.rows[a.itemId]?.revision ?? 0) + 1;
      snapshot.rows[a.itemId] = {
        revision,
        generation: a.baseGeneration ?? a.id,
        state: change.qty ? 'active' : 'removed',
        qty: change.qty,
        createdRevision: a.baseGeneration ? snapshot.rows[a.itemId].createdRevision : revision,
      };
      snapshot.cursor = { seq: a.seq, actionId: a.id, itemId: a.itemId, revision };
      return { status: 'confirmed' };
    }),
  };
  let time = 0;
  const open = (overrides = {}) => openJournal({ ...device, ...overrides }, { storage, now: () => time });
  return { storage, device, snapshot, open, expire: () => (time += 31000) };
}

it('persists ordered changes across restart and retries exactly the numbered head after a network error', async () => {
  const { device, open } = fixture();
  const first = await open();
  await expect(first.enqueue('add')).rejects.toThrow('blocked');
  await first.sync();
  await expect(first.enqueue('check')).rejects.toThrow('Invalid');
  const id = await first.enqueue('add');
  await first.enqueue('add');
  await first.enqueue('check');
  await first.enqueue('add');
  expect(device.applyShopping).not.toHaveBeenCalled();
  device.applyShopping.mockRejectedValueOnce(Error('offline'));
  await expect(first.sync()).rejects.toThrow('offline');
  first.close();
  const second = await open();
  expect(await second.view()).toMatchObject({ pending: 4, row: { qty: 1 }, seq: 0 });
  await second.sync();
  const sent = device.applyShopping.mock.calls.map(([a]) => a);
  expect(sent.map((a) => a.seq)).toEqual([1, 1, 2, 3, 4]);
  expect(sent[0]).toEqual(sent[1]);
  expect(sent[0].id).toBe(id);
  expect(await second.view()).toMatchObject({ pending: 0, seq: 4, row: { qty: 1, revision: 4 } });
});

it('serializes concurrent appends and excludes a second sender while the first is alive', async () => {
  const { open, device } = fixture();
  const a = await open(),
    b = await open();
  await a.sync();
  await Promise.all([a.enqueue('add'), b.enqueue('add')]);
  const gate = Promise.withResolvers(),
    entered = Promise.withResolvers();
  const slow = await open({
    shoppingSnapshot: async () => {
      entered.resolve();
      await gate.promise;
      return device.shoppingSnapshot();
    },
  });
  const running = slow.sync();
  await entered.promise;
  expect(await b.sync()).toBe('busy');
  gate.resolve();
  expect(await running).toBe('synced');
  expect(device.applyShopping).toHaveBeenCalledTimes(2);
  expect((await b.view()).row.qty).toBe(2);
});

it('recovers an expired sender and fences late callbacks even after reset', async () => {
  const { open, expire, device } = fixture();
  const a = await open();
  await a.sync();
  for (const reset of [false, true]) {
    await a.enqueue('add');
    const entered = Promise.withResolvers(),
      gate = Promise.withResolvers();
    const stale = await open({
      shoppingSnapshot: async () => {
        entered.resolve();
        await gate.promise;
        return { role: 'editor', rows: {} };
      },
    });
    const running = stale.sync();
    await entered.promise;
    if (reset) await a.clear();
    else expire();
    expect(await a.sync()).toBe('synced');
    gate.resolve();
    await expect(running).rejects.toThrow('expired');
    expect((await a.view()).row.qty).toBe(1);
  }
  expect(device.applyShopping).toHaveBeenCalledTimes(1);
});

it('isolates projects, epochs and identities and blocks a changed adapter before sending', async () => {
  const { open, device } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  for (const key of [{ projectId: 'demo-other' }, { epoch: 2 }, { uid: 'other' }]) {
    expect((await (await open(key)).view()).pending).toBe(0);
  }
  const mutable = {
    ...device,
    shoppingSnapshot: async () => {
      mutable.uid = 'other';
      return { role: 'editor' };
    },
  };
  const changed = await openJournal(mutable, { storage: new IDBFactory() });
  await expect(changed.sync()).rejects.toThrow('Binding changed');
  expect(device.applyShopping).not.toHaveBeenCalled();
});

it('does not acknowledge failed storage or lose previously stored actions', async () => {
  const { open } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  const failure = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  try {
    await expect(a.enqueue('add')).rejects.toMatchObject({ name: 'QuotaExceededError' });
  } finally {
    failure.mockRestore();
  }
  expect(await a.view()).toMatchObject({ pending: 1, row: { qty: 1 } });
});

it('pauses on read-only access and rejects stale snapshots or incompatible cursors', async () => {
  const { open, device, snapshot } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  snapshot.role = 'reader';
  expect(await a.sync()).toBe('reader');
  await expect(a.enqueue('add')).rejects.toThrow('blocked');
  expect(device.applyShopping).not.toHaveBeenCalled();
  snapshot.role = 'editor';
  await a.sync();
  await a.enqueue('check');
  const row = snapshot.rows.milk;
  delete snapshot.rows.milk;
  await expect(a.sync()).rejects.toThrow('Stale');
  snapshot.rows.milk = row;
  snapshot.cursor = { seq: 2, actionId: 'unknown', revision: 1 };
  expect(await a.sync()).toBe('sequence-conflict');
  await expect(a.discardConflict()).rejects.toThrow('No confirmed');
  expect((await a.view()).pending).toBe(1);
});
it('parks only the conflicting article and its dependent actions across restarts', async () => {
  const { open, snapshot } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  await a.sync();
  await a.enqueue('check');
  await a.enqueue('add', 'apples');
  await a.enqueue('add');
  await a.enqueue('set', 'apples', 4);
  snapshot.rows.milk.qty = 2;
  snapshot.rows.milk.revision++;
  expect(await a.sync()).toBe('conflict');
  a.close();
  const b = await open();
  expect(await b.view()).toMatchObject({
    pending: 2,
    seq: 3,
    conflicts: ['milk'],
    confirmedRows: { milk: { qty: 2 }, apples: { qty: 4 } },
  });
  await expect(b.enqueue('add')).rejects.toThrow('blocked');
  await b.enqueue('set', 'apples', 3);
  await b.sync();
  expect((await b.view('apples')).confirmed.qty).toBe(3);
  await b.discardConflict();
  expect(await b.view()).toMatchObject({ seq: 4, pending: 0, row: { qty: 2 } });
});

it('keeps new items and skips local edits made after preview when clearing', async () => {
  const { open } = fixture();
  const a = await open(),
    b = await open();
  await a.sync();
  await a.enqueue('add');
  await a.enqueue('add', 'bread');
  const preview = (await a.view()).rows;
  await b.enqueue('add', 'apples');
  await b.enqueue('add', 'bread');
  expect(await a.clearList(preview)).toEqual({ queued: ['milk'], skipped: ['bread'] });
  await b.sync();
  expect((await b.view()).confirmedRows).toMatchObject({ milk: { state: 'removed' }, bread: { qty: 2 }, apples: { qty: 1 } });
});

it('releases the sequence number for an already reached quantity without another write', async () => {
  const { open, snapshot } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  await a.sync();
  await a.enqueue('set', 'milk', 6);
  await a.enqueue('add', 'bread');
  snapshot.rows.milk.qty = 6;
  snapshot.rows.milk.revision++;
  await a.sync();
  expect(await a.view()).toMatchObject({ seq: 2, pending: 0, confirmedRows: { milk: { qty: 6, revision: 2 }, bread: { qty: 1 } } });
  expect(snapshot.cursor.itemId).toBe('bread');
});

it('validates catalog and quantity and never checks off a replaced generation', async () => {
  const { open, snapshot } = fixture();
  const a = await open();
  await a.sync();
  for (const key of ['__proto__', 'unknown-product', 'milk/other']) await expect(a.enqueue('add', key)).rejects.toThrow('Invalid');
  await expect(a.enqueue('set', 'milk', 2)).rejects.toThrow('Invalid');
  await a.enqueue('add');
  for (const qty of [-1, 0.5, 100, '5', null, NaN]) await expect(a.enqueue('set', 'milk', qty)).rejects.toThrow('Invalid');
  await a.enqueue('set', 'milk', 99);
  await expect(a.enqueue('add')).rejects.toThrow('Invalid');
  await a.sync();
  await a.enqueue('set', 'milk', 0);
  snapshot.rows.milk = { ...snapshot.rows.milk, generation: 'replacement', revision: 4, qty: 1 };
  expect(await a.sync()).toBe('conflict');
  expect(snapshot.rows.milk.qty).toBe(1);
});

it('stops all items on ambiguous network failure and checks the cursor before continuing', async () => {
  const { open, device } = fixture();
  const a = await open();
  await a.sync();
  await a.enqueue('add');
  await a.enqueue('add', 'bread');
  const commit = device.applyShopping.getMockImplementation();
  device.applyShopping.mockImplementationOnce(async (action) => {
    await commit(action);
    throw Error('offline');
  });
  await expect(a.sync()).rejects.toThrow('offline');
  expect(device.applyShopping).toHaveBeenCalledTimes(1);
  await a.sync();
  expect(device.applyShopping.mock.calls.map(([a]) => [a.itemId, a.seq])).toEqual([
    ['milk', 1],
    ['bread', 2],
  ]);
});

it('migrates a numbered milk action from the original IndexedDB key', async () => {
  const { storage, open, device } = fixture();
  const request = storage.open('fc.family.pilot', 1);
  await new Promise((resolve, reject) => {
    request.onupgradeneeded = () => {
      const action = { uid: device.uid, id: crypto.randomUUID(), seq: 1, type: 'add', baseRevision: 0, baseGeneration: null };
      request.result
        .createObjectStore('journals')
        .put({ role: 'editor', pending: [{ action, result: { qty: 1 } }], seq: 0 }, [device.projectId, 1, device.uid, 'milk']);
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
  const a = await open();
  expect((await a.view()).pending).toBe(1);
  await a.enqueue('add', 'apples');
  expect(await a.sync()).toBe('synced');
  expect(await a.view()).toMatchObject({ pending: 0, seq: 2, confirmedRows: { milk: { qty: 1 }, apples: { qty: 1 } } });
});
function privateList() {
  return {
    list: [
      { itemId: 'milk', qty: 2 },
      { itemId: 'apples', qty: 3 },
      { itemId: 'bread', qty: 6, demo: true },
      { itemId: 'demo-123', qty: 4 },
      { itemId: 'home', qty: 1 },
      { itemId: 'ext:tea', qty: 2 },
    ],
    custom: [{ id: 'home', name: 'Private milk' }],
    bought: { milk: 15 },
    hidden: ['milk'],
  };
}
const milkChoice = { itemId: 'milk', mode: 'personal' };
const appleChoice = { itemId: 'apples', mode: 'personal' };

it('defaults to family only and omits demo, private metadata and unsupported product names', async () => {
  const { open, snapshot, device } = fixture();
  snapshot.rows.milk = { qty: 1, revision: 1, generation: 'g', state: 'active' };
  const journal = await open();
  await journal.sync();
  const source = privateList();
  const preview = await journal.previewFirst(() => source);
  expect(preview).toMatchObject({ personalCount: 4, privateOnly: 2, customCount: 1, familyCount: 1, overlaps: 1 });
  expect(preview.lines.map((line) => line.itemId)).toEqual(['milk', 'apples']);
  expect(JSON.stringify(preview)).not.toContain('Private milk');
  expect((await journal.view()).joined).toBe(false);
  expect(await preview.confirm()).toEqual([]);
  await journal.sync();
  expect(source).toEqual(privateList());
  expect(device.applyShopping).not.toHaveBeenCalled();
  expect((await journal.view()).joined).toBe(true);
});

it('cancels without saving and rejects invalid, duplicate, demo and excessive selections', async () => {
  const { open, snapshot } = fixture();
  snapshot.rows.milk = { qty: 98, revision: 1, generation: 'g', state: 'active' };
  const journal = await open();
  await journal.sync();
  const preview = await journal.previewFirst(privateList);
  for (const choices of [
    [milkChoice, milkChoice],
    [{ itemId: 'bread', mode: 'personal' }],
    [{ itemId: 'milk', mode: 'sum' }],
    [{ itemId: 'milk', mode: 'auto' }],
    [{ itemId: 'home', mode: 'personal' }],
  ]) {
    await expect(preview.confirm(choices)).rejects.toThrow();
  }
  await expect(journal.enqueue('adopt', 'milk', 3)).rejects.toThrow('Preview required');
  preview.cancel();
  await expect(preview.confirm([milkChoice])).rejects.toThrow('Cancelled');
  expect(await journal.view()).toMatchObject({ joined: false, pending: 0 });
});

it('confirms once across tabs and restores only selected items after restart', async () => {
  const { open, device } = fixture();
  const a = await open(),
    b = await open();
  await a.sync();
  const first = await a.previewFirst(privateList),
    second = await b.previewFirst(privateList);
  const attempts = await Promise.allSettled([first.confirm([appleChoice]), second.confirm([appleChoice])]);
  expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  a.close();
  b.close();
  const restored = await open();
  expect(await restored.view()).toMatchObject({ joined: true, pending: 1 });
  await restored.sync();
  await expect(restored.previewFirst(privateList)).rejects.toThrow('Already joined');
  expect(device.applyShopping).toHaveBeenCalledTimes(1);
  expect(device.applyShopping.mock.calls[0][0]).toMatchObject({ type: 'adopt', itemId: 'apples', qty: 3 });
  expect((await restored.view()).confirmedRows).toMatchObject({ apples: { qty: 3 } });
});

it('rechecks all selected quantities before enqueueing any and catches a change after confirmation', async () => {
  const { open, snapshot } = fixture();
  const a = await open();
  await a.sync();
  const source = privateList();
  const preview = await a.previewFirst(() => source);
  source.list[0].demo = true;
  await expect(preview.confirm([appleChoice, milkChoice])).rejects.toThrow('Stale');
  expect((await a.view()).pending).toBe(0);
  delete source.list[0].demo;
  await preview.confirm([appleChoice, milkChoice]);
  snapshot.rows.apples = { qty: 6, generation: 'other', createdRevision: 1, revision: 1, state: 'active' };
  expect(await a.sync()).toBe('conflict');
  expect(await a.view()).toMatchObject({ conflicts: ['apples'], confirmedRows: { milk: { qty: 2 }, apples: { qty: 6 } } });
});

it('blocks revoked and read-only devices and refuses stale previews across a binding change', async () => {
  const { open, snapshot } = fixture();
  snapshot.role = 'reader';
  const a = await open();
  await a.sync();
  const preview = await a.previewFirst(privateList);
  await expect(preview.confirm([milkChoice])).rejects.toThrow('Read only');
  snapshot.revoked = true;
  await expect(preview.confirm()).rejects.toThrow('Revoked');
  const other = await open({ isCurrent: () => false });
  await expect(other.previewFirst(privateList)).rejects.toThrow('Binding changed');
});

it('rolls back the joined marker and all selections on quota failure', async () => {
  const { open } = fixture();
  const a = await open();
  await a.sync();
  const preview = await a.previewFirst(privateList);
  const fail = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw Error('Storage full');
  });
  try {
    await expect(preview.confirm([milkChoice, appleChoice])).rejects.toThrow('Storage full');
  } finally {
    fail.mockRestore();
  }
  expect(await a.view()).toMatchObject({ pending: 0, joined: false });
  expect(await preview.confirm([appleChoice])).toEqual(['apples']);
});

it('invalidates old previews after a reset even when the same UID reconnects', async () => {
  const { open } = fixture();
  const a = await open();
  await a.sync();
  const preview = await a.previewFirst(privateList);
  await a.clear();
  await a.sync();
  await expect(preview.confirm([milkChoice])).rejects.toThrow('Stale');
  expect(await a.view()).toMatchObject({ joined: false, pending: 0 });
});

it('does not enqueue the same quantity twice or accept ambiguous private inputs', async () => {
  const { open, snapshot } = fixture();
  snapshot.rows.milk = { qty: 2, revision: 1, generation: 'g', state: 'active' };
  const journal = await open();
  await journal.sync();
  const source = privateList();
  source.list.push(source.list[0]);
  await expect(journal.previewFirst(() => source)).rejects.toThrow('duplicate');
  source.list.pop();
  const preview = await journal.previewFirst(() => source);
  expect(await preview.confirm([milkChoice])).toEqual([]);
  expect(await journal.view()).toMatchObject({ joined: true, pending: 0 });
});

it('requires confirmation, persists a visible batch atomically and rejects stale versions', async () => {
  const { open, snapshot } = fixture();
  const journal = await open();
  await journal.sync();
  await expect(journal.replaceVisible({}, { milk: 3 })).rejects.toThrow();
  const preview = await journal.previewFirst(() => ({ list: [], custom: [] }));
  await preview.confirm([]);
  const { rows } = await journal.view();
  await journal.replaceVisible(rows, { milk: 3, bread: 1 });
  expect(await journal.view()).toMatchObject({ pending: 3, rows: { milk: { qty: 3 }, bread: { qty: 1 } } });
  await expect(journal.replaceVisible(rows, { apples: 1, milk: 2 })).rejects.toThrow('Stale list');
  expect((await journal.view()).rows.apples).toBeUndefined();
  await journal.sync();
  expect(snapshot.rows.milk.qty).toBe(3);
  expect(snapshot.rows.bread.qty).toBe(1);
  const current = await journal.view();
  await journal.replaceVisible(current.rows, { milk: 0, bread: 0 });
  await journal.sync();
  expect(snapshot.rows.milk.state).toBe('removed');
  expect(snapshot.rows.bread.state).toBe('removed');
  journal.close();
});
it('rolls back invalid quantities and refuses edits on reader devices', async () => {
  const { open, snapshot } = fixture();
  const journal = await open();
  await journal.sync();
  await (await journal.previewFirst(() => ({ list: [], custom: [] }))).confirm([]);
  await expect(journal.replaceVisible({}, { bread: 2, apples: 100 })).rejects.toThrow();
  expect((await journal.view()).pending).toBe(0);
  snapshot.role = 'reader';
  await journal.sync();
  await expect(journal.replaceVisible({}, { milk: 1 })).rejects.toThrow();
  journal.close();
});

it('keeps large restocks private without blocking the other pilot items', async () => {
  const { open } = fixture();
  const journal = await open();
  await journal.sync();
  const preview = await journal.previewFirst(() => ({
    list: [
      { itemId: 'milk', qty: 120 },
      { itemId: 'bread', qty: 2 },
    ],
    custom: [],
  }));
  expect(preview.privateOnly).toBe(1);
  expect(preview.lines.map((l) => l.itemId)).toEqual(['bread']);
  await expect(preview.confirm([{ itemId: 'milk', mode: 'personal' }])).rejects.toThrow();
  await preview.confirm([{ itemId: 'bread', mode: 'personal' }]);
  expect((await journal.view()).rows.bread.qty).toBe(2);
  journal.close();
});

it('reports epoch, active count and tombstone count in journal diagnostics', async () => {
  const { open } = fixture();
  const journal = await open({ epoch: 2 });
  await journal.sync();
  await journal.enqueue('add', 'milk');
  await journal.enqueue('add', 'bread');
  await journal.sync();
  await journal.enqueue('check', 'bread');
  await journal.sync();
  expect((await journal.view()).diagnostics).toEqual({ epoch: 2, active: 1, tombstones: 1, totalRows: 2 });
  journal.close();
});
