#!/usr/bin/env node
/**
 * Renders the explainer images in docs/images/ (DE & EN) from the public demo in `dist/`.
 * Real screens, fictional demo family. Run `npm run build` first, then `npm run images:explain`.
 * Add `-- --shots <dir>` to also keep the raw screenshots.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { scenes } from './explain-scenes.mjs';

const DIST = resolve('dist');
const OUT = resolve('docs/images');
const shotsArg = process.argv.indexOf('--shots');
const SHOTS = shotsArg > 0 ? resolve(process.argv[shotsArg + 1]) : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const BROWSERS = [
  process.env.CHROME_BIN,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(join(DIST, 'index.html'))) throw new Error('dist/ is missing. Run `npm run build` first.');
const bin = BROWSERS.find((p) => p && existsSync(p));
if (!bin) throw new Error('No Edge or Chrome found. Set CHROME_BIN.');

const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]).replace(/^\/demo(?=\/|$)/, '') || '/';
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'homewally-explain-'));
const browser = spawn(
  bin,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    '--edge-skip-compat-layer-relaunch',
    '--no-first-run',
    '--disable-extensions',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
);

let ws;
try {
  const wsUrl = await new Promise((ok, fail) => {
    let log = '';
    browser.once('exit', () => fail(new Error('Browser exited early')));
    browser.stderr.on('data', (d) => {
      const hit = (log += d).match(/DevTools listening on (ws:\S+)/);
      if (hit) ok(hit[1]);
    });
  });
  ws = new WebSocket(wsUrl);
  await once(ws, 'open');
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', ({ data }) => {
    const msg = JSON.parse(data);
    if (!waiting.has(msg.id)) return;
    const { ok, fail } = waiting.get(msg.id);
    waiting.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message));
    else ok(msg.result);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, fail) => {
      waiting.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  /** Opens a page in its own browser context, runs `steps` and returns a PNG buffer. */
  async function capture({ url, width, height, scale = 1, mobile = false, lang = 'de', steps = '', wait = 0 }) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method, params) => send(method, params, sessionId);
    await cdp('Page.enable');
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    await cdp('Emulation.setLocaleOverride', { locale: lang === 'de' ? 'de-DE' : 'en-GB' });
    // A calm morning: today at 07:40, so greeting, events and lighting do not depend on when the script runs.
    await cdp('Page.addScriptToEvaluateOnNewDocument', {
      source: `Object.defineProperty(navigator,'language',{get:()=>'${lang}'});Object.defineProperty(navigator,'languages',{get:()=>['${lang}']});
        {const D=Date,m=new D();m.setHours(7,40,0,0);const off=m-D.now();
        globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+off)}static now(){return D.now()+off}}}`,
    });
    await cdp('Page.navigate', { url });
    await sleep(wait || 800);
    if (steps) {
      const res = await cdp('Runtime.evaluate', {
        awaitPromise: true,
        expression: `(async()=>{const all=s=>[...document.querySelectorAll(s)];const wait=ms=>new Promise(r=>setTimeout(r,ms));const $=async s=>{for(let i=0;i<120;i++){const el=document.querySelector(s);if(el)return el;await wait(100)}throw new Error('Missing '+s+' among '+all('[data-module]').map(e=>e.dataset.module))};${steps}})()`,
      });
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    }
    await cdp('Runtime.evaluate', { awaitPromise: true, expression: 'document.fonts.ready.then(()=>1)' });
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    await send('Target.disposeBrowserContext', { browserContextId });
    return Buffer.from(data, 'base64');
  }

  mkdirSync(OUT, { recursive: true });
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const icon = `data:image/svg+xml;base64,${readFileSync('public/icon.svg').toString('base64')}`;
  const ready = `await $('.module-nav [data-module="dashboard"]');for(let i=0;i<150&&all('.hw-boot').length;i++)await wait(100);document.head.insertAdjacentHTML('beforeend','<style>.demo-bar{display:none!important}</style>');`;
  const open = (mod) => `(await $('.module-nav [data-module="${mod}"]')).click();await wait(1500);`;
  // The phone belongs to one person (Lena in the demo family).
  const mine = `(await $('.member-drop-btn')).click();await $('.member-drop-item');all('.member-drop-item').find(e=>e.textContent.includes('Lena')).click();await wait(900);document.activeElement?.blur();`;

  const render = async (lang) => {
    const demo = { url: `${origin}/demo/`, lang, wait: 300 };
    const phone = { ...demo, width: 390, height: 800, scale: 2, mobile: true };
    const [wall, myday, home] = await Promise.all([
      capture({ ...demo, width: 1280, height: 800, scale: 1.5, steps: `${ready}await wait(3500);` }),
      capture({ ...phone, steps: ready + open('myday') + mine }),
      capture({ ...phone, steps: `${ready}await wait(3500);` }),
    ]);
    const shots = { wall, myday, home };
    if (SHOTS) for (const [name, png] of Object.entries(shots)) writeFileSync(join(SHOTS, `${name}-${lang}.png`), png);
    const src = Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, `data:image/png;base64,${v.toString('base64')}`]));
    for (const [name, scene] of Object.entries(scenes(lang, src, icon))) {
      const page = join(profile, `${name}-${lang}.html`);
      writeFileSync(page, scene.html);
      const png = await capture({ url: `file:///${page.replaceAll('\\', '/')}`, width: 1600, height: scene.height, lang });
      writeFileSync(join(OUT, `${name}-${lang}.png`), png);
      console.log(`docs/images/${name}-${lang}.png  ${(png.length / 1024).toFixed(0)} KB`);
    }
  };
  await Promise.all(['de', 'en'].map(render));
} finally {
  ws?.close();
  server.close();
  const gone = browser.exitCode === null ? once(browser, 'exit') : null;
  browser.kill();
  await gone;
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    // Windows may still hold the profile; it is in the temp folder.
  }
}
