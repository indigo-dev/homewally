// @vitest-environment node
import { createRequire } from 'node:module';
import { beforeEach, expect, it, vi } from 'vitest';

const db = { app: { options: { projectId: 'p' } }, docs: new Map(), subs: new Set(), reads: 0, mute: false };

// Just enough Firestore to check that the real device adapter is wired to the live listener correctly.
const firestore = (() => {
  const doc = (base, ...rest) => ({ path: [base === db ? '' : base.path, ...rest].filter(Boolean).join('/') });
  const get = async (ref) => {
    db.reads++;
    const data = structuredClone(db.docs.get(ref.path));
    return { data: () => data };
  };
  const list = (ref) => {
    const prefix = ref.path + '/';
    const found = [...db.docs].filter(([path]) => path.startsWith(prefix) && !path.slice(prefix.length).includes('/'));
    return {
      metadata: { fromCache: false, hasPendingWrites: false },
      docs: found.map(([path, data]) => ({ id: path.slice(prefix.length), data: () => structuredClone(data) })),
    };
  };
  return {
    doc,
    collection: doc,
    serverTimestamp: () => 'now',
    getDocFromServer: get,
    getDocsFromServer: vi.fn(async (ref) => {
      const snap = list(ref);
      db.reads += snap.docs.length;
      return snap;
    }),
    onSnapshot: (ref, _options, next) => {
      const sub = () => {
        if (!db.mute) next(list(ref));
      };
      db.reads += list(ref).docs.length;
      db.subs.add(sub);
      queueMicrotask(sub);
      return () => db.subs.delete(sub);
    },
    runTransaction: async (_db, run) => {
      const writes = [];
      const result = await run({ get, set: (ref, data) => writes.push([ref.path, data]) });
      for (const [path, data] of writes) db.docs.set(path, structuredClone(data));
      if (writes.length) db.subs.forEach((sub) => sub());
      return result;
    },
    connectFirestoreEmulator: vi.fn(),
    initializeFirestore: vi.fn(),
    memoryLocalCache: vi.fn(),
    terminate: vi.fn(),
  };
})();
// The adapter may resolve its own Firebase installation next to it, or the one of the main project.
const local = createRequire(new URL('../backends/firebase/pilot.mjs', import.meta.url))
  .resolve('firebase/firestore')
  .replace('index.cjs.js', 'index.mjs');
vi.doMock('firebase/firestore', () => firestore);
vi.doMock(local, () => firestore);

const { decodePayload, encodePayload } = await import('../backends/firebase/domain-codec.mjs');
const { shoppingDevice } = await import('../backends/firebase/pilot.mjs');
const { getDocsFromServer } = firestore;

beforeEach(() => {
  db.docs.clear();
  db.subs.clear();
  Object.assign(db, { reads: 0, mute: false });
  vi.mocked(getDocsFromServer).mockClear();
  db.docs.set('devices/dev', { active: true, role: 'editor' });
  db.docs.set('config/family', { epoch: 1 });
});
const row = (revision, text) => ({ state: 'active', generation: 'g', revision, payload: { text }, writer: 'x', seq: 1 });
const put = (seq, recordId, text, base) => ({
  uid: 'dev',
  id: `action-${seq}`,
  seq,
  recordId,
  type: 'put',
  payload: { text },
  baseRevision: base?.revision ?? 0,
  baseGeneration: base?.generation ?? null,
});

it('reads a domain once through the listener and then only follows changes', async () => {
  for (let i = 0; i < 100; i++) db.docs.set('epochs/1/domains/pinboard/records/r' + i, row(1, 'v'));
  const device = shoppingDevice({ app: db.app, currentUser: { uid: 'dev' } }, db, vi.fn());
  const next = vi.fn();
  const off = device.watchDomain('pinboard', next, vi.fn());
  expect(Object.keys((await device.domainSnapshot('pinboard')).rows)).toHaveLength(100);
  next.mockClear();
  db.reads = 0;

  const { rows } = await device.domainSnapshot('pinboard');
  expect(await device.applyDomain('pinboard', put(1, 'r1', 'neu', rows.r1))).toEqual({ status: 'confirmed', revision: 2 });
  const after = await device.domainSnapshot('pinboard');
  expect(after.rows.r1).toMatchObject({ revision: 2, payload: { text: 'neu' }, writer: 'dev', seq: 1 });
  expect(after.cursor).toMatchObject({ seq: 1, domain: 'pinboard', recordId: 'r1' });
  expect(db.reads).toBeLessThan(12);
  expect(getDocsFromServer).not.toHaveBeenCalled();
  // The listener may deliver the own write before the transaction reports back. Never more than one light round.
  expect(next.mock.calls.length).toBeLessThanOrEqual(1);
  next.mockClear();

  db.docs.set('epochs/1/domains/pinboard/records/r2', row(2, 'fremd'));
  db.subs.forEach((sub) => sub());
  expect(next).toHaveBeenCalledTimes(1);

  off();
  expect(db.subs.size).toBe(0);
  expect((await device.domainSnapshot('pinboard')).rows.r2.payload.text).toBe('fremd');
  expect(getDocsFromServer).toHaveBeenCalledTimes(1);
});

it('stores a timetable grid without lists inside lists and returns it unchanged', async () => {
  const device = shoppingDevice({ app: db.app, currentUser: { uid: 'dev' } }, db, vi.fn());
  const payload = { kind: 'timetable', cells: [['math', null], [], ['art']], periods: [{ start: '08:00' }], skip: undefined };
  const action = { ...put(1, 'tt:kid', ''), payload };
  expect((await device.applyDomain('school', action)).status).toBe('confirmed');
  const stored = db.docs.get('epochs/1/domains/school/records/tt:kid').payload;
  expect(stored.cells.some(Array.isArray)).toBe(false);
  expect(stored).not.toHaveProperty('skip');
  const { skip: _skip, ...expected } = payload;
  void _skip;
  expect((await device.domainSnapshot('school')).rows['tt:kid'].payload).toEqual(expected);
  expect(await device.applyDomain('school', { ...action, id: 'again', seq: 2 })).toEqual({ status: 'satisfied' });
  const deep = { a: [[[1], [{ b: [['x']] }]]] };
  expect(decodePayload(encodePayload(deep))).toEqual(deep);
});

it('sees its own write even if the listener trails behind or the reply was lost', async () => {
  const device = shoppingDevice({ app: db.app, currentUser: { uid: 'dev' } }, db, vi.fn());
  device.watchDomain('meals', vi.fn(), vi.fn());
  await device.domainSnapshot('meals');
  db.mute = true;
  await device.applyDomain('meals', put(1, 'a', 'eins'));
  expect((await device.domainSnapshot('meals')).rows.a.payload.text).toBe('eins');

  // Committed on the server, but this client never saw the confirmation.
  db.docs.set('epochs/1/domains/meals/records/b', { ...row(1, 'zwei'), writer: 'dev', seq: 2 });
  db.docs.set('epochs/1/domainCursors/dev', { seq: 2, actionId: 'action-2', domain: 'meals', recordId: 'b', revision: 1 });
  expect((await device.domainSnapshot('meals')).rows).toMatchObject({ a: { revision: 1 }, b: { payload: { text: 'zwei' } } });
});
