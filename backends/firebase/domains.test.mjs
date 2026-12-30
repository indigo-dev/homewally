// Security rules and transactions of the 22 extended family domains against the real Firestore emulator.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { EXTENDED_DOMAINS } from './domain-sync.mjs';
import { ownerRequest, provision } from './owner.mjs';
import { approve, invite, renderCode, requestPairing, revoke } from './pairing.mjs';
import { connectDevice, dbHost, projectId, verifyEmulators } from './pilot.mjs';

const denied = (work, note) => assert.rejects(work, { code: 'permission-denied' }, note);
const devices = [];
let admin, editor, reader, outsider;

async function join(name, role) {
  const device = await connectDevice(name);
  devices.push(device);
  if (role === 'admin') await provision(renderCode('owner', device.uid));
  else if (role) {
    const pending = await invite(admin);
    await approve(admin, pending.id, await requestPairing(device, pending.image), role);
  }
  return device;
}

before(async () => {
  verifyEmulators(process.env);
  await fetch('http://' + dbHost + '/emulator/v1/projects/' + projectId + '/databases/(default)/documents', { method: 'DELETE' });
  admin = await join('domains-admin', 'admin');
  editor = await join('domains-editor', 'editor');
  reader = await join('domains-reader', 'reader');
  outsider = await join('domains-outsider');
});
after(() => Promise.all(devices.map((d) => d.disconnect())));

const records = (device, domain, epoch = 1) => collection(device.db, 'epochs/' + epoch + '/domains/' + domain + '/records');
const cursorRef = (device, uid = device.uid, epoch = 1) => doc(device.db, 'epochs/' + epoch + '/domainCursors/' + uid);
const seqOf = async (device) => (await getDocFromServer(cursorRef(device))).data()?.seq ?? 0;
const rowOf = async (device, domain, id) => (await getDocFromServer(doc(records(device, domain), id))).data();

async function change(device, domain, recordId, payload, base) {
  return device.applyDomain(domain, {
    uid: device.uid,
    id: randomUUID(),
    seq: (await seqOf(device)) + 1,
    recordId,
    type: payload ? 'put' : 'delete',
    ...(payload ? { payload } : {}),
    baseRevision: base?.revision ?? 0,
    baseGeneration: base?.state === 'active' ? base.generation : null,
  });
}

/** A raw write as a manipulated client could send it. Valid unless `patch` breaks something. */
async function raw(device, domain, id, { row = {}, cursor = {}, omit = [], epoch = 1, only, target = device.uid } = {}) {
  const seq = (await seqOf(device).catch(() => 0)) + 1;
  const data = {
    generation: randomUUID(),
    revision: 1,
    state: 'active',
    payload: { text: 'x' },
    updatedAt: serverTimestamp(),
    writer: device.uid,
    seq,
    ...row,
  };
  for (const key of omit) delete data[key];
  const batch = writeBatch(device.db);
  if (only !== 'cursor') batch.set(doc(records(device, domain, epoch), id), data);
  if (only !== 'row')
    batch.set(cursorRef(device, target, epoch), {
      seq: data.seq,
      actionId: randomUUID(),
      domain,
      recordId: id,
      revision: data.revision,
      ...cursor,
    });
  return batch.commit();
}

test('every domain: create, edit, delete and create again, visible to the family only', { timeout: 120000 }, async () => {
  for (const domain of EXTENDED_DOMAINS) {
    const id = 'item:' + domain;
    assert.deepEqual(await change(admin, domain, id, { text: 'eins' }), { status: 'confirmed', revision: 1 }, domain);
    const first = await rowOf(editor, domain, id);
    assert.deepEqual(first.payload, { text: 'eins' }, domain);
    assert.equal((await change(editor, domain, id, { text: 'zwei', list: [{ a: 1 }] }, first)).revision, 2, domain);
    assert.equal((await change(admin, domain, id, { text: 'veraltet' }, first)).status, 'conflict', domain);
    assert.equal((await change(admin, domain, id, undefined, await rowOf(admin, domain, id))).revision, 3, domain);
    const removed = await rowOf(reader, domain, id);
    assert.equal(removed.state, 'removed', domain);
    assert.equal('payload' in removed, false, domain);
    assert.equal((await change(editor, domain, id, { text: 'neu' }, removed)).revision, 4, domain);

    assert.equal((await getDocsFromServer(records(reader, domain))).size, 1, domain);
    const current = await rowOf(reader, domain, id);
    await Promise.all([
      denied(change(reader, domain, id, { text: 'verboten' }, current), domain),
      denied(change(reader, domain, id, undefined, current), domain),
      denied(getDocsFromServer(records(outsider, domain)), domain),
      denied(getDocFromServer(doc(records(outsider, domain), id)), domain),
      denied(raw(outsider, domain, 'fremd'), domain),
      denied(deleteDoc(doc(records(admin, domain), id)), domain),
    ]);
  }
});

test('manipulated writes are refused', { timeout: 60000 }, async () => {
  const other = editor.uid;
  const cases = {
    'foreign writer': { row: { writer: admin.uid } },
    'client clock': { row: { updatedAt: new Date(0) } },
    'skipped sequence': { row: { seq: 999 } },
    'late first revision': { row: { revision: 2 } },
    'created as deleted': { row: { state: 'removed' }, omit: ['payload'] },
    'missing payload': { omit: ['payload'] },
    'payload is a list': { row: { payload: ['x'] } },
    'oversized payload': { row: { payload: Object.fromEntries(Array.from({ length: 41 }, (_, i) => ['k' + i, i])) } },
    'unknown field': { row: { admin: true } },
    'short generation': { row: { generation: 'x' } },
    'row without cursor': { only: 'row' },
    'cursor without row': { only: 'cursor' },
    'cursor names another record': { cursor: { recordId: 'andere' } },
    'cursor names another domain': { cursor: { domain: 'meals' } },
    'cursor with another revision': { cursor: { revision: 7 } },
    'wrong epoch': { epoch: 2 },
  };
  for (const [name, patch] of Object.entries(cases)) await denied(raw(editor, 'pinboard', 'manipulated', patch), name);
  await denied(raw(admin, 'pinboard', 'manipulated', { target: other }), 'foreign cursor');
  for (const id of ['demo-1', 'a b', 'ü', 'constructor', 'x'.repeat(97)]) await denied(raw(editor, 'pinboard', id), id);
  for (const domain of ['cycle', 'photos', 'shopping', 'unknown']) await denied(raw(editor, domain, 'a'), domain);
  await denied(getDocsFromServer(records(admin, 'cycle')));
  await denied(getDocFromServer(cursorRef(admin, other)));
  await denied(getDocFromServer(doc(admin.db, 'epochs/2/domains/pinboard/records/a')));
  assert.equal(await rowOf(admin, 'pinboard', 'manipulated'), undefined);

  await raw(editor, 'pinboard', 'manipulated');
  const row = await rowOf(editor, 'pinboard', 'manipulated');
  const next = { generation: row.generation, revision: 2 };
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { ...next, revision: 1 } }), 'same revision');
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { ...next, revision: 3 } }), 'skipped revision');
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { revision: 2 } }), 'changed generation');
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { ...next, state: 'removed' } }), 'tombstone keeps payload');
  await raw(editor, 'pinboard', 'manipulated', { row: { ...next, state: 'removed' }, omit: ['payload'] });
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { ...next, revision: 3 } }), 'revived with the old generation');
  await denied(raw(editor, 'pinboard', 'manipulated', { row: { state: 'removed', revision: 3 }, omit: ['payload'] }), 'deleted twice');
});

test('simultaneous edits end in one winner and one conflict, never in a rejected device', { timeout: 60000 }, async () => {
  for (let round = 0; round < 12; round++) {
    const id = 'race-' + round;
    await change(admin, 'meals', id, { text: 'start' });
    const base = await rowOf(admin, 'meals', id);
    const results = await Promise.all([change(admin, 'meals', id, { text: 'A' }, base), change(editor, 'meals', id, { text: 'B' }, base)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['confirmed', 'conflict'], 'round ' + round);
  }
});

test('a resent action is applied once', async () => {
  const action = {
    uid: editor.uid,
    id: randomUUID(),
    recordId: 'once',
    type: 'put',
    payload: { n: 1 },
    baseRevision: 0,
    baseGeneration: null,
  };
  action.seq = (await seqOf(editor)) + 1;
  assert.equal((await editor.applyDomain('timer', action)).status, 'confirmed');
  assert.deepEqual(await editor.applyDomain('timer', action), { status: 'duplicate', revision: 1 });
  assert.deepEqual(await editor.applyDomain('timer', { ...action, id: randomUUID() }), { status: 'sequence-conflict' });
});

test('revoked devices lose their listener, old epochs are closed', { timeout: 60000 }, async () => {
  const guest = await join('domains-guest', 'reader');
  const ready = Promise.withResolvers();
  let news = 0;
  let failure;
  const off = guest.watchDomain(
    'health',
    () => (news++, ready.resolve()),
    (error) => (failure = error),
  );
  await ready.promise;
  await guest.domainSnapshot('health');
  news = 0;
  await revoke(admin, guest.uid);
  await change(admin, 'health', 'after-revoke', { text: 'geheim' });
  await delay(2000);
  assert.deepEqual([news, failure?.code], [0, 'permission-denied']);
  off();
  assert.deepEqual(await guest.domainSnapshot('health'), { revoked: true });
  await denied(getDocsFromServer(records(guest, 'health')));

  const name = 'projects/' + projectId + '/databases/(default)/documents/config/family';
  await ownerRequest(':commit', {
    writes: [{ update: { name, fields: { epoch: { integerValue: '2' } } }, updateMask: { fieldPaths: ['epoch'] } }],
  });
  await assert.rejects(editor.domainSnapshot('meals'), { code: 'epoch-changed', serverEpoch: 2 });
  await denied(getDocsFromServer(records(editor, 'meals')));
  await denied(raw(editor, 'meals', 'zu-spaet'));
  await denied(setDoc(doc(editor.db, 'config/family'), { epoch: 1 }));
});
