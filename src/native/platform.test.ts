import { afterEach, describe, expect, it, vi } from 'vitest';
import { capabilitiesFor, resolvePlatform } from './platform';

afterEach(() => {
  vi.doUnmock('@capacitor/core');
  vi.resetModules();
});

describe('host selection', () => {
  it.each([
    ['web', 'production', 'web'],
    ['web', 'development', 'web'],
    ['web', 'native', 'web'],
    ['web', 'windows', 'windows'],
    ['unknown', 'production', 'web'],
    ['android', 'native', 'android'],
    ['ios', 'native', 'ios'],
  ])('%s in %s mode resolves to %s', (host, mode, expected) => {
    expect(resolvePlatform(host, mode)).toBe(expected);
  });

  it('keeps packaged Wapps offline and separates device capabilities', () => {
    for (const host of ['web', 'ios', 'windows', 'android'] as const) {
      const flags = capabilitiesFor(host);
      expect(flags.wappNetwork).toBe(host === 'web');
      expect(flags.nativeHttp).toBe(host === 'android' || host === 'ios');
      for (const key of [
        'battery',
        'keepAwake',
        'appLauncher',
        'powerSaving',
        'systemBars',
        'nativeSpeech',
        'nativeFilePicker',
        'nativeContacts',
        'nativeCalendar',
        'nativePhotoFolder',
        'healthConnect',
        'nativeNotifications',
        'wakeWord',
      ] as const)
        expect(flags[key]).toBe(host === 'android');
    }
  });

  it('routes iOS ICS through Capacitor without calling Android plugins or exposing their widgets', async () => {
    vi.resetModules();
    const get = vi.fn().mockResolvedValue({ status: 200, data: 'BEGIN:VCALENDAR' });
    const androidCall = vi.fn();
    vi.doMock('@capacitor/core', () => ({
      Capacitor: { getPlatform: () => 'ios' },
      CapacitorHttp: { get },
      registerPlugin: () => new Proxy({}, { get: () => androidCall }),
    }));
    const launcher = await import('./launcher');
    const { nativeGetText } = await import('./http');
    const { WIDGETS } = await import('../lib/dashboard');
    const { startWakeWord } = await import('./wakeword');
    expect(WIDGETS.some((w) => w.type === 'battery' || w.type === 'app')).toBe(false);
    expect(await launcher.getApps()).toEqual([]);
    expect(await launcher.getBattery()).toBeNull();
    expect(await launcher.shouldRecoverDashboard()).toBe(false);
    expect(await launcher.saveTextFile('test.json', '{}')).toBe(false);
    launcher.setKeepAwake(true);
    launcher.setSystemBars(true);
    await expect(launcher.launchApp({ packageName: 'app', activity: 'main' })).rejects.toThrow('unavailable');
    expect(
      await startWakeWord({ wakeWord: true, soundMonitor: false, soundThreshold: 0, keepCpuAwake: false, wakeOnSound: false }),
    ).toEqual({ ok: false, code: 'UNSUPPORTED' });
    expect(androidCall).not.toHaveBeenCalled();
    await expect(nativeGetText('https://example.org/a.ics')).resolves.toEqual({ status: 200, text: 'BEGIN:VCALENDAR' });
    expect(get).toHaveBeenCalledWith(expect.objectContaining({ responseType: 'text', url: 'https://example.org/a.ics' }));
  });

  it('rejects direct requests outside a supported host', async () => {
    const { nativeGetText } = await import('./http');
    await expect(nativeGetText('https://example.org/feed')).rejects.toThrow('unavailable');
  });
});
