import { demoTarget } from '../wapps/builtInCatalog';

/** Selected before any stores are constructed. A reload always creates a fresh session. */
export function isDemoPath(path: string) {
  return /\/demo(?:\/index\.html|\/)?$/.test(path);
}
export const publicDemo =
  typeof document !== 'undefined' &&
  typeof location !== 'undefined' &&
  (!!document.querySelector('meta[name=homewally-demo]') ||
    (isDemoPath(location.pathname) && !document.querySelector('meta[name=homewally-wapps-store]')));
export const demoWapp = publicDemo ? demoTarget(new URLSearchParams(location.search).get('wapp')) : undefined;
/** The store shows the demo in a frame of its own: just the Wapp, without navigation and demo bar. */
export const demoEmbed = !!demoWapp && new URLSearchParams(location.search).has('embed');

export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const temporary = publicDemo ? memoryStorage() : undefined;
const reminders = publicDemo ? memoryStorage() : undefined;
// Resolve browser storage lazily: accessing it can throw in restricted contexts.
export const appStorage = () => temporary ?? localStorage;
export const reminderStorage = () => reminders ?? sessionStorage;
