import { Capacitor } from '@capacitor/core';
import { publicDemo } from '../lib/publicDemo';

export type Platform = 'web' | 'android' | 'ios' | 'windows';

/** Identify the host, never the operating system of a browser. */
export function resolvePlatform(capacitorHost: string, mode: string): Platform {
  if (capacitorHost === 'android' || capacitorHost === 'ios') return capacitorHost;
  return mode === 'windows' ? 'windows' : 'web';
}

/** Only advertise implemented integrations. Permission checks still belong to each adapter. */
export function capabilitiesFor(host: Platform) {
  const android = host === 'android';
  return Object.freeze({
    appLauncher: android,
    battery: android,
    keepAwake: android,
    systemBars: android,
    powerSaving: android,
    wakeWord: android,
    nativeSpeech: android,
    nativeFilePicker: android,
    nativeContacts: android,
    nativeCalendar: android,
    nativePhotoFolder: android,
    healthConnect: android,
    nativeNotifications: android,
    nativeHttp: android || host === 'ios',
    wappNetwork: host === 'web',
  });
}

// The demo only plays with sample data. It must never reach the device, e.g. replace real notifications.
export const platform = publicDemo ? 'web' : resolvePlatform(Capacitor.getPlatform(), import.meta.env.MODE);
export const capabilities = capabilitiesFor(platform);
