// Run from the repository root. No app build, server or network needed for the resulting file.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const root = 'docs/wapp-layout';
const read = (path) => readFileSync(path, 'utf8');
const source = read(join(root, 'examples.ts')) + read(join(root, 'patterns.tsx'));
const art = {};
for (const dir of ['public/symbols/fluent-3d', 'public/weather-icons/fluent-3d']) {
  for (const name of readdirSync(dir)) {
    const code = name.replace(/\.png$/, '');
    if (source.includes("'" + code + "'")) art[code] = 'data:image/png;base64,' + readFileSync(join(dir, name)).toString('base64');
  }
}
const result = await build({
  configFile: false,
  publicDir: false,
  plugins: [react()],
  define: { EMBEDDED_ART: JSON.stringify(art), 'process.env.NODE_ENV': '"production"' },
  build: { write: false, assetsInlineLimit: Infinity, lib: { entry: join(root, 'studio.tsx'), formats: ['iife'], name: 'Studio' } },
});
const output = result[0].output;
const js = output.find((entry) => entry.type === 'chunk').code;
const css = output.find((entry) => entry.fileName.endsWith('.css')).source;
const notices = ['HomeWally', '@fontsource-variable-plus-jakarta-sans', 'react', 'react-dom', 'scheduler', 'fluentui-emoji']
  .map((name) => read('public/notices/' + name + '.txt'))
  .join('\n');
const html = read(join(root, 'index.html'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script[^>]+><\/script>/,
    () =>
      '<script>' +
      js.replaceAll('</script', '<\\/script') +
      '</script><template>' +
      notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template>',
  );
const dir = 'node_modules/.cache/wapp-layout';
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'HomeWally.html'), html);
