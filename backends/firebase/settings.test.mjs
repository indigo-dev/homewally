import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { verifyEmulators } from './pilot.mjs';
import { prepare } from './template.mjs';
import { setupEmulator } from './setup-emulator.mjs';
import { fileURLToPath } from 'node:url';

test('settings pair two isolated devices and sync shopping', { timeout: 300000 }, async (t) => {
  verifyEmulators(process.env);
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const server = await createServer({ mode: 'family', server: { host: '127.0.0.1', port: 5197 } });
  await server.listen();
  t.after(() => server.close());
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ channel: process.env.PILOT_BROWSER ?? 'msedge', headless: true, chromiumSandbox: true });
  t.after(() => browser.close());
  const el = (p, id) => p.locator('[data-pilot="' + id + '"]');
  const click = (p, id) => el(p, id).click();
  async function settings(p) {
    await p
      .getByRole('button', { name: /^(Einstellungen|Settings)$/ })
      .first()
      .click();
    await p.locator('.settings-nav [data-tab="sync"]').click();
  }
  const hooks = (p) =>
    p.evaluate(async () => {
      globalThis.list = (await import('/src/lib/shopping.ts')).currentShopping;
      globalThis.pilotState = (await import('/src/lib/familyPilot.ts')).pilotState;
    });
  const settled = (p) =>
    p.waitForFunction(() => {
      const s = globalThis.pilotState();
      return !s.saving && s.pending === 0 && s.status === 'synced';
    });
  /** What family sync keeps on this device: database names and the number of stored area journals. */
  const stored = (p) =>
    p.evaluate(async () => {
      const names = (await globalThis.indexedDB.databases()).map((db) => db.name).filter((name) => name.startsWith('fc.family.'));
      if (!names.includes('fc.family.domains')) return { names: names.sort(), areas: 0 };
      const db = await new Promise(
        (resolve) => (globalThis.indexedDB.open('fc.family.domains').onsuccess = (e) => resolve(e.target.result)),
      );
      const count = db.transaction('journals').objectStore('journals').count();
      const areas = await new Promise((resolve) => (count.onsuccess = () => resolve(count.result)));
      db.close();
      return { names: names.sort(), areas };
    });
  async function device(locale) {
    const ctx = await browser.newContext({ locale, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    await ctx.addInitScript(() => {
      if (localStorage.getItem('fc.onboarding')) return;
      localStorage.setItem('fc.onboarding', JSON.stringify({ done: true }));
      localStorage.setItem(
        'fc.config.v1',
        JSON.stringify({ schemaVersion: 3, members: [{ id: 'viewer', name: 'Viewer', color: '#3765ad', avatar: { type: 'initials' } }] }),
      );
      localStorage.setItem('fc.dashboard', JSON.stringify([{ id: 'list', type: 'shopping', size: 'l' }]));
      localStorage.setItem(
        'fc.shopping',
        JSON.stringify({ list: [{ itemId: 'milk', qty: 2, addedAt: 20 }], custom: [], hidden: [], bought: {} }),
      );
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(45500);
    p.on('pageerror', (e) => console.log(e.message.slice(0, 200)));
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 160));
    });
    await p.goto(url);
    await hooks(p);
    await settings(p);
    await click(p, 'enroll');
    await p.locator('.family-body code').waitFor();
    return p;
  }
  const a = await device('de-DE');
  const dir = await mkdtemp(join(tmpdir(), 'homewally-settings-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await prepare(dir);
  const admin = await a.locator('.family-body code').textContent();
  assert.equal(await setupEmulator(dir, admin), 'created');
  await click(a, 'check');
  await click(a, 'preview');
  await a.locator('.family-body select').selectOption('personal');
  await click(a, 'confirm');
  await el(a, 'invite').waitFor();
  console.log('Admin joined');
  await click(a, 'invite');
  const qr = await a.locator('.family-body img[src^="data:"]').getAttribute('src');
  const b = await device('en-GB');
  await el(b, 'request').setInputFiles({ name: 'invite.png', mimeType: 'image/png', buffer: Buffer.from(qr.split(',')[1], 'base64') });
  const code = await b.locator('.family-body p strong').textContent();
  await click(a, 'inspect');
  await el(a, 'sharing').waitFor();
  assert.equal(await a.locator('.family-body p strong').textContent(), code);
  await a.locator('.family-body select').selectOption('editor');
  await click(a, 'approve');
  await el(a, 'invite').waitFor();
  await click(b, 'check');
  await click(b, 'preview');
  await b.locator('.family-body select').selectOption('sum');
  await click(b, 'confirm');
  await el(b, 'exit').waitFor();
  const qty = (p, n) => p.waitForFunction((value) => globalThis.list().list[0]?.qty === value, n);
  await qty(a, 4);
  await settled(b);
  console.log('Paired, merged');
  await b.reload();
  await hooks(b);
  await b.locator('.dw-shop-item').first().waitFor();
  await qty(b, 4);
  await settled(b);
  await b.locator('.dw-shop-item').first().click();
  await a.waitForFunction(() => !globalThis.list().list.length);
  await b.locator('.dw-undo').click();
  await qty(a, 4);
  await settled(b);
  await b.locator('.module-nav [data-module=shopping]').first().click();
  await b.locator('.shop-pantry .shop-tile.picked').first().click();
  await qty(a, 5);
  await settled(b);
  await b.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    globalThis.dispatchEvent(new Event('offline'));
  });
  await b.locator('.shop-tile.on-list').first().click();
  await b.waitForFunction(() => !globalThis.list().list.length);
  await a.evaluate(async () => {
    (await import('/src/lib/shopping.ts')).shoppingActions.add('milk');
  });
  await qty(a, 6);
  await settled(a);
  console.log('Server acknowledged change');
  await b.evaluate(() => {
    delete navigator.onLine;
    globalThis.dispatchEvent(new Event('online'));
  });
  await settings(b);
  try {
    await click(b, 'discard');
  } catch (e) {
    console.log((await b.locator('.family-body').innerText()).slice(0, 320));
    throw e;
  }
  await qty(b, 6);
  console.log('Offline conflict resolved');
  const event = b.waitForEvent('download');
  await click(b, 'backup');
  const path = await (await event).path();
  const data = await readFile(path);
  assert.deepEqual(JSON.parse(data).list, [{ itemId: 'milk', qty: 6 }]);
  await el(b, 'restore').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: data });
  await click(b, 'acceptCopy');
  await b.locator('.family-body section.fs-card').filter({ hasText: 'Local copy' }).waitFor();
  const connected = await stored(b);
  assert.deepEqual(connected.names, ['fc.family.domains', 'fc.family.pilot']);
  assert.ok(connected.areas > 0);
  await click(b, 'exit');
  await click(b, 'disconnect');
  await el(b, 'enroll').waitFor();
  assert.deepEqual(await stored(b), { names: [], areas: 0 });
  await qty(b, 2);
  await qty(a, 6);
  assert.equal(await b.evaluate(() => localStorage.getItem('fc.family.pilot.binding')), null);
  console.log('Restart, widget, pantry, backup, restore, disconnect OK');
  await click(a, 'invite');
  const next = await a.locator('.family-body img[src^="data:"]').getAttribute('src');
  const c = await device('en-GB');
  await c.setViewportSize({ width: 360, height: 720 });
  await el(c, 'request').setInputFiles({ name: 'invite.png', mimeType: 'image/png', buffer: Buffer.from(next.split(',')[1], 'base64') });
  const comparison = await c.locator('.family-body p strong').textContent();
  await click(a, 'inspect');
  assert.equal(await a.locator('.family-body p strong').textContent(), comparison);
  await click(a, 'approve');
  await el(a, 'invite').waitFor();
  await click(c, 'check');
  await click(c, 'preview');
  assert.equal(await c.locator('.family-body select').isDisabled(), true);
  await click(c, 'confirm');
  await qty(c, 6);
  assert.equal(await c.locator('.family-body').evaluate((element) => element.scrollWidth <= element.clientWidth + 1), true);
  await c.locator('.dw-shop-item:disabled').waitFor({ state: 'attached' });
  assert.equal(await c.evaluate(async () => (await import('/src/lib/shopping.ts')).shoppingActions.add('milk')), false);
  assert.equal(await setupEmulator(dir, admin), 'ready');
  await qty(c, 6);
  console.log('Reader on narrow viewport and repeated setup OK');
  assert.ok((await stored(c)).areas > 0);
  const revoked = await c.evaluate(() => globalThis.pilotState().uid);
  await a.evaluate(async (uid) => (await import('/src/lib/familyPilot.ts')).pilot('revoke', { uid }), revoked);
  await c.waitForFunction(() => globalThis.pilotState().status === 'revoked');
  await c.waitForFunction(async () => !(await globalThis.indexedDB.databases()).some((db) => db.name === 'fc.family.domains'));
  // Leftovers of a device that lost its connection without a clean disconnect disappear at the next start.
  await c.evaluate(() => localStorage.removeItem('fc.family.pilot.binding'));
  await c.reload();
  await c.waitForFunction(async () => !(await globalThis.indexedDB.databases()).some((db) => db.name.startsWith('fc.family.')));
  console.log('Revocation and leftovers cleared');
});
