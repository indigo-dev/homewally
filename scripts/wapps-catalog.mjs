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
const DESIGN_IDS = ['wally', 'classic', 'clear', 'flow', 'aurora', 'minimal', 'robot', 'minimum'];
const MAX_BYTES = 2_000_000;

const text = (value) => typeof value === 'string' && value.trim().length > 0;

export function readWapps(root) {
  const { official } = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
  if (!Array.isArray(official)) throw new Error('Invalid Wapps Store configuration.');
  const wapps = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== '_covers')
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
      if (manifest.permissions.includes('network')) {
        throw new Error(`${id}: bundled Wapps cannot request network access.`);
      }
      const name = `${id}-${manifest.version}`;
      return {
        entry: {
          manifest,
          official: official.includes(id),
          category: manifest.category,
          preview: `previews/${name}.${previewType}`,
          bytes: archive.byteLength,
        },
        archive,
        preview,
      };
    });
  for (const id of official) {
    if (!wapps.some(({ entry }) => entry.manifest.id === id)) throw new Error(`Unknown Wapp in catalog.json: ${id}`);
  }
  const builtInIds = new Set([...readdirSync(join(root, '_covers')).map((file) => file.replace(/\.jpg$/, '')), 'designs']);
  for (const { entry } of wapps) {
    if (builtInIds.has(entry.manifest.id)) throw new Error(`Wapp id is already used by an included module: ${entry.manifest.id}`);
  }
  return wapps;
}

function storePage(html, base, id) {
  return html.replace('<head>', `<head><base href="${base}"><meta name="homewally-wapps-store" content="${id}">`);
}

export function demoPage(html, base) {
  return html
    .replace(/<link[^>]*rel="manifest"[^>]*>/g, '')
    .replace(
      '<head>',
      '<head><base href="' +
        base +
        '"><meta name="homewally-demo" content="temporary"><meta name="robots" content="noindex">' +
        "<meta http-equiv=\"Content-Security-Policy\" content=\"connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; form-action 'none'; object-src 'none'\">",
    );
}

export function wappsCatalog(root, native = false) {
  const coversDir = join(root, 'wapps', '_covers');
  const coverNames = readdirSync(coversDir)
    .filter((name) => /^[a-z-]+\.jpg$/.test(name))
    .sort();
  const catalogModule = 'virtual:wapps-bundled-catalog';
  const archivesModule = 'virtual:wapps-bundled-archives';
  const archivePrefix = 'virtual:wapps-archive:';
  const read = () => readWapps(join(root, 'wapps'));
  let built;
  let out = 'dist';
  const assets = (wapps) => {
    const files = new Map();
    for (const name of coverNames) files.set(`wapps/previews/built-in/${name}`, readFileSync(join(coversDir, name)));
    for (const id of DESIGN_IDS) files.set(`wapps/previews/designs/${id}.jpg`, readFileSync(join(coversDir, 'designs', `${id}.jpg`)));
    for (const { entry, preview } of wapps) {
      files.set(`wapps/${entry.preview}`, preview);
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
      const wapps = built ?? read();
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
        if (/^\/demo\/(?:index\.html)?$/.test(path)) {
          const html = await server.transformIndexHtml(path, readFileSync(join(root, 'index.html'), 'utf8'));
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(demoPage(html, '/'));
          return;
        }
        const page = /^\/wapps(?:\/(designs(?:\/[a-z0-9-]+)?|[a-z0-9-]+))?\/?$/.exec(path);
        if (!page && !/^\/wapps\/previews\/(?:(?:built-in|designs)\/)?[^/]+$/.test(path)) return next();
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
            res.setHeader('Content-Type', path.endsWith('.png') ? 'image/png' : 'image/jpeg');
            res.end(body);
          }
        } catch (error) {
          next(error);
        }
      });
    },
    generateBundle() {
      for (const [fileName, source] of assets(built)) this.emitFile({ type: 'asset', fileName, source });
    },
    closeBundle() {
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      mkdirSync(join(out, 'demo'), { recursive: true });
      // Every build ships the demo: the store shows it in a frame, also without a connection.
      writeFileSync(join(out, 'demo', 'index.html'), demoPage(html, '../'));
      if (native) return;
      for (const id of [
        '',
        'designs',
        ...DESIGN_IDS.map((styleId) => `designs/${styleId}`),
        ...built.map(({ entry }) => entry.manifest.id),
        ...coverNames.map((file) => file.slice(0, -4)),
      ]) {
        const file = join(out, 'wapps', id, 'index.html');
        mkdirSync(dirname(file), { recursive: true });
        const base = relative(dirname(file), out).replaceAll('\\', '/');
        writeFileSync(file, storePage(html, `${base}/`, id));
      }
    },
  };
}
