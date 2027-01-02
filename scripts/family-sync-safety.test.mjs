import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDomainSyncCoordinator } from '../backends/firebase/domain-bridge.mjs';
import { createDomainLive } from '../backends/firebase/domain-live.mjs';
import { openDomainJournal } from '../backends/firebase/domain-sync.mjs';
import { createDomainStoreAdapters } from '../src/lib/familyDomainBridge';
import { myDayStore } from '../src/lib/myday';
import { makeCloud } from './family-cloud.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeStore(initial = {}) {
  let records = Object.fromEntries(Object.entries(initial).map(([id, text]) => [id, { text }]));
  const listeners = new Set();
  return {
    values: () => Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r.text])),
    set(next) {
      records = Object.fromEntries(Object.entries(next).map(([id, text]) => [id, { text }]));
      listeners.forEach((fn) => fn());
    },
    adapter: {
      read: () => structuredClone(records),
      apply(active, removed) {
        const next = { ...records };
        for (const id of removed) delete next[id];
        records = { ...next, ...structuredClone(active) };
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    },
  };
}

const running = [];
function start(device, stores, options = {}) {
  const statuses = [];
  const coordinator = createDomainSyncCoordinator({
    device,
    domains: Object.fromEntries(Object.entries(stores).map(([id, store]) => [id, store.adapter ?? store])),
    storage: new IDBFactory(),
    debounceMs: 0,
    retryMs: 20,
    random: () => 0,
    onStatus: (status) => statuses.push(status),
    ...options,
  });
  running.push(coordinator);
  return Object.assign(coordinator, { last: () => statuses.at(-1) });
}
afterEach(() => running.splice(0).forEach((c) => c.stop()));

describe('Family sync never loses local work', () => {
  it('keeps the recurrence and completed days of My Day tasks', async () => {
    const cloud = makeCloud();
    const task = {
      id: 'task-1',
      text: 'Zähne putzen',
      memberIds: [],
      bucket: 'anytime',
      done: false,
      createdAt: 1,
      recurrence: 'daily',
      completedDates: ['2026-12-29'],
    };
    myDayStore.set((cur) => ({ ...cur, tasks: [task] }));
    const { myday } = createDomainStoreAdapters();
    const first = start(cloud.device('dev-a'), { myday });
    await first.reconcile(['myday'], 'admin');

    expect(cloud.rows.myday['task-1'].payload).toMatchObject({ recurrence: 'daily', completedDates: ['2026-12-29'] });
    expect(myDayStore.get().tasks).toEqual([task]);

    first.stop();
    myDayStore.set((cur) => ({ ...cur, tasks: [] }));
    await start(cloud.device('dev-b'), { myday }).reconcile(['myday'], 'editor', { adoptLocal: false });
    expect(myDayStore.get().tasks).toEqual([task]);
  });

  it('sends edits and deletions made while no sync was running', async () => {
    const cloud = makeCloud();
    const storage = new IDBFactory();
    const store = makeStore({ a: 'alt', b: 'bleibt', c: 'weg' });
    const first = start(cloud.device('dev-a'), { pinboard: store }, { storage });
    await first.reconcile(['pinboard'], 'admin');
    first.stop();

    store.set({ a: 'neu', b: 'bleibt', d: 'dazu' });
    await cloud.other('pinboard', 'b', { text: 'von der Familie' });
    await start(cloud.device('dev-a'), { pinboard: store }, { storage }).reconcile(['pinboard'], 'admin');

    const expected = { a: 'neu', b: 'von der Familie', d: 'dazu' };
    expect(store.values()).toEqual(expected);
    expect(cloud.values('pinboard')).toEqual(expected);
  });

  it('keeps edits and deletions after starting offline, also across another restart', async () => {
    const cloud = makeCloud();
    const storage = new IDBFactory();
    const store = makeStore({ a: 'alt', b: 'weg' });
    const first = start(cloud.device('dev-a'), { pinboard: store }, { storage });
    await first.reconcile(['pinboard'], 'admin');
    first.stop();

    cloud.net.offline = true;
    const second = start(cloud.device('dev-a'), { pinboard: store }, { storage });
    await second.reconcile(['pinboard'], 'admin');
    store.set({ a: 'offline' });
    await second.flush();
    expect(second.last().pending).toBe(2);
    second.stop();

    cloud.net.offline = false;
    await start(cloud.device('dev-a'), { pinboard: store }, { storage }).reconcile(['pinboard'], 'admin');
    expect(store.values()).toEqual({ a: 'offline' });
    expect(cloud.values('pinboard')).toEqual({ a: 'offline' });
  });

  it('does not overwrite an edit that is still waiting when a remote change arrives', async () => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'alt', z: 'z' });
    await start(cloud.device('dev-a'), { pinboard: store }, { debounceMs: 60 }).reconcile(['pinboard'], 'admin');
    store.set({ a: 'mein Edit', z: 'z' });
    await cloud.other('pinboard', 'z', { text: 'fremd' });
    await vi.waitFor(() => expect(cloud.values('pinboard')).toEqual({ a: 'mein Edit', z: 'fremd' }));
    await vi.waitFor(() => expect(store.values()).toEqual({ a: 'mein Edit', z: 'fremd' }));
  });

  it('does not overwrite an edit made while a sync round is on its way', async () => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'alt' });
    const sync = start(cloud.device('dev-a'), { pinboard: store }, { debounceMs: 5000 });
    await sync.reconcile(['pinboard'], 'admin');
    cloud.net.beforeSnapshot = () => {
      cloud.net.beforeSnapshot = null;
      store.set({ a: 'währenddessen' });
    };
    await sync.flush();
    expect(store.values()).toEqual({ a: 'währenddessen' });
    await vi.waitFor(() => expect(cloud.values('pinboard')).toEqual({ a: 'währenddessen' }));
  });

  it('shows a conflict instead of silently replacing a simultaneous change of the same record', async () => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'alt' });
    const sync = start(cloud.device('dev-a'), { pinboard: store }, { debounceMs: 40 });
    await sync.reconcile(['pinboard'], 'admin');
    store.set({ a: 'meins' });
    await cloud.other('pinboard', 'a', { text: 'fremd' });
    await vi.waitFor(() => expect(sync.last().conflicts).toHaveLength(1));
    expect(sync.last().conflicts[0]).toEqual({
      domain: 'pinboard',
      id: 'a',
      local: { removed: false, label: 'meins' },
      remote: { removed: false, label: 'fremd' },
    });
    expect(cloud.values('pinboard')).toEqual({ a: 'fremd' });
    expect(store.values()).toEqual({ a: 'meins' });
  });

  it('does not treat a wiped local store as a deletion by the family', async () => {
    const cloud = makeCloud();
    const storage = new IDBFactory();
    const store = makeStore({ a: '1', b: '2', c: '3' });
    const first = start(cloud.device('dev-a'), { pinboard: store }, { storage });
    await first.reconcile(['pinboard'], 'admin');
    first.stop();
    store.set({});
    await start(cloud.device('dev-a'), { pinboard: store }, { storage }).reconcile(['pinboard'], 'admin');
    expect(store.values()).toEqual({ a: '1', b: '2', c: '3' });
    expect(cloud.values('pinboard')).toEqual({ a: '1', b: '2', c: '3' });
  });

  it('does not publish edits made as a reader after the role changes to editor', async () => {
    const cloud = makeCloud();
    await cloud.other('pinboard', 'a', { text: 'Familie' });
    const storage = new IDBFactory();
    const store = makeStore();
    const reader = start(cloud.device('dev-kid', 'reader'), { pinboard: store }, { storage });
    await reader.reconcile(['pinboard'], 'reader', { adoptLocal: false });
    store.set({ a: 'gekritzelt' });
    reader.stop();
    await start(cloud.device('dev-kid', 'editor'), { pinboard: store }, { storage }).reconcile(['pinboard'], 'editor', {
      adoptLocal: false,
    });
    expect(cloud.values('pinboard')).toEqual({ a: 'Familie' });
    expect(store.values()).toEqual({ a: 'Familie' });
  });
});

describe('One problem never stops the family sync', () => {
  it.each(['failApply', 'loseReply'])('recovers when %s hits one area and another area syncs first', async (fault) => {
    const cloud = makeCloud();
    const pinboard = makeStore();
    const birthdays = makeStore();
    const sync = start(cloud.device('dev-a'), { pinboard, birthdays }, { retryMs: 60000 });
    await sync.reconcile(['pinboard', 'birthdays'], 'admin');
    cloud.net[fault] = 'pinboard';
    pinboard.set({ n1: 'eins' });
    birthdays.set({ b1: 'Oma' });
    await sync.flush();
    pinboard.set({ n1: 'eins', n2: 'zwei' });
    await sync.flush();
    await sync.flush();
    expect(cloud.values('pinboard')).toEqual({ n1: 'eins', n2: 'zwei' });
    expect(cloud.values('birthdays')).toEqual({ b1: 'Oma' });
    expect(cloud.rows.pinboard.n1.revision).toBe(1);
    expect(sync.last()).toEqual({ pending: 0, issues: [], conflicts: [] });
  });

  it('heals areas that an earlier version had stopped for good', async () => {
    const cloud = makeCloud();
    const storage = new IDBFactory();
    const device = cloud.device('dev-a');
    const journal = await openDomainJournal(device, 'pinboard', { storage });
    await journal.sync();
    await journal.put('a', { text: 'wartet' });
    const db = await new Promise((resolve) => {
      const req = storage.open('fc.family.domains', 1);
      req.onsuccess = () => resolve(req.result);
    });
    const key = ['family-safety', 1, 'dev-a', 'pinboard'];
    await new Promise((resolve) => {
      const tx = db.transaction('journals', 'readwrite');
      const objects = tx.objectStore('journals');
      const read = objects.get(key);
      read.onsuccess = () => objects.put({ ...read.result, conflict: 'sequence-conflict' }, key);
      tx.oncomplete = resolve;
    });
    db.close();
    expect(await journal.sync()).toBe('synced');
    expect(cloud.values('pinboard')).toEqual({ a: 'wartet' });
    journal.close();
  });

  it.each([
    ['local', { a: 'zweite Fassung', n: 'neu' }],
    ['family', { a: 'Familie', n: 'neu' }],
  ])('keeps syncing other records during a conflict and settles it with "%s"', async (choice, expected) => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'alt' });
    const sync = start(cloud.device('dev-a'), { pinboard: store });
    await sync.reconcile(['pinboard'], 'admin');
    cloud.net.offline = true;
    store.set({ a: 'erste Fassung' });
    await sync.flush();
    cloud.net.offline = false;
    await cloud.other('pinboard', 'a', { text: 'Familie' });
    await sync.flush();
    store.set({ a: 'zweite Fassung', n: 'neu' });
    await sync.flush();
    expect(cloud.values('pinboard')).toEqual({ a: 'Familie', n: 'neu' });
    expect(sync.last().conflicts).toMatchObject([{ id: 'a', local: { label: 'zweite Fassung' } }]);

    await sync.resolve('pinboard', 'a', choice);
    expect(cloud.values('pinboard')).toEqual(expected);
    expect(store.values()).toEqual(expected);
    expect(sync.last().conflicts).toEqual([]);
  });

  it('settles a deletion conflict in favor of this device', async () => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'alt', b: 'b' });
    const sync = start(cloud.device('dev-a'), { pinboard: store }, { debounceMs: 40 });
    await sync.reconcile(['pinboard'], 'admin');
    store.set({ b: 'b' });
    await cloud.other('pinboard', 'a', { text: 'geändert' });
    await vi.waitFor(() => expect(sync.last().conflicts).toMatchObject([{ id: 'a', local: { removed: true } }]));
    await sync.resolve('pinboard', 'a', 'local');
    expect(cloud.values('pinboard')).toEqual({ b: 'b' });
    expect(store.values()).toEqual({ b: 'b' });
  });

  it('accepts a record created again under the same ID, such as a meal slot', async () => {
    const cloud = makeCloud();
    const store = makeStore({ slot: 'Suppe', x: 'x' });
    const sync = start(cloud.device('dev-a'), { meals: store });
    await sync.reconcile(['meals'], 'admin');
    store.set({ x: 'x' });
    await sync.flush();
    store.set({ slot: 'Pizza', x: 'x' });
    await sync.flush();
    store.set({ slot: 'Nudeln', x: 'x' });
    await sync.flush();
    expect(cloud.values('meals')).toEqual({ slot: 'Nudeln', x: 'x' });
    expect(sync.last().conflicts).toEqual([]);
  });

  it('retries on its own and reports lasting problems without revealing confidential titles', async () => {
    const cloud = makeCloud();
    const store = makeStore({ a: 'Blutdruck' });
    const sync = start(cloud.device('dev-a'), { health: store }, { debounceMs: 40 });
    await sync.reconcile(['health'], 'admin');
    cloud.net.failApply = 'health';
    store.set({ a: 'Blutdruck', b: 'neu' });
    await vi.waitFor(() => expect(cloud.values('health').b).toBe('neu'));

    cloud.net.offline = true;
    store.set({ a: 'meins', b: 'neu' });
    await vi.waitFor(() => expect(sync.last().issues).toEqual([{ domain: 'health', code: 'retry' }]));
    cloud.net.offline = false;
    await vi.waitFor(() => expect(sync.last()).toEqual({ pending: 0, issues: [], conflicts: [] }));

    store.set({ a: 'geheim', b: 'neu' });
    await cloud.other('health', 'a', { text: 'auch geheim' });
    await vi.waitFor(() => expect(sync.last().conflicts).toHaveLength(1));
    expect(JSON.stringify(sync.last())).not.toContain('geheim');

    cloud.net.code = 'resource-exhausted';
    cloud.net.offline = true;
    await sync.flush();
    expect(sync.last().issues).toEqual([{ domain: 'health', code: 'quota' }]);
  });
});

describe('Read quota', () => {
  it('needs a handful of reads per edit, independent of the number of records', async () => {
    const cloud = makeCloud();
    const many = Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['r' + i, 'v' + i]));
    const store = makeStore(many);
    await start(cloud.device('dev-a'), { pinboard: store }).reconcile(['pinboard'], 'admin');
    expect(Object.keys(cloud.values('pinboard'))).toHaveLength(300);
    expect(cloud.net.reads).toBeLessThan(300 * 8);

    cloud.net.reads = 0;
    const second = makeStore();
    await start(cloud.device('dev-b'), { pinboard: second }).reconcile(['pinboard'], 'editor');
    await wait(30);
    expect(cloud.net.reads).toBeLessThan(320);

    cloud.net.reads = 0;
    store.set({ ...many, r5: 'geändert' });
    await vi.waitFor(() => expect(second.values().r5).toBe('geändert'));
    await wait(30);
    expect(cloud.net.reads).toBeLessThan(25);
  }, 30000);

  it('waits for the listener, prefers newer own rows and falls back to a full read after a failure', async () => {
    let next, fail;
    const load = vi.fn(async () => ({ a: { revision: 5 } }));
    const off = vi.fn();
    const live = createDomainLive({
      load,
      timeoutMs: 20,
      listen: (n, f) => {
        [next, fail] = [n, f];
        return off;
      },
    });
    const onNews = vi.fn();
    const onFail = vi.fn();
    live.watch(onNews, onFail);
    await expect(live.rows()).rejects.toMatchObject({ code: 'unavailable' });
    const pending = live.rows();
    next({ a: { revision: 1 } });
    expect(await pending).toEqual({ a: { revision: 1 } });
    expect(onNews).not.toHaveBeenCalled();

    live.remember('a', { revision: 2 });
    expect(await live.rows()).toEqual({ a: { revision: 2 } });
    next({ a: { revision: 2 } });
    expect(onNews).not.toHaveBeenCalled();
    next({ a: { revision: 3 } });
    expect(onNews).toHaveBeenCalledTimes(1);
    expect(load).not.toHaveBeenCalled();

    fail(Error('lost'));
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(off).toHaveBeenCalledTimes(1);
    expect(await live.rows()).toEqual({ a: { revision: 5 } });
  });
});
