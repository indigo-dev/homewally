import bundledIndex from 'virtual:wapps-bundled-catalog';
import { parseManifest, type MiniAppManifest } from '../modules/manifest';
import { isNative } from '../native/launcher';

export const MAX_WAPP_BYTES = 2_000_000;
export const WAPP_CATEGORIES = ['focus', 'family', 'home', 'utilities'] as const;
export type WappCategory = (typeof WAPP_CATEGORIES)[number];
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export interface CatalogWapp {
  manifest: MiniAppManifest;
  official: boolean;
  bundled: boolean;
  category: WappCategory;
  preview: string;
  file: string;
  bytes: number;
  sha256: string;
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
      row.file !== `packages/${name}.wapp` ||
      typeof row.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(row.sha256) ||
      ids.has(manifest.id) ||
      !category
    ) {
      throw new Error('Invalid Wapps Store entry.');
    }
    ids.add(manifest.id);
    return {
      manifest,
      bytes: row.bytes,
      sha256: row.sha256,
      file: row.file,
      preview: row.preview,
      category,
      official: row.official === true,
      bundled: row.bundled === true,
    };
  });
}

export const bundledCatalog = parseWappsCatalog(bundledIndex);
export const bundledWapp = (id: string) => bundledCatalog.find(({ manifest }) => manifest.id === id);

export function wappStoreUrl(path = '', base = document.baseURI): URL {
  return new URL(path, new URL('wapps/', base));
}

export function wappFromStoreLink(value: string, root: URL): string | null {
  try {
    const url = new URL(value.trim());
    if (root.origin === 'null' || url.origin !== root.origin || url.username || url.password || !url.pathname.startsWith(root.pathname))
      return null;
    const id = url.pathname.slice(root.pathname.length).replace(/\/$/, '');
    return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function fetchWappsCatalog(signal: AbortSignal): Promise<CatalogWapp[]> {
  const response = await fetch(wappStoreUrl('catalog.json'), { signal, redirect: 'error' });
  if (!response.ok) throw new Error('Could not read the Wapps Store catalog.');
  return parseWappsCatalog(await response.json());
}

async function readPackageBytes(response: Response, length: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok || !response.body) throw new Error('Wapp download failed.');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(length);
  let written = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (written + value.byteLength > length) {
        await reader.cancel();
        throw new Error('Unexpected Wapp download size.');
      }
      bytes.set(value, written);
      written += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (written !== length) throw new Error('Unexpected Wapp download size.');
  return bytes;
}

export async function verifyCatalogPackage(entry: CatalogWapp, bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.byteLength !== entry.bytes || bytes.byteLength > MAX_WAPP_BYTES) throw new Error('Unexpected Wapp download size.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== entry.sha256) throw new Error('Wapp checksum verification failed.');
  return parseCatalogPackage(entry, bytes);
}

async function parseCatalogPackage(entry: CatalogWapp, bytes: Uint8Array) {
  const { parseWappPackage } = await import('../modules/package');
  const pkg = await parseWappPackage(bytes);
  if (pkg.manifest.id !== entry.manifest.id || pkg.manifest.version !== entry.manifest.version) {
    throw new Error('Wapp manifest does not match the catalog.');
  }
  return pkg;
}

export async function downloadCatalogWapp(entry: CatalogWapp, signal: AbortSignal) {
  if (isNative) throw new Error('Only bundled Wapps can be installed in the native app.');
  const response = await fetch(wappStoreUrl(entry.file), { signal, redirect: 'error' });
  return verifyCatalogPackage(entry, await readPackageBytes(response, entry.bytes));
}

/** Reads executable content directly from the signed app's JS bundle, without a network or database fallback. */
export async function loadBundledWapp(id: string) {
  const entry = bundledWapp(id);
  if (!entry) return null;
  const { default: archives } = await import('virtual:wapps-bundled-archives');
  const load = Object.hasOwn(archives, id) ? archives[id] : undefined;
  if (!load) return null;
  const { default: archive } = await load();
  return parseCatalogPackage(
    entry,
    Uint8Array.from(atob(archive), (char) => char.charCodeAt(0)),
  );
}

export function isOlderWapp(next: string, current: string): boolean {
  if (!VERSION.test(next) || !VERSION.test(current)) return false;
  const currentParts = current.split('.').map(BigInt);
  const nextParts = next.split('.').map(BigInt);
  const firstDifference = nextParts.findIndex((part, index) => part !== currentParts[index]);
  return firstDifference >= 0 && nextParts[firstDifference] < currentParts[firstDifference];
}
