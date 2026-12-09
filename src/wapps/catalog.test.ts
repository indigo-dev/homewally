import { describe, expect, it } from 'vitest';
import {
  installBundledWapp,
  loadMiniAppFiles,
  miniAppsStore,
  parseMiniAppsState,
  updateBundledWappPermissions,
} from '../modules/miniAppsStore';
import { catalogModules } from './builtInCatalog';
import { bundledCatalog, loadBundledWapp, parseWappsCatalog, publicWappUrl, wappStoreUrl } from './catalog';
import { filterWappEntries, installedWappsInOrder, readWappEntries } from './entries';
import { installProgressAt, randomInstallDurationMs } from './WappsStore';
import { externalWappIconName } from '../components/Icon';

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

  it('installs the included package locally and does not change the install date when editing permissions', async () => {
    miniAppsStore.restore(undefined);
    await expect(loadBundledWapp('unknown')).resolves.toBeNull();
    await expect(installBundledWapp('unknown', [])).rejects.toThrow();
    updateBundledWappPermissions('study-timer', []);
    expect(miniAppsStore.get().installed).toEqual([]);
    await installBundledWapp('study-timer', ['storage', 'network']);
    const installedAt = miniAppsStore.get().installed[0].installedAt;
    await Promise.all([installBundledWapp('study-timer', []), installBundledWapp('study-timer', [])]);
    updateBundledWappPermissions('study-timer', ['network']);
    expect(miniAppsStore.get().installed).toHaveLength(1);
    expect(miniAppsStore.get().installed[0].installedAt).toBe(installedAt);
    expect(miniAppsStore.get().installed[0]).toMatchObject({ source: 'bundled', enabled: true, grantedPermissions: ['storage'] });
    const files = await loadMiniAppFiles('study-timer');
    expect(files?.has(study.manifest.entry)).toBe(true);
  });

  it('combines installed, text and category filters and orders only installed Wapps', () => {
    const entries = readWappEntries();
    const installed = new Set(['finance', 'miniapp:study-timer'] as const);
    expect(filterWappEntries(entries, '', '')).toEqual(entries);
    expect(filterWappEntries(entries, '', '', installed, 'all')).toEqual(entries);
    expect(filterWappEntries(entries, '', '', installed, 'notInstalled')).toEqual(
      entries.filter((entry) => !['study-timer', 'finance'].includes(entry.id)),
    );
    expect(filterWappEntries(entries, 'study timer', 'focus', installed, 'notInstalled')).toEqual([]);
    expect(filterWappEntries(entries, '', '', new Set())).toEqual([]);
    expect(filterWappEntries(entries, '', '', installed).map(({ id }) => id)).toEqual(['study-timer', 'finance']);
    expect(filterWappEntries(entries, ' HOMEWALLY ', 'family', installed).map(({ id }) => id)).toEqual(['finance']);
    expect(filterWappEntries(entries, 'no matching Wapp', 'family', installed)).toEqual([]);
    expect(installedWappsInOrder(entries, installed, ['dashboard', 'finance', 'calendar', 'finance']).map(({ id }) => id)).toEqual([
      'finance',
      'study-timer',
    ]);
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

  it('computes randomized install durations, smooth progress, and consistent external Wapp icons', () => {
    expect(randomInstallDurationMs(() => 0)).toBeGreaterThanOrEqual(1000);
    expect(randomInstallDurationMs(() => 1)).toBeLessThanOrEqual(2500);
    expect(randomInstallDurationMs(() => 0.5)).toBeGreaterThan(randomInstallDurationMs(() => 0));
    expect(installProgressAt(0, 1500)).toBe(0);
    expect(installProgressAt(750, 1500)).toBeGreaterThan(50);
    expect(installProgressAt(750, 1500)).toBeLessThan(100);
    expect(installProgressAt(1500, 1500)).toBe(100);
    expect(externalWappIconName('study-timer')).toBe('timer');
    expect(externalWappIconName('custom-app')).toBe('miniApps');
  });
});
