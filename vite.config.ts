import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { de } from './src/i18n/de.ts';
import { en } from './src/i18n/en.ts';
import { wappsCatalog } from './scripts/wapps-catalog.mjs';

/**
 * Gives every build its own service worker cache: `__BUILD_ID__` in dist/sw.js becomes a hash of the
 * built file names (they contain content hashes). A changed sw.js also makes the browser install the
 * new worker, which then deletes the caches of older builds.
 */
function serviceWorkerVersion(): Plugin {
  let outDir = 'dist';
  let buildId = '';
  let localWappFiles: string[] = [];
  return {
    name: 'service-worker-version',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).sort();
      const previews = files.filter((file) => file.startsWith('wapps/previews/'));
      localWappFiles = [
        './',
        './icon.svg',
        './demo/index.html',
        ...files.filter((file) => file.startsWith('assets/') && /\.(?:js|css|woff2)$/.test(file)).map((file) => `./${file}`),
        ...previews.map((file) => `./${file}`),
      ];
      const hash = createHash('sha256').update(files.join('\n'));
      for (const preview of previews) {
        const asset = bundle[preview];
        if (asset.type === 'asset') hash.update(asset.source);
      }
      buildId = hash.digest('hex').slice(0, 12);
    },
    closeBundle() {
      const file = join(outDir, 'sw.js');
      if (outDir.endsWith('family-pwa-dist')) {
        const manifest = join(outDir, 'manifest.webmanifest');
        writeFileSync(
          manifest,
          JSON.stringify({ ...JSON.parse(readFileSync(manifest, 'utf8')), name: 'HomeWally Sync Test', short_name: 'Sync Test', id: './' }),
        );
      }
      const src = readFileSync(file, 'utf8');
      if (!src.includes('__BUILD_ID__')) throw new Error('sw.js: Platzhalter __BUILD_ID__ fehlt');
      // Vite drops chunks that only carry CSS after the bundle was listed. A single missing file keeps the worker from installing.
      const files = localWappFiles.filter((name) => existsSync(join(outDir, name)));
      writeFileSync(file, src.replaceAll('__BUILD_ID__', buildId).replace("['__WAPP_FILES__']", JSON.stringify(files)));
    },
  };
}

// base './' -> relative asset paths, so the build runs under any sub-path
// (e.g. https://<user>.github.io/Family_Calendar/) without extra config.
export default defineConfig(({ mode }) => {
  const family = mode === 'family-pwa' || mode === 'family-android';
  return {
    ...(family ? { build: { outDir: 'node_modules/.cache/' + mode + '-dist', emptyOutDir: true } } : {}),
    base: './',
    plugins: [
      // draws emoji in text with the chosen symbol set, see src/jsx/symbolText.ts
      react({ jsxImportSource: '#hw' }),
      {
        name: 'boot-messages',
        transformIndexHtml(html) {
          // The recovery action must work even when the application bundle cannot load.
          const messages = { de: { ...de.boot, retry: de.common.retry }, en: { ...en.boot, retry: en.common.retry } };
          return html.replace('__BOOT_MESSAGES__', () => JSON.stringify(messages).replaceAll('<', '\\u003c'));
        },
      },
      wappsCatalog(process.cwd(), family || mode === 'native' || mode === 'windows'),
      {
        name: 'family-test-runtime',
        resolveId(id) {
          if (id === 'virtual:family-runtime')
            return family || mode === 'production' || mode === 'native' || mode === 'windows'
              ? join(process.cwd(), 'backends/firebase/browser.mjs')
              : '\0family-disabled';
        },
        load(id) {
          if (id === '\0family-disabled') return 'export default null;';
        },
      },
      serviceWorkerVersion(),
    ],
  };
});
