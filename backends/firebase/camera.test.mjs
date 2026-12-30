import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serveGuest } from './cloud-serve.mjs';
import { renderInvitation } from './pairing.mjs';

test('private guest scans local camera frames or PNG and sends nothing before consent', { timeout: 90000 }, async (t) => {
  const server = await serveGuest();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: process.env.PILOT_BROWSER ?? 'msedge', headless: true, chromiumSandbox: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'en-GB', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  let cloud = 0;
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:5199') return route.continue();
    if (url.hostname.endsWith('.googleapis.com')) cloud++;
    return route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('fc.onboarding', JSON.stringify({ done: true }));
    localStorage.setItem(
      'fc.config.v1',
      JSON.stringify({ schemaVersion: 3, members: [{ id: 'viewer', name: 'Test', color: '#3765ad', avatar: { type: 'initials' } }] }),
    );
    localStorage.setItem('fc.dashboard', JSON.stringify([{ id: 'list', type: 'shopping', size: 'l' }]));
  });
  await page.goto('http://127.0.0.1:5199/');
  const el = (id) => page.locator('[data-pilot="' + id + '"]');
  await page
    .getByRole('button', { name: /^(Einstellungen|Settings)$/ })
    .first()
    .click();
  await page.locator('.settings-nav [data-tab="sync"]').click();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Denied', 'NotAllowedError');
    };
  });
  await el('camera').click();
  await page.locator('.family-body [role=alert]').waitFor();
  await page.locator('.family-body section button').click();
  const { data, width } = renderInvitation(
    { projectId: 'family-test', appId: '1:123456:web:' + 'a'.repeat(22), apiKey: 'AIza' + 'B'.repeat(35) },
    'af'.repeat(24),
  );
  const png = await page.evaluate(
    ({ bytes, size }) => {
      const qr = globalThis.document.createElement('canvas');
      qr.width = qr.height = size;
      const pixels = Uint8ClampedArray.from(atob(bytes), (c) => c.charCodeAt(0));
      qr.getContext('2d').putImageData(new globalThis.ImageData(pixels, size, size), 0, 0);
      navigator.mediaDevices.getUserMedia = async (opts) => {
        if (opts.audio !== false) throw Error('audio requested');
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = 960;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(12);
        globalThis.testTrack = stream.getVideoTracks()[0];
        const draw = () => {
          ctx.fillStyle = 'gray';
          ctx.fillRect(0, 0, 960, 720);
          if (!globalThis.blank) ctx.drawImage(qr, 180, 60, 600, 600);
          if (stream.active) globalThis.requestAnimationFrame(draw);
        };
        draw();
        return stream;
      };
      return qr.toDataURL();
    },
    { bytes: Buffer.from(data).toString('base64'), size: width },
  );
  await el('camera').click();
  await el('join').waitFor();
  assert.equal(await page.evaluate(() => globalThis.testTrack.readyState), 'ended');
  await page.getByText(/family-test/).waitFor();
  // Everyone learns before the request that all devices see everything shared.
  await el('sharing').waitFor();
  await el('dropScan').click();
  await el('scan').setInputFiles({ name: 'invite.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64') });
  await el('join').waitFor();
  await el('dropScan').click();
  await page.evaluate(() => {
    globalThis.blank = true;
  });
  await el('camera').click();
  await page.waitForFunction(() => globalThis.testTrack.readyState === 'live');
  await page.locator('.family-body section button').click();
  await page.waitForFunction(() => globalThis.testTrack.readyState === 'ended');
  assert.equal(cloud, 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('fc.family.pilot.binding')), null);
});
