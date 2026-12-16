import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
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
      const src = readFileSync(file, 'utf8');
      if (!src.includes('__BUILD_ID__')) throw new Error('sw.js: Platzhalter __BUILD_ID__ fehlt');
      writeFileSync(file, src.replaceAll('__BUILD_ID__', buildId).replace("['__WAPP_FILES__']", JSON.stringify(localWappFiles)));
    },
  };
}

// base './' -> relative asset paths, so the build runs under any sub-path
// (e.g. https://<user>.github.io/Family_Calendar/) without extra config.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), wappsCatalog(process.cwd(), mode === 'native' || mode === 'windows'), serviceWorkerVersion()],
}));
