import { describe, expect, it, vi } from 'vitest';
import { parseManifest } from '../modules/manifest';
import { activateBundledWapp, installMiniAppPackage, loadMiniAppFiles, miniAppsStore, parseMiniAppsState } from '../modules/miniAppsStore';
import { bundledWapp, downloadCatalogWapp, loadBundledWapp, parseWappsCatalog } from './catalog';

vi.mock('../native/launcher', () => ({ isNative: true }));
vi.mock('virtual:wapps-bundled-catalog', () => ({
  default: [
    {
      manifest: { schemaVersion: 1, id: 'study-timer', version: '1.2.3', name: 'Study Timer' },
      category: 'focus',
      file: 'packages/study-timer-1.2.3.wapp',
      preview: 'previews/study-timer-1.2.3.png',
      sha256: 'a'.repeat(64),
      bytes: 512,
      bundled: true,
    },
  ],
}));

vi.mock('./catalog', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./catalog')>()),
  loadBundledWapp: vi.fn(),
}));

describe('native Wapps policy', () => {
  const manifest = parseManifest({ schemaVersion: 1, id: 'study-timer', version: '0.1.0', name: 'Old name', permissions: ['network'] });

  it('rejects catalog downloads, file installs and all previous external packages', async () => {
    await expect(downloadCatalogWapp(bundledWapp('study-timer')!, new AbortController().signal)).rejects.toThrow(/bundled/i);
    await expect(installMiniAppPackage(manifest, new Map(), ['storage'])).rejects.toThrow(/bundled/i);
    expect(parseMiniAppsState({ installed: [{ manifest }, { manifest, source: 'catalog' }] }).installed).toEqual([]);
    await expect(activateBundledWapp('unknown', [])).rejects.toThrow();
  });

  it('loads the real bundle metadata instead of trusting an old backup manifest', () => {
    const { installed } = parseMiniAppsState({ installed: [{ manifest, source: 'bundled', grantedPermissions: ['network'] }] });
    expect(installed).toEqual([
      expect.objectContaining({
        source: 'bundled',
        grantedPermissions: ['storage'],
        manifest: expect.objectContaining({ version: '1.2.3', name: 'Study Timer' }),
      }),
    ]);
  });

  it('activates and opens a bundled package without using IndexedDB', async () => {
    const files = new Map([['app.html', new TextEncoder().encode('<p>Study Timer</p>')]]);
    const catalogEntry = bundledWapp('study-timer')!;
    expect(parseWappsCatalog([catalogEntry])[0].bundled).toBe(true);
    vi.mocked(loadBundledWapp).mockResolvedValueOnce(null).mockResolvedValue({ manifest: catalogEntry.manifest, files, totalBytes: 42 });
    await expect(activateBundledWapp('unknown', [])).rejects.toThrow();
    await activateBundledWapp('study-timer', ['storage', 'network']);
    expect(miniAppsStore.get().installed[0]).toMatchObject({ source: 'bundled', grantedPermissions: ['storage'] });
    await expect(loadMiniAppFiles('study-timer')).resolves.toEqual(files);
  });
});
