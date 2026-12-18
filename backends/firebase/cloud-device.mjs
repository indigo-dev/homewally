import { cliToken, restReader, validCloudTarget } from './cloud-rest.mjs';
import { inspectCloud } from './cloud-inventory.mjs';
import { template } from './template.mjs';

export function targetFor(project, number, appId) {
  const target = { project, number, appId, region: 'europe-west3' };
  if (!validCloudTarget(target) || typeof appId !== 'string' || !/^1:[1-9]\d*:web:[a-f0-9]+$/.test(appId) || appId.split(':')[1] !== number)
    throw Error('target');
  return Object.freeze(target);
}

export async function verifiedProject(target) {
  target = targetFor(target.project, target.number, target.appId);
  const token = await cliToken();
  if (!token) throw Error('login');
  const result = await inspectCloud(
    target,
    restReader(target, async () => token),
    { live: true, timeout: 60000, allowHigherEpoch: true },
  );
  if (!['partial', 'match'].includes(result.status) || !result.checked.includes('collections')) throw Error('inventory');
  const root = 'projects/' + target.project;
  async function call(url, body) {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(20000),
      redirect: 'error',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
        ...(url.startsWith('https://firestore.googleapis.com/') ? { 'x-goog-user-project': target.project } : {}),
      },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw Error('api');
    return res.json();
  }
  const { projectId, appId, apiKey } = await call(
    'https://firebase.googleapis.com/v1beta1/' + root + '/webApps/' + target.appId + '/config',
  );
  if (projectId !== target.project || appId !== target.appId || typeof apiKey !== 'string' || !apiKey) throw Error('config');
  return { config: { projectId, appId, apiKey }, status: result.status, call };
}

export async function grantFirst(target, uid, verify = verifiedProject, previousUid) {
  if (typeof uid !== 'string' || !/^[-_a-zA-Z0-9]{1,128}$/.test(uid)) throw Error('uid');
  const { call, status } = await verify(target);
  if (previousUid !== undefined) {
    if (status !== 'match' || previousUid === uid || typeof previousUid !== 'string' || !/^[-_a-zA-Z0-9]{1,128}$/.test(previousUid))
      throw Error('recovery');
  } else if (status !== 'partial') throw Error('occupied');
  const root = 'projects/' + target.project;
  const { users } = await call('https://identitytoolkit.googleapis.com/v1/' + root + '/accounts:lookup', { localId: [uid] });
  const user = users?.[0];
  if (
    users?.length !== 1 ||
    user?.localId !== uid ||
    user.disabled ||
    user.email ||
    user.phoneNumber ||
    user.providerUserInfo?.length ||
    user.customAttributes ||
    !user.lastLoginAt
  )
    throw Error('identity');
  const path = root + '/databases/(default)/documents';
  const endpoint = 'https://firestore.googleapis.com/v1/' + path;
  if (previousUid) {
    const current = await call(endpoint + '/config/family');
    const former = await call(endpoint + '/devices/' + previousUid);
    if (
      !current.updateTime ||
      !former.updateTime ||
      current.fields?.adminUid?.stringValue !== previousUid ||
      former.fields?.role?.stringValue !== 'admin' ||
      former.fields?.active?.booleanValue !== true
    )
      throw Error('recovery');
    const write = (key, fields, currentDocument) => ({ update: { name: path + '/' + key, fields }, currentDocument });
    const response = await call(endpoint + ':commit', {
      writes: [
        write('devices/' + uid, { active: { booleanValue: true }, role: { stringValue: 'admin' } }, { exists: false }),
        write('devices/' + previousUid, { ...former.fields, active: { booleanValue: false } }, { updateTime: former.updateTime }),
        write('config/family', { ...current.fields, adminUid: { stringValue: uid } }, { updateTime: current.updateTime }),
      ],
    });
    if (response.writeResults?.length !== 3) throw Error('commit');
    return;
  }
  const list = await call(endpoint + ':listCollectionIds', { pageSize: 1 });
  if (!list || Object.keys(list).length) throw Error('occupied');
  const { spec } = await template();
  const create = (name, fields) => ({ update: { name: path + '/' + name, fields }, currentDocument: { exists: false } });
  const integer = (n) => ({ integerValue: String(n) });
  const response = await call(endpoint + ':commit', {
    writes: [
      create('config/family', {
        adminUid: { stringValue: uid },
        epoch: integer(spec.epoch),
        schema: integer(spec.schema),
        minProtocol: integer(spec.minProtocol),
        templateVersion: integer(spec.version),
      }),
      create('devices/' + uid, { role: { stringValue: 'admin' }, active: { booleanValue: true } }),
    ],
  });
  if (response.writeResults?.length !== 2) throw Error('commit');
}
