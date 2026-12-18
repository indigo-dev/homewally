import { expectedDevice } from './device-binding.mjs';
import { named, validLabel, items, validateItem, validateChange, planChange } from './shopping.mjs';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  initializeAuth,
  inMemoryPersistence,
  indexedDBLocalPersistence,
  onAuthStateChanged,
  signInAnonymously,
  signOut,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  collection,
  getDocsFromServer,
  getDocFromServer,
  doc,
  initializeFirestore,
  memoryLocalCache,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  terminate,
} from 'firebase/firestore';

export const projectId = 'demo-homewally-pilot';
export const authHost = '127.0.0.1:19099';
export const dbHost = '127.0.0.1:18080';
export const rowPath = 'epochs/1/shopping/milk';

export function verifyEmulators(env) {
  if (env.FIREBASE_AUTH_EMULATOR_HOST !== authHost || env.FIRESTORE_EMULATOR_HOST !== dbHost || env.GCLOUD_PROJECT !== projectId)
    throw new Error('Run with the HomeWally emulator configuration only');
}

export async function connectDevice(name) {
  verifyEmulators(process.env);
  return connect(name, inMemoryPersistence, null);
}

export async function connectBrowserDevice({ enroll = false, config } = {}) {
  const regular =
    !!config &&
    ((import.meta.env?.MODE === 'production' && globalThis.location.protocol === 'https:') ||
      (import.meta.env?.MODE === 'native' && globalThis.location.origin === 'https://localhost'));
  const android = import.meta.env?.MODE === 'family-android' && globalThis.location.origin === 'https://localhost' && !!config;
  if (!regular && !android && (globalThis.location.hostname !== '127.0.0.1' || globalThis.location.protocol !== 'http:'))
    throw Error('Local browser only');
  const guest = regular || android || globalThis.location.origin === 'http://127.0.0.1:5199';
  if (config && !guest && globalThis.location.origin !== 'http://127.0.0.1:5198') throw Error('Cloud pilot only');
  const key = 'fc.family.pilot.binding';
  const binding = JSON.parse(globalThis.localStorage.getItem(key));
  const expected = expectedDevice(binding, enroll, config?.projectId ?? projectId, config?.appId);
  const device = await connect('family-browser', indexedDBLocalPersistence, expected, config);
  try {
    if (enroll)
      globalThis.localStorage.setItem(
        key,
        JSON.stringify({
          projectId: device.projectId,
          appId: config?.appId,
          apiKey: guest ? config?.apiKey : undefined,
          epoch: 1,
          uid: device.uid,
        }),
      );
    const original = globalThis.localStorage.getItem(key);
    const current = () => device.isCurrent() && globalThis.localStorage.getItem(key) === original;
    return {
      ...device,
      isCurrent: current,
      unbind() {
        if (globalThis.localStorage.getItem(key) !== original) throw Error('Binding changed');
        globalThis.localStorage.removeItem(key);
      },
      watchIdentity(stop) {
        const changed = () => {
          if (!current()) stop();
        };
        const off = device.watchIdentity(stop);
        globalThis.window.addEventListener('storage', changed);
        return () => {
          off();
          globalThis.window.removeEventListener('storage', changed);
        };
      },
    };
  } catch (error) {
    await device.disconnect();
    throw error;
  }
}

async function connect(name, persistence, expectedUid, config) {
  const app = initializeApp(config ?? { projectId, apiKey: 'demo-local-only' }, name);
  const auth = initializeAuth(app, { persistence });
  if (!config) connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  if (!config) connectFirestoreEmulator(db, '127.0.0.1', 18080);
  const disconnect = async () => {
    await terminate(db);
    await deleteApp(app);
  };
  try {
    await auth.authStateReady();
    if (expectedUid === null && auth.currentUser) await signOut(auth);
    if (expectedUid !== null && auth.currentUser?.uid !== expectedUid) throw Error('Session missing or changed');
    if (!auth.currentUser) await signInAnonymously(auth);
    if (config) {
      const result = await auth.currentUser.getIdTokenResult();
      if (
        result.claims.aud !== config.projectId ||
        result.claims.iss !== 'https://securetoken.google.com/' + config.projectId ||
        result.signInProvider !== 'anonymous'
      )
        throw Error('Unexpected identity');
    }
    return shoppingDevice(auth, db, disconnect);
  } catch (error) {
    await disconnect();
    throw error;
  }
}

export function shoppingDevice(auth, db, disconnect) {
  if (auth.app !== db.app || !auth.currentUser) throw Error('Device session missing');
  const { uid } = auth.currentUser;
  const { projectId } = db.app.options;
  const rows = Object.fromEntries(items.map((id) => [id, doc(db, 'epochs/1/shopping', id)]));
  const row = rows.milk;
  const cursor = doc(db, 'epochs/1/cursors', uid);
  let baseline, liveRows;
  const inventory = collection(db, 'epochs/1/shopping');
  const index = (snap) =>
    Object.fromEntries(
      snap.docs.map((d) => {
        validateItem(d.id);
        const data = d.data();
        if (named(d.id) && data.state === 'active' && !validLabel(data.label)) throw Error('Invalid shared name');
        return [d.id, data];
      }),
    );
  const refFor = (id) => rows[id] ?? doc(inventory, id);

  const watchMembership = (next, fail) =>
    onSnapshot(
      doc(db, 'devices', uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) next(snap.data());
      },
      fail,
    );
  return {
    uid,
    projectId,
    epoch: 1,
    async shoppingSnapshot(fresh = false) {
      baseline = await runTransaction(db, async (tx) => {
        const member = (await tx.get(doc(db, 'devices', uid))).data();
        if (!member?.active) return { revoked: true };
        const config = (await tx.get(doc(db, 'config/family'))).data();
        if (config?.epoch !== 1) throw Error('Wrong epoch');
        return {
          role: member.role,
          cursor: (await tx.get(cursor)).data(),
        };
      });
      if (baseline.revoked) return baseline;
      const rowsNow = !fresh && liveRows ? { ...liveRows } : index(await getDocsFromServer(inventory));
      const last = baseline.cursor;
      if (last && (!rowsNow[last.itemId] || rowsNow[last.itemId].revision < last.revision)) {
        validateItem(last.itemId);
        rowsNow[last.itemId] = (await getDocFromServer(refFor(last.itemId))).data();
      }
      baseline.rows = rowsNow;
      return baseline;
    },
    db,
    row,
    rows,
    cursor,
    disconnect,
    async leave() {
      return runTransaction(db, async (tx) => {
        const ref = doc(db, 'devices', uid);
        const member = (await tx.get(ref)).data();
        if (!member?.active) return 'inactive';
        if (member.role === 'admin') return 'owner-recovery';
        tx.update(ref, { active: false });
        return 'inactive';
      });
    },
    async logout() {
      if (auth.currentUser?.uid === uid) await signOut(auth);
    },
    watchMembership,
    watchChanges(next, fail) {
      let closed = false;
      const subscriptions = [doc(db, 'devices', uid), doc(db, 'config/family')].map((ref) =>
        onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (snap) => {
            if (closed || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            const data = snap.data();
            if (ref.parent.id === 'devices') {
              if (!data?.active || data.role !== baseline?.role) next();
            } else if (ref.parent.id === 'config') {
              if (data?.epoch !== 1) next();
            }
          },
          (error) => {
            if (!closed) fail(error);
          },
        ),
      );
      subscriptions.push(
        onSnapshot(
          inventory,
          { includeMetadataChanges: true },
          (snap) => {
            if (closed || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            try {
              liveRows = index(snap);
              if (Object.entries(liveRows).some(([id, row]) => row.revision !== baseline?.rows?.[id]?.revision)) next();
            } catch (error) {
              fail(error);
            }
          },
          fail,
        ),
      );
      return () => {
        closed = true;
        liveRows = undefined;
        subscriptions.forEach((off) => off());
      };
    },
    isCurrent: () => auth.currentUser?.uid === uid,
    watchIdentity: (stop) =>
      onAuthStateChanged(auth, (user) => {
        if (user?.uid !== uid) stop();
      }),
    watchShopping(next, fail, itemId = 'milk') {
      validateItem(itemId);
      let closed = false;
      let offRow;
      const stop = () => {
        closed = true;
        offRow?.();
        offMember();
      };
      const reject = (err) => {
        if (!closed) {
          stop();
          fail(err);
        }
      };
      const offMember = watchMembership((member) => {
        if (closed) return;
        if (!member?.active) return reject(Object.assign(new Error('Inactive device'), { code: 'permission-denied' }));
        offRow ??= onSnapshot(
          refFor(itemId),
          { includeMetadataChanges: true },
          (snap) => {
            if (!closed && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites) next(snap.data());
          },
          reject,
        );
      }, reject);
      return stop;
    },
    applyShopping(action) {
      const { itemId } = action;
      validateItem(itemId);
      validateChange(action.type, action.qty);
      const row = refFor(itemId);
      if (action.uid !== uid || !Number.isSafeInteger(action.seq) || action.seq < 1) throw new Error('Invalid pilot action');
      let attemptedRevision;
      const send = () =>
        runTransaction(db, async (tx) => {
          const last = (await tx.get(cursor)).data();
          if (last?.seq === action.seq && last.actionId === action.id && last.itemId === itemId)
            return { status: 'duplicate', revision: last.revision };
          if (action.seq !== (last?.seq ?? 0) + 1) return { status: 'sequence-conflict' };
          const old = (await tx.get(row)).data();
          const active = old?.state === 'active';
          const change = planChange(old, action);
          if (change.status !== 'write') return change;
          attemptedRevision = old?.revision ?? 0;
          const revision = attemptedRevision + 1;
          const removed = change.qty === 0;
          tx.set(row, {
            kind: named(itemId) ? 'named' : 'catalog',
            ...(named(itemId) && !removed ? { label: active ? old.label : action.label } : {}),
            generation: active ? old.generation : action.id,
            createdRevision: active ? old.createdRevision : revision,
            revision,
            state: removed ? 'removed' : 'active',
            qty: change.qty,
            addedAt: active ? old.addedAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
            writer: uid,
            seq: action.seq,
          });
          tx.set(cursor, { seq: action.seq, actionId: action.id, itemId, revision });
          return { status: 'confirmed', revision };
        });
      // A concurrent commit can invalidate the rules' revision check before the SDK retries.
      // Retry once only for a still-authorized editor with a proven newer row.
      return send().catch(async (error) => {
        if (error.code !== 'permission-denied' || attemptedRevision === undefined) throw error;
        const member = (await getDocFromServer(doc(db, 'devices', uid))).data();
        if (!member?.active || !['editor', 'admin'].includes(member.role)) throw error;
        const latest = (await getDocFromServer(row)).data();
        if (!latest || latest.revision <= attemptedRevision) throw error;
        return send();
      });
    },
  };
}

export function makeAction(device, type, seq, base, itemId = 'milk', qty) {
  return {
    uid: device.uid,
    itemId,
    qty,
    type,
    seq,
    id: crypto.randomUUID(),
    baseRevision: base?.revision ?? 0,
    baseGeneration: base?.state === 'active' ? base.generation : null,
  };
}
