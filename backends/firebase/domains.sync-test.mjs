// Full sync of all areas: real app stores and adapters, real journal, real Firestore and rules (emulator).
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createDomainSyncCoordinator } from './domain-bridge.mjs';
import { EXTENDED_DOMAINS } from './domain-sync.mjs';
import { provision } from './owner.mjs';
import { approve, invite, renderCode, requestPairing, revoke } from './pairing.mjs';
import { connectDevice, dbHost, projectId, verifyEmulators } from './pilot.mjs';

// The sample family gives every domain realistic records. Here they count as real ones, and no photos are fetched.
vi.mock('../../src/lib/id', async (original) => {
  const mod = await original();
  return { ...mod, demoId: mod.uid, isDemoId: () => false };
});
vi.mock('../../src/lib/frame', async (original) => ({ ...(await original()), addDemoPhotos: async () => 0 }));

const { configStore } = await import('../../src/lib/config');
const { loadDemo } = await import('../../src/lib/demoData');
const { calendarShares, sharedCalendars } = await import('../../src/lib/sharedCalendarStore');
const { clearSyncedDomainStores, createDomainStoreAdapters } = await import('../../src/lib/familyDomainBridge');
const { birthdays } = await import('../../src/lib/birthdays');
const { localEvents } = await import('../../src/lib/localEvents');
const { gamesRecordsStore } = await import('../../src/games/store');
const { myDayStore } = await import('../../src/lib/myday');

const devices = [];
let admin, editor;

async function connect(name, role) {
  const device = await connectDevice(name);
  devices.push(device);
  if (role === 'admin') await provision(renderCode('owner', device.uid));
  else {
    const pending = await invite(admin);
    await approve(admin, pending.id, await requestPairing(device, pending.image), role);
  }
  return device;
}
beforeAll(async () => {
  verifyEmulators(process.env);
  await fetch('http://' + dbHost + '/emulator/v1/projects/' + projectId + '/databases/(default)/documents', { method: 'DELETE' });
  admin = await connect('sync-admin', 'admin');
  editor = await connect('sync-editor', 'editor');
});
afterAll(() => Promise.all(devices.map((d) => d.disconnect())));

function memoryStore() {
  let records = {};
  const listeners = new Set();
  return {
    read: () => structuredClone(records),
    apply(active, removed) {
      records = { ...records, ...structuredClone(active) };
      for (const id of removed) delete records[id];
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    edit(id, payload) {
      records = { ...records };
      if (payload) records[id] = payload;
      else delete records[id];
      listeners.forEach((listener) => listener());
    },
  };
}
function start(device, domains, storage = new IDBFactory()) {
  const state = { status: null, errors: [] };
  const sync = createDomainSyncCoordinator({
    device,
    domains,
    storage,
    debounceMs: 20,
    retryMs: 200,
    onStatus: (status) => (state.status = status),
    onError: (domain, error) => state.errors.push(domain + ': ' + (error.code ?? '') + ' ' + error.message),
  });
  return { state, sync, storage };
}
const readAll = (adapters) => Object.fromEntries(EXTENDED_DOMAINS.map((domain) => [domain, adapters[domain].read()]));

it('carries the complete data of all areas to a second device', async () => {
  loadDemo();
  configStore.set((cur) => ({ ...cur, members: cur.members.map((m) => ({ ...m, demo: undefined })) }));
  const [first, second] = configStore.get().members;
  birthdays.set((cur) => cur.map((b) => ({ ...b, demo: undefined })));
  localEvents.restore([
    {
      id: 'event-1',
      title: 'Elternabend',
      date: '2027-01-12',
      allDay: false,
      startTime: '19:00',
      endTime: '20:30',
      repeat: 'none',
      memberIds: [first.id],
      createdAt: 1,
    },
  ]);
  gamesRecordsStore.set({ 'memory:easy:1': { [first.id]: 12.5, [second.id]: 40 } });
  myDayStore.set((cur) => ({
    ...cur,
    tasks: [
      ...cur.tasks,
      {
        id: 'routine',
        text: 'Zähne putzen',
        memberIds: [first.id],
        recurrence: 'daily',
        completedDates: ['2026-12-29'],
        bucket: 'morning',
        done: false,
        createdAt: 1,
      },
    ],
  }));
  calendarShares.set((cur) => ({ ...cur, active: { 'ics:verein': 'share-1' } }));
  sharedCalendars.set({
    'cal:share-1': { kind: 'calendar', source: 'ics', name: 'Verein', memberIds: [first.id], status: 'ok', loadedAt: 1 },
    'mon:share-1:2027-01': {
      kind: 'month',
      events: [{ id: 'e1', title: 'Training', allDay: true, start: '2027-01-20', end: '2027-01-21' }],
    },
  });
  const adapters = createDomainStoreAdapters();
  // The stores normalize restored records (defaults are dropped). Compare with that settled state.
  for (const domain of EXTENDED_DOMAINS) adapters[domain].apply(adapters[domain].read(), []);
  const expected = readAll(adapters);
  expect(EXTENDED_DOMAINS.filter((domain) => Object.keys(expected[domain]).length === 0)).toEqual([]);
  expect(Object.keys(expected.school).some((id) => id.startsWith('tt:'))).toBe(true);

  const upload = start(admin, adapters);
  await upload.sync.reconcile(EXTENDED_DOMAINS, 'admin', { adoptLocal: true });
  upload.sync.stop();
  expect(upload.state.errors).toEqual([]);
  expect(upload.state.status).toEqual({ pending: 0, issues: [], conflicts: [] });
  expect(readAll(adapters)).toEqual(expected);

  clearSyncedDomainStores();
  expect(adapters.pinboard.read()).toEqual({});
  const download = start(editor, adapters);
  await download.sync.reconcile(EXTENDED_DOMAINS, 'editor', { adoptLocal: false });
  await download.sync.flush();
  download.sync.stop();
  expect(download.state.errors).toEqual([]);
  expect(download.state.status).toEqual({ pending: 0, issues: [], conflicts: [] });
  const received = readAll(adapters);
  for (const domain of EXTENDED_DOMAINS) expect(received[domain], domain).toEqual(expected[domain]);
});

it('merges two devices that edit at the same time', async () => {
  const a = memoryStore();
  const b = memoryStore();
  const one = start(admin, { timer: a });
  const two = start(editor, { timer: b });
  await Promise.all([one.sync.reconcile(['timer'], 'admin'), two.sync.reconcile(['timer'], 'editor')]);
  for (let i = 0; i < 10; i++) {
    a.edit('a' + i, { text: 'A' + i });
    b.edit('b' + i, { text: 'B' + i });
  }
  await vi.waitFor(
    () => {
      expect(Object.keys(a.read()).filter((id) => /^[ab]\d$/.test(id))).toHaveLength(20);
      expect(a.read()).toEqual(b.read());
      expect([one.state.status.pending, two.state.status.pending]).toEqual([0, 0]);
    },
    { timeout: 40000, interval: 100 },
  );

  a.edit('a0', { text: 'von A' });
  b.edit('a0', { text: 'von B' });
  await vi.waitFor(() => expect(one.state.status.conflicts.length + two.state.status.conflicts.length).toBe(1), {
    timeout: 20000,
    interval: 100,
  });
  const loser = one.state.status.conflicts.length ? one : two;
  const text = loser === one ? 'von A' : 'von B';
  await loser.sync.resolve('timer', 'a0', 'local');
  await vi.waitFor(() => expect([a.read().a0.text, b.read().a0.text]).toEqual([text, text]), { timeout: 20000, interval: 100 });
  expect([one.state.status.conflicts, two.state.status.conflicts]).toEqual([[], []]);
  one.sync.stop();
  two.sync.stop();
});

it('keeps edits and deletions made while the app was not syncing', async () => {
  const mine = memoryStore();
  const theirs = memoryStore();
  const other = start(admin, { waste: theirs });
  await other.sync.reconcile(['waste'], 'admin');
  const before = start(editor, { waste: mine });
  await before.sync.reconcile(['waste'], 'editor');
  mine.edit('bin:x', { text: 'Bio' });
  mine.edit('bin:y', { text: 'Papier' });
  await vi.waitFor(() => expect(theirs.read()).toMatchObject({ 'bin:x': { text: 'Bio' }, 'bin:y': { text: 'Papier' } }), {
    timeout: 20000,
  });
  before.sync.stop();
  mine.edit('bin:x', { text: 'Biotonne' });
  mine.edit('bin:y');
  theirs.edit('bin:z', { text: 'Glas' });

  const again = start(editor, { waste: mine }, before.storage);
  await again.sync.reconcile(['waste'], 'editor');
  await vi.waitFor(
    () => {
      expect(theirs.read()).toMatchObject({ 'bin:x': { text: 'Biotonne' }, 'bin:z': { text: 'Glas' } });
      expect(theirs.read()).not.toHaveProperty('bin:y');
      expect(mine.read()).toEqual(theirs.read());
    },
    { timeout: 20000, interval: 100 },
  );
  again.sync.stop();
  other.sync.stop();
});

it('syncs lists inside lists, which Firestore itself refuses', async () => {
  const mine = memoryStore();
  const run = start(admin, { study: mine });
  await run.sync.reconcile(['study'], 'admin');
  mine.edit('nested', { grid: [[1, 2], [3]], deep: { list: [{ x: [['y']] }] } });
  await run.sync.flush();
  const other = memoryStore();
  const receiver = start(editor, { study: other });
  await receiver.sync.reconcile(['study'], 'editor');
  run.sync.stop();
  receiver.sync.stop();
  expect(run.state.errors).toEqual([]);
  expect(other.read()).toEqual(mine.read());
});

it('stops a revoked device without touching its local data', async () => {
  const guest = await connect('sync-guest', 'editor');
  const store = memoryStore();
  const run = start(guest, { pets: store });
  await run.sync.reconcile(['pets'], 'editor');
  store.edit('pet:1', { name: 'Minka' });
  await vi.waitFor(() => expect(run.state.status).toMatchObject({ pending: 0 }));
  await run.sync.flush();
  await revoke(admin, guest.uid);
  store.edit('pet:1', { name: 'Neu' });
  await run.sync.flush();
  run.sync.stop();
  expect(store.read()['pet:1'].name).toBe('Neu');
  expect((await admin.domainSnapshot('pets')).rows['pet:1'].payload.name).toBe('Minka');
});
