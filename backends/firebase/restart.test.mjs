import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
import { connectDevice, makeAction, verifyEmulators } from './pilot.mjs';
import { provision } from './owner.mjs';
import { renderCode, invite, inspect, approve, revoke, setRole, listDevices } from './pairing.mjs';

// Real loopback origin so the browser uses its normal local network policy.
async function serve(t) {
  const scripts = new Map();
  const imports = {};
  for (const name of ['app', 'auth', 'firestore']) {
    const file = 'firebase-' + name + '.js';
    const source = await readFile(new URL('./node_modules/firebase/' + file, import.meta.url), 'utf8');
    scripts.set('/' + file, source.replaceAll('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js', './firebase-app.js'));
    imports['firebase/' + name] = '/' + file;
  }
  for (const name of [
    'pilot',
    'device-binding',
    'domain-sync',
    'domain-live',
    'domain-codec',
    'epoch-carry',
    'shopping',
    'restart',
    'journal',
    'first-sync',
    'backup',
  ]) {
    scripts.set('/' + name + '.mjs', await readFile(new URL('./' + name + '.mjs', import.meta.url), 'utf8'));
  }
  const catalog = '/src/lib/familyCatalog.json';
  scripts.set(catalog, await readFile(new URL('../..' + catalog, import.meta.url), 'utf8'));
  const server = createServer((req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self' http://127.0.0.1:19099 http://127.0.0.1:18080",
    );
    if (req.url === '/')
      return res
        .writeHead(200, { 'Content-Type': 'text/html' })
        .end('<!doctype html><script type="importmap">' + JSON.stringify({ imports }) + '</script>');
    if (!scripts.has(req.url)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': req.url === catalog ? 'application/json' : 'text/javascript' }).end(scripts.get(req.url));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}
async function launch(profile, origin) {
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: process.env.PILOT_BROWSER ?? 'msedge',
    headless: true,
    chromiumSandbox: true,
  });
  try {
    const page = ctx.pages()[0];
    await page.goto(origin);
    page.setDefaultTimeout(55000);
    page.on('console', (message) => {
      if (message.text().startsWith('Pilot status ')) console.log(message.text());
    });
    return { ctx, page };
  } catch (error) {
    await ctx.close();
    throw error;
  }
}

async function boot(page, enroll = false) {
  return page.evaluate(async (first) => {
    const { connectBrowserDevice } = await import('/pilot.mjs');
    const { startSync } = await import('/restart.mjs');
    globalThis.device = await connectBrowserDevice({ enroll: first });
    globalThis.start = async () => {
      globalThis.session = await startSync(globalThis.device, { report: (value) => console.log('Pilot status ' + value) });
    };
    if (!first) await globalThis.start();
    return globalThis.device.uid;
  }, enroll);
}

test('restart Edge with persisted emulator auth, offline work and remote changes', { timeout: 300000 }, async (t) => {
  verifyEmulators(process.env);
  const origin = await serve(t);
  const profile = await mkdtemp(join(tmpdir(), 'homewally-restart-'));
  let browser;
  t.after(async () => {
    await browser?.ctx.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 4 });
  });
  const owner = await connectDevice('restart-owner');
  t.after(owner.disconnect);
  await provision(renderCode('owner', owner.uid));
  const { id } = await invite(owner);
  browser = await launch(profile, origin);
  await assert.rejects(boot(browser.page), /Invalid binding/);
  const uid = await boot(browser.page, true);
  await browser.page.evaluate(async (id) => {
    const { updateDoc, doc } = await import('firebase/firestore');
    await updateDoc(doc(globalThis.device.db, 'invites', id), { state: 'pending', candidate: globalThis.device.uid });
  }, id);
  const candidate = await inspect(owner, id);
  assert.equal(candidate.uid, uid);
  await approve(owner, id, candidate.code, 'editor');
  await browser.page.evaluate(() => globalThis.start());
  async function waitView(predicate) {
    const until = Date.now() + 55000;
    while (Date.now() < until) {
      if (await browser.page.evaluate(predicate)) return;
      await delay(100);
    }
    assert.fail('Expected journal change did not arrive');
  }
  const wait = async (status) => browser.page.waitForFunction((value) => globalThis.session.status === value, status);
  await wait('synced');
  const preview = await browser.page.evaluate(async () => {
    const source = {
      custom: [],
      list: [
        { itemId: 'apples', qty: 2 },
        { itemId: 'milk', qty: 4 },
        { itemId: 'bread', qty: 2, demo: true },
      ],
    };
    globalThis.preview = await globalThis.session.previewFirst(() => source);
    return globalThis.preview.lines.map((line) => line.itemId);
  });
  assert.deepEqual(preview, ['milk', 'apples']);
  assert.equal((await owner.shoppingSnapshot()).rows.apples, undefined);
  await browser.page.evaluate(() => globalThis.preview.confirm([{ itemId: 'apples', mode: 'personal' }]));
  await waitView(async () => (await globalThis.session.view()).confirmedRows.apples?.qty === 2);
  assert.equal((await owner.shoppingSnapshot()).rows.milk, undefined);
  assert.equal((await owner.shoppingSnapshot()).rows.bread, undefined);
  await browser.ctx.setOffline(true);
  await wait('offline');
  await browser.page.evaluate(() => globalThis.session.enqueue('add', 'apples'));
  assert.equal((await owner.shoppingSnapshot()).rows.apples.qty, 2);
  await browser.ctx.close();
  browser = await launch(profile, origin);
  assert.equal(await boot(browser.page), uid);
  await wait('synced');
  assert.equal((await owner.shoppingSnapshot()).rows.apples.qty, 3);
  assert.equal(await browser.page.evaluate(async () => (await globalThis.session.view()).joined), true);
  await assert.rejects(
    browser.page.evaluate(() => globalThis.session.previewFirst(() => ({ list: [], custom: [] }))),
    /Already joined/,
  );
  assert.equal(await browser.page.evaluate(async () => (await globalThis.session.view()).pending), 0);
  await owner.applyShopping(makeAction(owner, 'add', 1, undefined, 'bread'));
  await waitView(async () => (await globalThis.session.view()).confirmedRows.bread?.qty === 1);
  await setRole(owner, uid, 'reader');
  await wait('reader');
  await setRole(owner, uid, 'editor');
  await wait('synced');
  await browser.ctx.setOffline(true);
  await wait('offline');
  await browser.page.evaluate(() => globalThis.session.enqueue('add', 'milk'));
  await browser.ctx.setOffline(false);
  await wait('synced');
  assert.equal(await browser.page.evaluate(async () => (await globalThis.session.view()).seq), 3);
  assert.equal((await owner.shoppingSnapshot()).rows.milk.qty, 1);
  await browser.ctx.setOffline(true);
  await wait('offline');
  await browser.page.evaluate(() => globalThis.session.enqueue('add', 'milk'));
  await revoke(owner, uid);
  await browser.ctx.close();
  browser = await launch(profile, origin);
  assert.equal(await boot(browser.page), uid);
  await wait('revoked');
  assert.equal(await browser.page.evaluate(async () => (await globalThis.session.view()).pending), 0);
  assert.equal((await owner.shoppingSnapshot()).rows.milk.qty, 1);
  await browser.page.evaluate(async () => {
    await globalThis.session.close();
    const key = 'fc.family.pilot.binding';
    const binding = JSON.parse(globalThis.localStorage.getItem(key));
    globalThis.localStorage.setItem(key, JSON.stringify({ ...binding, uid: 'unexpected' }));
  });
  await assert.rejects(boot(browser.page), /Session missing or changed/);
  const page = browser.page;
  await page.evaluate(() => globalThis.localStorage.removeItem('fc.family.pilot.binding'));
  const pair = async () => {
    const fresh = await boot(page, true);
    const invitation = await invite(owner);
    await page.evaluate(async (id) => {
      const { updateDoc, doc } = await import('firebase/firestore');
      await updateDoc(doc(globalThis.device.db, 'invites', id), { state: 'pending', candidate: globalThis.device.uid });
    }, invitation.id);
    const request = await inspect(owner, invitation.id);
    assert.equal(request.uid, fresh);
    await approve(owner, invitation.id, request.code, 'editor');
    await page.evaluate(() => globalThis.start());
    await wait('synced');
    return fresh;
  };
  const editor = await pair();
  assert.notEqual(editor, uid);
  const before = await owner.shoppingSnapshot();
  const exported = await page.evaluate(async () => {
    globalThis.localStorage.setItem('fc.shopping', 'private-example');
    const text = await globalThis.session.exportFamily();
    const { previewRestore } = await import('/backup.mjs');
    previewRestore(text).confirm();
    return JSON.parse(text);
  });
  assert.deepEqual(exported.list, [
    { itemId: 'milk', qty: 1 },
    { itemId: 'apples', qty: 3 },
    { itemId: 'bread', qty: 1 },
  ]);
  const exit = await page.evaluate(async () => {
    const plan = await globalThis.session.prepareExit('disconnect');
    return plan.confirm();
  });
  assert.equal(exit.membership, 'inactive');
  assert.equal((await listDevices(owner)).find((d) => d.uid === editor).active, false);
  await assert.rejects(boot(page), /Invalid binding/);
  assert.equal(await page.evaluate(() => globalThis.localStorage.getItem('fc.shopping')), 'private-example');
  assert.deepEqual(await page.evaluate(async () => (await import('/backup.mjs')).restoredList().list), exported.list);
  assert.deepEqual(await owner.shoppingSnapshot(), before);
  const resetUid = await pair();
  assert.notEqual(resetUid, editor);
  await browser.ctx.setOffline(true);
  await wait('offline');
  await page.evaluate(async () => {
    await globalThis.session.enqueue('add', 'milk');
    globalThis.resetPlan = await globalThis.session.prepareExit('reset');
  });
  await assert.rejects(
    page.evaluate(() => globalThis.resetPlan.confirm()),
    /Pending changes/,
  );
  const reset = await page.evaluate(() => globalThis.resetPlan.confirm({ discardPending: true, acceptRemote: true }));
  assert.equal(reset.discarded, 1);
  assert.equal(reset.membership, 'admin-required');
  await browser.ctx.setOffline(false);
  assert.equal((await listDevices(owner)).find((d) => d.uid === resetUid).active, true);
  assert.deepEqual(await owner.shoppingSnapshot(), before);
  assert.deepEqual(
    await page.evaluate(() =>
      ['fc.shopping', 'fc.family.pilot.restored', 'fc.family.pilot.binding'].map((k) => globalThis.localStorage.getItem(k)),
    ),
    [null, null, null],
  );
  await assert.rejects(boot(page), /Invalid binding/);
  await revoke(owner, resetUid);
  t.diagnostic('Family backup, isolated restore, self-revocation and offline reset preserved all remote rows');
});
