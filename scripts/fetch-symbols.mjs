// Downloads the symbol sets for every emoji the app uses into public/symbols/<set>/<key>.<ext>
// and writes src/lib/symbol-manifest.json (which keys each set has).
// The files are committed, so the app never loads symbols from the internet.
//
//   node scripts/fetch-symbols.mjs           -> fetch what is missing
//   node scripts/fetch-symbols.mjs --force   -> fetch everything again
//
// Run it again after using a new emoji anywhere in src/. The large 3D pictures are scaled to 128 px WebP with an installed
// Chromium browser (CHROME_BIN or Edge/Chrome).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { emojiKey, usedEmoji } from './used-emoji.mjs';

// pinned sources
const FLUENT = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc';
const FLUENT_TREE = 'https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc?recursive=1';
const NOTO = 'https://raw.githubusercontent.com/googlefonts/noto-emoji/99701e07d3d1fe1bdbcdb14964547f0fd592966f';
const TWEMOJI = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@v17.0.3/assets/svg';
const OPENMOJI = 'https://cdn.jsdelivr.net/npm/openmoji@17.0.0';
const EMOJIBASE = 'https://cdn.jsdelivr.net/npm/emojibase-data@18.0.0/en/data.json';

const force = process.argv.includes('--force');

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

// ---- Fluent: files are named after the emoji's English name, found through the repo tree
let fluentIndex;
async function loadFluent() {
  const [tree, base] = await Promise.all([get(FLUENT_TREE).then((r) => r.json()), get(EMOJIBASE).then((r) => r.json())]);
  const label = new Map(base.map((b) => [emojiKey(b.emoji), b.label]));
  const files = tree.tree.map((t) => t.path).filter((p) => p.startsWith('assets/'));
  return { label, files };
}
async function fluentPath(emoji, style) {
  const { label, files } = await (fluentIndex ??= loadFluent());
  const name = label.get(emojiKey(emoji));
  if (!name) return null;
  const dir = `assets/${name.toLowerCase()}/`;
  const ext = style === '3D' ? '.png' : '.svg';
  const candidates = files.filter((p) => p.toLowerCase().startsWith(dir) && p.includes(`/${style}/`) && p.endsWith(ext));
  // emoji with skin tones have one folder per tone: take "Default"
  return candidates.find((p) => p.includes('/Default/')) ?? candidates[0] ?? null;
}
const fluent = (style) => async (e) => {
  const p = await fluentPath(e, style);
  return p ? `${FLUENT}/${p.split('/').map(encodeURIComponent).join('/')}` : null;
};

export const SETS = [
  { id: 'fluent-3d', ext: 'webp', url: fluent('3D') },
  { id: 'fluent-flat', ext: 'svg', url: fluent('Flat') },
  { id: 'noto', ext: 'svg', url: (e) => `${NOTO}/2D/svg/emoji_u${emojiKey(e).replace(/-/g, '_')}.svg` },
  { id: 'noto-3d', ext: 'webp', url: (e) => `${NOTO}/3D/png/128/emoji_u${emojiKey(e).replace(/-/g, '_')}.png` },
  { id: 'twemoji', ext: 'svg', url: (e) => `${TWEMOJI}/${emojiKey(e)}.svg` },
  { id: 'openmoji', ext: 'svg', url: (e) => `${OPENMOJI}/color/svg/${emojiKey(e).toUpperCase()}.svg` },
];

async function pool(tasks, n) {
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < tasks.length) await tasks[i++]();
    }),
  );
}

const browser = [
  process.env.CHROME_BIN,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));

/** PNG buffers -> 128 px WebP buffers */
function toWebp(pngs) {
  if (!pngs.length) return [];
  if (!browser) throw new Error('A Chromium browser is needed to scale the 3D pictures (set CHROME_BIN).');
  const dir = mkdtempSync(join(tmpdir(), 'symbols-'));
  try {
    const out = [];
    for (let i = 0; i < pngs.length; i += 60) {
      const page = join(dir, `${i}.html`);
      const urls = pngs.slice(i, i + 60).map((b) => `data:image/png;base64,${b.toString('base64')}`);
      writeFileSync(
        page,
        `<body><script>Promise.all(${JSON.stringify(urls)}.map(async (u) => {
          const img = new Image(); img.src = u; await img.decode();
          const c = document.createElement('canvas'); c.width = c.height = 128;
          const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, 128, 128);
          return c.toDataURL('image/webp', 0.86).split(',')[1];
        })).then((r) => { document.body.textContent = '[[' + r.join(',') + ']]'; })</script></body>`,
      );
      const html = execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          `--user-data-dir=${join(dir, 'profile')}`,
          '--virtual-time-budget=20000',
          '--dump-dom',
          pathToFileURL(page).href,
        ],
        { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] },
      );
      const list = /\[\[([^\]]*)\]\]/.exec(html)?.[1].split(',');
      if (list?.length !== urls.length) throw new Error('Scaling the 3D pictures failed.');
      out.push(...list.map((b) => Buffer.from(b, 'base64')));
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

const emoji = usedEmoji();
const wanted = new Set(emoji.map(emojiKey));
const manifest = {};
const missing = [];
let fetched = 0;

await Promise.all(
  SETS.map(async (set) => {
    const dir = `public/symbols/${set.id}`;
    mkdirSync(dir, { recursive: true });
    for (const file of readdirSync(dir)) if (!wanted.has(file.split('.')[0]) || !file.endsWith(set.ext)) rmSync(join(dir, file));
    const keys = [];
    const large = [];
    await pool(
      emoji.map((e) => async () => {
        const key = emojiKey(e);
        const file = `${dir}/${key}.${set.ext}`;
        if (!force && existsSync(file)) return void keys.push(key);
        try {
          const url = await set.url(e);
          if (!url) throw new Error('no source');
          const body = Buffer.from(await (await get(url)).arrayBuffer());
          if (set.ext === 'svg' && /<script|\son[a-z]+\s*=/i.test(body.toString('utf8'))) throw new Error('unexpected script in svg');
          if (set.ext === 'webp') large.push([file, body]);
          else writeFileSync(file, body);
          keys.push(key);
          fetched++;
        } catch (err) {
          missing.push(`${set.id} ${e} ${err.message}`);
        }
      }),
      6,
    );
    toWebp(large.map(([, body]) => body)).forEach((body, i) => writeFileSync(large[i][0], body));
    manifest[set.id] = keys.sort();
  }),
);

const sorted = Object.fromEntries(SETS.map((s) => [s.id, manifest[s.id]]));
writeFileSync('src/lib/symbol-manifest.json', JSON.stringify(sorted, null, 0).replace(/\],/g, '],\n') + '\n');
console.log(`${emoji.length} emoji, ${fetched} files fetched`);
for (const s of SETS) console.log(`  ${s.id.padEnd(17)} ${manifest[s.id].length}/${emoji.length}`);
if (missing.length) console.log(`missing:\n  ${missing.join('\n  ')}`);
