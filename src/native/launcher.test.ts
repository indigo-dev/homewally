import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, Array<() => void>>();
  return {
    listeners,
    recovery: vi.fn(),
    getApps: vi.fn(),
    getAppIcon: vi.fn(),
    openAppInfo: vi.fn(),
    uninstall: vi.fn(),
    isDefaultLauncher: vi.fn(),
    isDefaultAssistant: vi.fn(),
    addListener: vi.fn(async (event: string, fn: () => void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
      return { remove: vi.fn() };
    }),
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'android' },
  CapacitorHttp: { get: vi.fn() },
  registerPlugin: () => ({
    consumeRecoveryStart: mocks.recovery,
    getApps: mocks.getApps,
    getAppIcon: mocks.getAppIcon,
    openAppInfo: mocks.openAppInfo,
    uninstall: mocks.uninstall,
    isDefaultLauncher: mocks.isDefaultLauncher,
    isDefaultAssistant: mocks.isDefaultAssistant,
    addListener: mocks.addListener,
  }),
}));

import {
  getAppIcon,
  getApps,
  invalidateAppsCache,
  isDefaultAssistant,
  isDefaultLauncher,
  openAppInfo,
  shouldRecoverDashboard,
  uninstallApp,
} from './launcher';

describe('launcher app list caching', () => {
  beforeEach(() => {
    invalidateAppsCache();
    mocks.getApps.mockReset();
    mocks.getAppIcon.mockReset();
  });

  it('caches getApps(true) across repeated calls and reuses it for getApps(false)', async () => {
    mocks.getApps.mockResolvedValue({
      apps: [
        { packageName: 'b.app', activity: '.Main', label: 'Beta', icon: 'data:image/webp;base64,BBB' },
        { packageName: 'a.app', activity: '.Main', label: 'Alpha', icon: 'data:image/webp;base64,AAA' },
      ],
    });

    const first = await getApps(true);
    const second = await getApps(true);
    const noIcons = await getApps(false);

    expect(mocks.getApps).toHaveBeenCalledTimes(1);
    expect(first.map((a) => a.label)).toEqual(['Alpha', 'Beta']);
    expect(second.map((a) => a.label)).toEqual(['Alpha', 'Beta']);
    expect(noIcons.map((a) => a.label)).toEqual(['Alpha', 'Beta']);
  });

  it('invalidates cached apps and high-res icons when appsChanged fires', async () => {
    mocks.getApps.mockResolvedValue({
      apps: [{ packageName: 'a.app', activity: '.Main', label: 'Alpha' }],
    });
    mocks.getAppIcon.mockResolvedValue({ icon: 'data:image/webp;base64,BIG1', size: 432 });

    await getApps(true);
    expect(await getAppIcon({ packageName: 'a.app', activity: '.Main' })).toBe('data:image/webp;base64,BIG1');
    expect(mocks.getApps).toHaveBeenCalledTimes(1);
    expect(mocks.getAppIcon).toHaveBeenCalledTimes(1);

    // Simulate Android package change broadcast
    for (const fn of mocks.listeners.get('appsChanged') ?? []) fn();

    mocks.getApps.mockResolvedValue({
      apps: [
        { packageName: 'a.app', activity: '.Main', label: 'Alpha' },
        { packageName: 'c.app', activity: '.Main', label: 'Chrome' },
      ],
    });
    mocks.getAppIcon.mockResolvedValue({ icon: 'data:image/webp;base64,BIG2', size: 432 });

    const refreshed = await getApps(true);
    expect(refreshed).toHaveLength(2);
    expect(mocks.getApps).toHaveBeenCalledTimes(2);
    expect(await getAppIcon({ packageName: 'a.app', activity: '.Main' })).toBe('data:image/webp;base64,BIG2');
    expect(mocks.getAppIcon).toHaveBeenCalledTimes(2);
  });

  it('does not permanently cache rejected getApps calls', async () => {
    mocks.getApps.mockRejectedValueOnce(new Error('bridge busy')).mockResolvedValueOnce({
      apps: [{ packageName: 'ok.app', activity: '.Main', label: 'Recovered' }],
    });

    await expect(getApps(true)).rejects.toThrow('bridge busy');
    const recovered = await getApps(true);
    expect(recovered.map((a) => a.label)).toEqual(['Recovered']);
    expect(mocks.getApps).toHaveBeenCalledTimes(2);
  });
});

it('opens the recovery dashboard only for a native recovery request', async () => {
  mocks.recovery
    .mockResolvedValueOnce({ dashboard: true })
    .mockResolvedValueOnce({ dashboard: false })
    .mockRejectedValueOnce(new Error('older bridge'));
  expect(await shouldRecoverDashboard()).toBe(true);
  expect(await shouldRecoverDashboard()).toBe(false);
  expect(await shouldRecoverDashboard()).toBe(false);
});

describe('launcher app info, uninstall, and default launcher wrappers', () => {
  it('forwards packageName for PWAs/WebAPKs to openAppInfo and uninstall and reads isDefaultLauncher', async () => {
    mocks.openAppInfo.mockResolvedValueOnce(undefined);
    mocks.uninstall.mockResolvedValueOnce(undefined);
    mocks.isDefaultLauncher.mockResolvedValueOnce({ value: true });
    mocks.isDefaultAssistant.mockResolvedValueOnce({ value: true }).mockRejectedValueOnce(new Error('older bridge'));

    await openAppInfo('org.chromium.webapk.a1234567890');
    await uninstallApp('org.chromium.webapk.a1234567890');
    expect(await isDefaultLauncher()).toBe(true);
    expect(await isDefaultAssistant()).toBe(true);
    expect(await isDefaultAssistant()).toBe(false);

    expect(mocks.openAppInfo).toHaveBeenCalledWith({ packageName: 'org.chromium.webapk.a1234567890' });
    expect(mocks.uninstall).toHaveBeenCalledWith({ packageName: 'org.chromium.webapk.a1234567890' });
  });

  it('filters HomeWally native packages, variants, and HomeWally WebAPKs out of getApps', async () => {
    invalidateAppsCache();
    mocks.getApps.mockResolvedValueOnce({
      apps: [
        { packageName: 'io.github.indigodev.homewally', activity: '.Main', label: 'HomeWally' },
        { packageName: 'io.github.indigodev.homewally.debug', activity: '.Main', label: 'HomeWally Debug' },
        { packageName: 'org.chromium.webapk.a9999', activity: '.WebApk', label: 'HomeWally' },
        { packageName: 'com.spotify.music', activity: '.Main', label: 'Spotify' },
      ],
    });

    const apps = await getApps(true);
    expect(apps.map((a) => a.packageName)).toEqual(['com.spotify.music']);
  });
});
