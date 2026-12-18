import { it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { familyBackup, previewRestore, restoredList } from '../backends/firebase/backup.mjs';
import { startSync } from '../backends/firebase/restart.mjs';
import { openJournal } from '../backends/firebase/journal.mjs';

const sample = () => ({
  role: 'editor',
  rows: {
    milk: { qty: 2, state: 'active', revision: 3, generation: 'secret', writer: 'uid' },
    apples: { qty: 0, state: 'removed', revision: 1 },
  },
  tokens: ['secret'],
});
function memory() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}
async function fixture(role = 'editor') {
  const local = memory(),
    storage = new IDBFactory(),
    events = new EventTarget();
  local.setItem('fc.shopping', 'private');
  const snapshot = { ...sample(), role };
  let online = true;
  const device = {
    uid: 'one',
    projectId: 'demo-one',
    epoch: 1,
    shoppingSnapshot: vi.fn(async () => structuredClone(snapshot)),
    applyShopping: vi.fn(),
    leave: vi.fn(async () => 'inactive'),
    unbind: vi.fn(),
    logout: vi.fn(),
    disconnect: vi.fn(),
  };
  const ready = Promise.withResolvers();
  const session = await startSync(device, { storage, local, events, online: () => online, report: ready.resolve });
  await ready.promise;
  const network = (value) => {
    online = value;
    events.dispatchEvent(new Event(value ? 'online' : 'offline'));
  };
  return { device, snapshot, local, storage, session, network };
}

it('restores a data-only copy separately without touching private data, family or pending journal', async () => {
  const { session, device, local, network } = await fixture();
  const backup = await session.exportFamily();
  expect(JSON.parse(backup)).toEqual({ format: 'homewally-family-shopping', version: 1, list: [{ itemId: 'milk', qty: 2 }] });
  network(false);
  await session.enqueue('add', 'milk');
  const before = await session.view();
  const preview = previewRestore(backup, local);
  expect(restoredList(local)).toBeNull();
  preview.list[0].qty = 99;
  preview.confirm();
  expect(restoredList(local).list).toEqual([{ itemId: 'milk', qty: 2 }]);
  expect(local.getItem('fc.shopping')).toBe('private');
  expect(await session.view()).toEqual(before);
  expect(device.applyShopping).not.toHaveBeenCalled();
  await expect(session.exportFamily()).rejects.toThrow('Live access');
  await session.close();
});

it('rejects invalid files and stale overwrites without losing the previous copy', () => {
  const local = memory(),
    backup = familyBackup(sample()),
    valid = JSON.parse(backup);
  const first = previewRestore(backup, local);
  previewRestore(familyBackup({ role: 'reader', rows: {} }), local).confirm();
  expect(() => first.confirm()).toThrow('Stale');
  for (const patch of [
    { version: 2 },
    { uid: 'foreign' },
    { format: 'family-calendar' },
    { list: [...valid.list, ...valid.list] },
    ...[{ qty: 100 }, { qty: 0 }, { qty: 1.5 }, { itemId: 'demo-one' }, { token: 'secret' }].map((extra) => ({
      list: [{ ...valid.list[0], ...extra }],
    })),
  ]) {
    expect(() => previewRestore(JSON.stringify({ ...valid, ...patch }), local)).toThrow();
  }
  for (const file of ['bad', 'x'.repeat(4097), 'null']) expect(() => previewRestore(file, local)).toThrow();
  const replace = previewRestore(backup, local);
  expect(replace.replacesCopy).toBe(true);
  local.setItem = () => {
    throw Error('Storage full');
  };
  expect(() => replace.confirm()).toThrow('Storage full');
  expect(restoredList(local).list).toEqual([]);
});

it('requires current membership for export, including readers', async () => {
  const { session, snapshot } = await fixture('reader');
  expect(await session.exportFamily()).toBe(familyBackup(sample()));
  snapshot.revoked = true;
  await expect(session.exportFamily()).rejects.toThrow('Access denied');
  await session.close();
});

it('requires explicit discard and warns about outstanding remote access when offline', async () => {
  const { session, device, network, storage, local } = await fixture();
  network(false);
  await session.enqueue('add', 'bread');
  const cancelled = await session.prepareExit('disconnect');
  cancelled.cancel();
  await expect(cancelled.confirm()).rejects.toThrow('Stale');
  const plan = await session.prepareExit('disconnect');
  expect(plan).toMatchObject({ pending: 1, remote: 'admin-required' });
  await expect(plan.confirm()).rejects.toThrow('Pending');
  await expect(plan.confirm({ discardPending: true })).rejects.toThrow('Remote access');
  expect((await session.view()).pending).toBe(1);
  expect(await plan.confirm({ discardPending: true, acceptRemote: true })).toMatchObject({ membership: 'admin-required', discarded: 1 });
  expect(device.leave).not.toHaveBeenCalled();
  expect(device.logout).toHaveBeenCalledOnce();
  expect(device.unbind).toHaveBeenCalledOnce();
  expect(local.getItem('fc.shopping')).toBe('private');
  const reopened = await openJournal(device, { storage });
  expect(await reopened.view()).toMatchObject({ pending: 0, confirmedRows: {} });
  reopened.close();
});

it('rejects a stale confirmation when another tab modifies the journal', async () => {
  const { session, device, storage, network } = await fixture();
  network(false);
  const plan = await session.prepareExit('reset');
  const other = await openJournal(device, { storage });
  await other.enqueue('add', 'apples');
  await expect(plan.confirm({ acceptRemote: true, discardPending: true })).rejects.toThrow('Stale');
  expect((await other.view()).pending).toBe(1);
  expect(device.logout).not.toHaveBeenCalled();
  other.close();
  await session.close();
});

it('resets local shopping data only and reports remote admin recovery', async () => {
  const { session, device, local } = await fixture('admin');
  previewRestore(await session.exportFamily(), local).confirm();
  local.setItem('other', 'keep');
  const plan = await session.prepareExit('reset');
  expect(plan.remote).toBe('owner-recovery');
  await expect(plan.confirm()).rejects.toThrow('Remote access');
  expect((await plan.confirm({ acceptRemote: true })).membership).toBe('owner-recovery');
  expect(local.getItem('fc.shopping')).toBeNull();
  expect(restoredList(local)).toBeNull();
  expect(local.getItem('other')).toBe('keep');
  expect(device.leave).not.toHaveBeenCalled();
  expect(device.applyShopping).not.toHaveBeenCalled();
});

it('reports failed online revocation without claiming the device is disabled', async () => {
  const { device, session } = await fixture();
  device.leave.mockRejectedValueOnce(Error('Connection lost'));
  const plan = await session.prepareExit('disconnect');
  expect((await plan.confirm()).membership).toBe('admin-required');
  expect(device.logout).toHaveBeenCalledOnce();
  expect(device.disconnect).toHaveBeenCalledOnce();
});

it('reports an uncertain in-flight write and never sends its successor after disconnection', async () => {
  const { session, device, storage, network } = await fixture();
  network(false);
  await session.enqueue('add', 'milk');
  await session.enqueue('add', 'bread');
  const sent = Promise.withResolvers(),
    reply = Promise.withResolvers(),
    logout = Promise.withResolvers();
  device.applyShopping.mockImplementationOnce(() => {
    sent.resolve();
    return reply.promise;
  });
  device.logout.mockImplementationOnce(() => logout.resolve());
  network(true);
  await sent.promise;
  const plan = await session.prepareExit('disconnect');
  expect(plan).toMatchObject({ pending: 2, uncertain: true });
  await expect(plan.confirm()).rejects.toThrow('Pending');
  const finished = plan.confirm({ discardPending: true });
  await logout.promise;
  reply.resolve({ status: 'confirmed' });
  expect(await finished).toMatchObject({ membership: 'inactive', uncertain: true });
  expect(device.applyShopping).toHaveBeenCalledOnce();
  const copy = await openJournal(device, { storage });
  expect(await copy.view()).toMatchObject({ pending: 0, confirmedRows: {} });
  copy.close();
});

it('counts parked conflicts and requires a fresh decision after connectivity changes', async () => {
  const { session, device, network } = await fixture();
  device.applyShopping.mockResolvedValueOnce({ status: 'conflict' });
  await session.enqueue('add', 'bread');
  await vi.waitFor(() => expect(session.status).toBe('conflict'));
  const plan = await session.prepareExit('disconnect');
  expect(plan).toMatchObject({ pending: 1, conflicts: 1, uncertain: false });
  network(false);
  await expect(plan.confirm({ discardPending: true })).rejects.toThrow('Stale');
  expect(device.logout).not.toHaveBeenCalled();
  await session.close();
});
