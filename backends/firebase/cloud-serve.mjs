import { createServer, preview } from 'vite';
import { fileURLToPath } from 'node:url';
import { verifiedProject } from './cloud-device.mjs';

export async function serveCloud(target, { pwa = false } = {}) {
  const { config } = await verifiedProject(target);
  const options = { host: '127.0.0.1', port: 5198, strictPort: true, cors: false };
  const server = await (pwa ? preview : createServer)({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    mode: pwa ? 'family-pwa' : 'family-cloud',
    preview: options,
    server: { host: '127.0.0.1', port: 5198, strictPort: true, cors: false },
    plugins: [
      {
        name: 'verified-family-project',
        [pwa ? 'configurePreviewServer' : 'configureServer'](vite) {
          vite.middlewares.use('/__family_project', (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:5198' || req.headers['sec-fetch-site'] !== 'same-origin') {
              res.writeHead(403);
              res.end();
              return;
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(config));
          });
        },
      },
    ],
  });
  if (!pwa) await server.listen();
  return server;
}

export async function serveGuest() {
  const server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    mode: 'family-guest',
    cacheDir: 'node_modules/.vite-family-guest',
    server: { host: '127.0.0.1', port: 5199, strictPort: true, cors: false },
  });
  await server.listen();
  return server;
}
export async function openProfile({ pwa = false, guest = false, headless = false } = {}) {
  if (!process.env.LOCALAPPDATA) throw Error('profile');
  const { join } = await import('node:path');
  const { chromium } = await import('playwright-core');
  const context = await chromium.launchPersistentContext(
    join(process.env.LOCALAPPDATA, 'HomeWally', guest ? 'SyncGuest-Edge' : 'SyncTest-Edge'),
    {
      channel: 'msedge',
      headless,
      chromiumSandbox: true,
      ...(pwa && !headless ? { args: ['--app=http://127.0.0.1:5198/'], viewport: null } : {}),
      serviceWorkers: pwa ? 'allow' : 'block',
    },
  );
  try {
    const page =
      context.pages().find((p) => p.url().startsWith('http://127.0.0.1:5198/')) ?? context.pages()[0] ?? (await context.newPage());
    await page.goto(guest ? 'http://127.0.0.1:5199/' : 'http://127.0.0.1:5198/');
    return context;
  } catch (error) {
    await context.close();
    throw error;
  }
}
