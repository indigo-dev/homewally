import { isRecord, numberIn, oneOf, persisted, usePersisted } from './persisted';
import type { WakeWordOptions } from '../native/wakeword';

const KEY = 'fc.power';

export const SLEEP_TRIGGERS = ['timeout', 'silence'] as const;
export type SleepTrigger = (typeof SLEEP_TRIGGERS)[number];

export const SLEEP_METHODS = ['screenOff', 'dim'] as const;
export type SleepMethod = (typeof SLEEP_METHODS)[number];

export const SOUND_SENSITIVITIES = ['low', 'medium', 'high'] as const;
export type SoundSensitivity = (typeof SOUND_SENSITIVITIES)[number];

export interface PowerSettings {
  /** Android-only: turn off or dim the screen after inactivity (off by default) */
  sleepEnabled: boolean;
  /** minutes of inactivity (or silence) before sleeping (1..120) */
  sleepMinutes: number;
  /** 'timeout' (default): after X min without touch; 'silence': after X min without touch and quiet room */
  trigger: SleepTrigger;
  /** 'screenOff' (default): release keepAwake so Android turns display off; 'dim': black standby overlay + minimum brightness */
  method: SleepMethod;
  /** wake screen again when room sound exceeds the sensitivity threshold (only in 'silence' trigger mode) */
  wakeOnSound: boolean;
  /** how sensitive room sound detection is */
  soundSensitivity: SoundSensitivity;
  /** during configured quiet hours (night), let Android turn the screen completely off */
  sleepInQuietHours: boolean;
}

export const DEFAULT_POWER_SETTINGS: PowerSettings = {
  sleepEnabled: false,
  sleepMinutes: 5,
  trigger: 'timeout',
  method: 'screenOff',
  wakeOnSound: false,
  soundSensitivity: 'medium',
  sleepInQuietHours: true,
};

export function parsePowerSettings(raw: unknown): PowerSettings {
  const v = isRecord(raw) ? raw : {};
  return {
    sleepEnabled: typeof v.sleepEnabled === 'boolean' ? v.sleepEnabled : DEFAULT_POWER_SETTINGS.sleepEnabled,
    sleepMinutes: Math.round(numberIn(v.sleepMinutes, 1, 120, DEFAULT_POWER_SETTINGS.sleepMinutes)),
    trigger: oneOf(v.trigger, SLEEP_TRIGGERS, DEFAULT_POWER_SETTINGS.trigger),
    method: oneOf(v.method, SLEEP_METHODS, DEFAULT_POWER_SETTINGS.method),
    wakeOnSound: typeof v.wakeOnSound === 'boolean' ? v.wakeOnSound : DEFAULT_POWER_SETTINGS.wakeOnSound,
    soundSensitivity: oneOf(v.soundSensitivity, SOUND_SENSITIVITIES, DEFAULT_POWER_SETTINGS.soundSensitivity),
    sleepInQuietHours: typeof v.sleepInQuietHours === 'boolean' ? v.sleepInQuietHours : DEFAULT_POWER_SETTINGS.sleepInQuietHours,
  };
}

export const powerSettings = persisted<PowerSettings>(KEY, parsePowerSettings);
export const usePowerSettings = () => usePersisted(powerSettings);
export const updatePowerSettings = (patch: Partial<PowerSettings>) => powerSettings.set((s) => ({ ...s, ...patch }));

/** Maps user sensitivity choice to a normalized 16-bit PCM RMS threshold (0..1). */
export function soundThresholdFor(sensitivity: SoundSensitivity): number {
  switch (sensitivity) {
    case 'high':
      return 0.022;
    case 'low':
      return 0.085;
    case 'medium':
    default:
      return 0.045;
  }
}

/**
 * Decides whether FLAG_KEEP_SCREEN_ON / Web WakeLock should currently be held.
 * In PWA mode, Android-only power settings are ignored so existing browser behavior stays untouched.
 */
export function shouldKeepScreenAwake(opts: {
  keepAwake: boolean;
  power: PowerSettings;
  quietNow: boolean;
  asleep: boolean;
  powerSaving: boolean;
}): boolean {
  if (!opts.keepAwake) return false;
  if (!opts.powerSaving) return true;
  if (opts.quietNow && opts.power.sleepInQuietHours) return false;
  if (opts.power.sleepEnabled && opts.asleep && opts.power.method === 'screenOff') return false;
  return true;
}

/**
 * Computes the desired native WakeWordService configuration, or `null` when the service should be stopped.
 * Automatically pauses wake-word detection during quiet hours and releases the CPU wake lock at night.
 */
export function computeWakeServiceConfig(opts: {
  wakeService: boolean;
  hasApiKey: boolean;
  wakeWord: boolean;
  keepAwake: boolean;
  power: PowerSettings;
  quietNow: boolean;
  testSessionId?: string | null;
}): WakeWordOptions | null {
  if (!opts.wakeService) return null;
  if (opts.testSessionId && !opts.quietNow) {
    return {
      wakeWord: true,
      soundMonitor: false,
      soundThreshold: 0,
      keepCpuAwake: false,
      wakeOnSound: false,
      testSessionId: opts.testSessionId,
    };
  }
  const wakeWord = opts.hasApiKey && opts.wakeWord && !opts.quietNow;
  const nightOff = opts.quietNow && opts.power.sleepInQuietHours;
  const soundMonitor = opts.power.sleepEnabled && opts.power.trigger === 'silence' && !nightOff;
  if (!wakeWord && !soundMonitor) return null;
  const wakeOnSound = soundMonitor && opts.power.wakeOnSound;
  const screenMayTurnOff = !opts.keepAwake || (opts.power.sleepEnabled && opts.power.method === 'screenOff');
  // Wake-word runs strictly in the foreground while HomeWally (incl. screensaver) is visible on an unlocked screen.
  // Only explicit "wake on room sound during true screen-off sleep" needs a background foreground-service & CPU wake lock.
  const keepCpuAwake = screenMayTurnOff && wakeOnSound;
  return {
    wakeWord,
    soundMonitor,
    soundThreshold: soundThresholdFor(opts.power.soundSensitivity),
    keepCpuAwake,
    wakeOnSound,
  };
}
