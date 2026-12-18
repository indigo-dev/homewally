import { randomUUID } from 'node:crypto';
import { open, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { EXTENDED_DOMAINS } from './domain-sync.mjs';
import { inspectCloud } from './cloud-inventory.mjs';
import { cliToken, restReader, validCloudTarget } from './cloud-rest.mjs';
import { webConfig } from './invitation.mjs';
import { currentRulesVersion, denyAllRules, template } from './template.mjs';

export const REQUIRED_APIS = Object.freeze(['firestore.googleapis.com', 'firebaserules.googleapis.com', 'identitytoolkit.googleapis.com']);

export const SPARK_QUOTAS = Object.freeze({
  readsPerDay: 50000,
  writesPerDay: 20000,
  deletesPerDay: 20000,
  storageGiB: 1,
  egressGiBPerMonth: 10,
});

const ALLOWED_HOSTS = new Set([
  'firebase.googleapis.com',
  'cloudbilling.googleapis.com',
  'cloudresourcemanager.googleapis.com',
  'serviceusage.googleapis.com',
  'identitytoolkit.googleapis.com',
  'firestore.googleapis.com',
  'firebaserules.googleapis.com',
]);

const KNOWN_COLLECTIONS = new Set(['config', 'devices', 'epochs', 'invites']);

function assertSafeUrl(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) throw Error('Blocked origin');
  return parsed;
}

function defaultDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createCloudClient(target, { token, transport = fetch, timeout = 30000, delayFn = defaultDelay } = {}) {
  if (!validCloudTarget(target) || target.region !== 'europe-west3') throw Error('target');
  let cachedToken;
  async function bearer() {
    if (cachedToken) return cachedToken;
    const resolved = typeof token === 'function' ? await token() : token;
    if (!resolved) throw Error('login');
    cachedToken = resolved;
    return resolved;
  }
  async function request(url, { method = 'GET', body, acceptStatus = [200], quotaProject = false } = {}) {
    const parsed = assertSafeUrl(url);
    const access = await bearer();
    const useQuota = quotaProject || parsed.hostname === 'firestore.googleapis.com';
    const res = await transport(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: {
        authorization: 'Bearer ' + access,
        accept: 'application/json',
        ...(useQuota ? { 'x-goog-user-project': target.project } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!acceptStatus.includes(res.status)) {
      const err = Error('api');
      err.status = res.status;
      err.apiCode = json?.error?.status;
      err.apiMessage = json?.error?.message;
      throw err;
    }
    return { status: res.status, body: json };
  }
  async function pollOperation(url, { intervalMs = 1500, maxAttempts = 40 } = {}) {
    assertSafeUrl(url);
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { body } = await request(url);
      if (body?.done) {
        if (body.error) {
          const err = Error('operation');
          err.apiCode = body.error.code;
          throw err;
        }
        return body.response ?? body;
      }
      await delayFn(intervalMs);
    }
    throw Error('timeout');
  }
  return { request, pollOperation, bearer };
}

export async function verifyCloudAccess(config, { transport = fetch, epoch = 1, timeout = 20000 } = {}) {
  const safe = webConfig(config);
  if (!Number.isSafeInteger(epoch) || epoch < 1) throw Error('epoch');
  const signUp = await transport('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + encodeURIComponent(safe.apiKey), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (signUp.status !== 200) throw Error('access');
  const authData = await signUp.json().catch(() => null);
  const idToken = authData?.idToken;
  const localId = authData?.localId;
  if (typeof idToken !== 'string' || !idToken || typeof localId !== 'string' || !localId) throw Error('access');
  const docRoot = 'projects/' + safe.projectId + '/databases/(default)/documents';
  const firestoreBase = 'https://firestore.googleapis.com/v1/' + docRoot;
  let readDenied;
  let selfApproveDenied;
  let cleanedUp;
  try {
    const readRes = await transport(firestoreBase + '/epochs/' + epoch + '/shopping/milk', {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: { authorization: 'Bearer ' + idToken, accept: 'application/json' },
    });
    readDenied = readRes.status === 403;
    const writeRes = await transport(firestoreBase + ':commit', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: { authorization: 'Bearer ' + idToken, 'content-type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docRoot + '/devices/' + localId,
              fields: { active: { booleanValue: true }, role: { stringValue: 'admin' } },
            },
            currentDocument: { exists: false },
          },
        ],
      }),
    });
    selfApproveDenied = writeRes.status === 403;
    if (!readDenied || !selfApproveDenied) throw Error('access');
  } finally {
    const delRes = await transport('https://identitytoolkit.googleapis.com/v1/accounts:delete?key=' + encodeURIComponent(safe.apiKey), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }).catch(() => null);
    cleanedUp = delRes?.status === 200;
  }
  return { ok: true, readDenied, selfApproveDenied, cleanedUp };
}

async function checkDisabledApis(client, target) {
  const disabled = [];
  for (const api of REQUIRED_APIS) {
    const { body } = await client.request('https://serviceusage.googleapis.com/v1/projects/' + target.number + '/services/' + api);
    if (body?.state !== 'ENABLED') disabled.push(api);
  }
  return disabled;
}

export async function planCloud(target, { token = cliToken, transport = fetch, timeout = 60000 } = {}) {
  if (!validCloudTarget(target) || target.region !== 'europe-west3') {
    return { status: 'blocked', section: 'project', reason: 'target', checked: [], steps: [] };
  }
  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000) });
  const reader = restReader(target, () => client.bearer(), transport);
  const report = await inspectCloud(target, reader, {
    live: true,
    timeout,
    allowUpgradeableRules: true,
    allowHigherEpoch: true,
    detailed: true,
  });

  if (report.status === 'blocked') {
    if (report.reason === 'disabled' && report.checked.includes('iam')) {
      try {
        const disabledApis = await checkDisabledApis(client, target);
        if (disabledApis.length) {
          const steps = ['enableApis'];
          if (!report.details?.hasApp) steps.push('createWebApp');
          if (!report.details?.anonymousEnabled) steps.push('enableAnonymousAuth');
          steps.push('createDatabase', 'deployRules', 'verifyAccess', 'exportWebConfig', 'approveFirstAdmin');
          return {
            status: 'needs-setup',
            checked: report.checked,
            notes: report.notes ?? [],
            disabledApis,
            details: report.details,
            steps,
          };
        }
      } catch {
        // Fall through to blocked report.
      }
    }
    return {
      status: 'blocked',
      section: report.section,
      reason: report.reason,
      checked: report.checked,
      notes: report.notes ?? [],
      details: report.details,
      steps: [],
    };
  }

  const d = report.details;
  const steps = [];
  if (!d.hasApp) steps.push('createWebApp');
  if (!d.anonymousEnabled) steps.push('enableAnonymousAuth');
  if (!d.hasDatabase) steps.push('createDatabase');
  if (d.rulesState !== 'current') steps.push('deployRules');
  if (!d.config || steps.length > 0) steps.push('verifyAccess');
  if (!d.config) steps.push('exportWebConfig', 'approveFirstAdmin');

  let status = 'ready';
  if (!d.hasApp || !d.anonymousEnabled || !d.hasDatabase || d.rulesState === 'none' || d.rulesState === 'locked') status = 'needs-setup';
  else if (d.rulesState === 'upgradeable') status = 'needs-upgrade';
  else if (!d.config) status = 'needs-admin';

  return {
    status,
    checked: report.checked,
    notes: report.notes ?? [],
    disabledApis: [],
    details: d,
    steps,
  };
}

async function deployVerifiedRules(client, target, releaseExists) {
  const { contents } = await template();
  const root = 'projects/' + target.project;
  const { body: ruleset } = await client.request('https://firebaserules.googleapis.com/v1/' + root + '/rulesets', {
    method: 'POST',
    body: { source: { files: [{ name: 'firestore.rules', content: contents[1] }] } },
  });
  const rulesetName = ruleset?.name;
  if (typeof rulesetName !== 'string' || !rulesetName.startsWith(root + '/rulesets/')) throw Error('rules');
  const releaseName = root + '/releases/cloud.firestore';
  if (releaseExists) {
    await client.request('https://firebaserules.googleapis.com/v1/' + releaseName, {
      method: 'PATCH',
      body: { release: { name: releaseName, rulesetName }, updateMask: 'rulesetName' },
    });
  } else {
    await client.request('https://firebaserules.googleapis.com/v1/' + root + '/releases', {
      method: 'POST',
      body: { name: releaseName, rulesetName },
    });
  }
  return rulesetName;
}

async function writeSafeJsonAtomic(filePath, content) {
  const temp = join(dirname(filePath), '.homewally-cfg-' + randomUUID());
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(content, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, filePath);
  } catch (err) {
    await unlink(temp).catch(() => {});
    throw err;
  }
}

export async function applyCloud(
  target,
  {
    token = cliToken,
    transport = fetch,
    configOut,
    writeFileFn = writeSafeJsonAtomic,
    onStep = () => {},
    verifyAccessFn = verifyCloudAccess,
    delayFn = defaultDelay,
    timeout = 60000,
  } = {},
) {
  const initialPlan = await planCloud(target, { token, transport, timeout });
  if (initialPlan.status === 'blocked') return { ...initialPlan, completedSteps: [] };

  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000), delayFn });
  const root = 'projects/' + target.project;
  const completedSteps = [];
  let appId = target.appId ?? initialPlan.details?.appId ?? null;
  let releaseExists = Boolean(initialPlan.details?.releaseName);
  let authConfigured = Boolean(initialPlan.details?.authConfigured);
  const activeEpoch = initialPlan.details?.config?.epoch ?? 1;

  if (initialPlan.steps.includes('enableApis') && initialPlan.disabledApis.length) {
    const { body: op } = await client.request(
      'https://serviceusage.googleapis.com/v1/projects/' + target.number + '/services:batchEnable',
      { method: 'POST', body: { serviceIds: initialPlan.disabledApis } },
    );
    if (op?.name && !op.done) {
      await client.pollOperation('https://serviceusage.googleapis.com/v1/' + op.name);
    }
    completedSteps.push('enableApis');
    onStep('enableApis');
  }

  if (initialPlan.steps.includes('createWebApp')) {
    const { body: op } = await client.request('https://firebase.googleapis.com/v1beta1/' + root + '/webApps', {
      method: 'POST',
      body: { displayName: 'HomeWally' },
    });
    const app = op?.done ? op.response : await client.pollOperation('https://firebase.googleapis.com/v1beta1/' + op.name);
    if (typeof app?.appId !== 'string' || !app.appId) throw Error('webApp');
    appId = app.appId;
    completedSteps.push('createWebApp');
    onStep('createWebApp', { appId });
  }

  if (initialPlan.steps.includes('enableAnonymousAuth')) {
    if (!authConfigured) {
      try {
        await client.request('https://identitytoolkit.googleapis.com/v2/' + root + '/identityPlatform:initializeAuth', {
          method: 'POST',
          body: {},
          quotaProject: true,
        });
        authConfigured = true;
      } catch (err) {
        if (err.status === 400 || err.status === 403 || err.status === 404) {
          return {
            status: 'manual-step-required',
            step: 'enableAnonymousAuth',
            completedSteps,
            appId,
            config: null,
            accessVerified: false,
          };
        }
        throw err;
      }
    }
    await client.request(
      'https://identitytoolkit.googleapis.com/admin/v2/' + root + '/config?updateMask=signIn.anonymous.enabled,autodeleteAnonymousUsers',
      {
        method: 'PATCH',
        body: { signIn: { anonymous: { enabled: true } }, autodeleteAnonymousUsers: false },
        quotaProject: true,
      },
    );
    completedSteps.push('enableAnonymousAuth');
    onStep('enableAnonymousAuth');
  }

  if (initialPlan.steps.includes('createDatabase')) {
    const { body: op } = await client.request('https://firestore.googleapis.com/v1/' + root + '/databases?databaseId=(default)', {
      method: 'POST',
      body: { type: 'FIRESTORE_NATIVE', locationId: target.region },
    });
    if (op?.name && !op.done) {
      await client.pollOperation('https://firestore.googleapis.com/v1/' + op.name);
    }
    completedSteps.push('createDatabase');
    onStep('createDatabase');
  }

  if (initialPlan.steps.includes('deployRules')) {
    await deployVerifiedRules(client, target, releaseExists);
    completedSteps.push('deployRules');
    onStep('deployRules');
  }

  if (!appId) throw Error('webApp');
  const { body: rawCfg } = await client.request('https://firebase.googleapis.com/v1beta1/' + root + '/webApps/' + appId + '/config');
  const config = webConfig({ projectId: rawCfg?.projectId, appId: rawCfg?.appId, apiKey: rawCfg?.apiKey });
  if (config.projectId !== target.project || config.appId !== appId) throw Error('config');

  let accessVerified = false;
  if (initialPlan.steps.includes('verifyAccess')) {
    const check = await verifyAccessFn(config, { transport, epoch: activeEpoch, timeout: Math.min(timeout, 20000) });
    if (!check?.ok) throw Error('access');
    accessVerified = true;
    completedSteps.push('verifyAccess');
    onStep('verifyAccess');
  }

  if (configOut) {
    await writeFileFn(configOut, JSON.stringify(config, null, 2) + '\n');
    completedSteps.push('exportWebConfig');
    onStep('exportWebConfig', { configOut });
  }

  return {
    status: initialPlan.details?.config ? 'ready' : 'needs-admin',
    completedSteps,
    appId,
    config,
    configOut: configOut ?? null,
    accessVerified,
    epoch: activeEpoch,
  };
}

export async function upgradeCloud(
  target,
  { token = cliToken, transport = fetch, dryRun = false, verifyAccessFn = verifyCloudAccess, timeout = 60000 } = {},
) {
  const plan = await planCloud(target, { token, transport, timeout });
  if (plan.status === 'blocked') return { ...plan, changed: false };
  const d = plan.details;
  if (!d?.hasDatabase) return { status: 'blocked', section: 'database', reason: 'database', changed: false };
  if (d.rulesState === 'current') {
    return { status: 'up-to-date', changed: false, version: currentRulesVersion, epoch: d.config?.epoch ?? 1 };
  }
  if (d.rulesState !== 'upgradeable') {
    return { status: 'blocked', section: 'rules', reason: 'rules', changed: false };
  }
  if (dryRun) {
    return {
      status: 'upgrade-available',
      changed: false,
      fromVersion: d.rulesVersion,
      toVersion: currentRulesVersion,
      steps: ['deployRules', 'verifyAccess'],
    };
  }
  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000) });
  await deployVerifiedRules(client, target, Boolean(d.releaseName));
  const root = 'projects/' + target.project;
  const appId = target.appId ?? d.appId;
  const { body: rawCfg } = await client.request('https://firebase.googleapis.com/v1beta1/' + root + '/webApps/' + appId + '/config');
  const config = webConfig({ projectId: rawCfg?.projectId, appId: rawCfg?.appId, apiKey: rawCfg?.apiKey });
  const check = await verifyAccessFn(config, { transport, epoch: d.config?.epoch ?? 1, timeout: Math.min(timeout, 20000) });
  if (!check?.ok) throw Error('access');
  return {
    status: 'upgraded',
    changed: true,
    fromVersion: d.rulesVersion,
    toVersion: currentRulesVersion,
    accessVerified: true,
  };
}

async function listFirestoreDocs(client, baseDocUrl, collectionPath) {
  const docs = [];
  let pageToken;
  let pages = 0;
  do {
    const search = new URLSearchParams({ pageSize: '300' });
    if (pageToken) search.set('pageToken', pageToken);
    const { body } = await client.request(baseDocUrl + '/' + collectionPath + '?' + search);
    if (Array.isArray(body?.documents)) docs.push(...body.documents);
    pageToken = body?.nextPageToken;
    if (++pages >= 50 && pageToken) throw Error('incomplete');
  } while (pageToken);
  return docs;
}

async function commitBatches(client, baseDocUrl, writes, batchSize = 200) {
  for (let i = 0; i < writes.length; i += batchSize) {
    const slice = writes.slice(i, i + batchSize);
    const { body } = await client.request(baseDocUrl + ':commit', { method: 'POST', body: { writes: slice } });
    if (body?.writeResults?.length !== slice.length) throw Error('commit');
  }
}

export async function compactEpoch(
  target,
  { token = cliToken, transport = fetch, dryRun = false, pruneOldEpoch = true, timeout = 60000 } = {},
) {
  const plan = await planCloud(target, { token, transport, timeout });
  if (plan.status === 'blocked') return plan;
  if (plan.details?.rulesState === 'upgradeable') {
    return { status: 'blocked', section: 'rules', reason: 'upgrade-required' };
  }
  if (plan.status !== 'ready' || !plan.details?.config) {
    return { status: 'blocked', section: 'version', reason: 'incomplete' };
  }
  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000) });
  const docRoot = 'projects/' + target.project + '/databases/(default)/documents';
  const baseUrl = 'https://firestore.googleapis.com/v1/' + docRoot;
  const { body: configDoc } = await client.request(baseUrl + '/config/family');
  const rawEpoch = configDoc?.fields?.epoch?.integerValue;
  const currentEpoch = typeof rawEpoch === 'string' && /^[1-9][0-9]*$/.test(rawEpoch) ? Number(rawEpoch) : NaN;
  if (!configDoc?.updateTime || !Number.isSafeInteger(currentEpoch) || currentEpoch < 1) {
    return { status: 'blocked', section: 'version', reason: 'version' };
  }
  const nextEpoch = currentEpoch + 1;
  const rows = await listFirestoreDocs(client, baseUrl, 'epochs/' + currentEpoch + '/shopping');
  const activeDocs = [];
  const tombstoneDocs = [];
  for (const d of rows) {
    const state = d.fields?.state?.stringValue;
    if (state === 'active') activeDocs.push(d);
    else if (state === 'removed') tombstoneDocs.push(d);
    else return { status: 'blocked', section: 'collections', reason: 'incomplete' };
  }
  const enabledExtended = (configDoc?.fields?.enabledDomains?.arrayValue?.values ?? [])
    .map((v) => v?.stringValue)
    .filter((d) => EXTENDED_DOMAINS.includes(d));
  const domainActive = [];
  const domainTombstones = [];
  const allDomainOldDocs = [];
  for (const dom of enabledExtended) {
    const domRows = await listFirestoreDocs(client, baseUrl, 'epochs/' + currentEpoch + '/domains/' + dom + '/records');
    for (const d of domRows) {
      allDomainOldDocs.push(d);
      const state = d.fields?.state?.stringValue;
      if (state === 'active') domainActive.push({ domain: dom, doc: d });
      else if (state === 'removed') domainTombstones.push({ domain: dom, doc: d });
    }
  }
  const totalActive = activeDocs.length + domainActive.length;
  const totalTombstones = tombstoneDocs.length + domainTombstones.length;
  if (totalTombstones === 0) {
    return { status: 'no-tombstones', currentEpoch, nextEpoch, activeCount: totalActive, tombstoneCount: 0 };
  }
  if (dryRun) {
    return {
      status: 'preview',
      currentEpoch,
      nextEpoch,
      activeCount: totalActive,
      tombstoneCount: totalTombstones,
      pruneOldEpoch,
    };
  }
  const copyWrites = activeDocs.map((d) => {
    const itemId = d.name.slice(d.name.lastIndexOf('/') + 1);
    const f = d.fields;
    const fields = {
      kind: f.kind,
      generation: f.generation,
      revision: { integerValue: '1' },
      createdRevision: { integerValue: '1' },
      state: { stringValue: 'active' },
      qty: f.qty,
      addedAt: f.addedAt,
      updatedAt: f.updatedAt,
      writer: f.writer,
      seq: { integerValue: '0' },
      ...(f.kind?.stringValue === 'named' && f.label ? { label: f.label } : {}),
    };
    return {
      update: { name: docRoot + '/epochs/' + nextEpoch + '/shopping/' + itemId, fields },
      currentDocument: { exists: false },
    };
  });
  for (const { domain: dom, doc: d } of domainActive) {
    const recordId = d.name.slice(d.name.lastIndexOf('/') + 1);
    const f = d.fields;
    copyWrites.push({
      update: {
        name: docRoot + '/epochs/' + nextEpoch + '/domains/' + dom + '/records/' + recordId,
        fields: {
          generation: f.generation,
          revision: { integerValue: '1' },
          state: { stringValue: 'active' },
          payload: f.payload,
          updatedAt: f.updatedAt,
          writer: f.writer,
          seq: { integerValue: '0' },
        },
      },
      currentDocument: { exists: false },
    });
  }
  await commitBatches(client, baseUrl, copyWrites);
  await commitBatches(client, baseUrl, [
    {
      update: {
        name: docRoot + '/config/family',
        fields: { ...configDoc.fields, epoch: { integerValue: String(nextEpoch) } },
      },
      currentDocument: { updateTime: configDoc.updateTime },
    },
  ]);
  let prunedOldDocs = 0;
  if (pruneOldEpoch) {
    const oldCursors = await listFirestoreDocs(client, baseUrl, 'epochs/' + currentEpoch + '/cursors');
    const oldDomainCursors = enabledExtended.length
      ? await listFirestoreDocs(client, baseUrl, 'epochs/' + currentEpoch + '/domainCursors')
      : [];
    const deletes = [...rows, ...oldCursors, ...allDomainOldDocs, ...oldDomainCursors].map((d) => ({ delete: d.name }));
    await commitBatches(client, baseUrl, deletes);
    prunedOldDocs = deletes.length;
  }
  return {
    status: 'compacted',
    previousEpoch: currentEpoch,
    epoch: nextEpoch,
    migratedActive: totalActive,
    removedTombstones: totalTombstones,
    prunedOldDocs,
  };
}

export async function inspectRecoveryAdmin(target, { token = cliToken, transport = fetch, timeout = 60000 } = {}) {
  const plan = await planCloud(target, { token, transport, timeout });
  if (plan.status === 'blocked') throw Error('inventory');
  if (!plan.details?.config) throw Error('recovery');
  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000) });
  const baseUrl = 'https://firestore.googleapis.com/v1/projects/' + target.project + '/databases/(default)/documents';
  const { body: configDoc } = await client.request(baseUrl + '/config/family');
  const currentAdminUid = configDoc?.fields?.adminUid?.stringValue;
  if (!currentAdminUid) throw Error('recovery');
  const { body: deviceDoc } = await client.request(baseUrl + '/devices/' + currentAdminUid);
  if (deviceDoc?.fields?.role?.stringValue !== 'admin' || deviceDoc?.fields?.active?.booleanValue !== true) throw Error('recovery');
  return { currentAdminUid, epoch: plan.details.config.epoch };
}

async function listAnonymousAccounts(client, target) {
  const uids = [];
  let pageToken;
  let pages = 0;
  do {
    const search = new URLSearchParams({ maxResults: '500' });
    if (pageToken) search.set('nextPageToken', pageToken);
    const { status, body } = await client.request(
      'https://identitytoolkit.googleapis.com/v1/projects/' + target.project + '/accounts:batchGet?' + search,
      { acceptStatus: [200, 404], quotaProject: true },
    );
    if (status === 404) return [];
    for (const user of body?.users ?? []) {
      if (user.email || user.phoneNumber || user.providerUserInfo?.length || user.passwordHash || user.customAttributes) {
        throw Error('non-anonymous-auth');
      }
      if (typeof user.localId === 'string' && user.localId) uids.push(user.localId);
    }
    pageToken = body?.nextPageToken;
    if (++pages >= 50 && pageToken) throw Error('incomplete');
  } while (pageToken);
  return uids;
}

export async function teardownCloud(target, { token = cliToken, transport = fetch, dryRun = false, timeout = 60000 } = {}) {
  if (!validCloudTarget(target) || target.region !== 'europe-west3') {
    return { status: 'blocked', section: 'project', reason: 'target' };
  }
  const client = createCloudClient(target, { token, transport, timeout: Math.min(timeout, 30000) });
  const reader = restReader(target, () => client.bearer(), transport);
  const report = await inspectCloud(target, reader, {
    live: true,
    timeout,
    allowUpgradeableRules: true,
    allowHigherEpoch: true,
    detailed: true,
  });
  if (report.status === 'blocked') {
    return { status: 'blocked', section: report.section, reason: report.reason, checked: report.checked };
  }
  const d = report.details;
  if (d.collections.some((c) => !KNOWN_COLLECTIONS.has(c))) {
    return { status: 'blocked', section: 'collections', reason: 'foreign', checked: report.checked };
  }
  const docRoot = 'projects/' + target.project + '/databases/(default)/documents';
  const baseUrl = 'https://firestore.googleapis.com/v1/' + docRoot;
  const docsToDelete = [];
  const subcollections = [];
  if (d.hasDatabase) {
    const maxEpoch = d.config?.epoch ?? 1;
    const epochIds = new Set();
    for (let e = 1; e <= maxEpoch; e++) epochIds.add(String(e));
    if (d.collections.includes('epochs')) {
      const epochDocs = await listFirestoreDocs(client, baseUrl, 'epochs');
      for (const ed of epochDocs) {
        epochIds.add(ed.name.slice(ed.name.lastIndexOf('/') + 1));
        docsToDelete.push(ed.name);
      }
    }
    let teardownDomains = [];
    if (d.collections.includes('config')) {
      const cfgRes = await client.request(baseUrl + '/config/family', { acceptStatus: [200, 404] });
      if (cfgRes.status === 200) {
        teardownDomains = (cfgRes.body?.fields?.enabledDomains?.arrayValue?.values ?? [])
          .map((v) => v?.stringValue)
          .filter((dom) => EXTENDED_DOMAINS.includes(dom));
      }
    }
    for (const ep of epochIds) {
      const shopDocs = await listFirestoreDocs(client, baseUrl, 'epochs/' + ep + '/shopping');
      const cursorDocs = await listFirestoreDocs(client, baseUrl, 'epochs/' + ep + '/cursors');
      if (shopDocs.length) subcollections.push('epochs/' + ep + '/shopping');
      if (cursorDocs.length) subcollections.push('epochs/' + ep + '/cursors');
      for (const s of shopDocs) docsToDelete.push(s.name);
      for (const c of cursorDocs) docsToDelete.push(c.name);
      if (teardownDomains.length) {
        const dcDocs = await listFirestoreDocs(client, baseUrl, 'epochs/' + ep + '/domainCursors');
        if (dcDocs.length) subcollections.push('epochs/' + ep + '/domainCursors');
        for (const dc of dcDocs) docsToDelete.push(dc.name);
        for (const dom of teardownDomains) {
          const recDocs = await listFirestoreDocs(client, baseUrl, 'epochs/' + ep + '/domains/' + dom + '/records');
          if (recDocs.length) subcollections.push('epochs/' + ep + '/domains/' + dom + '/records');
          for (const rd of recDocs) docsToDelete.push(rd.name);
        }
      }
    }
    for (const col of ['invites', 'devices', 'config']) {
      if (!d.collections.includes(col)) continue;
      const colDocs = await listFirestoreDocs(client, baseUrl, col);
      for (const item of colDocs) docsToDelete.push(item.name);
    }
  }
  let anonymousUids = [];
  if (d.authConfigured) {
    try {
      anonymousUids = await listAnonymousAccounts(client, target);
    } catch (err) {
      if (err.message === 'non-anonymous-auth') {
        return { status: 'blocked', section: 'auth', reason: 'non-anonymous-auth', checked: report.checked };
      }
      throw err;
    }
  }
  const willLockRules = Boolean(d.hasDatabase && d.releaseName && d.rulesState !== 'locked');
  if (dryRun) {
    return {
      status: 'preview',
      willLockRules,
      documentCount: docsToDelete.length,
      subcollections,
      anonymousAccountCount: anonymousUids.length,
      projectPreserved: true,
    };
  }
  // 1. Lock down access first before deleting any data.
  let rulesLocked = false;
  if (willLockRules) {
    const root = 'projects/' + target.project;
    const { body: ruleset } = await client.request('https://firebaserules.googleapis.com/v1/' + root + '/rulesets', {
      method: 'POST',
      body: { source: { files: [{ name: 'firestore.rules', content: denyAllRules }] } },
    });
    const releaseName = root + '/releases/cloud.firestore';
    await client.request('https://firebaserules.googleapis.com/v1/' + releaseName, {
      method: 'PATCH',
      body: { release: { name: releaseName, rulesetName: ruleset.name }, updateMask: 'rulesetName' },
    });
    rulesLocked = true;
  }
  // 2. Delete only known HomeWally documents and subcollections.
  if (docsToDelete.length) {
    await commitBatches(
      client,
      baseUrl,
      docsToDelete.map((name) => ({ delete: name })),
    );
  }
  // 3. Delete only verified anonymous Firebase Auth accounts.
  if (anonymousUids.length) {
    for (let i = 0; i < anonymousUids.length; i += 200) {
      await client.request('https://identitytoolkit.googleapis.com/v1/projects/' + target.project + '/accounts:batchDelete', {
        method: 'POST',
        body: { localIds: anonymousUids.slice(i, i + 200), force: true },
        quotaProject: true,
      });
    }
  }
  // Never delete the Google Cloud / Firebase project automatically.
  return {
    status: 'torn-down',
    rulesLocked,
    deletedDocs: docsToDelete.length,
    deletedAccounts: anonymousUids.length,
    projectPreserved: true,
  };
}
