import { describe, expect, it } from 'vitest';
import { activateBundledWapp, loadMiniAppFiles, miniAppsStore, parseMiniAppsState } from '../modules/miniAppsStore';
import { catalogModules } from './builtInCatalog';
import { bundledCatalog, loadBundledWapp, parseWappsCatalog, publicWappUrl, wappStoreUrl } from './catalog';

describe('included Wapps', () => {
  const study = bundledCatalog.find(({ manifest }) => manifest.id === 'study-timer')!;

  it('has a real cover for every built-in Wapp', () => {
    const covers = Object.keys(import.meta.glob('/wapps/_covers/*.jpg'))
      .map((path) => path.split('/').pop()!.replace('.jpg', ''))
      .sort();
    expect(covers).toEqual([...catalogModules].sort());
  });

  it('rejects invalid metadata, duplicate IDs, unsafe cover paths and oversized packages', () => {
    expect(study.manifest).toMatchObject({ id: 'study-timer' });
    expect(() => parseWappsCatalog([{ ...study, preview: '../study-timer.jpg' }])).toThrow();
    expect(() => parseWappsCatalog([{ ...study, bytes: 2_000_001 }])).toThrow();
    expect(() => parseWappsCatalog([study, study])).toThrow();
  });

  it('activates the included package without fetching or opening IndexedDB', async () => {
    await expect(loadBundledWapp('unknown')).resolves.toBeNull();
    await expect(activateBundledWapp('unknown', [])).rejects.toThrow();
    await activateBundledWapp('study-timer', ['storage', 'network']);
    expect(miniAppsStore.get().installed[0]).toMatchObject({ source: 'bundled', enabled: true, grantedPermissions: ['storage'] });
    const files = await loadMiniAppFiles('study-timer');
    expect(files?.has(study.manifest.entry)).toBe(true);
  });

  it('migrates catalog installs and leaves unrelated external code out of the app', () => {
    const legacy = { ...study.manifest, version: '1.0.0', permissions: ['network'] };
    const external = { ...legacy, id: 'external-test' };
    const { installed } = parseMiniAppsState({
      installed: [{ manifest: legacy, source: 'catalog', grantedPermissions: ['network'] }, { manifest: external }],
    });
    expect(installed).toEqual([
      expect.objectContaining({
        manifest: study.manifest,
        source: 'bundled',
        enabled: true,
        grantedPermissions: ['storage'],
      }),
    ]);
    expect(parseMiniAppsState({ installed: [{ manifest: legacy }] }).installed[0]).toMatchObject({
      enabled: false,
      grantedPermissions: ['storage'],
    });
  });

  it('shares the public preview and resolves local cover URLs under the app base', () => {
    expect(publicWappUrl('study-timer').href).toBe('https://indigo-dev.github.io/homewally/wapps/study-timer/');
    expect(wappStoreUrl('previews/built-in/study.jpg', 'https://example.test/homewally/').href).toBe(
      'https://example.test/homewally/wapps/previews/built-in/study.jpg',
    );
  });
});
