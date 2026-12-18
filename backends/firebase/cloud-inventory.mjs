import { classifyRules, template } from './template.mjs';

// This module only consumes projected metadata. No SDK, transport, credentials or write operations.
export const readPermissions = Object.freeze([
  'resourcemanager.projects.get',
  'firebase.projects.get',
  'firebase.clients.list',
  'firebaseauth.configs.get',
  'datastore.databases.list',
  'datastore.indexes.list',
  'datastore.entities.list',
  'datastore.entities.get',
  'firebaserules.releases.list',
  'firebaserules.rulesets.get',
]);
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
class Block extends Error {}
function requireCheck(ok, code = 'incomplete') {
  if (!ok) throw new Block(code);
}

export async function inspectCloud(
  target,
  read,
  { timeout = 5000, live = false, allowUpgradeableRules = false, allowHigherEpoch = false, detailed = false } = {},
) {
  const checked = [];
  const notes = [];
  const details = {
    hasApp: false,
    appId: null,
    authConfigured: false,
    anonymousEnabled: false,
    hasDatabase: false,
    releaseName: null,
    rulesetName: null,
    rulesState: 'none',
    rulesVersion: null,
    rulesHash: null,
    collections: [],
    config: null,
  };
  let section = 'project';
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Block('timeout'));
      controller.abort();
    }, timeout);
  });
  // Replies are projections with explicit empty arrays/booleans. A missing reply is never an empty resource.
  async function get(operation, params = {}) {
    const response = await Promise.race([read({ operation, project: target.project, ...params }, controller.signal), deadline]);
    requireCheck(object(response) && Number.isInteger(response.status));
    if (response.status !== 200) {
      if (response.disabled === true) throw new Block('disabled');
      if (response.quotaProject === true) throw new Block('consumer');
      const errors = { 401: 'login', 403: 'permissions', 404: 'unavailable', 429: 'quota' };
      throw new Block(errors[response.status] ?? 'unavailable');
    }
    requireCheck(object(response.body) && !Object.hasOwn(response.body, 'error'));
    return response.body;
  }
  async function list(operation, key = operation, params = {}) {
    const result = [],
      tokens = new Set();
    let pageToken;
    do {
      const page = await get(operation, { ...params, pageToken });
      requireCheck(Array.isArray(page[key]) && result.length + page[key].length <= 5000);
      requireCheck(page.unreachable === undefined || (Array.isArray(page.unreachable) && !page.unreachable.length));
      requireCheck(Object.keys(page).every((k) => [key, 'nextPageToken', 'unreachable'].includes(k)));
      result.push(...page[key]);
      pageToken = page.nextPageToken;
      if (pageToken === undefined || pageToken === '') return result;
      requireCheck(operation !== 'databases');
      requireCheck(typeof pageToken === 'string' && pageToken.trim().length > 0 && !tokens.has(pageToken));
      tokens.add(pageToken);
    } while (tokens.size < 50);
    throw new Block('incomplete');
  }
  function next(name) {
    checked.push(section);
    section = name;
  }
  try {
    const { spec, contents } = await Promise.race([template(), deadline]);
    requireCheck(
      (live ? target?.project !== undefined : target?.project === spec.project) &&
        target.region === spec.region &&
        typeof target.number === 'string' &&
        /^\d+$/.test(target.number) &&
        ((live && target.appId === undefined) || (typeof target.appId === 'string' && target.appId.length > 0)),
      'target',
    );
    const parent = 'projects/' + target.project;
    const project = await get('project');
    requireCheck(
      project.name === parent &&
        project.projectId === target.project &&
        project.projectNumber === target.number &&
        project.state === 'ACTIVE',
      'target',
    );
    next('billing');
    const billing = await get('billing');
    requireCheck(
      billing.name === parent + '/billingInfo' &&
        billing.projectId === target.project &&
        billing.billingEnabled === false &&
        (billing.billingAccountName === undefined || billing.billingAccountName === ''),
      'billing',
    );
    next('iam');
    const iam = await get('testIamPermissions', { permissions: readPermissions });
    requireCheck(
      Array.isArray(iam.permissions) &&
        iam.permissions.every((p) => typeof p === 'string') &&
        readPermissions.every((p) => iam.permissions.includes(p)),
      'permissions',
    );
    next('apps');
    const apps = await list('apps');
    const singleWebApp =
      apps.length === 1 &&
      apps[0]?.platform === 'WEB' &&
      apps[0].state === 'ACTIVE' &&
      typeof apps[0].appId === 'string' &&
      apps[0].name === parent + '/webApps/' + apps[0].appId;
    requireCheck(apps.length === 0 || (singleWebApp && target.appId !== undefined && apps[0].appId === target.appId), 'foreign');
    if (apps.length === 1) {
      details.hasApp = true;
      details.appId = apps[0].appId;
    }
    next('auth');
    const auth = await get('auth');
    const noAuth = live && auth.notConfigured === true && auth.name === parent + '/config' && Object.keys(auth).length === 2;
    if (noAuth) notes.push('noAuth');
    else {
      details.authConfigured = true;
      requireCheck(
        auth.name === parent + '/config' &&
          typeof auth.signIn?.anonymous?.enabled === 'boolean' &&
          auth.signIn.email?.enabled === false &&
          auth.signIn.phoneNumber?.enabled === false &&
          Object.keys(auth.signIn).every((k) => ['anonymous', 'email', 'phoneNumber'].includes(k)) &&
          auth.multiTenant?.allowTenants === false &&
          auth.autodeleteAnonymousUsers === false,
        'providers',
      );
      for (const key of ['defaultSupportedIdpConfigs', 'oauthIdpConfigs', 'inboundSamlConfigs']) {
        requireCheck(!(await list(key)).length, 'providers');
      }
    }
    const anonymous = !noAuth && auth.signIn.anonymous.enabled;
    details.anonymousEnabled = anonymous;
    next('database');
    const db = parent + '/databases/' + spec.database.id;
    const databases = await list('databases');
    requireCheck(
      databases.length === 0 ||
        (databases.length === 1 &&
          databases[0]?.name === db &&
          databases[0].type === 'FIRESTORE_NATIVE' &&
          databases[0].locationId === spec.region &&
          !databases[0].deleteTime),
      'database',
    );
    details.hasDatabase = databases.length === 1;
    next('rules');
    const releases = await list('releases');
    const firestoreReleases = releases.filter((r) => r?.name === parent + '/releases/cloud.firestore');
    requireCheck(
      allowUpgradeableRules
        ? releases.length <= databases.length && firestoreReleases.length === releases.length
        : releases.length === databases.length,
      'rules',
    );
    let configured = false;
    if (databases.length) {
      if (releases.length) {
        const release = releases[0];
        const name = release?.rulesetName;
        requireCheck(
          release?.name === parent + '/releases/cloud.firestore' &&
            typeof name === 'string' &&
            name.startsWith(parent + '/rulesets/') &&
            /^[a-zA-Z0-9_-]+$/.test(name.slice((parent + '/rulesets/').length)),
          'rules',
        );
        details.releaseName = release.name;
        details.rulesetName = name;
        const rules = await get('ruleset', { name });
        const files = rules.source?.files;
        requireCheck(
          rules.name === name &&
            Array.isArray(files) &&
            files.length === 1 &&
            files[0]?.name === 'firestore.rules' &&
            typeof files[0].content === 'string',
          'rules',
        );
        const classification = classifyRules(files[0].content, contents[1]);
        details.rulesState = classification.state;
        details.rulesHash = classification.hash;
        details.rulesVersion = classification.version ?? null;
        requireCheck(
          classification.state === 'current' ||
            (allowUpgradeableRules && (classification.state === 'upgradeable' || classification.state === 'locked')),
          'rules',
        );
        if (classification.state === 'upgradeable') notes.push('rulesUpgrade');
        if (classification.state === 'locked') notes.push('rulesLocked');
      } else {
        details.rulesState = 'none';
      }
      next('indexes');
      const desired = JSON.parse(contents[2]);
      requireCheck(!desired.indexes.length && !desired.fieldOverrides.length, 'indexes');
      const group = db + '/collectionGroups/-';
      requireCheck(!(await list('indexes', 'indexes', { parent: group })).length, 'indexes');
      requireCheck(!(await list('fields', 'fields', { parent: group, filter: 'indexConfig.usesAncestorConfig:false' })).length, 'indexes');
      requireCheck(!(await list('ttl', 'fields', { parent: group, filter: 'ttlConfig:*' })).length, 'indexes');
      next('collections');
      const collections = await list('collectionIds', 'collectionIds', { parent: db + '/documents' });
      requireCheck(
        new Set(collections).size === collections.length &&
          collections.every((id) => ['config', 'devices', 'epochs', 'invites'].includes(id)),
        'foreign',
      );
      details.collections = collections;
      if (collections.length) {
        requireCheck(collections.includes('config') && collections.includes('devices'), 'foreign');
        next('version');
        const name = db + '/documents/config/family';
        const expected = { schema: spec.schema, epoch: spec.epoch, minProtocol: spec.minProtocol, templateVersion: spec.version };
        const doc = await get('config', { name, mask: Object.keys(expected) });
        const validInt = (raw) => typeof raw === 'string' && /^[1-9][0-9]*$/.test(raw);
        const parsedEpoch = validInt(doc.fields?.epoch?.integerValue) ? Number(doc.fields.epoch.integerValue) : NaN;
        requireCheck(
          doc.name === name &&
            object(doc.fields) &&
            Object.keys(doc.fields).length === Object.keys(expected).length &&
            doc.fields.schema?.integerValue === String(expected.schema) &&
            doc.fields.minProtocol?.integerValue === String(expected.minProtocol) &&
            doc.fields.templateVersion?.integerValue === String(expected.templateVersion) &&
            (allowHigherEpoch ? Number.isSafeInteger(parsedEpoch) && parsedEpoch >= expected.epoch : parsedEpoch === expected.epoch),
          'version',
        );
        details.config = {
          schema: spec.schema,
          minProtocol: spec.minProtocol,
          templateVersion: spec.version,
          epoch: parsedEpoch,
        };
        configured = true;
      }
    }
    next('consistency');
    requireCheck((!anonymous || apps.length === 1) && (!databases.length || anonymous || allowUpgradeableRules), 'inconsistent');
    checked.push(section);
    return {
      status: !apps.length ? 'empty' : configured && details.rulesState === 'current' ? 'match' : 'partial',
      checked,
      ...(notes.length ? { notes } : {}),
      ...(detailed ? { details } : {}),
    };
  } catch (error) {
    return {
      status: 'blocked',
      checked,
      section,
      ...(notes.length ? { notes } : {}),
      ...(detailed ? { details } : {}),
      reason: error instanceof Block ? error.message : 'unavailable',
    };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
