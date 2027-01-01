import type { Settings } from '../types';
import { removeBootScreen } from './boot';
import { configStore } from './config';
import { isRecord } from './persisted';

export type DemoMessage = 'hw-demo-ready' | 'hw-demo-active';

const LOOK = [
  'language',
  'style',
  'installedStyles',
  'robotAccent',
  'conceptAccent',
  'minimumAccent',
  'symbols',
  'weatherIcons',
] as const satisfies readonly (keyof Settings)[];

/** Only the looks of the household, so the Wapp appears as it would on this device. Nothing else is read. */
export function householdLook(raw: string | null): Partial<Settings> {
  try {
    const settings = (JSON.parse(raw ?? 'null') as { settings?: unknown } | null)?.settings;
    if (!isRecord(settings)) return {};
    return Object.fromEntries(LOOK.flatMap((key) => (settings[key] === undefined ? [] : [[key, settings[key]]])));
  } catch {
    return {};
  }
}

const tell = (message: DemoMessage) => window.parent.postMessage(message, location.origin);

export function startDemoEmbed() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem('fc.config.v1');
  } catch {
    // restricted storage: the demo keeps the standard look
  }
  const theme = new URLSearchParams(location.search).get('mode') === 'dark' ? 'dark' : 'light';
  configStore.restore({
    ...configStore.get(),
    settings: { ...configStore.get().settings, ...householdLook(raw), theme, idleResetMinutes: 0 },
  });
  document.documentElement.classList.add('demo-embed');
  removeBootScreen();
  // The app around it does not see touches inside the frame and would think nobody is there.
  window.addEventListener('pointerdown', () => tell('hw-demo-active'), { passive: true });
  requestAnimationFrame(() => requestAnimationFrame(() => tell('hw-demo-ready')));
}
