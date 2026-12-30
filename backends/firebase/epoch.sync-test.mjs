// Epoch compaction against the real Firestore and rules (emulator), with devices that keep writing or are offline.
import { IDBFactory } from 'fake-indexeddb';
import { getAuth } from 'firebase/auth';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createDomainSyncCoordinator } from './domain-bridge.mjs';
import { epochCompaction } from './epoch-compact.mjs';
import { openJournal } from './journal.mjs';
import { ownerRequest, provision } from './owner.mjs';
import { approve, invite, renderCode, requestPairing } from './pairing.mjs';
import { connectDevice, dbHost, projectId, shoppingDevice, verifyEmulators } from './pilot.mjs';

const docRoot = 'projects/' + projectId + '/databases/(default)/documents';
const baseUrl = 'http://' + dbHost + '/v1/' + docRoot;
const client = {
  async request(url, { method = 'GET', body } = {}) {
    const res = await fetch(url, {
      method,
      headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw Error('api ' + res.status);
    return { body: await res.json() };
  },
};
const switchEpoch = (epoch) =>
  ownerRequest(':commit', {
    writes: [
      {
        update: { name: docRoot + '/config/family', fields: { epoch: { integerValue: String(epoch) } } },
        updateMask: { fieldPaths: ['epoch'] },
      },
    ],
  });

let admin, phone;
beforeAll(async () => {
  verifyEmulators(process.env);
  await fetch('http://' + dbHost + '/emulator/v1/projects/' + projectId + '/databases/(default)/documents', { method: 'DELETE' });
  admin = await connectDevice('epoch-admin');
  await provision(renderCode('owner', admin.uid));
  phone = await connectDevice('epoch-phone');
  const pending = await invite(admin);
  await approve(admin, pending.id, await requestPairing(phone, pending.image), 'editor');
});
afterAll(() => Promise.all([admin?.disconnect(), phone?.disconnect()]));

const inEpoch = (device, epoch) => shoppingDevice(getAuth(device.db.app), device.db, async () => {}, epoch);

function member(device) {
  let records = {};
  let sync;
  const storage = new IDBFactory();
  const issues = [];
  const adapter = {
    read: () => structuredClone(records),
    apply(active, removed) {
      records = { ...records, ...structuredClone(active) };
      for (const id of removed) delete records[id];
    },
    subscribe: () => () => {},
  };
  return {
    storage,
    issues,
    async online(epoch, role) {
      sync = createDomainSyncCoordinator({
        device: inEpoch(device, epoch),
        domains: { school: adapter },
        storage,
        onError: (_, error) => issues.push(error.code ?? error.message),
      });
      await sync.reconcile(['school'], role);
    },
    flush: () => sync.flush(),
    offline: () => sync.stop(),
    set: (id, payload) => (records[id] = payload),
    drop: (id) => delete records[id],
    records: () => structuredClone(records),
  };
}

it('keeps every edit across a compaction', async () => {
  const compaction = epochCompaction({ client, baseUrl, docRoot });
  const a = member(admin);
  const b = member(phone);
  await a.online(1, 'admin');
  const plan = { cells: [['math', null], ['art']] };
  a.set('tt:kid', plan);
  a.set('late', { text: 'alt' });
  a.set('old', { text: 'weg' });
  await a.flush();
  await b.online(1, 'editor');
  expect(b.records()).toEqual(a.records());
  b.offline();
  b.set('tt:kid', { cells: [['math', 'sport'], ['art']] });
  b.set('new', { text: 'offline angelegt' });

  const shopping = await openJournal(inEpoch(phone, 1), { storage: b.storage });
  await shopping.sync();
  await shopping.enqueue('add', 'milk');
  await shopping.sync();
  await shopping.enqueue('add', 'milk');
  shopping.close();

  a.drop('old');
  await a.flush();
  await compaction.copy(1, 2);
  // Confirmed by the server after the copy, but before the switch.
  a.set('late', { text: 'neu' });
  a.set('last', { text: 'letzte Sekunde' });
  await a.flush();
  await switchEpoch(2);
  a.offline();
  expect(await compaction.settle(1, 2)).toBe(2);
  expect(await compaction.settle(1, 2)).toBe(0);
  expect(await compaction.prune(1)).toBeGreaterThan(0);
  expect((await compaction.readRows(1)).size).toBe(0);

  await b.online(2, 'editor');
  await a.online(2, 'admin');
  await b.flush();
  const expected = {
    'tt:kid': { cells: [['math', 'sport'], ['art']] },
    late: { text: 'neu' },
    last: { text: 'letzte Sekunde' },
    new: { text: 'offline angelegt' },
  };
  expect(b.records()).toEqual(expected);
  await a.flush();
  expect(a.records()).toEqual(expected);
  expect([a.issues, b.issues]).toEqual([[], []]);
  a.offline();
  b.offline();

  const next = await openJournal(inEpoch(phone, 2), { storage: b.storage });
  expect(await next.sync()).toBe('synced');
  expect((await next.view()).rows.milk.qty).toBe(2);
  next.close();
}, 60000);
