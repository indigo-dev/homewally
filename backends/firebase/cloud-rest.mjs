import { isDeepStrictEqual } from 'node:util';
import { readPermissions } from './cloud-inventory.mjs';

export function validCloudTarget({ project, number, appId }) {
  return (
    typeof project === 'string' &&
    /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) &&
    !project.startsWith('demo-') &&
    typeof number === 'string' &&
    /^[1-9][0-9]{0,19}$/.test(number) &&
    (appId === undefined || (typeof appId === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(appId)))
  );
}

const listKeys = {
  apps: 'apps',
  defaultSupportedIdpConfigs: 'defaultSupportedIdpConfigs',
  oauthIdpConfigs: 'oauthIdpConfigs',
  inboundSamlConfigs: 'inboundSamlConfigs',
  databases: 'databases',
  releases: 'releases',
  indexes: 'indexes',
  fields: 'fields',
  ttl: 'fields',
  collectionIds: 'collectionIds',
};
function route(target, request) {
  if (request.project !== target.project) throw Error('Target mismatch');
  const root = 'projects/' + target.project;
  const db = root + '/databases/(default)';
  const group = db + '/collectionGroups/-';
  const identity = 'https://identitytoolkit.googleapis.com/admin/v2/' + root;
  const firestore = 'https://firestore.googleapis.com/v1/';
  const rules = 'https://firebaserules.googleapis.com/v1/';
  const firebase = 'https://firebase.googleapis.com/v1beta1/' + root;
  const { operation: op, pageToken } = request;
  const page = pageToken === undefined ? {} : { pageToken };
  if (pageToken !== undefined && (!Object.hasOwn(listKeys, op) || typeof pageToken !== 'string' || pageToken.length > 4096))
    throw Error('Bad page');
  const get = (url, fields, params = {}) => {
    const search = new URLSearchParams({ ...params, ...page });
    if (fields) search.set('fields', fields);
    return { url: url + '?' + search };
  };
  switch (op) {
    case 'project':
      return get(firebase, 'name,projectId,projectNumber,state');
    case 'billing':
      return get('https://cloudbilling.googleapis.com/v1/' + root + '/billingInfo', 'name,projectId,billingAccountName,billingEnabled');
    case 'testIamPermissions':
      return {
        url: 'https://cloudresourcemanager.googleapis.com/v3/projects/' + target.number + ':testIamPermissions',
        body: { permissions: readPermissions },
      };
    case 'apps':
      return get(firebase + ':searchApps', 'apps(name,appId,platform,state),nextPageToken', { showDeleted: 'true' });
    case 'auth':
      return get(
        identity + '/config',
        'name,signIn(anonymous(enabled),email(enabled),phoneNumber(enabled)),multiTenant(allowTenants),autodeleteAnonymousUsers',
      );
    case 'defaultSupportedIdpConfigs':
    case 'oauthIdpConfigs':
    case 'inboundSamlConfigs':
      return get(identity + '/' + op, op + '(name),nextPageToken');
    case 'databases':
      return get(firestore + root + '/databases', 'databases(name,type,locationId,deleteTime),unreachable', { showDeleted: 'true' });
    case 'releases':
      return get(rules + root + '/releases', 'releases(name,rulesetName),nextPageToken');
    case 'ruleset': {
      const prefix = root + '/rulesets/';
      if (!request.name?.startsWith(prefix) || !/^[a-zA-Z0-9_-]+$/.test(request.name.slice(prefix.length))) throw Error('Bad ruleset');
      return get(rules + request.name, 'name,source(files(name,content))');
    }
    case 'indexes':
      return get(firestore + group + '/indexes', 'indexes(name),nextPageToken');
    case 'fields':
      return get(firestore + group + '/fields', 'fields,nextPageToken', { filter: 'indexConfig.usesAncestorConfig:false' });
    case 'ttl':
      return get(firestore + group + '/fields', 'fields(name),nextPageToken', {
        filter: 'ttlConfig:*',
      });
    case 'collectionIds':
      return { url: firestore + db + '/documents:listCollectionIds', body: { pageSize: 100, ...page } };
    case 'config': {
      const mask = new URLSearchParams();
      for (const field of ['schema', 'epoch', 'minProtocol', 'templateVersion']) mask.append('mask.fieldPaths', field);
      return { url: firestore + db + '/documents/config/family?' + mask };
    }
    default:
      throw Error('Unsupported read');
  }
}

const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
// Firestore reports the built-in wildcard alongside custom field overrides.
function defaultField(field, project) {
  const name = 'projects/' + project + '/databases/(default)/collectionGroups/__default__/fields/*';
  const indexes = field?.indexConfig?.indexes;
  if (!Array.isArray(indexes) || indexes.length !== 3 || !isDeepStrictEqual(field, { name, indexConfig: { indexes } })) return false;
  return [{ order: 'ASCENDING' }, { order: 'DESCENDING' }, { arrayConfig: 'CONTAINS' }].every((mode) =>
    indexes.some((index) => isDeepStrictEqual(index, { queryScope: 'COLLECTION', state: 'READY', fields: [{ fieldPath: '*', ...mode }] })),
  );
}
function projectReply(op, body, target) {
  if (!record(body) || Object.hasOwn(body, 'error')) throw Error('Invalid response');
  // Google REST can omit empty repeated fields and false protobuf booleans.
  if (Object.hasOwn(listKeys, op)) {
    const key = listKeys[op];
    if (!Object.hasOwn(body, key)) body[key] = [];
  }
  if (op === 'fields' && body.fields?.length === 1 && Array.isArray(body.fields) && defaultField(body.fields[0], target.project))
    body.fields = [];
  if (op === 'project' && body.name === 'projects/' + target.number) body.name = 'projects/' + target.project;
  if (op === 'auth' && body.name === 'projects/' + target.number + '/config') body.name = 'projects/' + target.project + '/config';
  if (op === 'auth' && Object.hasOwn(body, 'notConfigured')) throw Error('Invalid response');
  if (op === 'auth' && record(body.signIn)) {
    for (const key of ['anonymous', 'email', 'phoneNumber']) {
      if (!Object.hasOwn(body.signIn, key)) body.signIn[key] = {};
      const value = body.signIn[key];
      if (record(value) && !Object.hasOwn(value, 'enabled')) value.enabled = false;
    }
    if (!Object.hasOwn(body, 'multiTenant')) body.multiTenant = {};
    if (record(body.multiTenant) && !Object.hasOwn(body.multiTenant, 'allowTenants')) body.multiTenant.allowTenants = false;
    if (!Object.hasOwn(body, 'autodeleteAnonymousUsers')) body.autodeleteAnonymousUsers = false;
  }
  return body;
}

export function restReader(input, token, transport = fetch) {
  const target = Object.freeze({ ...input });
  if (!validCloudTarget(target)) throw Error('Invalid target');
  let confirmed = false;
  return async (request, signal) => {
    if (!confirmed && request.operation !== 'project') throw Error('Unconfirmed project');
    const { url, body } = route(target, request);
    const host = new URL(url).hostname;
    const quota = host === 'firestore.googleapis.com' ? { 'x-goog-user-project': target.project } : {};
    let access;
    try {
      access = await token();
    } catch {
      return { status: 401 };
    }
    signal?.throwIfAborted();
    if (!access) return { status: 401 };
    const response = await transport(url, {
      signal,
      redirect: 'error',
      method: body ? 'POST' : 'GET',
      headers: {
        ...quota,
        authorization: 'Bearer ' + access,
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const { status } = response;
    if (status !== 200) {
      const error = await response.json().catch(() => null);
      if (
        request.operation === 'auth' &&
        status === 404 &&
        error?.error?.status === 'NOT_FOUND' &&
        error.error.message === 'CONFIGURATION_NOT_FOUND'
      )
        return { status: 200, body: { name: 'projects/' + target.project + '/config', notConfigured: true } };
      const disabled = error?.error?.details?.find?.((d) => d?.reason === 'SERVICE_DISABLED' && d.metadata?.service === host);
      const consumer = disabled?.metadata?.consumer;
      return {
        status,
        disabled: !!disabled && ['projects/' + target.number, 'projects/' + target.project].includes(consumer),
        quotaProject: !!disabled,
      };
    }
    const result = projectReply(request.operation, await response.json(), target);
    if (request.operation === 'project')
      confirmed =
        result.projectId === target.project &&
        result.name === 'projects/' + target.project &&
        result.projectNumber === target.number &&
        result.state === 'ACTIVE';
    return { status, body: result };
  };
}

// Use the existing local CLI session. Never print tokens or accept them on the command line.
export async function cliToken() {
  if (process.env.FIREBASE_TOKEN_URL || process.env.FIREBASE_GOOGLE_URL) throw Error('Unexpected OAuth origin');
  const { getGlobalDefaultAccount, getAccessToken } = await import('firebase-tools/lib/auth.js');
  const session = getGlobalDefaultAccount()?.tokens;
  if (!session?.refresh_token) return;
  const current = session.expires_at > Date.now() + 90000 ? session : await getAccessToken(session.refresh_token, []);
  if (current.access_token !== session.refresh_token) return current.access_token;
}
