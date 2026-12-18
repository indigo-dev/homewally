import { IDBFactory } from 'fake-indexeddb';
import { openJournal } from './journal.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  onSnapshot,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { authHost, connectDevice, dbHost, makeAction, projectId, verifyEmulators } from './pilot.mjs';

import { provision } from './owner.mjs';
import {
  renderCode,
  scanCode,
  parsePayload,
  invite,
  requestPairing,
  approve,
  cancel,
  inspect,
  listDevices,
  revoke,
  setRole,
} from './pairing.mjs';
import { setTimeout as delay } from 'node:timers/promises';

test('strict QR format and image round trip', () => {
  const id = 'a'.repeat(48);
  const image = renderCode('invite', id);
  assert.equal(scanCode(image, 'invite'), id);
  assert.throws(() => scanCode(image, 'owner'));
  assert.throws(() => scanCode({ ...image, width: 3000 }, 'invite'));
  assert.throws(() => scanCode({ ...image, data: new Uint8ClampedArray(image.data.length) }, 'invite'));
  for (const payload of [{ v: 2 }, { projectId: 'other' }, { url: 'https://example.org' }, { value: 'bad' }, { kind: 'owner' }]) {
    assert.throws(() => parsePayload(JSON.stringify({ v: 1, projectId, kind: 'invite', value: id, ...payload }), 'invite'));
  }
  assert.throws(() => parsePayload('x'.repeat(257), 'invite'));
});

const denied = async (work) => assert.rejects(work, { code: 'permission-denied' });

function observe(watch, match) {
  const { promise, resolve, reject } = Promise.withResolvers();
  const timer = setTimeout(() => reject(new Error('Missing server snapshot')), 15000);
  const off = watch((value) => {
    if (match(value)) resolve(value);
  }, reject);
  return promise.finally(() => {
    clearTimeout(timer);
    off();
  });
}
const state = (device, rev) => observe(device.watchShopping, (row) => row?.revision === rev);
const read = async (device) => (await getDocFromServer(device.row)).data();

test('refuses missing, remote or mismatched emulator targets', () => {
  const env = { FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: dbHost, GCLOUD_PROJECT: projectId };
  verifyEmulators(env);
  assert.throws(() => verifyEmulators({}));
  for (const key of Object.keys(env)) assert.throws(() => verifyEmulators({ ...env, [key]: 'other' }));
});

test('one household, three independently authenticated installations', { timeout: 90000 }, async (t) => {
  const devices = [];
  t.after(async () => Promise.all(devices.map((d) => d.disconnect())));
  for (const name of ['A', 'B', 'C']) devices.push(await connectDevice(name));
  const [a, b, c] = devices;
  assert.equal(new Set(devices.map((d) => d.uid)).size, 3);
  await denied(setDoc(doc(a.db, 'devices', a.uid), { active: true, role: 'admin' }));
  await provision(renderCode('owner', a.uid));
  await assert.rejects(provision(renderCode('owner', c.uid)), /Owner operation failed/);
  assert.equal((await listDevices(a)).length, 1);
  await denied(invite(c));
  await denied(invite(a, 601));
  const race = await invite(a);
  const claims = await Promise.allSettled([requestPairing(b, race.image), requestPairing(c, race.image)]);
  assert.equal(claims.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(claims.find((r) => r.status === 'rejected').reason.code, 'permission-denied');
  await cancel(a, race.id);
  const pending = await invite(a);
  await denied(listDevices(b));
  await denied(getDocsFromServer(collection(b.db, 'invites')));
  const ref = doc(a.db, 'invites', pending.id);
  const applicant = doc(b.db, 'invites', pending.id);
  await denied(updateDoc(applicant, { state: 'pending', candidate: c.uid }));
  await denied(updateDoc(applicant, { state: 'pending', candidate: b.uid, ttl: 3600 }));
  const verification = await requestPairing(b, pending.image);
  await denied(read(b));
  await denied(requestPairing(c, pending.image));
  const details = await inspect(a, pending.id);
  assert.equal(details.uid, b.uid);
  assert.equal(details.code, verification);
  await assert.rejects(approve(a, pending.id, 'wrong', 'editor'), /Comparison failed/);
  await denied(updateDoc(ref, { state: 'used' }));
  await denied(setDoc(doc(a.db, 'devices', b.uid), { active: true, role: 'editor', inviteId: pending.id }));
  await denied(approve(a, pending.id, verification, 'admin'));
  await denied(read(b));
  const approvals = await Promise.allSettled([1, 2].map(() => approve(a, pending.id, verification, 'editor')));
  assert.equal(approvals.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal((await getDocFromServer(ref)).data().state, 'used');
  assert.equal((await listDevices(a)).length, 2);
  await denied(requestPairing(c, pending.image));
  await denied(updateDoc(ref, { state: 'open' }));
  await denied(invite(b));
  await denied(setRole(b, b.uid, 'admin'));
  await denied(setRole(a, b.uid, 'admin'));
  await denied(revoke(a, a.uid));
  t.diagnostic('A provisioned once, B paired via QR and comparison, replay and elevation denied');
  await denied(read(c));
  assert.equal(await read(b), undefined);
  assert.equal((await observe(b.watchMembership, (m) => m?.active)).role, 'editor');
  const milk = makeAction(a, 'add', 1);
  const [add, seen] = await Promise.all([a.applyShopping(milk), state(b, 1)]);
  assert.deepEqual(add, { status: 'confirmed', revision: 1 });
  assert.equal(seen.qty, 1);
  assert.equal(seen.state, 'active');
  assert.equal(seen.writer, a.uid);
  t.diagnostic('A added milk, B received confirmed revision 1');
  assert.equal((await read(a)).revision, 1);
  const attempt = async (device, seq, patch = {}) => {
    const batch = writeBatch(device.db);
    batch.set(device.row, {
      ...seen,
      writer: device.uid,
      seq,
      updatedAt: serverTimestamp(),
      state: 'removed',
      qty: 0,
      revision: 2,
      ...patch,
    });
    batch.set(device.cursor, { itemId: 'milk', actionId: randomUUID(), seq, revision: 2 });
    await batch.commit();
  };
  await denied(read(c));
  await denied(getDocsFromServer(collection(c.db, 'epochs/1/shopping')));
  await denied(
    observe(
      (next, fail) => onSnapshot(c.row, next, fail),
      () => true,
    ),
  );
  await denied(observe(c.watchShopping, () => true));
  await denied(attempt(c, 1));
  await denied(setDoc(doc(c.db, 'devices', c.uid), { active: true, role: 'editor' }));
  await denied(getDocFromServer(doc(c.db, 'devices', a.uid)));
  await denied(getDocFromServer(doc(c.db, 'epochs/1/cursors', a.uid)));
  t.diagnostic('C denied: document, collection, listener, write, self-enrolment and peer metadata');
  await denied(setDoc(a.cursor, { itemId: 'milk', actionId: randomUUID(), seq: 2, revision: 1 }));
  await denied(setDoc(b.row, { ...seen, state: 'removed', qty: 0, revision: 2, seq: 1, writer: b.uid, updatedAt: serverTimestamp() }));
  await denied(attempt(b, 1, { unexpected: true }));
  await denied(attempt(b, 1, { writer: a.uid }));
  await denied(attempt(b, 2));
  await denied(deleteDoc(a.row));
  await denied(getDocFromServer(doc(a.db, 'epochs/2/shopping/milk')));
  assert.equal((await read(a)).revision, 1);
  assert.equal((await getDocFromServer(b.cursor)).exists(), false);
  const check = makeAction(b, 'check', 1, seen);
  const [checked, removed] = await Promise.all([b.applyShopping(check), state(a, 2)]);
  assert.equal(checked.status, 'confirmed');
  assert.equal(removed.state, 'removed');
  assert.equal(removed.qty, 0);
  assert.equal(removed.writer, b.uid);
  assert.equal(removed.generation, seen.generation);
  t.diagnostic('B checked milk, A received confirmed tombstone at revision 2');
  assert.equal((await a.applyShopping(milk)).status, 'duplicate');
  assert.equal((await b.applyShopping(check)).status, 'duplicate');
  assert.equal((await a.applyShopping(makeAction(a, 'add', 1))).status, 'sequence-conflict');
  assert.equal((await a.applyShopping(makeAction(a, 'add', 2, seen))).status, 'conflict');
  const both = await Promise.all([a, b].map((d) => d.applyShopping(makeAction(d, 'add', 2, removed))));
  assert.deepEqual(both.map((r) => r.revision).sort(), [3, 4]);
  const fresh = await read(a);
  assert.equal(fresh.qty, 2);
  assert.notEqual(fresh.generation, seen.generation);
  assert.equal((await b.applyShopping(makeAction(b, 'check', 3, seen))).status, 'conflict');
  t.diagnostic('Replay ignored, concurrent adds converged to 2, stale check rejected');
  assert.equal((await read(b)).qty, 2);
  const oldCheck = makeAction(b, 'check', 3, fresh);
  assert.equal((await a.applyShopping(makeAction(a, 'add', 3, fresh))).revision, 5);
  assert.equal((await b.applyShopping(oldCheck)).status, 'conflict');
  const current = await read(a);
  assert.equal(current.qty, 3);
  assert.equal((await getDocFromServer(b.cursor)).data().seq, 2);
  await setRole(a, b.uid, 'reader');
  assert.equal((await read(b)).revision, 5);
  await denied(b.applyShopping(makeAction(b, 'check', 3, current)));
  const started = Promise.withResolvers();
  const stopped = Promise.withResolvers();
  const off = b.watchShopping(
    (row) => {
      if (row?.revision === 5) started.resolve();
    },
    (err) => stopped.resolve(err.code),
  );
  t.after(off);
  await started.promise;
  await revoke(a, b.uid);
  assert.equal(await Promise.race([stopped.promise, delay(8000, 'listener timeout', { ref: false })]), 'permission-denied');
  await denied(updateDoc(doc(a.db, 'devices', b.uid), { active: true }));
  await denied(read(b));
  await denied(b.applyShopping(makeAction(b, 'add', 3, current)));
  assert.equal((await read(a)).qty, 3);
  t.diagnostic('Read-only role, live listener revocation and no reactivation enforced');
  const rejected = await invite(a);
  await requestPairing(c, rejected.image);
  await cancel(a, rejected.id);
  await denied(requestPairing(c, rejected.image));
  const expired = await invite(a, 2);
  const expiresPending = await invite(a, 2);
  const code = await requestPairing(c, expiresPending.image);
  await delay(2150);
  await denied(requestPairing(c, expired.image));
  await denied(approve(a, expiresPending.id, code, 'reader'));
  await denied(read(c));
  t.diagnostic('Cancelled, expired and expired pending invitations denied');
  const outstanding = await invite(a);
  const replacement = await connectDevice('replacement');
  devices.push(replacement);
  const newOwner = renderCode('owner', replacement.uid);
  await assert.rejects(provision(newOwner, b.uid), /Unexpected admin/);
  await provision(newOwner, a.uid);
  await denied(read(a));
  await denied(invite(a));
  await denied(requestPairing(c, outstanding.image));
  assert.equal((await read(replacement)).qty, 3);
  assert.equal((await listDevices(replacement)).filter((d) => d.active && d.role === 'admin').length, 1);
  t.diagnostic('Owner recovery revoked A and invalidated old invitations without changing the list');

  const qr = await invite(replacement);
  await approve(replacement, qr.id, await requestPairing(c, qr.image), 'editor');
  const storage = new IDBFactory();
  const connect = async (device) => {
    const journal = await openJournal(device, { storage });
    t.after(journal.close);
    return journal;
  };
  const lost = await connect({
    ...c,
    applyShopping: async (action) => {
      assert.equal((await c.applyShopping(action)).status, 'confirmed');
      throw Error('Lost response');
    },
  });
  await lost.sync();
  await lost.enqueue('add');
  await lost.enqueue('add');
  assert.equal((await lost.view()).row.qty, 5);
  assert.equal((await read(replacement)).qty, 3);
  await assert.rejects(lost.sync(), /Lost response/);
  lost.close();
  assert.equal((await read(replacement)).qty, 4);
  const resumed = await connect(c);
  assert.equal((await resumed.view()).pending, 2);
  assert.equal(await resumed.sync(), 'synced');
  assert.equal((await read(replacement)).qty, 5);
  assert.equal((await resumed.view()).seq, 2);
  assert.equal((await resumed.view()).pending, 0);
  await resumed.enqueue('check');
  await resumed.enqueue('add', 'apples');
  await replacement.applyShopping(makeAction(replacement, 'add', 1, await read(replacement)));
  assert.equal(await resumed.sync(), 'conflict');
  assert.equal((await resumed.view()).confirmed.qty, 6);
  assert.equal((await resumed.view('apples')).confirmed.qty, 1);
  assert.equal((await getDocFromServer(c.cursor)).data().itemId, 'apples');
  assert.equal((await resumed.view()).seq, 3);
  assert.deepEqual((await resumed.view()).conflicts, ['milk']);
  await resumed.discardConflict();
  await resumed.enqueue('add');
  assert.equal(await resumed.sync(), 'synced');
  assert.equal((await resumed.view()).seq, 4);
  await resumed.enqueue('set', 'apples', 5);
  assert.equal(await resumed.sync(), 'synced');
  const admin = await connect(replacement);
  await admin.sync();
  const shown = (await resumed.view()).rows;
  assert.equal(shown.apples.qty, 5);
  const breadUpdate = observe(
    (next, fail) => c.watchShopping(next, fail, 'bread'),
    (row) => row?.qty === 1,
  );
  await admin.enqueue('add', 'bread');
  await admin.enqueue('set', 'apples', 9);
  await admin.sync();
  assert.equal((await breadUpdate).writer, replacement.uid);
  assert.deepEqual(await resumed.clearList(shown), { queued: ['milk', 'apples'], skipped: [] });
  assert.equal(await resumed.sync(), 'conflict');
  const after = await resumed.view();
  assert.deepEqual(after.conflicts, ['apples']);
  assert.equal(after.confirmedRows.bread.qty, 1);
  assert.equal(after.confirmedRows.apples.qty, 9);
  assert.equal(after.confirmedRows.milk.state, 'removed');
  assert.equal(after.seq, 6);
  await resumed.discardConflict('apples');
  await resumed.enqueue('set', 'apples', 0);
  await resumed.enqueue('add');
  await resumed.enqueue('set', 'milk', 7);
  await resumed.sync();
  assert.equal((await resumed.view()).seq, 9);
  assert.equal((await getDocFromServer(replacement.rows.apples)).data().state, 'removed');
  await denied(getDocFromServer(doc(c.db, 'epochs/1/shopping/unknown')));
  const wrong = writeBatch(c.db);
  const old = await read(c);
  wrong.set(c.row, { ...old, revision: old.revision + 1, qty: 8, seq: 10, updatedAt: serverTimestamp() });
  wrong.set(c.cursor, { seq: 10, actionId: randomUUID(), itemId: 'bread', revision: old.revision + 1 });
  await denied(wrong.commit());
  for (const qty of [0, 1.5, 100]) {
    const invalid = writeBatch(c.db);
    invalid.set(c.row, { ...old, revision: old.revision + 1, qty, seq: 10, updatedAt: serverTimestamp() });
    invalid.set(c.cursor, { seq: 10, actionId: randomUUID(), itemId: 'milk', revision: old.revision + 1 });
    await denied(invalid.commit());
  }
  assert.equal((await getDocFromServer(c.cursor)).data().seq, 9);
  assert.equal((await c.applyShopping(makeAction(c, 'check', 10, after.confirmedRows.apples, 'apples'))).status, 'satisfied');
  assert.equal((await c.applyShopping(makeAction(c, 'set', 10, old, 'milk', 7))).status, 'satisfied');
  assert.equal((await getDocFromServer(c.cursor)).data().seq, 9);
  t.diagnostic('Milk conflict isolated, apples synced, clear preserved concurrent edits and new bread');
  assert.equal((await read(replacement)).qty, 7);
  const source = {
    list: [
      { itemId: 'bread', qty: 2 },
      { itemId: 'milk', qty: 4 },
    ],
    custom: [],
  };
  const selected = [{ itemId: 'bread', mode: 'sum' }];
  const preview = await resumed.previewFirst(() => source);
  await setRole(replacement, c.uid, 'reader');
  await assert.rejects(preview.confirm(selected), /Read only/);
  await setRole(replacement, c.uid, 'editor');
  await admin.sync();
  await admin.enqueue('add', 'bread');
  await admin.sync();
  await assert.rejects(preview.confirm(selected), /Stale preview/);
  await resumed.sync();
  const updated = await resumed.previewFirst(() => source);
  assert.deepEqual(await updated.confirm(selected), ['bread']);
  await resumed.sync();
  assert.equal((await replacement.shoppingSnapshot()).rows.bread.qty, 4);
  assert.equal((await read(replacement)).qty, 7);
  t.diagnostic('First sync rechecked role and revision, added only selected bread');
  const freshId = 'f-' + randomUUID().replaceAll('-', '');
  const next = (await replacement.shoppingSnapshot()).cursor.seq + 1;
  const create = makeAction(replacement, 'add', next, null, freshId);
  await denied(replacement.applyShopping({ ...create, label: 'x'.repeat(81) }));
  assert.equal((await replacement.applyShopping({ ...create, label: 'Familienmüsli' })).status, 'confirmed');
  const namedRow = (await c.shoppingSnapshot()).rows[freshId];
  assert.equal(namedRow.label, 'Familienmüsli');
  await replacement.applyShopping(makeAction(replacement, 'check', next + 1, namedRow, freshId));
  assert.equal((await c.shoppingSnapshot()).rows[freshId].label, undefined);
  assert.equal((await replacement.applyShopping(makeAction(replacement, 'add', next + 2, null, 'tea'))).status, 'confirmed');
  assert.equal((await c.shoppingSnapshot()).rows.tea.qty, 1);
  await resumed.enqueue('check');
  await revoke(replacement, c.uid);
  assert.equal(await resumed.sync(), 'revoked');
  assert.equal((await resumed.view()).row, undefined);
  assert.equal((await resumed.view()).pending, 0);
  assert.equal((await read(replacement)).qty, 7);
  t.diagnostic('Offline journal resumed after lost response, stale check parked, revoked copy cleared');
});

test('invite images are scoped to the connected project', () => {
  const id = 'a'.repeat(48);
  const image = renderCode('invite', id, 'test-household');
  assert.equal(scanCode(image, 'invite', 'test-household'), id);
  assert.throws(() => scanCode(image, 'invite'), /project/);
  assert.throws(() => scanCode(renderCode('invite', id), 'invite', 'test-household'), /project/);
});
