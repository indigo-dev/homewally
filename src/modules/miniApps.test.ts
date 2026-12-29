import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { isAllowedMiniAppUrl, parseManifest, pickLocalized, sanitizeArchivePath } from './manifest';
import { buildSrcDocHtml, parseWappPackage } from './package';
import { createZip, readZip } from './zip';

const encoder = new TextEncoder();

const sampleBundled = vi.hoisted(() => ({
  manifest: {
    schemaVersion: 1,
    id: 'sample-wapp',
    version: '1.0.0',
    name: { de: 'Beispiel', en: 'Sample' },
    description: { de: 'Test', en: 'Test' },
    icon: '🧩',
    author: 'HomeWally',
    entry: 'app.html',
    permissions: ['storage', 'family:read'],
    widget: { title: { de: 'Beispiel', en: 'Sample' }, sizes: ['s', 'm'] },
  },
}));

vi.mock('virtual:wapps-bundled-catalog', async () => {
  const { createZip: zip } = await import('./zip');
  const enc = new TextEncoder();
  const bytes = zip([
    { name: 'manifest.json', data: enc.encode(JSON.stringify(sampleBundled.manifest)) },
    { name: 'app.html', data: enc.encode('<!doctype html><html><body>Sample</body></html>') },
  ]);
  return {
    default: [
      {
        manifest: sampleBundled.manifest,
        official: true,
        category: 'focus',
        preview: 'previews/sample-wapp-1.0.0.jpg',
        bytes: bytes.byteLength,
      },
    ],
  };
});

vi.mock('virtual:wapps-bundled-archives', async () => {
  const { createZip: zip } = await import('./zip');
  const enc = new TextEncoder();
  const bytes = zip([
    { name: 'manifest.json', data: enc.encode(JSON.stringify(sampleBundled.manifest)) },
    { name: 'app.html', data: enc.encode('<!doctype html><html><body>Sample</body></html>') },
  ]);
  const b64 = btoa(String.fromCharCode(...bytes));
  return {
    default: {
      'sample-wapp': async () => ({ default: b64 }),
    },
  };
});

describe('HomeWally Wapps manifest & constraints', () => {
  it('validates valid manifests and strips unsafe hosts or invalid permissions', () => {
    const manifest = parseManifest({
      schemaVersion: 1,
      id: 'smart-home',
      version: '1.2.0',
      name: { de: 'Zuhause', en: 'Smart Home' },
      icon: '🏡',
      entry: './app.html',
      hasSettings: true,
      permissions: ['family:read', 'network', 'root:hack'],
      allowedHosts: ['*', 'https://homeassistant.local:8123/api', '*.myhome.internal'],
      widget: { title: 'Temperatur', sizes: ['s', 'm', 'xl'] },
    });

    expect(manifest.id).toBe('smart-home');
    expect(manifest.entry).toBe('app.html');
    expect(manifest.hasSettings).toBe(true);
    expect(manifest.permissions).toEqual(['storage', 'family:read', 'network']);
    expect(manifest.allowedHosts).toEqual(['homeassistant.local:8123', '*.myhome.internal']);
    // xl is excluded for third-party mini-app widgets to protect dashboard density
    expect(manifest.widget?.sizes).toEqual(['s', 'm']);
    expect(pickLocalized(manifest.name, '', 'de')).toBe('Zuhause');
    expect(pickLocalized(manifest.name, '', 'en')).toBe('Smart Home');
  });

  it('rejects malformed ids, traversal paths, and unlisted network targets', () => {
    expect(() => parseManifest({ schemaVersion: 1, id: 'Bad Id!', name: 'X' })).toThrow();
    expect(() => parseManifest({ schemaVersion: 1, id: 'good-id', name: 'X', entry: '../evil.html' })).toThrow();
    expect(sanitizeArchivePath('../secret')).toBeNull();
    expect(sanitizeArchivePath('/abs/path')).toBeNull();
    expect(sanitizeArchivePath('assets/pic.png')).toBe('assets/pic.png');

    expect(isAllowedMiniAppUrl('http://homeassistant.local:8123/api/states', ['homeassistant.local:8123'])).toBe(true);
    expect(isAllowedMiniAppUrl('https://sub.myhome.internal/v1', ['*.myhome.internal'])).toBe(true);
    expect(isAllowedMiniAppUrl('https://evil.example.org/steal', ['homeassistant.local:8123'])).toBe(false);
    expect(isAllowedMiniAppUrl('javascript:alert(1)', ['*'])).toBe(false);
  });
});

describe('HomeWally .wapp ZIP archive & sandboxed HTML builder', () => {
  it('packs, reads, validates, and builds a CSP-protected srcdoc bundle', async () => {
    const zipBytes = createZip([
      {
        name: 'manifest.json',
        data: encoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            id: 'study-timer',
            version: '1.0.0',
            name: { de: 'Lernzeit', en: 'Study Timer' },
            icon: '⏱️',
            entry: 'app.html',
            permissions: ['family:read'],
            widget: { sizes: ['s', 'm'] },
          }),
        ),
      },
      {
        name: 'app.html',
        data: encoder.encode(
          '<!doctype html><html><head><link rel="stylesheet" href="app.css"></head><body><img src="assets/dot.svg"><script src="app.js"></script></body></html>',
        ),
      },
      { name: 'app.css', data: encoder.encode('body { color: var(--text); }') },
      { name: 'app.js', data: encoder.encode('window.HomeWally.widget.update({ metric: "25", unit: "min" });') },
      { name: 'assets/dot.svg', data: encoder.encode('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"></svg>') },
    ]);

    const unzipped = await readZip(zipBytes);
    expect(unzipped.size).toBe(5);

    const pkg = await parseWappPackage(zipBytes);
    expect(pkg.manifest.id).toBe('study-timer');

    const html = buildSrcDocHtml(pkg.manifest, pkg.files, 'ch-test', {
      style: 'wally',
      mode: 'dark',
      language: 'de',
      fontFamily: 'Plus Jakarta Sans',
      tokens: { '--text': '#f8fafc', '--accent': '#f97316' },
    });

    expect(html).toContain("connect-src 'none'");
    expect(html).toContain('data-mode="dark"');
    expect(html).toContain('window.HomeWally');
    expect(html).toContain('body { color: var(--text); }');
    expect(html).toContain('data:image/svg+xml;base64,');
    expect(html).toContain('HomeWally.widget.update');
  });

  it('rejects archives missing manifest.json or entry HTML', async () => {
    const noManifest = createZip([{ name: 'app.html', data: encoder.encode('<h1>Hi</h1>') }]);
    await expect(parseWappPackage(noManifest)).rejects.toThrow(/manifest\.json/i);

    const noEntry = createZip([
      {
        name: 'manifest.json',
        data: encoder.encode(JSON.stringify({ schemaVersion: 1, id: 'demo-app', name: 'Demo', entry: 'missing.html' })),
      },
    ]);
    await expect(parseWappPackage(noEntry)).rejects.toThrow(/missing\.html/i);
  });
});

describe('Wapp stores, order, and registry helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    vi.resetModules();
  });

  it('uninstalls and reinstalls bundled and built-in Wapps while retaining personal content', async () => {
    const [store, lifecycle, registry, config, games] = await Promise.all([
      import('./miniAppsStore'),
      import('../wapps/lifecycle'),
      import('./registry'),
      import('../lib/config'),
      import('../games/store'),
    ]);
    const installed = (id: string) =>
      registry.isAnyModuleEnabled(id, config.configStore.get().settings.schoolEnabled, games.gamesSettingsStore.get().enabled);
    expect(installed('finance')).toBe(false);
    for (const id of ['finance', 'timetable', 'games'] as const) {
      lifecycle.setBuiltInWappInstalled(id, true);
      expect(installed(id)).toBe(true);
      lifecycle.uninstallWapp(id);
      expect(installed(id)).toBe(false);
    }
    store.setBuiltInMiniAppMembers('meds', ['member-1']);
    lifecycle.uninstallWapp('meds');
    expect(store.miniAppsStore.get().builtInMembers?.meds).toEqual(['member-1']);
    await store.installBundledWapp('sample-wapp', []);
    store.writeMiniAppStateKey('sample-wapp', 'sessions', 3);
    store.updateMiniAppWidget('sample-wapp', { metric: '25' });
    lifecycle.uninstallWapp('miniapp:sample-wapp');
    expect(installed('miniapp:sample-wapp')).toBe(false);
    expect(store.miniAppWidgetStore.get()['sample-wapp']).toBeUndefined();
    store.updateBundledWappPermissions('sample-wapp', []);
    expect(installed('miniapp:sample-wapp')).toBe(false);
    await store.installBundledWapp('sample-wapp', []);
    expect(installed('miniapp:sample-wapp')).toBe(true);
    expect(store.readMiniAppState('sample-wapp')).toEqual({ sessions: 3 });
  });

  it('tracks built-in toggles, external widget snapshots, and module ordering safely', async () => {
    const [storeMod, regMod, navMod] = await Promise.all([
      import('./miniAppsStore'),
      import('./registry'),
      import('../components/ModuleNav'),
    ]);

    expect(regMod.isAnyModuleEnabled('weather', true, true, storeMod.miniAppsStore.get())).toBe(true);
    storeMod.setBuiltInMiniAppEnabled('weather', false);
    expect(regMod.isAnyModuleEnabled('weather', true, true, storeMod.miniAppsStore.get())).toBe(false);
    // Core modules stay always enabled
    expect(regMod.isAnyModuleEnabled('dashboard', false, false, storeMod.miniAppsStore.get())).toBe(true);
    expect(regMod.isAnyModuleEnabled('calendar', false, false, storeMod.miniAppsStore.get())).toBe(true);
    expect(regMod.isAnyModuleEnabled('myday', false, false, storeMod.miniAppsStore.get())).toBe(true);

    // State & widget snapshot persistence with fc. prefix
    storeMod.writeMiniAppStateKey('study-timer', 'sessions', 3);
    expect(storeMod.readMiniAppState('study-timer')).toEqual({ sessions: 3 });
    storeMod.updateMiniAppWidget('study-timer', { metric: '25', unit: 'min', items: [{ text: 'Mathe', meta: '25m' }] });
    expect(storeMod.miniAppWidgetStore.get()['study-timer']).toMatchObject({ metric: '25', unit: 'min' });

    // Older orders can contain the removed navigation shortcut or newly pinned core targets (calendar, myday).
    navMod.moduleOrderStore.restore(['wappStore', 'shopping', 'pinboard', 'calendar', 'myday']);
    expect(navMod.moduleOrderStore.get().slice(0, 3)).toEqual(['shopping', 'pinboard', 'timetable']);
    expect(navMod.moduleOrderStore.get()).not.toContain('wappStore');
    expect(navMod.moduleOrderStore.get()).not.toContain('calendar');
    expect(navMod.moduleOrderStore.get()).not.toContain('myday');
    expect(navMod.navIndex('dashboard')).toBe(0);
    expect(navMod.navIndex('calendar')).toBe(1);
    expect(navMod.navIndex('myday')).toBe(2);

    // Reordering helper swaps adjacent sortable entries cleanly
    const before = navMod.moduleOrderStore.get().slice(0, 3);
    navMod.moveModuleInOrder(before[1], -1, before);
    const after = navMod.moduleOrderStore.get().slice(0, 3);
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);

    // Drag-and-drop index helper moves an item across multiple slots cleanly
    navMod.moveModuleToIndex(after[0], 2, after);
    expect(navMod.moduleOrderStore.get().slice(0, 3)).toEqual([after[1], after[2], after[0]]);

    // Deep-link settings plugin routing for built-in Mini-Apps and core modules
    expect(regMod.settingsTabForModule('calendar')).toBe('calendars');
    expect(regMod.settingsTabForModule('myday')).toBe('myday');
    expect(regMod.settingsTabForModule('weather')).toBe('miniapp:weather');
    expect(regMod.settingsTabForModule('shopping')).toBe('miniapp:shopping');
    expect(regMod.settingsTabForModule('games')).toBe('miniapp:games');
    expect(regMod.settingsTabForModule('timetable')).toBe('miniapp:timetable');
    expect(regMod.settingsTabForModule('frame')).toBe('miniapp:frame');
    expect(regMod.settingsTabForModule('dashboard')).toBe('family');

    // Per-Mini-App participant scoping and member pruning
    storeMod.setBuiltInMiniAppMembers('cycle', ['m1', 'm2']);
    expect(storeMod.miniAppsStore.get().builtInMembers?.cycle).toEqual(['m1', 'm2']);
    storeMod.pruneMiniAppsMember('m1');
    expect(storeMod.miniAppsStore.get().builtInMembers?.cycle).toEqual(['m2']);
    storeMod.pruneMiniAppsMember('m2');
    expect(storeMod.miniAppsStore.get().builtInMembers?.cycle).toEqual([]);
    const empty = storeMod.parseMiniAppsState(storeMod.miniAppsStore.get());
    expect(storeMod.scopedMiniAppMembers(empty, 'cycle', [{ id: 'm3' }])).toEqual([]);
    expect(storeMod.hasNoParticipants(empty, 'cycle', [{ id: 'm3' }])).toBe(true);
    storeMod.setBuiltInMiniAppMembers('cycle', undefined);
    expect(storeMod.miniAppsStore.get().builtInMembers).toBeUndefined();
  });

  it('reports optional permissions not yet granted for an installed Wapp', async () => {
    const store = await import('./miniAppsStore');
    await store.installBundledWapp('sample-wapp', []);
    const withoutFamily = store.miniAppsStore.get().installed.find((item) => item.manifest.id === 'sample-wapp')!;
    expect(store.missingWappPermissions(withoutFamily)).toEqual(['family:read']);

    store.updateBundledWappPermissions('sample-wapp', ['family:read']);
    const withFamily = store.miniAppsStore.get().installed.find((item) => item.manifest.id === 'sample-wapp')!;
    expect(store.missingWappPermissions(withFamily)).toEqual([]);
  });

  it('keeps the Android (apps) Wapp disabled on web and mandatory (non-uninstallable) on Android', async () => {
    // Web (no launcher)
    const [webStore, webLifecycle, webRegistry] = await Promise.all([
      import('./miniAppsStore'),
      import('../wapps/lifecycle'),
      import('./registry'),
    ]);
    expect(webLifecycle.isWappRequired('apps')).toBe(false);
    expect(webRegistry.isAnyModuleEnabled('apps', true, true, webStore.miniAppsStore.get())).toBe(false);
    expect(webStore.isBuiltInMiniAppEnabled('apps', webStore.miniAppsStore.get(), true, true)).toBe(false);

    // Android launcher
    vi.resetModules();
    vi.doMock('../native/platform', () => ({ capabilities: { appLauncher: true } }));
    try {
      const [nativeStore, nativeLifecycle, nativeRegistry] = await Promise.all([
        import('./miniAppsStore'),
        import('../wapps/lifecycle'),
        import('./registry'),
      ]);
      // Even if a legacy backup or stored state tried to disable `apps`, it stays enabled on Android
      nativeStore.miniAppsStore.restore({ builtInEnabled: { apps: false } as never, installed: [] });
      expect(nativeLifecycle.isWappRequired('apps')).toBe(true);
      expect(nativeStore.isBuiltInMiniAppEnabled('apps', nativeStore.miniAppsStore.get(), false, false)).toBe(true);
      expect(nativeRegistry.isAnyModuleEnabled('apps', false, false, nativeStore.miniAppsStore.get())).toBe(true);

      // Uninstall / disable attempts must be no-ops on Android
      nativeLifecycle.setBuiltInWappInstalled('apps', false);
      nativeLifecycle.uninstallWapp('apps');
      expect(nativeRegistry.isAnyModuleEnabled('apps', false, false, nativeStore.miniAppsStore.get())).toBe(true);
    } finally {
      vi.doUnmock('../native/platform');
    }
  });
});

it('exposes only events overlapping the local day across a daylight saving transition', async () => {
  const { todaysWappEvents } = await import('./sdk');
  const event = (title: string, start: Date, end: Date) => ({ key: title, title, start, end, allDay: true, memberIds: [] });
  const day = new Date(2026, 2, 29);
  const tomorrow = new Date(2026, 2, 30);
  const yesterday = new Date(2026, 2, 28);
  const events = [
    event('ends at midnight', yesterday, day),
    event('ongoing', yesterday, tomorrow),
    event('tonight', new Date(2026, 2, 29, 23, 59), tomorrow),
    event('tomorrow', tomorrow, new Date(2026, 2, 31)),
  ];
  expect(todaysWappEvents(events, day).map((item) => item.title)).toEqual(['ongoing', 'tonight']);
});
