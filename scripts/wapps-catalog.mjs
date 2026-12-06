import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { packWapp } from './pack-wapp.mjs';

const ID = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const PREVIEW_SIGNATURES = {
  png: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  jpg: Buffer.from([255, 216, 255]),
};
const CATEGORIES = ['focus', 'family', 'home', 'utilities'];
const PERMISSIONS = ['storage', 'family:read', 'calendar:read', 'network', 'voice'];
const MAX_BYTES = 2_000_000;

const text = (value) => typeof value === 'string' && value.trim().length > 0;

export function readWapps(root) {
  const { official, bundled } = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
  if (!Array.isArray(official) || !Array.isArray(bundled)) throw new Error('Invalid Wapps Store configuration.');
  const wapps = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name: id }) => {
      const { files, archive } = packWapp(join(root, id));
      const get = (name) => files.find((file) => file.name === name)?.data;
      const manifest = JSON.parse(get('manifest.json')?.toString('utf8') ?? 'null');
      if (!ID.test(id) || manifest?.id !== id || manifest.schemaVersion !== 1 || !VERSION.test(manifest.version)) {
        throw new Error(`${id}: invalid id, schema or version (expected x.y.z).`);
      }
      if (!text(manifest.author) || !text(manifest.name?.en) || !text(manifest.description?.en)) {
        throw new Error(`${id}: author, English name and English description are required.`);
      }
      if (
        !text(manifest.entry) ||
        !manifest.entry.endsWith('.html') ||
        !get(manifest.entry) ||
        !CATEGORIES.includes(manifest.category) ||
        !Array.isArray(manifest.permissions) ||
        manifest.permissions.some((permission) => !PERMISSIONS.includes(permission))
      ) {
        throw new Error(`${id}: invalid entry, category or permissions.`);
      }
      const previewType = /^preview\.(png|jpg)$/.exec(manifest.preview)?.[1];
      const preview = previewType && get(manifest.preview);
      const signature = PREVIEW_SIGNATURES[previewType];
      if (!preview || !preview.subarray(0, signature.length).equals(signature)) {
        throw new Error(`${id}: a valid preview.png or preview.jpg is required.`);
      }
      if (archive.byteLength > MAX_BYTES || files.length > 200) throw new Error(`${id}: package exceeds 2 MB or 200 files.`);
      if (bundled.includes(id) && manifest.permissions.includes('network')) {
        throw new Error(`${id}: bundled Wapps cannot request network access.`);
      }
      const name = `${id}-${manifest.version}`;
      return {
        entry: {
          manifest,
          official: official.includes(id),
          bundled: bundled.includes(id),
          category: manifest.category,
          preview: `previews/${name}.${previewType}`,
          file: `packages/${name}.wapp`,
          bytes: archive.byteLength,
          sha256: createHash('sha256').update(archive).digest('hex'),
        },
        archive,
        preview,
      };
    });
  for (const id of [...official, ...bundled]) {
    if (!wapps.some(({ entry }) => entry.manifest.id === id)) throw new Error(`Unknown Wapp in catalog.json: ${id}`);
  }
  return wapps;
}

function storePage(html, base, id) {
  return html.replace('<head>', `<head><base href="${base}"><meta name="homewally-wapps-store" content="${id}">`);
}

export function wappsCatalog(root, native = false) {
  const catalogModule = 'virtual:wapps-bundled-catalog';
  const archivesModule = 'virtual:wapps-bundled-archives';
  const archivePrefix = 'virtual:wapps-archive:';
  const read = () => readWapps(join(root, 'wapps'));
  let built;
  let out = 'dist';
  const assets = (wapps) => {
    const files = new Map();
    if (!native) files.set('wapps/catalog.json', JSON.stringify(wapps.map(({ entry }) => entry)));
    for (const { entry, archive, preview } of wapps) {
      files.set(`wapps/${entry.preview}`, preview);
      if (!native) files.set(`wapps/${entry.file}`, archive);
    }
    return files;
  };
  return {
    name: 'homewally-wapps-catalog',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
      if (config.command === 'build') built = read();
    },
    resolveId(id) {
      if (id === catalogModule || id === archivesModule || id.startsWith(archivePrefix)) return '\0' + id;
    },
    load(id) {
      if (id !== '\0' + catalogModule && id !== '\0' + archivesModule && !id.startsWith('\0' + archivePrefix)) return;
      const wapps = native ? (built ?? read()).filter(({ entry }) => entry.bundled) : [];
      if (id === '\0' + catalogModule) return `export default ${JSON.stringify(wapps.map(({ entry }) => entry))};`;
      if (id === '\0' + archivesModule) {
        const loaders = wapps.map(({ entry }) => {
          const wappId = JSON.stringify(entry.manifest.id);
          return `${wappId}: () => import(${JSON.stringify(archivePrefix + entry.manifest.id)})`;
        });
        return `export default { ${loaders.join(', ')} };`;
      }
      const requested = id.slice(1 + archivePrefix.length);
      const wapp = wapps.find(({ entry }) => entry.manifest.id === requested);
      if (!wapp) throw new Error(`Unknown bundled Wapp: ${requested}`);
      return `export default ${JSON.stringify(Buffer.from(wapp.archive).toString('base64'))};`;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const page = /^\/wapps(?:\/([a-z0-9-]+))?\/?$/.exec(path);
        if (!page && !/^\/wapps\/(?:catalog\.json|(?:previews|packages)\/[^/]+)$/.test(path)) return next();
        try {
          if (page) {
            const html = await server.transformIndexHtml(path, readFileSync(join(root, 'index.html'), 'utf8'));
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(storePage(html, '/', page[1] ?? ''));
          } else {
            const body = assets(read()).get(path.slice(1));
            if (body === undefined) {
              res.statusCode = 404;
              res.end();
              return;
            }
            res.setHeader(
              'Content-Type',
              path.endsWith('.json')
                ? 'application/json'
                : path.endsWith('.png')
                  ? 'image/png'
                  : path.endsWith('.jpg')
                    ? 'image/jpeg'
                    : 'application/octet-stream',
            );
            res.end(body);
          }
        } catch (error) {
          next(error);
        }
      });
    },
    generateBundle() {
      const wapps = native ? built.filter(({ entry }) => entry.bundled) : built;
      for (const [fileName, source] of assets(wapps)) this.emitFile({ type: 'asset', fileName, source });
    },
    closeBundle() {
      if (native) return;
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      for (const id of ['', ...built.map(({ entry }) => entry.manifest.id)]) {
        const file = join(out, 'wapps', id, 'index.html');
        mkdirSync(dirname(file), { recursive: true });
        const base = relative(dirname(file), out).replaceAll('\\', '/');
        writeFileSync(file, storePage(html, `${base}/`, id));
      }
    },
  };
}
