import { project, region } from './setup-plan.mjs';
import { template } from './template.mjs';
import { readPermissions } from './cloud-inventory.mjs';

export const example = Object.freeze({ project, region, number: '123456789012', appId: 'synthetic-web-id' });
const parent = 'projects/' + project;
const db = parent + '/databases/(default)';
const ruleset = parent + '/rulesets/example-v1';
const cases = {
  match() {},
  empty(r) {
    r.apps.apps = [];
    r.auth.signIn.anonymous.enabled = false;
    r.databases.databases = [];
    r.releases.releases = [];
  },
  resume(r) {
    r.databases.databases = [];
    r.releases.releases = [];
  },
  billing(r) {
    r.billing.billingEnabled = true;
  },
  permissions(r) {
    r.testIamPermissions.permissions.pop();
  },
  foreign(r) {
    r.apps.nextPageToken = 'second';
  },
  auth(r) {
    r.oauthIdpConfigs.oauthIdpConfigs = [{ enabled: true }];
  },
  location(r) {
    r.databases.databases[0].locationId = 'other';
  },
  rules(r) {
    r.ruleset.source.files[0].content = 'unknown';
  },
  indexes(r) {
    r.indexes.indexes = [{ state: 'READY' }];
  },
  data(r) {
    r.collectionIds.collectionIds.push('unrelated');
  },
  incompatible(r) {
    r.config.fields.schema.integerValue = '2';
  },
  incomplete(r) {
    r.databases.unreachable = ['unavailable'];
  },
  quota() {},
};
export const cloudCases = Object.keys(cases);

// These explicit projections model the result of a future read-only REST adapter.
// No file input, request URLs, end-user accounts, access tokens or environment lookup.
export async function simulatedReader(scenario) {
  if (!Object.hasOwn(cases, scenario)) throw Error('scenario');
  const { contents } = await template();
  const r = {
    project: { name: parent, projectId: project, projectNumber: example.number, state: 'ACTIVE' },
    billing: { name: parent + '/billingInfo', projectId: project, billingEnabled: false, billingAccountName: '' },
    testIamPermissions: { permissions: [...readPermissions] },
    apps: { apps: [{ name: parent + '/webApps/' + example.appId, platform: 'WEB', appId: example.appId, state: 'ACTIVE' }] },
    auth: {
      name: parent + '/config',
      signIn: { anonymous: { enabled: true }, email: { enabled: false }, phoneNumber: { enabled: false } },
      multiTenant: { allowTenants: false },
      autodeleteAnonymousUsers: false,
    },
    defaultSupportedIdpConfigs: { defaultSupportedIdpConfigs: [] },
    oauthIdpConfigs: { oauthIdpConfigs: [] },
    inboundSamlConfigs: { inboundSamlConfigs: [] },
    databases: { databases: [{ name: db, locationId: region, type: 'FIRESTORE_NATIVE' }], unreachable: [] },
    releases: { releases: [{ name: parent + '/releases/cloud.firestore', rulesetName: ruleset }] },
    ruleset: { name: ruleset, source: { files: [{ name: 'firestore.rules', content: contents[1] }] } },
    indexes: { indexes: [] },
    fields: { fields: [] },
    ttl: { fields: [] },
    collectionIds: { collectionIds: ['config', 'devices', 'epochs'] },
    config: {
      name: db + '/documents/config/family',
      fields: {
        schema: { integerValue: '1' },
        minProtocol: { integerValue: '1' },
        epoch: { integerValue: '1' },
        templateVersion: { integerValue: '1' },
      },
    },
  };
  cases[scenario](r);
  return async ({ operation, project: requested, pageToken }) => {
    if (requested !== project || !Object.hasOwn(r, operation)) throw Error('unsupported');
    if (operation === 'apps' && scenario === 'quota') return { status: 429 };
    if (pageToken !== undefined) {
      if (scenario !== 'foreign' || operation !== 'apps' || pageToken !== 'second') throw Error('unexpected page');
      return { status: 200, body: { apps: [{ platform: 'ANDROID', appId: 'another-app' }] } };
    }
    return { status: 200, body: structuredClone(r[operation]) };
  };
}
