// Trusted local emulator setup only. Never import this into a client.
import { dbHost, projectId, verifyEmulators } from './pilot.mjs';
import { scanCode } from './pairing.mjs';
const root = 'projects/' + projectId + '/databases/(default)/documents';
export async function ownerRequest(suffix, body) {
  verifyEmulators(process.env);
  const res = await fetch('http://' + dbHost + '/v1/' + root + suffix, {
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw Error('Owner operation failed: ' + res.status);
  return res.json();
}
function write(path, fields, currentDocument) {
  return { update: { name: root + '/' + path, fields }, currentDocument };
}
const admin = (active) => ({ active: { booleanValue: active }, role: { stringValue: 'admin' } });
const config = (uid, epoch = 1) => ({
  epoch: { integerValue: String(epoch) },
  adminUid: { stringValue: uid },
  schema: { integerValue: '1' },
  minProtocol: { integerValue: '1' },
  templateVersion: { integerValue: '1' },
});
export async function provision(image, previousUid = null) {
  const uid = scanCode(image, 'owner');
  const writes = [write('devices/' + uid, admin(true), { exists: false })];
  let guard = { exists: false };
  let epoch = 1;
  if (previousUid !== null) {
    const current = await ownerRequest('/config/family');
    const old = current.fields.adminUid.stringValue;
    const rawEpoch = current.fields.epoch?.integerValue;
    const parsedEpoch = typeof rawEpoch === 'string' && /^[1-9][0-9]*$/.test(rawEpoch) ? Number(rawEpoch) : NaN;
    if (old !== previousUid || old === uid || !Number.isSafeInteger(parsedEpoch) || parsedEpoch < 1)
      throw Error('Unexpected admin or epoch');
    epoch = parsedEpoch;
    guard = { updateTime: current.updateTime };
    writes.push(write('devices/' + old, admin(false), { exists: true }));
  }
  writes.push(write('config/family', config(uid, epoch), guard));
  await ownerRequest(':commit', { writes });
}
