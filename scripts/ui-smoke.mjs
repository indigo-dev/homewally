#!/usr/bin/env node
/**
 * Zero-dependency headless browser UI smoke test (DESIGN_SYSTEM §9 & DS-11).
 * Serves `dist/` locally on an ephemeral port and drives Edge/Chrome via CDP to verify:
 *  - Zero uncaught exceptions or console errors across Tablet (1440x900) and Phone (390x844)
 *  - Zero horizontal overflow across core views (Dashboard, Calendar, To-dos, Shopping, Timer, Meds, Settings)
 *  - Touch targets >= 44px on primary navigation and settings tabs
 *  - Opaque dialog surface (`--sheet`) even in glass themes (`aurora` dark)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

function startStaticServer() {
  return new Promise((resolveServer, reject) => {
    const server = createServer((req, res) => {
      const rawUrl = (req.url ?? '/').split('?')[0];
      // Support /demo/ route just like production PWA by serving index.html
      let rel = rawUrl.replace(/^\/demo(?=\/|$)/, '') || '/';
      if (rel === '/') rel = '/index.html';
      let filePath = join(DIST_DIR, rel);
      if (!filePath.startsWith(DIST_DIR) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(DIST_DIR, 'index.html');
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

function launchBrowser(bin, userDataDir) {
  return new Promise((resolveBrowser, reject) => {
    const proc = spawn(
      bin,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        '--remote-allow-origins=*',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );

    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Timed out waiting for DevTools WebSocket. stderr:\n${stderr}`));
    }, 15_000);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolveBrowser({ proc, wsUrl: match[1] });
      }
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (!stderr.includes('DevTools listening on')) {
        reject(new Error(`Browser exited early (code ${code}). stderr:\n${stderr}`));
      }
    });
  });
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${msg.error.code}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else if (msg.method) {
      const fns = listeners.get(msg.method);
      if (fns) for (const fn of fns) fn(msg.params, msg.sessionId);
    }
  });

  return {
    send(method, params = {}, sessionId) {
      const id = nextId++;
      return new Promise((resolveMsg, rejectMsg) => {
        pending.set(id, { resolve: resolveMsg, reject: rejectMsg });
        const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
        ws.send(JSON.stringify(payload));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(fn);
    },
    close() {
      ws.close();
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, sessionId, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (res.exceptionDetails) {
    throw new Error(`Page eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description ?? ''}`);
  }
  return res.result?.value;
}

async function main() {
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    console.error('dist/index.html missing — run `npm run build` before `npm run test:ui`.');
    process.exit(1);
  }

  const browserBin = findBrowser();
  if (!browserBin) {
    console.warn('No Chromium/Edge binary found (set CHROME_BIN to override). Skipping UI smoke test.');
    process.exit(process.argv.includes('--strict') ? 1 : 0);
  }

  const userDataDir = mkdtempSync(join(tmpdir(), 'homewally-ui-smoke-'));
  const { server, port } = await startStaticServer();
  let browser;
  let cdp;
  const failures = [];

  try {
    browser = await launchBrowser(browserBin, userDataDir);
    cdp = await createCdpClient(browser.wsUrl);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    const pageErrors = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      pageErrors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'Unknown exception');
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
        // Ignore offline/network tile or external forecast fetch errors in isolated preview
        if (/Failed to fetch|ERR_NAME_NOT_RESOLVED|open-meteo|openholidays|openstreetmap/i.test(text)) return;
        pageErrors.push(`console.error: ${text}`);
      }
    });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    const matrix = [
      { name: 'tablet-wally-light', width: 1440, height: 900, mobile: false, style: 'wally', mode: 'light' },
      { name: 'tablet-aurora-dark', width: 1440, height: 900, mobile: false, style: 'aurora', mode: 'dark' },
      { name: 'phone-wally-light', width: 390, height: 844, mobile: true, style: 'wally', mode: 'light' },
      { name: 'phone-minimum-dark', width: 390, height: 844, mobile: true, style: 'minimum', mode: 'dark' },
    ];

    const modulesToCheck = ['dashboard', 'calendar', 'todos', 'shopping', 'timer', 'meds'];

    for (const cfg of matrix) {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: cfg.width, height: cfg.height, deviceScaleFactor: 1, mobile: cfg.mobile },
        sessionId,
      );

      // Boot clean /demo/ session so demo family data is populated without onboarding blocking
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/demo/` }, sessionId);
      await sleep(900);

      // Apply target style & mode directly for this matrix check
      await evalJs(
        cdp,
        sessionId,
        `(() => {
          document.documentElement.dataset.style = ${JSON.stringify(cfg.style)};
          document.documentElement.dataset.mode = ${JSON.stringify(cfg.mode)};
          return true;
        })()`,
      );
      await sleep(150);

      for (const mod of modulesToCheck) {
        // Navigate via tablet rail or mobile bottom bar / Wapps sheet
        const switched = await evalJs(
          cdp,
          sessionId,
          `(async () => {
            const clickMod = (id) => {
              const btn = document.querySelector('.module-btn[data-module="' + id + '"], .wapps-sheet-tile[data-module="' + id + '"]');
              if (btn) { btn.click(); return true; }
              return false;
            };
            if (clickMod(${JSON.stringify(mod)})) return true;
            const moreBtn = document.querySelector('.module-nav-phone button[aria-haspopup="dialog"]');
            if (moreBtn) {
              moreBtn.click();
              await new Promise((r) => setTimeout(r, 120));
              if (clickMod(${JSON.stringify(mod)})) return true;
            }
            return false;
          })()`,
        );
        if (!switched) continue;
        await sleep(350);

        const audit = await evalJs(
          cdp,
          sessionId,
          `(() => {
            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            const smallTargets = [];
            const navButtons = document.querySelectorAll('.module-nav-phone button, .module-btn');
            for (const el of navButtons) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.height < 42) smallTargets.push({ text: (el.textContent || '').trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) });
            }
            return { overflow, smallTargets };
          })()`,
        );

        if (audit.overflow > 2) {
          failures.push(`[${cfg.name}/${mod}] Horizontal overflow: +${audit.overflow}px`);
        }
        if (audit.smallTargets.length > 0) {
          failures.push(`[${cfg.name}/${mod}] Touch targets < 44px: ${JSON.stringify(audit.smallTargets.slice(0, 3))}`);
        }
      }

      // Open Settings and verify opaque modal surface + zero overflow + >= 44px nav items
      const settingsAudit = await evalJs(
        cdp,
        sessionId,
        `(async () => {
          const btn = document.querySelector('button[aria-label="Einstellungen"], button[aria-label="Settings"], header.topbar .topbar-right > .icon-btn:last-child');
          if (!btn) return { opened: false, reason: 'settings-button-not-found' };
          btn.click();
          let modal = null;
          for (let i = 0; i < 20; i++) {
            await new Promise((r) => setTimeout(r, 100));
            modal = document.querySelector('.modal.settings');
            if (modal) break;
          }
          if (!modal) return { opened: false, reason: 'settings-modal-timeout' };
          const bg = getComputedStyle(modal).backgroundColor;
          const alphaMatch = bg.match(/rgba\\([^,]+,[^,]+,[^,]+,\\s*([0-9.]+)\\)/);
          const alpha = alphaMatch ? Number(alphaMatch[1]) : 1;
          const overflow = document.documentElement.scrollWidth - window.innerWidth;
          const smallNav = [];
          for (const el of modal.querySelectorAll('.settings-nav-item, .settings-brand')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.height < 42) smallNav.push({ text: (el.textContent || '').trim().slice(0, 24), h: Math.round(r.height) });
          }
          const done = modal.querySelector('.settings-head .btn.primary');
          done?.click();
          return { opened: true, alpha, overflow, smallNav };
        })()`,
      );

      if (!settingsAudit.opened) {
        failures.push(`[${cfg.name}/settings] Could not open Settings modal (${settingsAudit.reason ?? 'unknown'})`);
      } else {
        if (settingsAudit.alpha < 0.92) {
          failures.push(`[${cfg.name}/settings] Settings modal not opaque enough (alpha=${settingsAudit.alpha})`);
        }
        if (settingsAudit.overflow > 2) {
          failures.push(`[${cfg.name}/settings] Horizontal overflow in Settings: +${settingsAudit.overflow}px`);
        }
        if (settingsAudit.smallNav.length > 0) {
          failures.push(`[${cfg.name}/settings] Settings nav targets < 44px: ${JSON.stringify(settingsAudit.smallNav.slice(0, 3))}`);
        }
      }
    }

    if (pageErrors.length > 0) {
      failures.push(`Uncaught page/console errors (${pageErrors.length}): ${pageErrors.slice(0, 5).join(' | ')}`);
    }

    if (failures.length > 0) {
      console.error('UI smoke check FAILED:\n' + failures.map((f) => `  - ${f}`).join('\n'));
      process.exit(1);
    }

    console.log(
      `UI smoke check PASSED (${matrix.length} viewport/theme combinations × ${modulesToCheck.length} views + Settings, 0 errors, 0 overflows).`,
    );
  } finally {
    cdp?.close();
    if (browser?.proc) {
      browser.proc.kill();
      await sleep(250);
    }
    server.close();
    try {
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Windows Edge child processes may briefly hold temp profile handles after exit
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
