import { afterEach, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { inspectCloud, readPermissions } from '../backends/firebase/cloud-inventory.mjs';
import { cloudCases, example, simulatedReader } from '../backends/firebase/cloud-fixtures.mjs';

afterEach(() => vi.unstubAllGlobals());
async function inspectChange(operation, modify) {
  const read = await simulatedReader('match');
  return inspectCloud(example, async (request) => {
    // Repeat the supplied page even when it contains a bad continuation token.
    const response = await read(request.operation === operation ? { ...request, pageToken: undefined } : request);
    if (request.operation === operation) modify(response.body);
    return response;
  });
}
it('covers every example without network, credentials or actions', async () => {
  const fetch = vi.fn(() => {
    throw Error('Network disabled');
  });
  vi.stubGlobal('fetch', fetch);
  const outcomes = {
    match: 'match',
    empty: 'empty',
    resume: 'partial',
    billing: 'billing',
    permissions: 'permissions',
    foreign: 'foreign',
    auth: 'providers',
    location: 'database',
    rules: 'rules',
    indexes: 'indexes',
    data: 'foreign',
    incompatible: 'version',
    incomplete: 'incomplete',
    quota: 'quota',
  };
  expect(Object.keys(outcomes).sort()).toEqual([...cloudCases].sort());
  for (const key of cloudCases) {
    const report = await inspectCloud(example, await simulatedReader(key));
    expect(report.reason ?? report.status, key).toBe(outcomes[key]);
    expect(report).not.toHaveProperty('actions');
    if (report.reason) expect(report.status).toBe('blocked');
  }
  expect(fetch).not.toHaveBeenCalled();
});
it('requests only named reads, scoped resources and version fields', async () => {
  const read = vi.fn(await simulatedReader('match'));
  const report = await inspectCloud(example, read);
  expect(report.status).toBe('match');
  const ops = read.mock.calls.map(([r]) => r);
  expect(ops.map((r) => r.operation)).toEqual([
    'project',
    'billing',
    'testIamPermissions',
    'apps',
    'auth',
    'defaultSupportedIdpConfigs',
    'oauthIdpConfigs',
    'inboundSamlConfigs',
    'databases',
    'releases',
    'ruleset',
    'indexes',
    'fields',
    'ttl',
    'collectionIds',
    'config',
  ]);
  expect(ops.every((r) => r.project === example.project)).toBe(true);
  expect(ops[2].permissions).toEqual(readPermissions);
  expect(ops[10].name).toBe('projects/' + example.project + '/rulesets/example-v1');
  expect(ops.at(-1).mask).toEqual(['schema', 'epoch', 'minProtocol', 'templateVersion']);
  expect(ops.at(-1).name).toBe('projects/' + example.project + '/databases/(default)/documents/config/family');
  expect(JSON.stringify(report)).not.toContain(example.appId);
});
it('refuses real targets and foreign project numbers without further requests', async () => {
  const read = vi.fn(await simulatedReader('match'));
  for (const target of [{ project: 'other' }, { region: 'another' }, { number: 123 }, { appId: '' }]) {
    expect((await inspectCloud({ ...example, ...target }, read)).reason).toBe('target');
  }
  expect(read).not.toHaveBeenCalled();
  expect((await inspectCloud({ ...example, number: '456' }, read)).reason).toBe('target');
  expect(read).toHaveBeenCalledTimes(1);
});
it.each([
  ['project', (r) => (r.state = 'DELETED')],
  ['billing', (r) => (r.billingAccountName = 'billingAccounts/closed')],
  ['billing', (r) => delete r.billingEnabled],
  ['testIamPermissions', (r) => (r.permissions = [])],
  ['apps', (r) => (r.apps[0].appId = 'unknown')],
  ['apps', (r) => (r.apps[0].platform = 'ANDROID')],
  ['apps', (r) => (r.apps[0].state = 'DELETED')],
  ['auth', (r) => (r.signIn.phoneNumber.enabled = true)],
  ['auth', (r) => (r.signIn.email.enabled = true)],
  ['auth', (r) => (r.signIn.unknown = { enabled: true })],
  ['auth', (r) => (r.autodeleteAnonymousUsers = true)],
  ['auth', (r) => (r.multiTenant.allowTenants = true)],
  ['auth', (r) => (r.signIn.anonymous.enabled = false)],
  ['inboundSamlConfigs', (r) => r.inboundSamlConfigs.push({})],
  ['defaultSupportedIdpConfigs', (r) => r.defaultSupportedIdpConfigs.push({})],
  ['databases', (r) => r.databases.push(r.databases[0])],
  ['databases', (r) => (r.databases[0].type = 'DATASTORE_MODE')],
  ['databases', (r) => (r.databases[0].deleteTime = 'deleted')],
  ['releases', (r) => (r.releases = [])],
  ['releases', (r) => (r.releases[0].rulesetName = 'projects/other/rulesets/version')],
  ['ruleset', (r) => r.source.files.push({})],
  ['fields', (r) => r.fields.push({})],
  ['ttl', (r) => r.fields.push({})],
  ['collectionIds', (r) => (r.collectionIds = ['devices'])],
  ['config', (r) => delete r.fields.minProtocol],
  ['config', (r) => (r.fields.epoch.integerValue = '2')],
  ['config', (r) => (r.fields.templateVersion.integerValue = '3')],
])('blocks inconsistent %s metadata (%#)', async (operation, modify) => {
  expect((await inspectChange(operation, modify)).status).toBe('blocked');
});
it('accepts CRLF rules and an empty database without reading household data', async () => {
  expect(
    (await inspectChange('ruleset', (r) => (r.source.files[0].content = r.source.files[0].content.replaceAll('\n', '\r\n')))).status,
  ).toBe('match');
  const report = await inspectChange('collectionIds', (r) => (r.collectionIds = []));
  expect(report.checked).not.toContain('version');
  expect(report.status).toBe('partial');
});
it('blocks missing projections, looping pagination and repeated empty pages', async () => {
  for (const page of [
    {},
    { apps: null },
    { apps: [], unexpected: [] },
    { apps: [], nextPageToken: 42 },
    { apps: [], nextPageToken: 'loop' },
  ]) {
    expect(
      (
        await inspectChange('apps', (r) => {
          delete r.apps;
          Object.assign(r, page);
        })
      ).reason,
    ).toBe('incomplete');
  }
  const read = await simulatedReader('match');
  let pages = 0;
  const result = await inspectCloud(example, (r) =>
    r.operation === 'indexes' ? { status: 200, body: { indexes: [], nextPageToken: String(++pages) } } : read(r),
  );
  expect(result.reason).toBe('incomplete');
  expect(pages).toBe(50);
});
it.each([
  [401, 'login'],
  [403, 'permissions'],
  [404, 'unavailable'],
  [429, 'quota'],
  [500, 'unavailable'],
])('fails closed on HTTP %i', async (status, reason) => {
  const read = vi.fn(() => ({ status, body: { error: 'SECRET' } }));
  const report = await inspectCloud(example, read);
  expect(report).toEqual({ status: 'blocked', reason, section: 'project', checked: [] });
  expect(read).toHaveBeenCalledTimes(1);
});
it('cancels stalled reads and does not print transport exceptions', async () => {
  const read = vi.fn(() => new Promise(() => {}));
  expect((await inspectCloud(example, read, { timeout: 100 })).reason).toBe('timeout');
  expect(read.mock.calls[0][1].aborted).toBe(true);
  const report = await inspectCloud(example, () => {
    throw Error('SECRET');
  });
  expect(report.reason).toBe('unavailable');
  expect(JSON.stringify(report)).not.toContain('SECRET');
});
it('separates local simulation, file preparation and CLI errors in German and English', () => {
  const run = (...args) =>
    spawnSync(
      process.execPath,
      ['backends/firebase/setup.mjs', '--project', example.project, '--region', example.region, '--cloud-sim', ...args],
      { encoding: 'utf8', timeout: 5000 },
    );
  const ok = run('match');
  expect(ok.status).toBe(0);
  expect(ok.stdout).toContain('Vorhandene Metadaten');
  const fail = run('foreign', '--lang', 'en');
  expect(fail.status).toBe(2);
  expect(fail.stderr).toContain('Check stopped · Apps');
  expect(fail.stderr).not.toContain('another-app');
  expect(run('match', '--local', 'prepare').status).toBe(1);
  expect(run('match', '--scenario', 'empty').status).toBe(1);
  expect(run('constructor').status).toBe(1);
  expect(run('empty', '--apply').status).toBe(1);
});
