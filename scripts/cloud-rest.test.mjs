import { it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { inspectCloud, readPermissions } from '../backends/firebase/cloud-inventory.mjs';
import { example, simulatedReader } from '../backends/firebase/cloud-fixtures.mjs';
import { restReader } from '../backends/firebase/cloud-rest.mjs';

const target = { ...example, project: 'isolated-test', appId: undefined };
const root = 'projects/' + target.project;
const project = { name: 'projects/' + target.number, projectId: target.project, projectNumber: target.number, state: 'ACTIVE' };
const response = (body, status = 200) => ({ status, json: async () => body });
const run = (transport, settings = target) =>
  inspectCloud(
    settings,
    restReader(settings, async () => 'short-lived', transport),
    { live: true },
  );
const missing = { error: { status: 'NOT_FOUND', message: 'CONFIGURATION_NOT_FOUND' } };
function empty(auth = response(missing, 404), db = response({})) {
  const replies = [
    response(project),
    response({ name: root + '/billingInfo', projectId: target.project, billingEnabled: false, billingAccountName: '' }),
    response({ permissions: readPermissions }),
    response({}),
    auth,
    db,
    response({}),
  ];
  return vi.fn(() => replies.shift());
}
it('recognizes the exact not-configured response and an empty app list, never a generic 404', async () => {
  const transport = empty();
  expect(await run(transport)).toMatchObject({ status: 'empty', notes: ['noAuth'] });
  expect(transport).toHaveBeenCalledTimes(7);
  for (const body of [{}, { error: { status: 'NOT_FOUND', message: 'other' } }, { error: { message: 'CONFIGURATION_NOT_FOUND' } }]) {
    const fail = empty(response(body, 404));
    expect(await run(fail)).toMatchObject({ status: 'blocked', section: 'auth', reason: 'unavailable' });
    expect(fail).toHaveBeenCalledTimes(5);
  }
});
it('does not infer an empty database from disabled APIs or blame the wrong consumer', async () => {
  for (const [consumer, reason] of [
    ['projects/' + target.number, 'disabled'],
    [root, 'disabled'],
    ['projects/other', 'consumer'],
  ]) {
    const error = { details: [{ reason: 'SERVICE_DISABLED', metadata: { service: 'firestore.googleapis.com', consumer } }] };
    const transport = empty(undefined, response({ error }, 403));
    expect(await run(transport)).toMatchObject({ status: 'blocked', section: 'database', reason });
    expect(transport).toHaveBeenCalledTimes(6);
    expect(transport.mock.calls.at(-1)[1].headers['x-goog-user-project']).toBe(target.project);
    expect(transport.mock.calls[1][1].headers).not.toHaveProperty('x-goog-user-project');
  }
});
it('restricts requests to named metadata operations, field masks and two read-only POSTs', async () => {
  const source = await simulatedReader('match');
  const ops = [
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
  ];
  const transport = vi.fn(async () => {
    const op = ops.shift();
    const { body } = await source({ operation: op, project: example.project });
    if (op === 'auth') return response({ name: root + '/config', signIn: { anonymous: { enabled: true } } });
    return response(JSON.parse(JSON.stringify(body).replaceAll(example.project, target.project)));
  });
  expect(await run(transport, { ...target, appId: example.appId })).toMatchObject({ status: 'match' });
  expect(ops).toEqual([]);
  const posts = [];
  for (const [url, options] of transport.mock.calls) {
    const u = new URL(url);
    expect(u.protocol).toBe('https:');
    expect(u.hostname).toMatch(/^(firebase|cloudresourcemanager|cloudbilling|firestore|firebaserules|identitytoolkit)\.googleapis\.com$/);
    expect(options.redirect).toBe('error');
    expect(url).not.toContain('short-lived');
    if (options.method === 'POST') posts.push([u.pathname, JSON.parse(options.body)]);
    else {
      expect(options.method).toBe('GET');
      expect(options.body).toBeUndefined();
    }
  }
  expect(posts).toEqual([
    ['/v3/projects/' + target.number + ':testIamPermissions', { permissions: readPermissions }],
    ['/v1/' + root + '/databases/(default)/documents:listCollectionIds', { pageSize: 100 }],
  ]);
  const config = new URL(transport.mock.calls.at(-1)[0]);
  expect(config.searchParams.getAll('mask.fieldPaths')).toEqual(['schema', 'epoch', 'minProtocol', 'templateVersion']);
  expect(transport.mock.calls[4][0]).not.toMatch(/secret|hashConfig/i);
});
it('checks identity before any other request and refuses malformed targets', async () => {
  for (const project of ['demo-example', '../path', 'bad/target', 'invalid?query', '']) {
    expect(() => restReader({ ...target, project }, vi.fn())).toThrow();
  }
  const transport = vi.fn(() => response({ ...project, projectNumber: '123' }));
  expect(await run(transport)).toMatchObject({ status: 'blocked', reason: 'target' });
  expect(transport).toHaveBeenCalledTimes(1);
  const token = vi.fn(() => 'secret');
  const reader = restReader(target, token, empty());
  const request = (operation) => ({ project: target.project, operation });
  await expect(reader(request('billing'))).rejects.toThrow();
  expect(token).not.toHaveBeenCalled();
  await reader(request('project'));
  for (const invalid of [
    request('enable'),
    request('delete'),
    { ...request('ruleset'), name: root + '/rulesets/../other' },
    { ...request('ruleset'), name: 'projects/other/rulesets/test' },
    { ...request('apps'), project: 'other' },
  ]) {
    await expect(reader(invalid)).rejects.toThrow();
  }
  expect(token).toHaveBeenCalledTimes(1);
});
it('blocks before login for missing CLI identity, conflicting modes or invalid region', () => {
  for (const args of [
    [],
    ['--cloud-sim', 'match'],
    ['--local', 'prepare'],
    ['--project', 'demo-homewally-pilot', '--number', '123'],
    ['--project', target.project, '--number', '123', '--region', 'other'],
  ]) {
    const r = spawnSync(process.execPath, ['backends/firebase/setup.mjs', '--cloud-read', ...args], { encoding: 'utf8', timeout: 5000 });
    expect(r.status).toBe(1);
  }
});
it('keeps bearer credentials and arbitrary server responses out of reports', async () => {
  const result = await run(() => response({ error: { message: 'SECRET' } }, 403));
  expect(result).toEqual({ status: 'blocked', section: 'project', reason: 'permissions', checked: [] });
  const transport = vi.fn();
  const read = restReader(target, () => undefined, transport);
  expect(await inspectCloud(target, read, { live: true })).toMatchObject({ reason: 'login' });
  expect(transport).not.toHaveBeenCalled();
});
it('transmits page tokens as opaque data and refuses a foreign app when no app is expected', async () => {
  const transport = empty();
  const reader = restReader(target, () => 'token', transport);
  await reader({ project: target.project, operation: 'project' });
  await reader({ project: target.project, operation: 'apps', pageToken: 'a+b&fields=secret' });
  const url = new URL(transport.mock.calls[1][0]);
  expect(url.searchParams.get('pageToken')).toBe('a+b&fields=secret');
  expect(url.searchParams.getAll('fields')).toEqual(['apps(name,appId,platform,state),nextPageToken']);
  const mock = empty();
  const report = await run((url) =>
    url.includes(':searchApps') ? response({ apps: [{ name: root + '/webApps/undefined', platform: 'WEB', state: 'ACTIVE' }] }) : mock(),
  );
  expect(report).toMatchObject({ status: 'blocked', section: 'apps' });
});

it('does not treat a fabricated success marker, invalid JSON or a timeout as an unconfigured service', async () => {
  for (const bad of [
    response({ name: root + '/config', notConfigured: true }),
    {
      status: 200,
      json: async () => {
        throw Error('invalid');
      },
    },
    response({ error: { message: 'CONFIGURATION_NOT_FOUND' } }, 500),
  ]) {
    expect(await run(empty(bad))).toMatchObject({ status: 'blocked', section: 'auth' });
  }
});
it('does not call Google when the local session cannot be refreshed', async () => {
  const transport = vi.fn();
  const read = restReader(
    target,
    async () => {
      throw Error('SECRET');
    },
    transport,
  );
  expect(await inspectCloud(target, read, { live: true })).toEqual({ status: 'blocked', checked: [], section: 'project', reason: 'login' });
  expect(transport).not.toHaveBeenCalled();
});

it('excludes only the exact Firestore built-in wildcard and preserves overrides and TTL', async () => {
  const indexes = [{ order: 'ASCENDING' }, { order: 'DESCENDING' }, { arrayConfig: 'CONTAINS' }].map((mode) => ({
    queryScope: 'COLLECTION',
    state: 'READY',
    fields: [{ fieldPath: '*', ...mode }],
  }));
  const field = { name: root + '/databases/(default)/collectionGroups/__default__/fields/*', indexConfig: { indexes } };
  let fields = [field];
  const read = restReader(
    target,
    async () => 'short-lived',
    async (url) => response(url.includes('/fields?') ? { fields } : project),
  );
  await read({ operation: 'project', project: target.project });
  const check = async (operation = 'fields') => (await read({ operation, project: target.project })).body.fields;
  expect(await check()).toEqual([]);
  expect(await check('ttl')).toEqual([field]);
  for (const changed of [
    { ...field, name: 'elsewhere' },
    { ...field, ttlConfig: {} },
    { ...field, indexConfig: { indexes: indexes.slice(1) } },
    { ...field, indexConfig: { indexes: [indexes[0], indexes[0], indexes[2]] } },
  ]) {
    fields = [changed];
    expect(await check()).toEqual(fields);
    fields = [field, changed];
    expect(await check()).toEqual(fields);
  }
});
