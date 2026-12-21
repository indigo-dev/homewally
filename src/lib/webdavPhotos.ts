import { CapacitorHttp } from '@capacitor/core';
import { nativeCustomRequest } from '../native/http';
import { capabilities } from '../native/platform';
import { normalizeDavUrl, parseMultiStatusXml } from './davClient';
import { addFiles } from './frame';
import { isRecord, persisted, usePersisted } from './persisted';

/**
 * Device-local Nextcloud / WebDAV photo folder sync for the photo frame.
 * Credentials stay strictly local and are NEVER exported in backups or Family Sync.
 */
export interface WebDavPhotosState {
  enabled: boolean;
  url: string;
  username: string;
  password: string;
  importedHrefs: string[];
  lastSyncedAt?: number;
}

export interface WebDavPhotoEntry {
  href: string;
  url: string;
  name: string;
}

const IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|gif)$/i;
const MAX_BATCH = 30;

function sanitizeWebDavPhotos(raw: unknown): WebDavPhotosState {
  if (!isRecord(raw)) return { enabled: false, url: '', username: '', password: '', importedHrefs: [] };
  const url = normalizeDavUrl(raw.url) ?? '';
  return {
    enabled: raw.enabled === true,
    url,
    username: typeof raw.username === 'string' ? raw.username : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    importedHrefs: Array.isArray(raw.importedHrefs)
      ? [...new Set(raw.importedHrefs.filter((x): x is string => typeof x === 'string' && x.length > 0))]
      : [],
    ...(typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? { lastSyncedAt: raw.lastSyncedAt } : {}),
  };
}

export const webdavPhotosStore = persisted<WebDavPhotosState>('fc.frame.webdav', sanitizeWebDavPhotos);

export function useWebDavPhotos() {
  const state = usePersisted(webdavPhotosStore);
  return {
    state,
    update: (patch: Partial<WebDavPhotosState>) => webdavPhotosStore.set((cur) => sanitizeWebDavPhotos({ ...cur, ...patch })),
  };
}

function encodeBasic(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `Basic ${btoa(bin)}`;
}

/** Extracts direct image file entries from a WebDAV PROPFIND (Depth: 1) Multi-Status XML response. */
export function parseWebDavImageList(xml: string, baseUrl: string): WebDavPhotoEntry[] {
  const resources = parseMultiStatusXml(xml);
  const out: WebDavPhotoEntry[] = [];
  const seen = new Set<string>();
  for (const r of resources) {
    if (!IMAGE_EXT_RE.test(r.href)) continue;
    let resolved: string;
    try {
      resolved = new URL(r.href, baseUrl).toString();
    } catch {
      continue;
    }
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const seg = decodeURIComponent(r.href.split('/').filter(Boolean).pop() ?? 'photo.jpg');
    out.push({ href: r.href, url: resolved, name: seg });
  }
  return out;
}

const PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:"><d:prop><d:getcontenttype/><d:getetag/></d:prop></d:propfind>`;

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function syncWebDavPhotos(): Promise<number> {
  const cfg = webdavPhotosStore.get();
  const baseUrl = normalizeDavUrl(cfg.url);
  if (!cfg.enabled || !baseUrl) return 0;

  const authHeaders: Record<string, string> =
    cfg.username || cfg.password ? { Authorization: encodeBasic(cfg.username, cfg.password) } : {};

  let xml: string;
  if (capabilities.nativeHttp) {
    const res = await nativeCustomRequest('PROPFIND', {
      url: baseUrl,
      headers: { ...authHeaders, Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
      data: PROPFIND_BODY,
      responseType: 'text',
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    xml = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  } else {
    const res = await fetch(baseUrl, {
      method: 'PROPFIND',
      headers: { ...authHeaders, Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
      body: PROPFIND_BODY,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  }

  const known = new Set(cfg.importedHrefs);
  const entries = parseWebDavImageList(xml, baseUrl)
    .filter((e) => !known.has(e.href))
    .slice(0, MAX_BATCH);
  if (!entries.length) {
    webdavPhotosStore.set((cur) => ({ ...cur, lastSyncedAt: Date.now() }));
    return 0;
  }

  const files: File[] = [];
  const fetchedHrefs: string[] = [];
  for (const entry of entries) {
    try {
      const mime = entry.name.toLowerCase().endsWith('.png')
        ? 'image/png'
        : entry.name.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      let blob: Blob;
      if (capabilities.nativeHttp) {
        const res = await CapacitorHttp.get({ url: entry.url, headers: authHeaders, responseType: 'blob' });
        if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') continue;
        blob = base64ToBlob(res.data, mime);
      } else {
        const res = await fetch(entry.url, { headers: authHeaders });
        if (!res.ok) continue;
        blob = await res.blob();
      }
      files.push(new File([blob], entry.name, { type: blob.type || mime }));
      fetchedHrefs.push(entry.href);
    } catch {
      /* skip single unreadable image */
    }
  }

  const added = files.length ? await addFiles(files) : 0;
  webdavPhotosStore.set((cur) => ({
    ...cur,
    importedHrefs: [...new Set([...cur.importedHrefs, ...fetchedHrefs])],
    lastSyncedAt: Date.now(),
  }));
  return added;
}
