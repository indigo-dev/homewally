import { spawnSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import {
  applyCloud,
  compactEpoch,
  inspectRecoveryAdmin,
  planCloud,
  REQUIRED_APIS,
  teardownCloud,
  upgradeCloud,
  verifyCloudAccess,
} from '../backends/firebase/cloud-ops.mjs';
import { readPermissions } from '../backends/firebase/cloud-inventory.mjs';
import { formatSetupCommand } from '../backends/firebase/cloud-report.mjs';
import { classifyRules, currentRulesVersion, denyAllRules, template } from '../backends/firebase/template.mjs';

const TARGET = Object.freeze({
  project: 'family-sync-box',
  number: '987654321012',
  region: 'europe-west3',
  appId: '1:987654321012:web:abcdef1234567890',
});
const API_KEY = 'AIzaSy' + 'A'.repeat(33);
const LEGACY_M1_RULES =
  "rules_version = '2';\n" +
  '// One household, protocol 1, catalog and explicitly shared named items.\n' +
  'service cloud.firestore {\n' +
  '  match /databases/{database}/documents {\n' +
  '    function device() {\n' +
  '      return get(/databases/$(database)/documents/devices/$(request.auth.uid)).data;\n' +
  '    }\n' +
  '    function active() {\n' +
  '      return request.auth != null && exists(/databases/$(database)/documents/devices/$(request.auth.uid))\n' +
  '        && device().active == true\n' +
  "        && device().role in ['reader', 'editor', 'admin']\n" +
  '        && get(/databases/$(database)/documents/config/family).data.epoch == 1;\n' +
  '    }\n' +
  '    function editor() {\n' +
  "      return active() && device().role in ['editor', 'admin'];\n" +
  '    }\n' +
  '    function own(uid) {\n' +
  '      return request.auth != null && uid == request.auth.uid;\n' +
  '    }\n' +
  '    function nextSeq(uid, seq) {\n' +
  '      let path = /databases/$(database)/documents/epochs/1/cursors/$(uid);\n' +
  '      return seq is int && (exists(path) ? seq == get(path).data.seq + 1 : seq == 1);\n' +
  '    }\n' +
  '    function catalog(id) {\n' +
  "      return id in ['milk','apples','bread','bananas','pears','grapes','strawberries','blueberries','oranges','mandarins','lemons','kiwis','melon','pineapple','avocado','tomatoes','cucumber','peppers','lettuce','potatoes','sweetpotatoes','onions','garlic','carrots','kohlrabi','cauliflower','broccoli','zucchini','mushrooms','corn','herbs','toast','rolls','chocrolls','croissants','pretzels','crispbread','wraps','lfmilk','yogurt','quark','butter','saltbutter','cheeseslices','gouda','creamcheese','mozzarella','parmesan','cream','eggs','pudding','salami','mortadella','liverwurst','teewurst','ham','mince','chicken','schnitzel','sausages','salmon','pasta','rice','flour','sugar','salt','pepper','oil','vinegar','bakingpowder','tomatosauce','broth','ketchup','mustard','oats','lentils','muesli','cornflakes','honey','jam','nutella','cocoa','corny','chocolate','cookies','gummies','chips','popcorn','espresso','coffee','tea','water','smallwater','applespritzer','applejuice','orangejuice','cola','sprite','fanta','sodastream','beer','wine','pizza','fries','fishsticks','frozenveg','icecream','toothpaste','kidstoothpaste','toothbrushes','shampoo','showergel','conditioner','soap','deo','cottonbuds','cottonpads','sunscreen','plasters','razor','toiletpaper','tissues','kitchenroll','dishsoap','dishtabs','detergent','softener','bins','foil','bakingpaper','sponges','cleaner','batteries'] || id.matches('f-[a-f0-9]{32}');\n" +
  '    }\n' +
  '    function validRow(row,id) {\n' +
  '      let uid = request.auth.uid;\n' +
  '      let cursor = getAfter(/databases/$(database)/documents/epochs/1/cursors/$(uid));\n' +
  "      return row.keys().hasOnly(['kind','generation','revision','createdRevision','state','qty','addedAt','updatedAt','writer','seq','label'])\n" +
  "        && (id.matches('f-[a-f0-9]{32}')\n" +
  "          ? (row.kind == 'named' && (row.state == 'removed' ? !('label' in row) : (row.label is string && row.label.size() >= 1 && row.label.size() <= 80)))\n" +
  "          : (row.kind == 'catalog' && !('label' in row)))\n" +
  '        && row.generation is string && row.generation.size() == 36\n' +
  '        && row.writer == uid && row.updatedAt == request.time && row.qty is int\n' +
  '        && row.revision is int && row.createdRevision is int\n' +
  '        && nextSeq(uid, row.seq) && cursor != null\n' +
  '        && cursor.data.itemId == id && cursor.data.seq == row.seq && cursor.data.revision == row.revision;\n' +
  '    }\n' +
  '    function fresh(row, rev) {\n' +
  "      return row.state == 'active' && row.qty >= 1 && row.qty <= 99 && row.addedAt == request.time\n" +
  '        && row.revision == rev && row.createdRevision == rev;\n' +
  '    }\n' +
  '    function change(old, row) {\n' +
  "      return old.state == 'active' && row.revision == old.revision + 1\n" +
  "        && (row.kind != 'named' || row.state == 'removed' || row.label == old.label)\n" +
  '        && row.generation == old.generation && row.addedAt == old.addedAt\n' +
  '        && row.createdRevision == old.createdRevision\n' +
  "        && ((row.state == 'removed' && row.qty == 0)\n" +
  "          || (row.state == 'active' && row.qty != old.qty && row.qty >= 1 && row.qty <= 99));\n" +
  '    }\n' +
  '    function validCursor(uid, c) {\n' +
  '      let row = getAfter(/databases/$(database)/documents/epochs/1/shopping/$(c.itemId)).data;\n' +
  "      return c.keys().hasOnly(['seq','actionId','itemId','revision'])\n" +
  '        && catalog(c.itemId) && c.actionId is string && c.actionId.size() == 36\n' +
  '        && c.revision is int && nextSeq(uid,c.seq)\n' +
  '        && row.writer == uid && row.seq == c.seq && row.revision == c.revision;\n' +
  '    }\n' +
  '    function family() {\n' +
  '      return get(/databases/$(database)/documents/config/family).data;\n' +
  '    }\n' +
  '    function admin() {\n' +
  "      return active() && device().role == 'admin' && family().adminUid == request.auth.uid;\n" +
  '    }\n' +
  '    function validInvite(i) {\n' +
  "      return i.issuer == family().adminUid && request.time < i.createdAt + duration.value(i.ttl, 's');\n" +
  '    }\n' +
  '    function candidateRequest() {\n' +
  "      return request.auth != null && resource.data.state == 'open'\n" +
  '        && !exists(/databases/$(database)/documents/devices/$(request.auth.uid))\n' +
  "        && request.resource.data.state == 'pending'\n" +
  '        && request.resource.data.candidate == request.auth.uid\n' +
  "        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['candidate','state']);\n" +
  '    }\n' +
  '    function consume(uid,id) {\n' +
  '      let path = /databases/$(database)/documents/devices/$(uid);\n' +
  '      let member = getAfter(path);\n' +
  '      return !exists(path) && member != null && member.data.inviteId == id;\n' +
  '    }\n' +
  '    function issueMembership(uid,id) {\n' +
  '      let path = /databases/$(database)/documents/invites/$(id);\n' +
  '      let invitation = get(path).data;\n' +
  "      return invitation.state == 'pending' && invitation.candidate == uid\n" +
  "        && validInvite(invitation) && getAfter(path).data.state == 'used';\n" +
  '    }\n' +
  '    match /invites/{id} {\n' +
  '      allow get, list: if admin();\n' +
  "      allow create: if admin() && id.matches('^[0-9a-f]{48}$')\n" +
  "        && request.resource.data.keys().hasOnly(['issuer','state','createdAt','ttl'])\n" +
  "        && request.resource.data.issuer == request.auth.uid && request.resource.data.state == 'open'\n" +
  '        && request.resource.data.ttl is int && request.resource.data.ttl > 0 && request.resource.data.ttl <= 600\n' +
  '        && request.resource.data.createdAt == request.time;\n' +
  '      allow update: if request.auth != null && validInvite(resource.data)\n' +
  "        && (candidateRequest() || (admin() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['state'])\n" +
  "          && ((resource.data.state in ['open','pending'] && request.resource.data.state == 'cancelled')\n" +
  "            || (resource.data.state == 'pending' && request.resource.data.state == 'used'\n" +
  '              && consume(resource.data.candidate,id)))));\n' +
  '    }\n' +
  '    match /devices/{uid} {\n' +
  '      allow get: if own(uid) || admin();\n' +
  '      allow list: if admin();\n' +
  "      allow create: if admin() && request.resource.data.keys().hasOnly(['active','role','inviteId'])\n" +
  "        && request.resource.data.active == true && request.resource.data.role in ['reader','editor']\n" +
  "        && request.resource.data.inviteId.matches('^[0-9a-f]{48}$')\n" +
  '        && issueMembership(uid,request.resource.data.inviteId);\n' +
  "      allow update: if resource.data.active == true && resource.data.role in ['reader','editor']\n" +
  "        && ((admin() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['role'])\n" +
  "            && request.resource.data.role in ['reader','editor'])\n" +
  "          || ((admin() || own(uid)) && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['active'])\n" +
  '            && request.resource.data.active == false));\n' +
  '    }\n' +
  '    match /config/family {\n' +
  '      allow get: if active();\n' +
  '    }\n' +
  '    match /epochs/1/shopping/{id} {\n' +
  '      allow list: if active();\n' +
  '      allow get: if catalog(id) && active();\n' +
  '      allow create: if catalog(id) && editor() && validRow(request.resource.data,id) && fresh(request.resource.data, 1);\n' +
  '      allow update: if catalog(id) && editor() && validRow(request.resource.data,id)\n' +
  '        && (change(resource.data, request.resource.data)\n' +
  "          || (resource.data.state == 'removed' && request.resource.data.generation != resource.data.generation\n" +
  '            && fresh(request.resource.data,resource.data.revision + 1)));\n' +
  '    }\n' +
  '    match /epochs/1/cursors/{uid} {\n' +
  '      allow get: if own(uid) && active();\n' +
  '      allow create, update: if own(uid) && editor() && validCursor(uid,request.resource.data);\n' +
  '    }\n' +
  '  }\n' +
  '}\n';

const jsonRes = (body, status = 200) => ({ status, json: async () => body });

async function makeMockCloud(initial = {}) {
  const { contents } = await template();
  const root = 'projects/' + TARGET.project;
  const docRoot = root + '/databases/(default)/documents';
  const state = {
    billingEnabled: false,
    disabledApis: new Set(),
    hasApp: true,
    authConfigured: true,
    anonymousEnabled: true,
    authInitError: null,
    hasDatabase: true,
    rulesContent: contents[1],
    releaseName: root + '/releases/cloud.firestore',
    rulesetName: root + '/rulesets/rs-1',
    collections: ['config', 'devices', 'epochs'],
    epoch: 1,
    adminUid: 'admin-uid-1',
    adminActive: true,
    shoppingDocs: {},
    cursorDocs: {},
    domainDocs: {},
    domainCursorDocs: {},
    enabledDomains: ['shopping'],
    invites: [],
    devices: [{ uid: 'admin-uid-1', role: 'admin', active: true }],
    authUsers: [{ localId: 'admin-uid-1' }],
    ...initial,
  };
  const log = [];

  // Epoch documents really change, so a test sees what a device would find afterwards.
  let version = 0;
  function applyDocWrite({ update, delete: removed }) {
    const [, epoch, rest] = (update?.name ?? removed).match(/\/epochs\/(\d+)\/(.+)$/) ?? [];
    if (!epoch) return;
    const [collection, second] = rest.split('/');
    const [map, key] = {
      shopping: [state.shoppingDocs, epoch],
      cursors: [state.cursorDocs, epoch],
      domainCursors: [state.domainCursorDocs, epoch],
      domains: [state.domainDocs, epoch + ':' + second],
    }[collection];
    map[key] = (map[key] ?? []).filter((d) => d.name !== (update?.name ?? removed));
    if (update) map[key].push({ ...update, updateTime: 'v' + ++version });
  }

  const transport = vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET';
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    log.push({ method, url, body });

    // Service Usage
    if (url.includes('serviceusage.googleapis.com/v1/projects/' + TARGET.number + '/services/')) {
      const api = url.split('/services/')[1];
      return jsonRes({ state: state.disabledApis.has(api) ? 'DISABLED' : 'ENABLED' });
    }
    if (url.endsWith('/services:batchEnable')) {
      for (const api of body.serviceIds) state.disabledApis.delete(api);
      return jsonRes({ name: 'operations/batch-enable', done: true });
    }

    // Project & Billing & IAM
    if (url.startsWith('https://firebase.googleapis.com/v1beta1/' + root + '?')) {
      return jsonRes({ name: 'projects/' + TARGET.number, projectId: TARGET.project, projectNumber: TARGET.number, state: 'ACTIVE' });
    }
    if (url.includes('cloudbilling.googleapis.com')) {
      return jsonRes({
        name: root + '/billingInfo',
        projectId: TARGET.project,
        billingEnabled: state.billingEnabled,
        billingAccountName: state.billingEnabled ? 'billingAccounts/123' : '',
      });
    }
    if (url.includes(':testIamPermissions')) {
      return jsonRes({ permissions: readPermissions });
    }

    // Web Apps
    if (url.includes(':searchApps')) {
      return jsonRes({
        apps: state.hasApp ? [{ name: root + '/webApps/' + TARGET.appId, appId: TARGET.appId, platform: 'WEB', state: 'ACTIVE' }] : [],
      });
    }
    if (url.endsWith('/webApps') && method === 'POST') {
      state.hasApp = true;
      return jsonRes({ name: 'operations/create-app', done: false });
    }
    if (url.endsWith('/operations/create-app')) {
      return jsonRes({ done: true, response: { appId: TARGET.appId, name: root + '/webApps/' + TARGET.appId } });
    }
    if (url.includes('/webApps/' + TARGET.appId + '/config')) {
      return jsonRes({ projectId: TARGET.project, appId: TARGET.appId, apiKey: API_KEY });
    }

    // Identity Toolkit / Auth
    if (url.includes('identitytoolkit.googleapis.com/admin/v2/' + root + '/config') && method === 'GET') {
      if (!state.authConfigured) {
        return jsonRes({ error: { status: 'NOT_FOUND', message: 'CONFIGURATION_NOT_FOUND' } }, 404);
      }
      return jsonRes({
        name: 'projects/' + TARGET.number + '/config',
        signIn: { anonymous: { enabled: state.anonymousEnabled } },
      });
    }
    if (url.includes('identityPlatform:initializeAuth')) {
      if (state.authInitError) return jsonRes({ error: { status: 'PERMISSION_DENIED' } }, state.authInitError);
      state.authConfigured = true;
      return jsonRes({});
    }
    if (url.includes('identitytoolkit.googleapis.com/admin/v2/' + root + '/config') && method === 'PATCH') {
      state.anonymousEnabled = Boolean(body?.signIn?.anonymous?.enabled);
      return jsonRes({ name: root + '/config', signIn: { anonymous: { enabled: state.anonymousEnabled } } });
    }
    if (url.includes('defaultSupportedIdpConfigs') || url.includes('oauthIdpConfigs') || url.includes('inboundSamlConfigs')) {
      return jsonRes({});
    }
    if (url.includes('/accounts:batchGet')) {
      return jsonRes({ users: state.authUsers });
    }
    if (url.includes('/accounts:batchDelete')) {
      const del = new Set(body.localIds);
      state.authUsers = state.authUsers.filter((u) => !del.has(u.localId));
      return jsonRes({});
    }

    // Firestore API disabled check
    if (url.includes('firestore.googleapis.com') && state.disabledApis.has('firestore.googleapis.com')) {
      return jsonRes(
        {
          error: {
            details: [
              { reason: 'SERVICE_DISABLED', metadata: { service: 'firestore.googleapis.com', consumer: 'projects/' + TARGET.number } },
            ],
          },
        },
        403,
      );
    }

    // Databases
    if (url.includes('/databases?showDeleted') && method === 'GET') {
      return jsonRes({
        databases: state.hasDatabase ? [{ name: root + '/databases/(default)', type: 'FIRESTORE_NATIVE', locationId: TARGET.region }] : [],
      });
    }
    if (url.includes('/databases?databaseId=(default)') && method === 'POST') {
      state.hasDatabase = true;
      return jsonRes({ name: 'operations/create-db', done: false });
    }
    if (url.endsWith('/operations/create-db')) {
      return jsonRes({ done: true, response: { name: root + '/databases/(default)' } });
    }

    // Rules
    if (url.includes('firebaserules.googleapis.com/v1/' + root + '/releases') && method === 'GET') {
      return jsonRes({
        releases: state.releaseName ? [{ name: state.releaseName, rulesetName: state.rulesetName }] : [],
      });
    }
    if (url.includes('firebaserules.googleapis.com/v1/' + root + '/rulesets') && method === 'GET') {
      return jsonRes({
        name: state.rulesetName,
        source: { files: [{ name: 'firestore.rules', content: state.rulesContent }] },
      });
    }
    if (url.endsWith('/rulesets') && method === 'POST') {
      state.rulesContent = body.source.files[0].content;
      state.rulesetName = root + '/rulesets/rs-' + log.length;
      return jsonRes({ name: state.rulesetName });
    }
    if (url.includes('/releases') && (method === 'POST' || method === 'PATCH')) {
      state.releaseName = root + '/releases/cloud.firestore';
      state.rulesetName = body.release?.rulesetName ?? body.rulesetName;
      return jsonRes({ name: state.releaseName, rulesetName: state.rulesetName });
    }

    // Indexes / Fields / TTL
    if (url.includes('/collectionGroups/-/indexes') || url.includes('/collectionGroups/-/fields')) {
      return jsonRes({});
    }

    // Collections & Docs
    if (url.includes(':listCollectionIds')) {
      return jsonRes({ collectionIds: state.collections });
    }
    if (url.includes('/documents/config/family')) {
      return jsonRes({
        name: docRoot + '/config/family',
        updateTime: '2026-12-18T10:00:00Z',
        fields: url.includes('mask.fieldPaths')
          ? {
              schema: { integerValue: '1' },
              minProtocol: { integerValue: '1' },
              epoch: { integerValue: String(state.epoch) },
              templateVersion: { integerValue: '1' },
            }
          : {
              adminUid: { stringValue: state.adminUid },
              schema: { integerValue: '1' },
              minProtocol: { integerValue: '1' },
              epoch: { integerValue: String(state.epoch) },
              templateVersion: { integerValue: '1' },
              ...(state.enabledDomains?.length > 1
                ? { enabledDomains: { arrayValue: { values: state.enabledDomains.map((d) => ({ stringValue: d })) } } }
                : {}),
            },
      });
    }
    if (url.includes('/documents/devices/' + state.adminUid)) {
      return jsonRes({
        name: docRoot + '/devices/' + state.adminUid,
        updateTime: '2026-12-18T10:00:00Z',
        fields: { role: { stringValue: 'admin' }, active: { booleanValue: state.adminActive } },
      });
    }
    const shopMatch = url.match(/\/documents\/epochs\/(\d+)\/shopping\?/);
    if (shopMatch) {
      const ep = Number(shopMatch[1]);
      return jsonRes({ documents: state.shoppingDocs[ep] ?? [] });
    }
    const cursorMatch = url.match(/\/documents\/epochs\/(\d+)\/cursors\?/);
    if (cursorMatch) {
      const ep = Number(cursorMatch[1]);
      return jsonRes({ documents: state.cursorDocs[ep] ?? [] });
    }
    const domRecMatch = url.match(/\/documents\/epochs\/(\d+)\/domains\/([a-zA-Z]+)\/records\?/);
    if (domRecMatch) {
      const ep = Number(domRecMatch[1]);
      const dom = domRecMatch[2];
      return jsonRes({ documents: state.domainDocs[`${ep}:${dom}`] ?? [] });
    }
    const domCurMatch = url.match(/\/documents\/epochs\/(\d+)\/domainCursors\?/);
    if (domCurMatch) {
      const ep = Number(domCurMatch[1]);
      return jsonRes({ documents: state.domainCursorDocs[ep] ?? [] });
    }
    if (url.includes('/documents/epochs?')) return jsonRes({ documents: [] });
    if (url.includes('/documents/invites?')) return jsonRes({ documents: state.invites });
    if (url.includes('/documents/devices?')) {
      return jsonRes({
        documents: state.devices.map((d) => ({
          name: docRoot + '/devices/' + d.uid,
          fields: { role: { stringValue: d.role }, active: { booleanValue: d.active } },
        })),
      });
    }
    if (url.includes('/documents/config?')) {
      return jsonRes({ documents: [{ name: docRoot + '/config/family', fields: {} }] });
    }
    if (url.endsWith(':commit') && method === 'POST') {
      for (const w of body.writes) {
        applyDocWrite(w);
        if (w.update?.name === docRoot + '/config/family' && w.update.fields?.epoch?.integerValue) {
          state.epoch = Number(w.update.fields.epoch.integerValue);
        }
      }
      return jsonRes({ writeResults: body.writes.map(() => ({})) });
    }
    throw Error('Unhandled mock URL: ' + method + ' ' + url);
  });

  return { state, log, transport, token: async () => 'cli-bearer', docRoot };
}

it('classifies current, legacy v1.0 upgradeable, locked and unknown rules accurately', async () => {
  const { contents } = await template();
  expect(classifyRules(contents[1], contents[1])).toMatchObject({ state: 'current', version: currentRulesVersion });
  expect(classifyRules(LEGACY_M1_RULES, contents[1])).toMatchObject({ state: 'upgradeable', version: 'v1.0' });
  expect(classifyRules(denyAllRules, contents[1])).toMatchObject({ state: 'locked', version: 'locked' });
  expect(classifyRules("rules_version = '2'; service cloud.firestore { allow read: if true; }", contents[1]).state).toBe('unknown');
});

it('plans full setup for an empty Spark project with disabled APIs and blocks billing/unknown rules', async () => {
  const emptyMock = await makeMockCloud({
    disabledApis: new Set(REQUIRED_APIS),
    hasApp: false,
    authConfigured: false,
    anonymousEnabled: false,
    hasDatabase: false,
    releaseName: null,
    collections: [],
  });
  const plan = await planCloud({ ...TARGET, appId: undefined }, emptyMock);
  expect(plan.status).toBe('needs-setup');
  expect(plan.disabledApis).toEqual([...REQUIRED_APIS]);
  expect(plan.steps).toEqual([
    'enableApis',
    'createWebApp',
    'enableAnonymousAuth',
    'createDatabase',
    'deployRules',
    'verifyAccess',
    'exportWebConfig',
    'approveFirstAdmin',
  ]);

  const billed = await makeMockCloud({ billingEnabled: true });
  expect((await planCloud(TARGET, billed)).status).toBe('blocked');
  expect((await planCloud(TARGET, billed)).reason).toBe('billing');

  const customRules = await makeMockCloud({ rulesContent: 'rules_version = "2"; // custom' });
  const blockedRules = await planCloud(TARGET, customRules);
  expect(blockedRules.status).toBe('blocked');
  expect(blockedRules.reason).toBe('rules');
});

it('executes full setup from empty project, verifies access denial, exports 3-field JSON and resumes cleanly', async () => {
  const mock = await makeMockCloud({
    disabledApis: new Set(REQUIRED_APIS),
    hasApp: false,
    authConfigured: false,
    anonymousEnabled: false,
    hasDatabase: false,
    releaseName: null,
    collections: [],
  });
  const written = new Map();
  const verifyAccessFn = vi.fn(async () => ({ ok: true, readDenied: true, selfApproveDenied: true, cleanedUp: true }));
  const result = await applyCloud(
    { ...TARGET, appId: undefined },
    {
      ...mock,
      configOut: 'homewally-web-config.json',
      writeFileFn: async (p, c) => written.set(p, c),
      verifyAccessFn,
      delayFn: async () => {},
    },
  );
  expect(result.status).toBe('needs-admin');
  expect(result.accessVerified).toBe(true);
  expect(result.completedSteps).toEqual([
    'enableApis',
    'createWebApp',
    'enableAnonymousAuth',
    'createDatabase',
    'deployRules',
    'verifyAccess',
    'exportWebConfig',
  ]);
  expect(JSON.parse(written.get('homewally-web-config.json'))).toEqual({
    projectId: TARGET.project,
    appId: TARGET.appId,
    apiKey: API_KEY,
  });

  // Resuming when only admin approval is missing runs no infrastructure mutations.
  const resumed = await applyCloud(TARGET, { ...mock, verifyAccessFn, delayFn: async () => {} });
  expect(resumed.status).toBe('needs-admin');
  expect(resumed.completedSteps).toEqual(['verifyAccess']);
});

it('stops cleanly with manual-step-required if Spark Auth initialization needs the Firebase Console', async () => {
  const mock = await makeMockCloud({
    hasApp: false,
    authConfigured: false,
    anonymousEnabled: false,
    authInitError: 403,
    hasDatabase: false,
    releaseName: null,
    collections: [],
  });
  const result = await applyCloud({ ...TARGET, appId: undefined }, { ...mock, delayFn: async () => {} });
  expect(result.status).toBe('manual-step-required');
  expect(result.step).toBe('enableAnonymousAuth');
  expect(result.appId).toBe(TARGET.appId);
  expect(result.completedSteps).toEqual(['createWebApp']);
});

it('verifies unpaired anonymous read and self-approval denial and always cleans up the temp account', async () => {
  const makeAccessTransport = (readStatus, writeStatus) =>
    vi.fn(async (url) => {
      if (url.includes('accounts:signUp')) return jsonRes({ idToken: 'tmp-tok', localId: 'tmp-uid' });
      if (url.includes('/shopping/milk')) return jsonRes({}, readStatus);
      if (url.includes(':commit')) return jsonRes({}, writeStatus);
      if (url.includes('accounts:delete')) return jsonRes({});
      throw Error('unexpected ' + url);
    });

  const okTransport = makeAccessTransport(403, 403);
  const res = await verifyCloudAccess({ projectId: TARGET.project, appId: TARGET.appId, apiKey: API_KEY }, { transport: okTransport });
  expect(res).toEqual({ ok: true, readDenied: true, selfApproveDenied: true, cleanedUp: true });
  expect(okTransport.mock.calls.some(([u]) => u.includes('accounts:delete'))).toBe(true);

  const leakTransport = makeAccessTransport(200, 403);
  await expect(
    verifyCloudAccess({ projectId: TARGET.project, appId: TARGET.appId, apiKey: API_KEY }, { transport: leakTransport }),
  ).rejects.toThrow('access');
  expect(leakTransport.mock.calls.some(([u]) => u.includes('accounts:delete'))).toBe(true);
});

it('upgrades reviewed v1.0 rules to v1.1 and refuses unknown custom rules', async () => {
  const legacy = await makeMockCloud({ rulesContent: LEGACY_M1_RULES });
  const verifyAccessFn = vi.fn(async () => ({ ok: true }));

  const preview = await upgradeCloud(TARGET, { ...legacy, dryRun: true, verifyAccessFn });
  expect(preview).toMatchObject({ status: 'upgrade-available', fromVersion: 'v1.0', toVersion: currentRulesVersion });

  const done = await upgradeCloud(TARGET, { ...legacy, dryRun: false, verifyAccessFn });
  expect(done).toMatchObject({
    status: 'upgraded',
    changed: true,
    fromVersion: 'v1.0',
    toVersion: currentRulesVersion,
    accessVerified: true,
  });
  expect(verifyAccessFn).toHaveBeenCalledTimes(1);

  const already = await upgradeCloud(TARGET, { ...legacy, dryRun: false, verifyAccessFn });
  expect(already).toMatchObject({ status: 'up-to-date', changed: false });

  const unknown = await makeMockCloud({ rulesContent: 'rules_version = "2"; // unknown' });
  expect((await upgradeCloud(TARGET, { ...unknown, dryRun: false, verifyAccessFn })).status).toBe('blocked');
});

it('compacts old tombstones into epoch+1 atomically and requires upgraded rules first', async () => {
  const oldRules = await makeMockCloud({ rulesContent: LEGACY_M1_RULES });
  expect(await compactEpoch(TARGET, { ...oldRules, dryRun: true })).toMatchObject({ status: 'blocked', reason: 'upgrade-required' });

  const mock = await makeMockCloud();
  mock.state.shoppingDocs[1] = [
    {
      name: mock.docRoot + '/epochs/1/shopping/milk',
      fields: {
        kind: { stringValue: 'catalog' },
        generation: { stringValue: 'g'.repeat(36) },
        revision: { integerValue: '5' },
        createdRevision: { integerValue: '3' },
        state: { stringValue: 'active' },
        qty: { integerValue: '2' },
        addedAt: { timestampValue: '2026-12-18T08:00:00Z' },
        updatedAt: { timestampValue: '2026-12-18T09:00:00Z' },
        writer: { stringValue: 'admin-uid-1' },
        seq: { integerValue: '5' },
      },
    },
    {
      name: mock.docRoot + '/epochs/1/shopping/f-' + 'a'.repeat(32),
      fields: {
        kind: { stringValue: 'named' },
        label: { stringValue: 'Hafermilch' },
        generation: { stringValue: 'h'.repeat(36) },
        revision: { integerValue: '1' },
        createdRevision: { integerValue: '1' },
        state: { stringValue: 'active' },
        qty: { integerValue: '1' },
        addedAt: { timestampValue: '2026-12-18T08:00:00Z' },
        updatedAt: { timestampValue: '2026-12-18T08:00:00Z' },
        writer: { stringValue: 'admin-uid-1' },
        seq: { integerValue: '6' },
      },
    },
    {
      name: mock.docRoot + '/epochs/1/shopping/bread',
      fields: {
        kind: { stringValue: 'catalog' },
        generation: { stringValue: 'b'.repeat(36) },
        revision: { integerValue: '2' },
        createdRevision: { integerValue: '1' },
        state: { stringValue: 'removed' },
        qty: { integerValue: '0' },
        addedAt: { timestampValue: '2026-12-18T07:00:00Z' },
        updatedAt: { timestampValue: '2026-12-18T07:30:00Z' },
        writer: { stringValue: 'admin-uid-1' },
        seq: { integerValue: '2' },
      },
    },
  ];
  mock.state.cursorDocs[1] = [{ name: mock.docRoot + '/epochs/1/cursors/admin-uid-1', fields: {} }];

  const preview = await compactEpoch(TARGET, { ...mock, dryRun: true });
  expect(preview).toEqual({
    status: 'preview',
    currentEpoch: 1,
    nextEpoch: 2,
    activeCount: 2,
    tombstoneCount: 1,
    pruneOldEpoch: true,
  });

  const compacted = await compactEpoch(TARGET, { ...mock, dryRun: false });
  expect(compacted).toEqual({
    status: 'compacted',
    previousEpoch: 1,
    epoch: 2,
    migratedActive: 2,
    removedTombstones: 1,
    lateChanges: 0,
    prunedOldDocs: 4,
  });
  expect(mock.state.epoch).toBe(2);

  // Verify the commit sequence: copy active rows with exists:false -> update config/family.epoch with updateTime -> delete old docs
  const commits = mock.log.filter((e) => e.url.endsWith(':commit'));
  expect(commits).toHaveLength(3);
  expect(commits[0].body.writes.map((w) => w.update.name)).toEqual([
    mock.docRoot + '/epochs/2/shopping/milk',
    mock.docRoot + '/epochs/2/shopping/f-' + 'a'.repeat(32),
  ]);
  expect(commits[0].body.writes[1].update.fields.label.stringValue).toBe('Hafermilch');
  expect(commits[1].body.writes[0].currentDocument).toEqual({ updateTime: '2026-12-18T10:00:00Z' });
  expect(commits[1].body.writes[0].update.fields.epoch.integerValue).toBe('2');
  expect(commits[2].body.writes.every((w) => typeof w.delete === 'string')).toBe(true);

  // Plan on compacted epoch 2 succeeds as ready
  expect((await planCloud(TARGET, mock)).status).toBe('ready');
  expect(await inspectRecoveryAdmin(TARGET, mock)).toEqual({ currentAdminUid: 'admin-uid-1', epoch: 2 });
});

const domainDoc = (docRoot, epoch, id, text, { state = 'active', at = '2026-12-18T09:00:00Z', seq = 2 } = {}) => ({
  name: docRoot + '/epochs/' + epoch + '/domains/pinboard/records/' + id,
  updateTime: at,
  fields: {
    generation: { stringValue: 'g'.repeat(36) },
    revision: { integerValue: '2' },
    state: { stringValue: state },
    ...(state === 'active' ? { payload: { mapValue: { fields: { text: { stringValue: text } } } } } : {}),
    updatedAt: { timestampValue: at },
    writer: { stringValue: 'admin-uid-1' },
    seq: { integerValue: String(seq) },
  },
});
const pinboardOf = (mock, epoch) =>
  Object.fromEntries(
    (mock.state.domainDocs[epoch + ':pinboard'] ?? []).map((d) => [
      d.name.split('/').at(-1),
      d.fields.payload?.mapValue.fields.text.stringValue ?? 'removed',
    ]),
  );

it('carries over what devices write while the compaction is running', async () => {
  const mock = await makeMockCloud();
  const doc = (...args) => domainDoc(mock.docRoot, 1, ...args);
  mock.state.domainDocs['1:pinboard'] = [doc('a', 'alt'), doc('b', 'bleibt'), doc('c', 'weg'), doc('t', '', { state: 'removed' })];
  const late = { at: '2026-12-18T09:59:00Z' };
  const transport = async (url, opts) => {
    // The last moment in which the old epoch still accepts writes: directly before the switch.
    if (opts?.body?.includes('/config/family"'))
      mock.state.domainDocs['1:pinboard'] = [
        doc('a', 'neu', late),
        doc('b', 'bleibt'),
        doc('c', '', { ...late, state: 'removed' }),
        doc('d', 'spaet angelegt', late),
        doc('t', '', { state: 'removed' }),
      ];
    return mock.transport(url, opts);
  };
  const done = await compactEpoch(TARGET, { ...mock, transport });
  expect(done).toMatchObject({ status: 'compacted', epoch: 2, lateChanges: 3 });
  expect(pinboardOf(mock, 2)).toEqual({ a: 'neu', b: 'bleibt', c: 'removed', d: 'spaet angelegt' });
  expect(pinboardOf(mock, 1)).toEqual({});
});

it('recovers from an interruption at any point without losing or reviving records', async () => {
  for (const failAt of [1, 2, 3]) {
    const mock = await makeMockCloud();
    mock.state.domainDocs['1:pinboard'] = [
      domainDoc(mock.docRoot, 1, 'a', 'eins'),
      domainDoc(mock.docRoot, 1, 't', '', { state: 'removed' }),
    ];
    let commits = 0;
    const transport = async (url, opts) => {
      if (url.endsWith(':commit') && ++commits === failAt) throw Error('network');
      return mock.transport(url, opts);
    };
    await expect(compactEpoch(TARGET, { ...mock, transport }), 'commit ' + failAt).rejects.toThrow();
    // Before the switch, families keep working in the old epoch.
    if (failAt < 3)
      mock.state.domainDocs['1:pinboard'] = [
        domainDoc(mock.docRoot, 1, 'b', 'zwei'),
        domainDoc(mock.docRoot, 1, 'a', '', { state: 'removed' }),
      ];
    else expect(await compactEpoch(TARGET, { ...mock, dryRun: true })).toMatchObject({ status: 'preview', unfinished: true });
    const done = await compactEpoch(TARGET, mock);
    expect(done).toMatchObject({ status: failAt < 3 ? 'compacted' : 'resumed', epoch: 2 });
    expect(pinboardOf(mock, 2)).toEqual(failAt < 3 ? { b: 'zwei' } : { a: 'eins' });
    expect(pinboardOf(mock, 1)).toEqual({});
    expect(await compactEpoch(TARGET, mock)).toMatchObject({ status: 'no-tombstones', currentEpoch: 2 });
  }
});

it('never overwrites a record a device already changed in the new epoch', async () => {
  const mock = await makeMockCloud({ epoch: 2 });
  mock.state.domainDocs['1:pinboard'] = [domainDoc(mock.docRoot, 1, 'a', 'alt', { at: '2026-12-18T09:59:00Z' })];
  mock.state.domainDocs['2:pinboard'] = [domainDoc(mock.docRoot, 2, 'a', 'neuer', { seq: 1 })];
  expect(await compactEpoch(TARGET, mock)).toMatchObject({ status: 'resumed', lateChanges: 0 });
  expect(pinboardOf(mock, 2)).toEqual({ a: 'neuer' });
});

it('performs controlled teardown: locks rules first, deletes known subcollections & anonymous users, never deletes project', async () => {
  const mock = await makeMockCloud({
    collections: ['config', 'devices', 'epochs', 'invites'],
    invites: [{ name: 'projects/' + TARGET.project + '/databases/(default)/documents/invites/inv1', fields: {} }],
  });
  mock.state.shoppingDocs[1] = [{ name: mock.docRoot + '/epochs/1/shopping/milk', fields: { state: { stringValue: 'active' } } }];
  mock.state.cursorDocs[1] = [{ name: mock.docRoot + '/epochs/1/cursors/admin-uid-1', fields: {} }];

  const preview = await teardownCloud(TARGET, { ...mock, dryRun: true });
  expect(preview).toEqual({
    status: 'preview',
    willLockRules: true,
    documentCount: 5,
    subcollections: ['epochs/1/shopping', 'epochs/1/cursors'],
    anonymousAccountCount: 1,
    projectPreserved: true,
  });

  mock.log.length = 0;
  const done = await teardownCloud(TARGET, { ...mock, dryRun: false });
  expect(done).toEqual({
    status: 'torn-down',
    rulesLocked: true,
    deletedDocs: 5,
    deletedAccounts: 1,
    projectPreserved: true,
  });
  expect(mock.state.rulesContent).toBe(denyAllRules);
  expect(mock.state.authUsers).toEqual([]);

  // Check strict ordering: ruleset + release patch happen BEFORE :commit delete, which happens BEFORE accounts:batchDelete
  const rulesPatchIdx = mock.log.findIndex((e) => e.method === 'PATCH' && e.url.includes('/releases/cloud.firestore'));
  const docDeleteIdx = mock.log.findIndex((e) => e.url.endsWith(':commit'));
  const authDeleteIdx = mock.log.findIndex((e) => e.url.includes('/accounts:batchDelete'));
  expect(rulesPatchIdx).toBeGreaterThan(-1);
  expect(docDeleteIdx).toBeGreaterThan(rulesPatchIdx);
  expect(authDeleteIdx).toBeGreaterThan(docDeleteIdx);
  expect(mock.log.some((e) => e.method === 'DELETE')).toBe(false);

  // Refuses teardown if non-anonymous user exists
  const nonAnon = await makeMockCloud({ authUsers: [{ localId: 'u1', email: 'real@example.org' }] });
  expect(await teardownCloud(TARGET, { ...nonAnon, dryRun: true })).toMatchObject({ status: 'blocked', reason: 'non-anonymous-auth' });

  // Refuses teardown if foreign collection exists
  const foreign = await makeMockCloud({ collections: ['config', 'devices', 'billing_logs'] });
  expect(await teardownCloud(TARGET, { ...foreign, dryRun: true })).toMatchObject({ status: 'blocked', reason: 'foreign' });
});

it('rejects invalid cloud CLI flag combinations before contacting Google', () => {
  for (const args of [
    ['--cloud-plan', '--cloud-apply', '--project', TARGET.project, '--number', TARGET.number, '--region', TARGET.region],
    ['--cloud-plan', '--config-out', 'out.json', '--project', TARGET.project, '--number', TARGET.number, '--region', TARGET.region],
    ['--cloud-read', '--dry-run', '--project', TARGET.project, '--number', TARGET.number, '--region', TARGET.region],
    ['--cloud-admin', '--project', TARGET.project, '--number', TARGET.number, '--region', TARGET.region],
    ['--cloud-recover', '--project', 'demo-invalid', '--number', TARGET.number, '--app-id', TARGET.appId, '--region', TARGET.region],
    ['--cloud-teardown', '--project', TARGET.project, '--number', TARGET.number, '--region', 'us-central1'],
  ]) {
    const r = spawnSync(process.execPath, ['backends/firebase/setup.mjs', ...args], { encoding: 'utf8', timeout: 5000 });
    expect(r.status, args.join(' ')).toBe(1);
  }
});

it('compacts and tears down Milestone 3 domain subcollections cleanly alongside shopping', async () => {
  const mock = await makeMockCloud({
    enabledDomains: ['shopping', 'members', 'pinboard'],
  });
  mock.state.domainDocs['1:pinboard'] = [
    {
      name: mock.docRoot + '/epochs/1/domains/pinboard/records/t-active',
      fields: {
        generation: { stringValue: 'g'.repeat(36) },
        revision: { integerValue: '2' },
        state: { stringValue: 'active' },
        payload: { mapValue: { fields: { text: { stringValue: 'Müll raus' }, done: { booleanValue: false } } } },
        updatedAt: { timestampValue: '2026-12-18T09:00:00Z' },
        writer: { stringValue: 'admin-uid-1' },
        seq: { integerValue: '2' },
      },
    },
    {
      name: mock.docRoot + '/epochs/1/domains/pinboard/records/t-gone',
      fields: {
        generation: { stringValue: 'h'.repeat(36) },
        revision: { integerValue: '3' },
        state: { stringValue: 'removed' },
        updatedAt: { timestampValue: '2026-12-18T09:10:00Z' },
        writer: { stringValue: 'admin-uid-1' },
        seq: { integerValue: '3' },
      },
    },
  ];
  mock.state.domainCursorDocs[1] = [{ name: mock.docRoot + '/epochs/1/domainCursors/admin-uid-1', fields: {} }];

  const compacted = await compactEpoch(TARGET, { ...mock, dryRun: false });
  expect(compacted).toEqual({
    status: 'compacted',
    previousEpoch: 1,
    epoch: 2,
    migratedActive: 1,
    removedTombstones: 1,
    lateChanges: 0,
    prunedOldDocs: 3,
  });

  // Teardown also discovers and deletes domain subcollections + domainCursors
  mock.state.domainDocs['2:pinboard'] = [
    { name: mock.docRoot + '/epochs/2/domains/pinboard/records/t-active', fields: { state: { stringValue: 'active' } } },
  ];
  mock.state.domainCursorDocs[2] = [{ name: mock.docRoot + '/epochs/2/domainCursors/admin-uid-1', fields: {} }];
  const preview = await teardownCloud(TARGET, { ...mock, dryRun: true });
  expect(preview.subcollections).toContain('epochs/2/domains/pinboard/records');
  expect(preview.subcollections).toContain('epochs/2/domainCursors');
});

it('formats copy-pasteable resume and admin setup commands with project, app-id, region, and config-out', () => {
  const resume = formatSetupCommand(
    '--cloud-apply',
    { project: 'demo-proj', number: '123456', region: 'europe-west3' },
    { appId: '1:123456:web:abc', configOut: 'homewally-web-config.json' },
  );
  expect(resume).toBe(
    'npm run backend:setup -- --cloud-apply --project demo-proj --number 123456 --app-id 1:123456:web:abc --region europe-west3 --config-out homewally-web-config.json',
  );

  const quoted = formatSetupCommand(
    '--cloud-apply',
    { project: 'demo-proj', number: '123456', region: 'europe-west3' },
    { appId: '1:123456:web:abc', configOut: 'my folder/web config.json' },
  );
  expect(quoted).toContain('--config-out "my folder/web config.json"');

  const admin = formatSetupCommand('--cloud-admin', TARGET, { appId: TARGET.appId });
  expect(admin).toBe(
    `npm run backend:setup -- --cloud-admin --project ${TARGET.project} --number ${TARGET.number} --app-id ${TARGET.appId} --region ${TARGET.region}`,
  );
});
