import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';

test('production web build isolates demo, project preview and enrollment', async (t) => {
  const root = fileURLToPath(new URL('../../dist/', import.meta.url));
  const browser = await chromium.launch({ channel: process.env.PILOT_BROWSER ?? 'msedge', headless: true, chromiumSandbox: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const remote = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://family.invalid') {
      if (url.hostname.endsWith('googleapis.com')) remote.push(url.hostname);
      return route.abort();
    }
    const path = resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!path.startsWith(root) || !root.endsWith(sep)) return route.abort();
    await route.fulfill({ path }).catch(() => route.abort());
  });
  await context.addInitScript(() => localStorage.setItem('fc.onboarding', JSON.stringify({ done: true })));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  for (const demo of [true, false]) {
    await page.goto('https://family.invalid/' + (demo ? 'demo/' : ''));
    await page.locator('.module-nav').first().waitFor({ state: 'attached' });
    if (!(await page.locator('.settings-head').isVisible()))
      await page
        .getByRole('button', { name: /^(Einstellungen|Settings)$/ })
        .first()
        .click();
    const el = (id) => page.locator('[data-pilot="' + id + '"]');
    await page.locator('.settings-head').waitFor();
    if (demo) {
      assert.equal(await page.locator('.settings-nav [data-tab="sync"]').count(), 0);
      continue;
    }
    await page.locator('.settings-nav [data-tab="sync"]').click();
    await el('camera').waitFor();
    const upload = (data) =>
      el('configure').setInputFiles({ name: 'web.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await upload({ projectId: 'bad' });
    await page.locator('.family-body [role=alert]').waitFor();
    assert.equal(await el('enroll').count(), 0);
    await upload({ projectId: 'private-household', appId: '1:123456:web:abcdef123456', apiKey: 'AIza' + 'x'.repeat(35) });
    await el('enroll').waitFor();
    await el('sharing').waitFor();
    await el('clearProject').click();
    await el('camera').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('fc.family.pilot.binding')), null);
  }
  assert.deepEqual(
    remote.filter((h) => /firestore|identitytoolkit|securetoken/.test(h)),
    [],
  );
});
