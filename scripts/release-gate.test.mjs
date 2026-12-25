import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { familyHost } from '../src/lib/familyHost';
import { capabilitiesFor, resolvePlatform } from '../src/native/platform';
import { assertHttpsUrl, getWindowsBridge, hasWindowsBridge, windowsNativeRequest, windowsSaveTextFile } from '../src/native/windowsBridge';
import { EXTENDED_SYNC_DOMAINS, localFamilyDomain } from '../src/lib/familyDomains';
import { localFamilyShopping } from '../src/lib/familyShopping';
import { openJournal } from '../backends/firebase/journal.mjs';
import { openDomainJournal, planDomainChange } from '../backends/firebase/domain-sync.mjs';
import { planChange } from '../backends/firebase/shopping.mjs';

const ROOT = resolve(process.cwd());

afterEach(() => {
  if (globalThis.window) delete globalThis.window.HomeWallyWindows;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Milestone 4 · Release Gate, Fallback & Multi-Platform Contract', () => {
  it('enforces internal-only Play upload (no automatic public rollout) and optional camera manifest declarations', () => {
    const workflow = readFileSync(resolve(ROOT, '.github/workflows/android.yml'), 'utf8');
    expect(workflow).toContain('tracks: internal');
    expect(workflow).toContain("status: ${{ vars.PLAY_RELEASE_STATUS || 'draft' }}");
    expect(workflow).not.toContain('tracks: production');

    const manifest = readFileSync(resolve(ROOT, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android.permission.CAMERA');
    expect(manifest).toContain('android:name="android.hardware.camera" android:required="false"');
    expect(manifest).toContain('android:name="android.hardware.microphone" android:required="false"');
    expect(manifest).toContain('android:name="android.hardware.location.gps" android:required="false"');
  });

  it('keeps PWA manifest, Service Worker cache rollback, and privacy policy consistent across offline and hosting copies', () => {
    const sw = readFileSync(resolve(ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain('__BUILD_ID__');
    expect(sw).toContain('/__family_project');
    expect(sw).toContain('caches.delete');

    const webManifest = JSON.parse(readFileSync(resolve(ROOT, 'public/manifest.webmanifest'), 'utf8'));
    expect(webManifest.name).toBeTruthy();
    expect(webManifest.short_name).toBeTruthy();
    expect(webManifest.start_url).toBeTruthy();
    expect(webManifest.display).toBe('standalone');
    expect(Array.isArray(webManifest.icons) && webManifest.icons.length > 0).toBe(true);

    const privacy = readFileSync(resolve(ROOT, 'public/privacy.html'), 'utf8');
    expect(privacy).toContain('Familienverbindung');
    expect(privacy).toContain('Family connection');
    expect(privacy).toContain('CAMERA');
    const hosted = resolve(ROOT, 'hosting/privacy/index.html');
    if (existsSync(hosted)) {
      expect(readFileSync(hosted, 'utf8')).toBe(privacy);
    }
  });

  it('verifies Windows WebView2 host project (x64 & arm64) and bridge security boundaries', async () => {
    const csproj = readFileSync(resolve(ROOT, 'windows/HomeWally.Windows/HomeWally.Windows.csproj'), 'utf8');
    expect(csproj).toContain('win-x64;win-arm64');
    expect(csproj).toContain('Microsoft.Web.WebView2');

    const hostBridgeCs = readFileSync(resolve(ROOT, 'windows/HomeWally.Windows/HostBridge.cs'), 'utf8');
    expect(hostBridgeCs).toContain('Uri.UriSchemeHttps');
    expect(hostBridgeCs).toContain('SaveFileDialog');

    const capConfig = readFileSync(resolve(ROOT, 'capacitor.config.ts'), 'utf8');
    expect(capConfig).toContain('ios:');
    expect(capConfig).toContain('limitsNavigationsToAppBoundDomains: true');

    // Without bridge injected (regular browser on Windows): safely absent
    expect(hasWindowsBridge()).toBe(false);
    expect(getWindowsBridge()).toBeNull();
    expect(await windowsSaveTextFile('backup.json', '{}', 'application/json')).toBe(false);
    await expect(windowsNativeRequest('get', { url: 'https://example.org/cal.ics', headers: {}, responseType: 'text' })).rejects.toThrow(
      'unavailable',
    );

    // Rejects non-HTTPS schemes before touching the host bridge
    for (const bad of ['http://example.org/a.ics', 'file:///C:/secret.txt', 'javascript:alert(1)']) {
      expect(() => assertHttpsUrl(bad)).toThrow('HTTPS');
    }

    // With verified v1 WebView2 host bridge injected
    const httpRequest = vi.fn(async () => JSON.stringify({ status: 200, text: 'BEGIN:VCALENDAR\nEND:VCALENDAR' }));
    const saveTextFile = vi.fn(async () => true);
    vi.stubGlobal('window', { HomeWallyWindows: { version: 1, httpRequest, saveTextFile } });

    expect(hasWindowsBridge()).toBe(true);
    const res = await windowsNativeRequest('get', {
      url: 'https://calendar.example.org/family.ics',
      headers: { Accept: 'text/calendar' },
      responseType: 'text',
    });
    expect(res).toEqual({ status: 200, data: 'BEGIN:VCALENDAR\nEND:VCALENDAR' });
    expect(httpRequest).toHaveBeenCalledOnce();
    expect(await windowsSaveTextFile('homewally-backup.json', '{"ok":true}', 'application/json')).toBe(true);
    expect(saveTextFile).toHaveBeenCalledWith('homewally-backup.json', '{"ok":true}', 'application/json');

    // Rejects wrong bridge version
    vi.stubGlobal('window', { HomeWallyWindows: { version: 2, httpRequest, saveTextFile } });
    expect(hasWindowsBridge()).toBe(false);
  });

  it.each([
    ['web', 'production', 'https://indigo-dev.github.io'],
    ['android', 'native', 'https://localhost'],
    ['ios', 'native', 'capacitor://localhost'],
    ['ios', 'native', 'https://localhost'],
    ['windows', 'windows', 'https://homewally.local'],
  ])('passes identical sync & fallback contract on %s (%s @ %s)', async (host, mode, origin) => {
    expect(resolvePlatform(host === 'android' || host === 'ios' ? host : 'web', mode)).toBe(host);
    expect(familyHost(mode, false, host, origin, false)).toBe('regular');
    // Public demo is ALWAYS excluded on every host
    expect(familyHost(mode, false, host, origin, true)).toBe('off');
    // Untrusted HTTP origin is ALWAYS rejected on every host
    expect(familyHost(mode, false, host, 'http://untrusted.example', false)).toBe('off');
    // Android-only launcher/battery capabilities never leak to web/ios/windows
    expect(capabilitiesFor(host).appLauncher).toBe(host === 'android');
    expect(capabilitiesFor(host).battery).toBe(host === 'android');

    // Shopping sync + offline journal + clean local fallback contract
    const storage = new IDBFactory();
    const shopSnap = { role: 'editor', rows: {} };
    const shopDevice = {
      uid: `uid-${host}`,
      projectId: 'family-release-check',
      epoch: 1,
      shoppingSnapshot: async () => structuredClone(shopSnap),
      applyShopping: async (a) => {
        const change = planChange(shopSnap.rows[a.itemId], a);
        if (change.status !== 'write') return change;
        const revision = (shopSnap.rows[a.itemId]?.revision ?? 0) + 1;
        shopSnap.rows[a.itemId] = {
          revision,
          generation: a.baseGeneration ?? a.id,
          state: change.qty ? 'active' : 'removed',
          qty: change.qty,
          createdRevision: a.baseGeneration ? shopSnap.rows[a.itemId].createdRevision : revision,
        };
        shopSnap.cursor = { seq: a.seq, actionId: a.id, itemId: a.itemId, revision };
        return { status: 'confirmed', revision };
      },
    };
    const journal = await openJournal(shopDevice, { storage });
    expect(await journal.sync()).toBe('synced');
    await journal.enqueue('add', 'milk');
    expect(await journal.sync()).toBe('synced');
    expect((await journal.view('milk')).confirmedRows.milk.qty).toBe(1);
    // Clean fallback/local disconnect clears local journal without deleting server data
    await journal.clear();
    expect((await journal.view('milk')).pending).toBe(0);
    expect(shopSnap.rows.milk.qty).toBe(1);
    journal.close();

    // Multi-domain offline journal contract on this host
    const domSnap = { role: 'editor', rows: {} };
    const domDevice = {
      uid: `uid-${host}`,
      projectId: 'family-release-check',
      epoch: 1,
      domainSnapshot: async () => structuredClone(domSnap),
      applyDomain: async (dom, a) => {
        const change = planDomainChange(domSnap.rows[a.recordId], a);
        if (change.status !== 'write') return change;
        const revision = (domSnap.rows[a.recordId]?.revision ?? 0) + 1;
        domSnap.rows[a.recordId] = {
          revision,
          generation: a.id,
          state: change.state,
          ...(change.state === 'active' ? { payload: change.payload } : {}),
        };
        domSnap.cursor = { seq: a.seq, actionId: a.id, domain: dom, recordId: a.recordId, revision };
        return { status: 'confirmed', revision };
      },
    };
    const domJournal = await openDomainJournal(domDevice, 'pinboard', { storage });
    expect(await domJournal.sync()).toBe('synced');
    await domJournal.put('t-1', { text: 'Test', memberIds: [], done: false });
    expect(await domJournal.sync()).toBe('synced');
    expect(JSON.parse(await domJournal.exportBackup()).records).toHaveLength(1);
    domJournal.close();

    // Local shopping + extended domains adapters preserve read-only & revocation guarantees
    const localShop = localFamilyShopping({ role: 'reader', list: [{ itemId: 'milk', qty: 2, addedAt: 1 }] });
    expect(localShop.commit(localShop.get(), [])).toBe(false);
    for (const dom of EXTENDED_SYNC_DOMAINS) {
      const d = localFamilyDomain(dom, { role: 'reader', enabled: true });
      expect(d.put('x', {}, 0).status).toBe('denied');
    }
  });
});
