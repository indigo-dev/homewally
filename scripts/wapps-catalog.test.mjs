import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readWapps } from './wapps-catalog.mjs';
import { packWapp } from './pack-wapp.mjs';

it('builds the same Study Timer package from the catalog and independent packer', () => {
  const [{ entry, archive }] = readWapps('wapps');
  expect(entry).toMatchObject({ official: true, bundled: true, manifest: { id: 'study-timer' } });
  expect(entry.preview).toBe(`previews/study-timer-${entry.manifest.version}.jpg`);
  expect(entry.bytes).toBe(archive.byteLength);
  expect(packWapp('wapps/study-timer').archive).toEqual(archive);
});

it('ignores existing package files and rejects an oversized catalog submission', () => {
  const root = mkdtempSync(join(tmpdir(), 'homewally-catalog-'));
  try {
    cpSync('wapps', root, { recursive: true });
    const dir = join(root, 'study-timer');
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
