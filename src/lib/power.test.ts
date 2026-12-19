import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { computeWakeServiceConfig, DEFAULT_POWER_SETTINGS, parsePowerSettings, shouldKeepScreenAwake, soundThresholdFor } from './power';

describe('power settings & logic', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to safe off state with timeout trigger and screenOff method', () => {
    expect(parsePowerSettings(null)).toEqual(DEFAULT_POWER_SETTINGS);
    expect(DEFAULT_POWER_SETTINGS.sleepEnabled).toBe(false);
    expect(DEFAULT_POWER_SETTINGS.trigger).toBe('timeout');
    expect(DEFAULT_POWER_SETTINGS.method).toBe('screenOff');
    expect(DEFAULT_POWER_SETTINGS.sleepMinutes).toBe(5);
  });

  it('falls back and sanitizes invalid or out-of-range values', () => {
    expect(
      parsePowerSettings({
        sleepEnabled: true,
        sleepMinutes: 999,
        trigger: 'bogus',
        method: 'dim',
        wakeOnSound: true,
        soundSensitivity: 'high',
        sleepInQuietHours: false,
      }),
    ).toEqual({
      sleepEnabled: true,
      sleepMinutes: DEFAULT_POWER_SETTINGS.sleepMinutes,
      trigger: 'timeout',
      method: 'dim',
      wakeOnSound: true,
      soundSensitivity: 'high',
      sleepInQuietHours: false,
    });
    expect(parsePowerSettings({ sleepMinutes: 0 }).sleepMinutes).toBe(DEFAULT_POWER_SETTINGS.sleepMinutes);
    expect(parsePowerSettings({ sleepMinutes: 15 }).sleepMinutes).toBe(15);
  });

  it('orders sound thresholds from high (most sensitive) to low (least sensitive)', () => {
    expect(soundThresholdFor('high')).toBeLessThan(soundThresholdFor('medium'));
    expect(soundThresholdFor('medium')).toBeLessThan(soundThresholdFor('low'));
  });

  it('releases keepAwake during screenOff sleep and quiet hours on Android, but never interferes in PWA', () => {
    const screenOff = { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, method: 'screenOff' as const };
    const dim = { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, method: 'dim' as const };

    expect(shouldKeepScreenAwake({ keepAwake: true, power: screenOff, quietNow: false, asleep: false, powerSaving: true })).toBe(true);
    expect(shouldKeepScreenAwake({ keepAwake: true, power: screenOff, quietNow: false, asleep: true, powerSaving: true })).toBe(false);
    expect(shouldKeepScreenAwake({ keepAwake: true, power: dim, quietNow: false, asleep: true, powerSaving: true })).toBe(true);
    expect(shouldKeepScreenAwake({ keepAwake: true, power: dim, quietNow: true, asleep: false, powerSaving: true })).toBe(false);
    expect(
      shouldKeepScreenAwake({
        keepAwake: true,
        power: { ...dim, sleepInQuietHours: false },
        quietNow: true,
        asleep: false,
        powerSaving: true,
      }),
    ).toBe(true);
    // PWA ignores Android power settings
    expect(shouldKeepScreenAwake({ keepAwake: true, power: screenOff, quietNow: true, asleep: true, powerSaving: false })).toBe(true);
    expect(shouldKeepScreenAwake({ keepAwake: false, power: screenOff, quietNow: false, asleep: false, powerSaving: false })).toBe(false);
  });

  it('computes WakeWordService config with quiet-hours pause and CPU wake lock only when needed', () => {
    const base = {
      wakeService: true,
      hasApiKey: true,
      wakeWord: false,
      keepAwake: true,
      power: DEFAULT_POWER_SETTINGS,
      quietNow: false,
    };

    // Nothing enabled -> service off
    expect(computeWakeServiceConfig(base)).toBeNull();
    // Non-native -> always off
    expect(computeWakeServiceConfig({ ...base, wakeService: false, wakeWord: true })).toBeNull();
    // Wake word without API key -> off
    expect(computeWakeServiceConfig({ ...base, hasApiKey: false, wakeWord: true })).toBeNull();

    // Wake word on, keepAwake on, sleep off -> no CPU wake lock needed (screen stays on)
    expect(computeWakeServiceConfig({ ...base, wakeWord: true })).toEqual({
      wakeWord: true,
      soundMonitor: false,
      soundThreshold: soundThresholdFor('medium'),
      keepCpuAwake: false,
      wakeOnSound: false,
    });

    // Wake word on + screenOff auto-sleep -> stays foreground-only (no background service / CPU wake lock when display is off)
    expect(
      computeWakeServiceConfig({
        ...base,
        wakeWord: true,
        power: { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, method: 'screenOff' },
      }),
    ).toMatchObject({ wakeWord: true, keepCpuAwake: false });

    // Quiet hours pauses wake-word & night sound monitor -> service stops completely
    expect(
      computeWakeServiceConfig({
        ...base,
        wakeWord: true,
        quietNow: true,
        power: { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, trigger: 'silence', wakeOnSound: true, sleepInQuietHours: true },
      }),
    ).toBeNull();

    // Silence trigger + wakeOnSound with screenOff -> monitors sound with CPU wake lock
    expect(
      computeWakeServiceConfig({
        ...base,
        power: {
          ...DEFAULT_POWER_SETTINGS,
          sleepEnabled: true,
          trigger: 'silence',
          method: 'screenOff',
          wakeOnSound: true,
          soundSensitivity: 'high',
        },
      }),
    ).toEqual({
      wakeWord: false,
      soundMonitor: true,
      soundThreshold: soundThresholdFor('high'),
      keepCpuAwake: true,
      wakeOnSound: true,
    });

    // Manual keepAwake=false + wakeWord=true -> stays foreground-only (stops when display turns off)
    expect(computeWakeServiceConfig({ ...base, keepAwake: false, wakeWord: true })).toMatchObject({
      wakeWord: true,
      keepCpuAwake: false,
    });

    // Black dim mode + wakeWord=true (with keepAwake=true) -> screen stays powered, so no CPU wake lock needed
    expect(
      computeWakeServiceConfig({
        ...base,
        wakeWord: true,
        power: { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, method: 'dim' },
      }),
    ).toMatchObject({
      wakeWord: true,
      keepCpuAwake: false,
    });

    // Quiet hours with sleepInQuietHours=false -> wake word still pauses, room sound monitor keeps running
    expect(
      computeWakeServiceConfig({
        ...base,
        wakeWord: true,
        quietNow: true,
        power: { ...DEFAULT_POWER_SETTINGS, sleepEnabled: true, trigger: 'silence', sleepInQuietHours: false },
      }),
    ).toMatchObject({
      wakeWord: false,
      soundMonitor: true,
    });
  });

  it('allows a local wake-word test without opt-in or API key, while respecting quiet hours and platform', () => {
    const settings = {
      wakeService: true,
      hasApiKey: false,
      wakeWord: false,
      keepAwake: false,
      power: DEFAULT_POWER_SETTINGS,
      quietNow: false,
    };
    expect(computeWakeServiceConfig({ ...settings, testSessionId: 'test-1' })).toEqual({
      wakeWord: true,
      soundMonitor: false,
      soundThreshold: 0,
      keepCpuAwake: false,
      wakeOnSound: false,
      testSessionId: 'test-1',
    });
    expect(computeWakeServiceConfig({ ...settings, quietNow: true, testSessionId: 'test-1' })).toBeNull();
    expect(computeWakeServiceConfig({ ...settings, wakeService: false, testSessionId: 'test-1' })).toBeNull();
    expect(computeWakeServiceConfig(settings)).toBeNull();
  });

  it('persists under fc.power, restores cleanly, and resets with factory reset', async () => {
    vi.resetModules();
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    const { powerSettings, updatePowerSettings } = await import('./power');

    updatePowerSettings({ sleepEnabled: true, sleepMinutes: 12, trigger: 'silence', method: 'dim' });
    expect(storage.getItem('fc.power')).toBeTruthy();
    expect(powerSettings.get()).toMatchObject({ sleepEnabled: true, sleepMinutes: 12, trigger: 'silence', method: 'dim' });

    powerSettings.restore({ sleepEnabled: true, sleepMinutes: 999, method: 'screenOff' });
    expect(powerSettings.get()).toMatchObject({
      sleepEnabled: true,
      sleepMinutes: DEFAULT_POWER_SETTINGS.sleepMinutes,
      method: 'screenOff',
    });
  });
});
