import { randomUUID } from 'node:crypto';
import { getAuth, deleteUser } from 'firebase/auth';
import { getDocFromServer, doc, setDoc } from 'firebase/firestore';
import { authHost, dbHost, connectDevice, projectId, verifyEmulators } from './pilot.mjs';
import { ownerRequest, provision } from './owner.mjs';
import { renderCode } from './pairing.mjs';
import { template, inventory } from './template.mjs';

export function localEnvironment() {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= authHost;
  process.env.FIRESTORE_EMULATOR_HOST ??= dbHost;
  process.env.GCLOUD_PROJECT ??= projectId;
  verifyEmulators(process.env);
}
async function read(url) {
  const res = await fetch(url, { headers: { authorization: 'Bearer owner' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw Error('unknown');
  return res.json();
}

// Check the rules actually loaded by Firestore, not only the file used to launch it.
export async function inspectEmulator(directory) {
  verifyEmulators(process.env);
  if ((await inventory(directory)).missing.length) throw Error('incomplete');
  const { spec, contents } = await template();
  const coverage = await read('http://' + dbHost + '/emulator/v1/projects/' + projectId + ':ruleCoverage');
  const files = coverage.rules?.files;
  if (files?.length !== 1 || files[0].content?.replaceAll('\r\n', '\n') !== contents[1]) throw Error('rules');
  const auth = await read(
    'http://' + authHost + '/identitytoolkit.googleapis.com/v1/projects/' + projectId + '/accounts:batchGet?maxResults=1000',
  );
  if (
    auth.nextPageToken ||
    !Array.isArray(auth.users ?? []) ||
    auth.users?.some((u) => !u.localId || u.email || u.phoneNumber || u.providerUserInfo?.length || u.customAttributes || u.passwordHash)
  )
    throw Error('auth');
  const accounts = new Set((auth.users ?? []).filter((u) => !u.disabled).map((u) => u.localId));
  const root = await ownerRequest(':listCollectionIds', { pageSize: 100 });
  const names = root.collectionIds ?? [];
  if (root.nextPageToken || names.some((name) => !['config', 'devices', 'epochs', 'invites'].includes(name))) throw Error('data');
  if (!names.length) return { admin: null, accounts };
  if (!names.includes('config') || !names.includes('devices')) throw Error('data');
  const config = await ownerRequest('/config');
  if (config.nextPageToken || config.documents?.length !== 1 || !config.documents[0].name.endsWith('/config/family')) throw Error('data');
  const fields = config.documents[0].fields;
  const admin = fields.adminUid?.stringValue;
  const rawEpoch = fields.epoch?.integerValue;
  const parsedEpoch = typeof rawEpoch === 'string' && /^[1-9][0-9]*$/.test(rawEpoch) ? Number(rawEpoch) : NaN;
  const allowedConfigKeys = new Set(['adminUid', 'epoch', 'schema', 'minProtocol', 'templateVersion', 'enabledDomains']);
  if (
    !Object.keys(fields).every((k) => allowedConfigKeys.has(k)) ||
    !Number.isSafeInteger(parsedEpoch) ||
    parsedEpoch < spec.epoch ||
    fields.schema?.integerValue !== String(spec.schema) ||
    fields.minProtocol?.integerValue !== String(spec.minProtocol) ||
    fields.templateVersion?.integerValue !== String(spec.version)
  )
    throw Error('version');
  if (!accounts.has(admin) || !/^[A-Za-z0-9_-]{1,128}$/.test(admin)) throw Error('admin');
  const devices = await ownerRequest('/devices?pageSize=100');
  const admins = devices.documents?.filter((d) => d.fields?.role?.stringValue === 'admin' && d.fields?.active?.booleanValue === true);
  if (devices.nextPageToken || admins?.length !== 1 || !admins[0].name.endsWith('/devices/' + admin)) throw Error('admin');
  return { admin, accounts };
}

async function denied(operation) {
  try {
    await operation();
  } catch (error) {
    if (error.code === 'permission-denied') return;
  }
  throw Error('access');
}
async function testAccess() {
  const device = await connectDevice('preflight-' + randomUUID());
  try {
    await denied(() => getDocFromServer(device.row));
    await denied(() => setDoc(doc(device.db, 'devices', device.uid), { active: true, role: 'admin' }));
  } finally {
    try {
      await deleteUser(getAuth(device.db.app).currentUser);
    } finally {
      await device.disconnect();
    }
  }
}

// No persisted success flag. A retry rechecks the target and recognizes an already committed admin.
export async function setupEmulator(directory, uid) {
  const before = await inspectEmulator(directory);
  if (uid !== undefined && (!before.accounts.has(uid) || (before.admin && before.admin !== uid))) throw Error('admin');
  await testAccess();
  const current = await inspectEmulator(directory);
  if (current.admin !== before.admin) throw Error('admin');
  if (!uid || current.admin) return current.admin ? 'ready' : 'waiting';
  if (!current.accounts.has(uid)) throw Error('admin');
  await provision(renderCode('owner', uid));
  if ((await inspectEmulator(directory)).admin !== uid) throw Error('admin');
  return 'created';
}
