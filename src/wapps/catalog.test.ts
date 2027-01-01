import { describe, expect, it, vi } from 'vitest';
import { createZip } from '../modules/zip';

const sampleFixture = vi.hoisted(() => {
  const manifest = {
    schemaVersion: 1,
    id: 'sample-wapp',
    version: '1.0.0',
    name: { de: 'Beispiel-Wapp', en: 'Sample Wapp' },
    description: { de: 'Test-Wapp', en: 'Sample Wapp' },
    icon: '🧩',
    author: 'HomeWally',
    entry: 'app.html',
    permissions: ['storage', 'family:read'],
    widget: { title: { de: 'Beispiel', en: 'Sample' }, sizes: ['s', 'm'] },
  };
  return { manifest };
});

vi.mock('virtual:wapps-bundled-catalog', async () => {
  const { createZip: zip } = await import('../modules/zip');
  const enc = new TextEncoder();
  const bytes = zip([
    { name: 'manifest.json', data: enc.encode(JSON.stringify(sampleFixture.manifest)) },
    { name: 'app.html', data: enc.encode('<!doctype html><html><body>Sample</body></html>') },
  ]);
  return {
    default: [
      {
        manifest: sampleFixture.manifest,
        official: true,
        category: 'focus',
        preview: 'previews/sample-wapp-1.0.0.jpg',
        bytes: bytes.byteLength,
      },
    ],
  };
});

vi.mock('virtual:wapps-bundled-archives', async () => {
  const { createZip: zip } = await import('../modules/zip');
  const enc = new TextEncoder();
  const bytes = zip([
    { name: 'manifest.json', data: enc.encode(JSON.stringify(sampleFixture.manifest)) },
    { name: 'app.html', data: enc.encode('<!doctype html><html><body>Sample</body></html>') },
  ]);
  const b64 = btoa(String.fromCharCode(...bytes));
  return {
    default: {
      'sample-wapp': async () => ({ default: b64 }),
    },
  };
});
void createZip;

import {
  installBundledWapp,
  loadMiniAppFiles,
  miniAppsStore,
  parseMiniAppsState,
  updateBundledWappPermissions,
} from '../modules/miniAppsStore';
import { catalogModules, demoTarget, isCoreCatalogModule } from './builtInCatalog';
import {
  bundledCatalog,
  loadBundledWapp,
  parseWappsCatalog,
  publicDesignUrl,
  publicWappUrl,
  wappDemoUrl,
  wappTryUrl,
  wappStoreUrl,
} from './catalog';
import { filterWappEntries, installedWappsInOrder, readWappEntries } from './entries';
import { benefitsOf, pitchOf } from './entries';
import { hasTile, isOnOverview, putOnOverview } from './homeTile';
import { dashboardLayout, pagesOf } from '../lib/dashboard';
import { windowDisplay, connectionOf, integrations, shelves, storeCatalog } from './discovery';
import { activateDesign, installDesign, isDesignCore, readDesignEntries, uninstallDesign } from './designs';
import { configStore } from '../lib/config';
import { externalWappIconName } from '../components/Icon';

describe('included Wapps', () => {
  const sample = bundledCatalog.find(({ manifest }) => manifest.id === 'sample-wapp')!;

  it('has a real cover for every built-in Wapp (including core Wapps and timer)', () => {
    const covers = Object.keys(import.meta.glob('/wapps/_covers/*.jpg'))
      .map((path) => path.split('/').pop()!.replace('.jpg', ''))
      .sort();
    expect(covers).toContain('timer');
    expect(covers).toEqual([...catalogModules].sort());
  });

  it('has a matching cover for every store design', () => {
    const covers = Object.keys(import.meta.glob('/wapps/_covers/designs/*.jpg'));
    expect(covers.sort()).toEqual(
      readDesignEntries()
        .map(({ id }) => `/wapps/_covers/designs/${id}.jpg`)
        .sort(),
    );
  });

  it('rejects invalid metadata, duplicate IDs, unsafe cover paths and oversized packages', () => {
    expect(sample.manifest).toMatchObject({ id: 'sample-wapp' });
    expect(() => parseWappsCatalog([{ ...sample, preview: '../sample-wapp.jpg' }])).toThrow();
    expect(() => parseWappsCatalog([{ ...sample, bytes: 2_000_001 }])).toThrow();
    expect(() => parseWappsCatalog([sample, sample])).toThrow();
  });

  it('installs the included package locally and does not change the install date when editing permissions', async () => {
    miniAppsStore.restore(undefined);
    await expect(loadBundledWapp('unknown')).resolves.toBeNull();
    await expect(installBundledWapp('unknown', [])).rejects.toThrow();
    updateBundledWappPermissions('sample-wapp', []);
    expect(miniAppsStore.get().installed).toEqual([]);
    await installBundledWapp('sample-wapp', ['storage', 'network']);
    const installedAt = miniAppsStore.get().installed[0].installedAt;
    await Promise.all([installBundledWapp('sample-wapp', []), installBundledWapp('sample-wapp', [])]);
    updateBundledWappPermissions('sample-wapp', ['network']);
    expect(miniAppsStore.get().installed).toHaveLength(1);
    expect(miniAppsStore.get().installed[0].installedAt).toBe(installedAt);
    expect(miniAppsStore.get().installed[0]).toMatchObject({ source: 'bundled', enabled: true, grantedPermissions: ['storage'] });
    const files = await loadMiniAppFiles('sample-wapp');
    expect(files?.has(sample.manifest.entry)).toBe(true);
  });

  it('combines installed, text and category filters and orders only installed Wapps', () => {
    const entries = readWappEntries();
    const installed = new Set(['finance', 'miniapp:sample-wapp'] as const);
    const timer = entries.find((e) => e.id === 'timer')!;
    expect(filterWappEntries(entries, timer.tagline!, '')).toEqual([timer]);
    expect(filterWappEntries(entries, '', '')).toEqual(entries);
    expect(filterWappEntries(entries, '', '', installed, 'all')).toEqual(entries);
    expect(filterWappEntries(entries, '', '', installed, 'notInstalled')).toEqual(
      entries.filter((entry) => !['sample-wapp', 'finance'].includes(entry.id)),
    );
    expect(filterWappEntries(entries, 'sample wapp', 'focus', installed, 'notInstalled')).toEqual([]);
    expect(filterWappEntries(entries, '', '', new Set())).toEqual([]);
    expect(filterWappEntries(entries, '', '', installed).map(({ id }) => id)).toEqual(['sample-wapp', 'finance']);
    expect(filterWappEntries(entries, ' HOMEWALLY ', 'family', installed).map(({ id }) => id)).toEqual(['finance']);
    expect(filterWappEntries(entries, 'no matching Wapp', 'family', installed)).toEqual([]);
    expect(installedWappsInOrder(entries, installed, ['dashboard', 'finance', 'calendar', 'finance']).map(({ id }) => id)).toEqual([
      'finance',
      'sample-wapp',
    ]);
  });

  it('migrates catalog installs and legacy study-timer installs while dropping unrelated external code', () => {
    const legacy = { ...sample.manifest, version: '1.0.0', permissions: ['network'] };
    const external = { ...legacy, id: 'external-test' };
    const { installed, builtInEnabled } = parseMiniAppsState({
      installed: [
        { manifest: legacy, source: 'catalog', grantedPermissions: ['network'] },
        { manifest: { schemaVersion: 1, id: 'study-timer', version: '2.0.0', name: 'Timer' }, source: 'bundled' },
        { manifest: external },
      ],
    });
    expect(builtInEnabled.timer).toBe(true);
    expect(installed).toEqual([
      expect.objectContaining({
        manifest: sample.manifest,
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
    expect(publicWappUrl('timer').href).toBe('https://indigo-dev.github.io/homewally/wapps/timer/');
    expect(publicDesignUrl('clear').href).toBe('https://indigo-dev.github.io/homewally/wapps/designs/clear/');
    expect(wappDemoUrl('pinboard').href).toBe('https://indigo-dev.github.io/homewally/demo/?wapp=pinboard');
    expect(wappDemoUrl('timer', 'https://example.test/homewally/').href).toBe('https://example.test/homewally/demo/?wapp=timer');
    expect(wappTryUrl('timer', 'dark', 'https://localhost/').href).toBe('https://localhost/demo/index.html?wapp=timer&embed=1&mode=dark');
    expect(wappStoreUrl('previews/built-in/timer.jpg', 'https://example.test/homewally/').href).toBe(
      'https://example.test/homewally/wapps/previews/built-in/timer.jpg',
    );
  });

  it('covers every category once and only lists the Android launcher on supported devices or the public site', () => {
    const entries = readWappEntries();
    expect(shelves).toEqual(['family', 'home', 'focus', 'utilities']);
    expect(entries.every((e) => shelves.includes(e.category))).toBe(true);
    expect(storeCatalog(entries, false, false)).toEqual(entries.filter((e) => e.id !== 'apps'));
    expect(storeCatalog(entries, false, true)).toEqual(entries);
    expect(storeCatalog(entries, true, false)).toEqual(entries);
  });

  it('shows only missing Wapps in the window, everyday ones first and another one each day', () => {
    const entries = readWappEntries();
    const ids = (installed: Parameters<typeof windowDisplay>[1], day = 0) => windowDisplay(entries, installed, day).map((e) => e.id);
    expect(ids(new Set()).slice(0, 3)).toEqual(['shopping', 'pinboard', 'meals']);
    expect(ids(new Set(), 1)[0]).toBe('pinboard');
    expect(ids(new Set(['shopping']))[0]).toBe('pinboard');
    for (const day of [0, 5, 20_454]) expect([...ids(new Set(), day)].sort()).toEqual(entries.map((e) => e.id).sort());
    expect(ids(new Set(entries.map((e) => e.module)))).toEqual([]);
    expect(windowDisplay([], new Set(), 3)).toEqual([]);
  });

  it('tells for every Wapp what it is good for and whether it needs a connection', () => {
    for (const entry of readWappEntries()) {
      expect(pitchOf(entry)).not.toContain('wappsStore');
      if (!entry.pack) expect(benefitsOf(entry).length).toBeGreaterThan(1);
    }
    const net = (id: string) => connectionOf(readWappEntries().find((e) => e.id === id)!);
    expect([net('weather'), net('waste'), net('timer'), net('sample-wapp')]).toEqual(['always', 'some', 'none', 'none']);
  });

  it('puts one tile on the overview and never a second one', () => {
    dashboardLayout.restore([]);
    const entry = (id: string) => readWappEntries().find((e) => e.id === id)!;
    const id = putOnOverview(entry('waste'));
    expect(pagesOf()[0].widgets).toEqual([{ id, type: 'waste', size: 'm' }]);
    expect(isOnOverview(entry('waste'))).toBe(true);
    expect(putOnOverview(entry('waste'))).toBeUndefined();
    putOnOverview(entry('sample-wapp'));
    expect(pagesOf()[0].widgets[1]).toMatchObject({ type: 'miniapp', miniAppId: 'sample-wapp' });
    expect(hasTile(entry('dashboard'))).toBe(false);
    dashboardLayout.restore(undefined);
  });

  it('labels integrations and limits temporary demo links to built-in web modules', () => {
    const entries = readWappEntries();
    const labels = (id: string) => integrations(entries.find((e) => e.id === id)!);
    expect(labels('pinboard')).toEqual(['widget', 'calendar', 'sync', 'voice']);
    expect(labels('cycle')).not.toContain('sync');
    expect(labels('weather')).not.toContain('calendar');
    expect(labels('sample-wapp')).toEqual(['widget']);
    for (const id of [null, '', 'apps', 'dashboard', 'calendar', 'myday', 'sample-wapp', 'miniapp:sample-wapp', 'unknown', '__proto__'])
      expect(demoTarget(id)).toBeUndefined();
    for (const id of catalogModules.filter((id) => !isCoreCatalogModule(id))) expect(demoTarget(id)).toBe(id);
  });

  it('uses consistent external Wapp icons', () => {
    expect(externalWappIconName('study-timer')).toBe('timer');
    expect(externalWappIconName('custom-app')).toBe('miniApps');
  });

  it('manages HomeWally Store designs with wally as core default and 2-step install/activate lifecycle', () => {
    configStore.restore(undefined);
    const designs = readDesignEntries();
    expect(designs).toHaveLength(8);
    expect(isDesignCore('wally')).toBe(true);
    expect(isDesignCore('clear')).toBe(false);
    expect(configStore.get().settings.installedStyles).toEqual(['wally']);
    expect(configStore.get().settings.style).toBe('wally');

    // Installing a design adds it without activating immediately (2-click flow)
    installDesign('clear');
    expect(configStore.get().settings.installedStyles).toEqual(['wally', 'clear']);
    expect(configStore.get().settings.style).toBe('wally');

    // Second click activates it
    activateDesign('clear');
    expect(configStore.get().settings.style).toBe('clear');

    // Uninstalling active design falls back to wally; core wally cannot be uninstalled
    uninstallDesign('clear');
    expect(configStore.get().settings.installedStyles).toEqual(['wally']);
    expect(configStore.get().settings.style).toBe('wally');
    uninstallDesign('wally');
    expect(configStore.get().settings.installedStyles).toEqual(['wally']);
  });
});
