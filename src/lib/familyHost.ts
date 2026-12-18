import type { Platform } from '../native/platform';
export function familyHost(mode: string, dev: boolean, host: Platform, origin: string, demo: boolean) {
  if (demo) return 'off';
  if (
    !dev &&
    ((host === 'web' && mode === 'production' && origin.startsWith('https://')) ||
      (host === 'android' && mode === 'native' && origin === 'https://localhost'))
  )
    return 'regular';
  if (host === 'android') return mode === 'family-android' && origin === 'https://localhost' ? 'guest' : 'off';
  if (host !== 'web') return 'off';
  if (origin === 'http://127.0.0.1:5198' && (mode === 'family-pwa' || (dev && mode === 'family-cloud'))) return 'admin';
  if (dev && mode === 'family-guest' && origin === 'http://127.0.0.1:5199') return 'guest';
  return dev && mode === 'family' && origin.startsWith('http://127.0.0.1:') ? 'emulator' : 'off';
}
