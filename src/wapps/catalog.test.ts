import { describe, expect, it, vi } from 'vitest';
import { createZip } from '../modules/zip';
import { isOlderWapp, parseWappsCatalog, verifyCatalogPackage, wappFromStoreLink, wappStoreUrl } from './catalog';
import { parseMiniAppsState, canInstallWebWapp } from '../modules/miniAppsStore';

const manifest = { schemaVersion: 1, id: 'study-timer', version: '1.2.3', name: { en: 'Study Timer' }, entry: 'app.html' };
const example = {
  manifest,
  category: 'focus',
  preview: 'previews/study-timer-1.2.3.png',
  file: 'packages/study-timer-1.2.3.wapp',
  bytes: 42,
  sha256: 'a'.repeat(64),
  bundled: true,
};

describe('Wapps Store catalog', () => {
  it('rejects invalid metadata, duplicate IDs, unsafe paths and oversized packages', () => {
    expect(parseWappsCatalog([example])[0]).toMatchObject({ manifest, bundled: true, official: false });
    expect(() => parseWappsCatalog([{ ...example, file: '../study-timer.wapp' }])).toThrow();
    expect(() => parseWappsCatalog([{ ...example, bytes: 2_000_001 }])).toThrow();
    expect(() => parseWappsCatalog([example, example])).toThrow();
    expect(() => parseWappsCatalog([{ ...example, sha256: 'wrong' }])).toThrow();
  });

  it('verifies the package size, checksum and identity before import', async () => {
    const enc = new TextEncoder();
    const bytes = new Uint8Array(
      createZip([
        { name: 'manifest.json', data: enc.encode(JSON.stringify(manifest)) },
        { name: 'app.html', data: enc.encode('<h1>Study Timer</h1>') },
      ]),
    );
    const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
    const [entry] = parseWappsCatalog([{ ...example, bytes: bytes.length, sha256 }]);
    await expect(verifyCatalogPackage(entry, bytes)).resolves.toMatchObject({ manifest });
    await expect(verifyCatalogPackage(entry, bytes.subarray(0, -1))).rejects.toThrow(/size/i);
    await expect(verifyCatalogPackage({ ...entry, sha256: example.sha256 }, bytes)).rejects.toThrow(/checksum/i);
    await expect(verifyCatalogPackage({ ...entry, manifest: { ...entry.manifest, version: '1.2.4' } }, bytes)).rejects.toThrow(/match/i);
  });

  it('only accepts scanned links to an entry on this store', () => {
    const root = wappStoreUrl('', 'https://example.test/homewally/');
    expect(root.href).toBe('https://example.test/homewally/wapps/');
    expect(wappFromStoreLink('https://example.test/homewally/wapps/study-timer/', root)).toBe('study-timer');
    expect(wappFromStoreLink('https://elsewhere.test/homewally/wapps/study-timer/', root)).toBeNull();
    expect(wappFromStoreLink('https://example.test/homewally/wapps/packages/study-timer.wapp', root)).toBeNull();
    expect(wappFromStoreLink('invalid text', root)).toBeNull();
  });

  it('keeps catalog installs separate from imported files and blocks catalog downgrades', () => {
    const entry = parseWappsCatalog([example])[0];
    const [installed] = parseMiniAppsState({ installed: [{ manifest, source: 'catalog' }] }).installed;
    expect(installed).toMatchObject({ source: 'catalog', grantedPermissions: ['storage'] });
    expect(canInstallWebWapp(installed, entry.manifest)).toBe(false);
    expect(canInstallWebWapp(installed, { ...entry.manifest, version: '1.2.2' }, 'catalog')).toBe(false);
    expect(canInstallWebWapp(installed, { ...entry.manifest, version: '1.2.4' }, 'catalog')).toBe(true);
    expect(isOlderWapp('1.10.0', '1.2.0')).toBe(false);
    expect(isOlderWapp('invalid', '1.2.0')).toBe(false);
  });

  it('allows cancellation when downloading a catalog package', async () => {
    const { downloadCatalogWapp } = await import('./catalog');
    const signal = AbortSignal.abort();
    vi.stubGlobal('document', { baseURI: 'https://example.test/homewally/' });
    const fetch = vi.fn().mockRejectedValue(signal.reason);
    vi.stubGlobal('fetch', fetch);
    try {
      await expect(downloadCatalogWapp(parseWappsCatalog([example])[0], signal)).rejects.toThrow();
      expect(fetch).toHaveBeenCalledWith(new URL('https://example.test/homewally/wapps/packages/study-timer-1.2.3.wapp'), {
        signal,
        redirect: 'error',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
