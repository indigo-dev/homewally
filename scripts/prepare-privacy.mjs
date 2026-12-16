import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Keep the signed app's offline notice and the public copy identical.
const dir = 'hosting/privacy';
const files = new Map([
  ['index.html', 'public/privacy.html'],
  ['icon.svg', 'public/icon.svg'],
]);
mkdirSync(dir, { recursive: true });
for (const file of readdirSync(dir, { withFileTypes: true })) {
  if (!file.isFile() || !files.has(file.name)) throw new Error('Unexpected privacy hosting content. Refusing deployment.');
}
for (const [name, source] of files) copyFileSync(source, join(dir, name));
