import bundledIndex from 'virtual:wapps-bundled-catalog';
import { parseManifest, type MiniAppManifest } from '../modules/manifest';
import { WAPP_CATEGORIES, type WappCategory } from './builtInCatalog';

export { WAPP_CATEGORIES, type WappCategory } from './builtInCatalog';

export const MAX_WAPP_BYTES = 2_000_000;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export interface CatalogWapp {
  manifest: MiniAppManifest;
  official: boolean;
  category: WappCategory;
  preview: string;
  bytes: number;
}

export function parseWappsCatalog(raw: unknown): CatalogWapp[] {
  if (!Array.isArray(raw)) throw new Error('Invalid Wapps Store catalog.');
  const ids = new Set<string>();
  return raw.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid Wapps Store entry.');
    const row = item as Record<string, unknown>;
    const manifest = parseManifest(row.manifest);
    const name = `${manifest.id}-${manifest.version}`;
    const category = WAPP_CATEGORIES.find((key) => key === row.category);
    if (
      !VERSION.test(manifest.version) ||
      typeof row.bytes !== 'number' ||
      !Number.isInteger(row.bytes) ||
      row.bytes < 22 ||
      row.bytes > MAX_WAPP_BYTES ||
      (row.preview !== `previews/${name}.png` && row.preview !== `previews/${name}.jpg`) ||
      ids.has(manifest.id) ||
      !category
    ) {
      throw new Error('Invalid Wapps Store entry.');
    }
    ids.add(manifest.id);
    return {
      manifest,
      bytes: row.bytes,
      preview: row.preview,
      category,
      official: row.official === true,
    };
  });
}

export const bundledCatalog = parseWappsCatalog(bundledIndex);
export const bundledWapp = (id: string) => bundledCatalog.find(({ manifest }) => manifest.id === id);

export function wappStoreUrl(path = '', base = document.baseURI): URL {
  return new URL(path, new URL('wapps/', base));
}

const publicBase = 'https://indigo-dev.github.io/homewally/';

export function publicWappUrl(id: string): URL {
  return wappStoreUrl(`${encodeURIComponent(id)}/`, publicBase);
}

export function publicDesignUrl(id: string): URL {
  return wappStoreUrl(`designs/${encodeURIComponent(id)}/`, publicBase);
}

/** The demo in a tab of its own, for the public store page. */
export function wappDemoUrl(id: string, base = publicBase): URL {
  const url = new URL('demo/', base);
  url.searchParams.set('wapp', id);
  return url;
}

/** The demo for the frame in the store. The file name matters: the Android app answers folders with the real app. */
export function wappTryUrl(id: string, mode: string, base = document.baseURI): URL {
  const url = new URL('demo/index.html', base);
  url.search = new URLSearchParams({ wapp: id, embed: '1', mode }).toString();
  return url;
}

async function parseCatalogPackage(entry: CatalogWapp, bytes: Uint8Array) {
  const { parseWappPackage } = await import('../modules/package');
  const pkg = await parseWappPackage(bytes);
  if (pkg.manifest.id !== entry.manifest.id || pkg.manifest.version !== entry.manifest.version) {
    throw new Error('Wapp manifest does not match the catalog.');
  }
  return pkg;
}

/** Reads executable content from the included app bundle, without an external package fallback. */
export async function loadBundledWapp(id: string) {
  const entry = bundledWapp(id);
  if (!entry) return null;
  const { default: archives } = await import('virtual:wapps-bundled-archives');
  const load = Object.hasOwn(archives, id) ? archives[id] : undefined;
  if (!load) return null;
  const { default: archive } = await load();
  const bytes = Uint8Array.from(atob(archive), (char) => char.charCodeAt(0));
  if (bytes.byteLength !== entry.bytes) throw new Error('Unexpected bundled Wapp size.');
  return parseCatalogPackage(entry, bytes);
}
