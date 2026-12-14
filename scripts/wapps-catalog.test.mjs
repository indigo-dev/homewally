import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readWapps } from './wapps-catalog.mjs';
import { packWapp } from './pack-wapp.mjs';

function makeTempCatalog() {
  const root = mkdtempSync(join(tmpdir(), 'homewally-catalog-'));
  cpSync('wapps', root, { recursive: true });
  const dir = join(root, 'sample-wapp');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'manifest.json'),
    JSON.stringify({
      schemaVersion: 1,
      id: 'sample-wapp',
      version: '1.0.0',
      name: { de: 'Beispiel-Wapp', en: 'Sample Wapp' },
      description: { de: 'Test-Paket', en: 'Sample package' },
      icon: '🧩',
      author: 'HomeWally',
      category: 'focus',
      preview: 'preview.jpg',
      entry: 'app.html',
      permissions: ['storage'],
    }),
  );
  writeFileSync(join(dir, 'app.html'), '<!doctype html><html><body>Sample</body></html>');
  writeFileSync(join(dir, 'preview.jpg'), Buffer.from([255, 216, 255, 224, 0, 16]));
  writeFileSync(join(root, 'catalog.json'), JSON.stringify({ official: ['sample-wapp'] }));
  return { root, dir };
}

it('reads the live catalog cleanly and builds identical packages from catalog and independent packer', () => {
  expect(Array.isArray(readWapps('wapps'))).toBe(true);
  const { root, dir } = makeTempCatalog();
  try {
    const [{ entry, archive }] = readWapps(root);
    expect(entry).toMatchObject({ official: true, manifest: { id: 'sample-wapp' } });
    expect(entry.preview).toBe('previews/sample-wapp-1.0.0.jpg');
    expect(entry.bytes).toBe(archive.byteLength);
    expect(packWapp(dir).archive).toEqual(archive);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

it('ignores existing package files and rejects an oversized catalog submission', () => {
  const { root, dir } = makeTempCatalog();
  try {
    writeFileSync(join(dir, 'legacy.WMA'), Buffer.alloc(100));
    writeFileSync(join(dir, 'next.wapp'), Buffer.alloc(100));
    expect(packWapp(dir).files.map(({ name }) => name)).not.toContain('legacy.WMA');
    expect(packWapp(dir).files.map(({ name }) => name)).not.toContain('next.wapp');
    writeFileSync(join(dir, 'too-big.dat'), Buffer.alloc(2_000_001));
    expect(() => readWapps(root)).toThrow(/2 MB/);
  } finally {
    // The test only removes its own directory returned by mkdtempSync.
    rmSync(root, { force: true, recursive: true });
  }
});

it('refuses to bundle an unapproved package even when its manifest is valid', () => {
  const { root } = makeTempCatalog();
  try {
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ official: [] }));
    expect(() => readWapps(root)).toThrow(/not approved/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
