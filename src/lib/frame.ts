import { publicDemo } from '../lib/publicDemo';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { demoId, isDemoId, uid } from './id';
import { arrayOf, isRecord, isString, oneOf, persisted, usePersisted } from './persisted';
import { t } from '../i18n';

/**
 * Photo frame: photos live in IndexedDB on this device (localStorage is far too small for images),
 * the slideshow settings in localStorage `fc.frame`. Both are per device, like to-dos and shopping.
 */

export type FrameFit = 'cover' | 'contain' | 'mat';
export type FrameOrder = 'seq' | 'shuffle';

export interface FrameSettings {
  /** photo ids that take part in the slideshow */
  selected: string[];
  /** custom display/playback order of photo ids (set via drag-and-drop) */
  photoOrder: string[];
  intervalSec: number;
  order: FrameOrder;
  fit: FrameFit;
  /** which clock is shown, 'none' = no clock */
  clockFace: ClockFace;
  /** where the clock sits; 'solo' shows the clock without photos */
  clockLayout: ClockLayout;
  /** second hand of the analog clocks */
  seconds: boolean;
  /** date next to the clock */
  date: boolean;
  /** weather of the home place next to the clock */
  weather: boolean;
  /** today's and tomorrow's events next to the clock */
  events: boolean;
  /** slow zoom/pan while a photo is shown */
  motion: boolean;
  /** start the frame as screensaver after this many idle minutes, 0 = off */
  screensaverMin: number;
}

export interface Photo {
  id: string;
  source: 'local' | 'picsum';
  /** photographer for downloaded motifs */
  credit?: string;
  /** picsum id of a downloaded motif */
  motifId?: string;
  addedAt: number;
  width: number;
  height: number;
  full: Blob;
  thumb: Blob;
}

export const INTERVALS = [
  { sec: 10, label: '10 s' },
  { sec: 30, label: '30 s' },
  { sec: 60, label: '1 min' },
  { sec: 300, label: '5 min' },
  { sec: 900, label: '15 min' },
  { sec: 3600, label: '1 h' },
];
export const SCREENSAVER = [0, 2, 5, 10, 15, 30, 60];

export type ClockFace = 'none' | 'd-light' | 'd-bold' | 'd-flip' | 'd-words' | 'a-classic' | 'a-minimal' | 'a-dots' | 'a-roman';
export type ClockLayout = 'corner' | 'center' | 'solo';

const FACES: [Exclude<ClockFace, 'none'>, 'digital' | 'analog'][] = [
  ['d-light', 'digital'],
  ['d-bold', 'digital'],
  ['d-flip', 'digital'],
  ['d-words', 'digital'],
  ['a-classic', 'analog'],
  ['a-minimal', 'analog'],
  ['a-dots', 'analog'],
  ['a-roman', 'analog'],
];

export const CLOCK_FACES: { id: Exclude<ClockFace, 'none'>; label: string; kind: 'digital' | 'analog' }[] = FACES.map(([id, kind]) => ({
  id,
  kind,
  get label() {
    return t(`frame.faces.${id}`);
  },
}));
const FACE_IDS: ClockFace[] = ['none', ...CLOCK_FACES.map((f) => f.id)];

export const CLOCK_LAYOUTS: { id: ClockLayout; label: string }[] = (['corner', 'center', 'solo'] as const).map((id) => ({
  id,
  get label() {
    return t(`frame.layouts.${id}`);
  },
}));

export const isAnalog = (f: ClockFace) => f.startsWith('a-');

export interface FramePresentation {
  /** true when showing the calm dark background without photos */
  noPhotos: boolean;
  /** effective clock placement; respected even when no photos are selected */
  layout: ClockLayout;
  /** effective clock face (falls back to 'd-light' when no photos are shown and clockFace is 'none') */
  face: ClockFace;
}

/** Resolves background mode, clock placement and effective clock face from settings + selected photo count. */
export function resolveFramePresentation(cfg: Pick<FrameSettings, 'clockFace' | 'clockLayout'>, photoCount: number): FramePresentation {
  const noPhotos = cfg.clockLayout === 'solo' || photoCount === 0;
  const layout: ClockLayout = cfg.clockLayout;
  const face: ClockFace = cfg.clockFace === 'none' && noPhotos ? 'd-light' : cfg.clockFace;
  return { noPhotos, layout, face };
}

/**
 * Gentle per-minute burn-in protection drift (in vmin) when no photos are shown.
 * In `corner` layout the clock only drifts inward (right/up) so it never moves closer to the screen edges.
 */
export function computeClockDrift(layout: ClockLayout, noPhotos: boolean, minutesOfDay: number): { x: number; y: number } | null {
  if (!noPhotos) return null;
  if (layout === 'corner') {
    return {
      x: Number((((minutesOfDay * 7) % 7) * 0.45).toFixed(2)),
      y: Number((-((minutesOfDay * 5) % 6) * 0.45).toFixed(2)),
    };
  }
  return {
    x: ((minutesOfDay * 7) % 9) - 4,
    y: ((minutesOfDay * 5) % 7) - 3,
  };
}

const KEY = 'fc.frame';
const DEFAULTS: FrameSettings = {
  selected: [],
  photoOrder: [],
  intervalSec: 60,
  order: 'seq',
  fit: 'contain',
  clockFace: 'd-light',
  clockLayout: 'corner',
  seconds: true,
  date: true,
  weather: true,
  events: false,
  motion: true,
  screensaverMin: 0,
};

/** longest edge of stored photos – sharp on an iPad Pro, small enough for many photos */
const FULL_EDGE = 2560;
const THUMB_EDGE = 420;

/* ------------------------------------------------------------------ settings */

function parseSettings(raw: unknown): FrameSettings {
  const v = isRecord(raw) ? raw : {};
  return {
    selected: arrayOf(v.selected, isString),
    photoOrder: arrayOf(v.photoOrder, isString),
    intervalSec: oneOf(
      v.intervalSec,
      INTERVALS.map((i) => i.sec),
      DEFAULTS.intervalSec,
    ),
    order: oneOf(v.order, ['seq', 'shuffle'] as const, DEFAULTS.order),
    fit: oneOf(v.fit, ['cover', 'contain', 'mat'] as const, DEFAULTS.fit),
    // older versions only had an on/off switch `clock` for the simple digital clock
    clockFace: oneOf(v.clockFace, FACE_IDS, v.clock === false ? 'none' : DEFAULTS.clockFace),
    clockLayout: oneOf(v.clockLayout, ['corner', 'center', 'solo'] as const, DEFAULTS.clockLayout),
    seconds: typeof v.seconds === 'boolean' ? v.seconds : DEFAULTS.seconds,
    date: typeof v.date === 'boolean' ? v.date : DEFAULTS.date,
    weather: typeof v.weather === 'boolean' ? v.weather : DEFAULTS.weather,
    events: typeof v.events === 'boolean' ? v.events : DEFAULTS.events,
    motion: typeof v.motion === 'boolean' ? v.motion : DEFAULTS.motion,
    screensaverMin: oneOf(v.screensaverMin, SCREENSAVER, DEFAULTS.screensaverMin),
  };
}

export const frameSettings = persisted(KEY, parseSettings);

export function patchFrameSettings(patch: Partial<FrameSettings>) {
  frameSettings.set((s) => ({ ...s, ...patch }));
}

export function useFrameSettings(): FrameSettings {
  return usePersisted(frameSettings);
}

export function toggleSelected(id: string) {
  const sel = frameSettings.get().selected;
  patchFrameSettings({ selected: sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id] });
}

/** Returns album photos sorted by the user's custom `photoOrder`, appending new photos in chronological order. */
export function orderPhotoAlbum<T extends { id: string }>(album: readonly T[], photoOrder?: readonly string[]): T[] {
  if (!photoOrder || photoOrder.length === 0) return [...album];
  const rank = new Map<string, number>();
  photoOrder.forEach((id, idx) => {
    if (!rank.has(id)) rank.set(id, idx);
  });
  return [...album].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}

/** Returns selected photo IDs that still exist, in the user's custom album order. */
export function orderedSelectedIds(album: readonly { id: string }[], cfg: Pick<FrameSettings, 'selected' | 'photoOrder'>): string[] {
  const selected = new Set(cfg.selected);
  return orderPhotoAlbum(album, cfg.photoOrder)
    .filter((p) => selected.has(p.id))
    .map((p) => p.id);
}

/** Moves `fromId` to the position of `toId` in the photo order and persists it. */
export function reorderPhotos(album: readonly { id: string }[], fromId: string, toId: string): string[] {
  const ids = orderPhotoAlbum(album, frameSettings.get().photoOrder).map((p) => p.id);
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  patchFrameSettings({ photoOrder: next });
  return next;
}

/* ------------------------------------------------------------------ IndexedDB */

const demoAlbum = publicDemo ? new Map<string, Photo>() : undefined;
const DB = 'fc-frame';
const STORE = 'photos';
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const photos = req.result.objectStoreNames.contains(STORE)
        ? req.transaction!.objectStore(STORE)
        : req.result.createObjectStore(STORE, { keyPath: 'id' });
      photos.createIndex('addedAt', 'addedAt');
      photos.createIndex('motifId', 'motifId');
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        dbPromise = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/* ------------------------------------------------------------------ photo store */

type AlbumEntry = Pick<Photo, 'id' | 'motifId'>;

/** Read the chronological IDs and motif references using indexes only, including for version-one albums. */
export async function readPhotoAlbum(): Promise<AlbumEntry[]> {
  if (demoAlbum) return [...demoAlbum.values()].map(({ id, motifId }) => ({ id, motifId }));
  const d = await db();
  return new Promise((resolve, reject) => {
    const transaction = d.transaction(STORE, 'readonly');
    const store = transaction.objectStore(STORE);
    const ordered = store.index('addedAt').getAllKeys();
    const motifs = new Map<string, string>();
    const request = store.index('motifId').openKeyCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        motifs.set(String(cursor.primaryKey), String(cursor.key));
        cursor.continue();
      }
    };
    transaction.oncomplete = () => resolve(ordered.result.map((key) => ({ id: String(key), motifId: motifs.get(String(key)) })));
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

let photos: AlbumEntry[] = [];
let loaded = false;
const photoListeners = new Set<() => void>();

function emitPhotos(next: AlbumEntry[]) {
  photos = next;
  photoListeners.forEach((l) => l());
}

let loading: Promise<void> | null = null;
function ensureLoaded() {
  loading ??= readPhotoAlbum()
    .then((all) => {
      loaded = true;
      emitPhotos(all);
      // drop selections & order entries of photos that no longer exist
      const ids = new Set(all.map((p) => p.id));
      const { selected, photoOrder } = frameSettings.get();
      const nextSelected = selected.some((id) => !ids.has(id)) ? selected.filter((id) => ids.has(id)) : selected;
      const nextOrder = photoOrder.some((id) => !ids.has(id)) ? photoOrder.filter((id) => ids.has(id)) : photoOrder;
      if (nextSelected !== selected || nextOrder !== photoOrder) {
        patchFrameSettings({ selected: nextSelected, photoOrder: nextOrder });
      }
    })
    .catch(() => {
      loaded = true;
      emitPhotos([]);
    });
  return loading;
}

/** All photos of this device, oldest first. `null` while loading. */
export function usePhotos(): AlbumEntry[] | null {
  const list = useSyncExternalStore(
    (l) => {
      photoListeners.add(l);
      ensureLoaded();
      return () => photoListeners.delete(l);
    },
    () => photos,
  );
  return loaded ? list : null;
}

/** Keep the current picture for the next fade and release any superseded blob URLs. */
export function retainLatestSlide<T extends { url: string }>(slides: T[]): T[] {
  slides.slice(0, -1).forEach(({ url }) => URL.revokeObjectURL(url));
  return slides.slice(-1);
}

export function readPhoto(id: string): Promise<Photo | undefined> {
  if (demoAlbum) return Promise.resolve(demoAlbum.get(id));
  return tx('readonly', (s) => s.get(id));
}

export function usePhotoImage(id: string | undefined, size: 'thumb' | 'full') {
  const [image, setImage] = useState<{ id: string; size: string; url: string; credit?: string }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    let url: string | undefined;
    void readPhoto(id)
      .then((photo) => {
        if (!active || !photo) return;
        url = URL.createObjectURL(photo[size]);
        setImage({ id, size, url, credit: photo.credit });
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, size]);
  return image && image.id === id && image.size === size ? image : undefined;
}

export async function removePhotos(ids: string[]) {
  if (demoAlbum) ids.forEach((id) => demoAlbum.delete(id));
  else {
    const d = await db();
    await new Promise<void>((resolve, reject) => {
      const t = d.transaction(STORE, 'readwrite');
      ids.forEach((id) => t.objectStore(STORE).delete(id));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  }
  const gone = new Set(ids);
  emitPhotos(photos.filter((p) => !gone.has(p.id)));
  frameSettings.set((s) => ({
    ...s,
    selected: s.selected.filter((id) => !gone.has(id)),
    photoOrder: s.photoOrder.filter((id) => !gone.has(id)),
  }));
}

async function scale(blob: Blob, edge: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await createImageBitmap(blob);
  const f = Math.min(1, edge / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * f);
  const height = Math.round(bmp.height * f);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
  if (!out) throw new Error(t('frame.convertFailed'));
  return { blob: out, width, height };
}

async function store(source: Blob, meta: Pick<Photo, 'source' | 'credit' | 'motifId'>, select: boolean, demo = false): Promise<Photo> {
  const full = await scale(source, FULL_EDGE, 0.88);
  const thumb = await scale(full.blob, THUMB_EDGE, 0.8);
  const photo: Photo = {
    id: demo ? demoId() : uid(),
    ...meta,
    addedAt: Date.now(),
    width: full.width,
    height: full.height,
    full: full.blob,
    thumb: thumb.blob,
  };
  if (demoAlbum) demoAlbum.set(photo.id, photo);
  else await tx('readwrite', (s) => s.put(photo));
  emitPhotos([...photos, { id: photo.id, motifId: photo.motifId }]);
  if (select) frameSettings.set((s) => ({ ...s, selected: [...s.selected, photo.id] }));
  // ask the browser not to evict the photos when space gets low
  if (!publicDemo) navigator.storage?.persist?.().catch(() => {});
  return photo;
}

/** Imports photos chosen from the device; they are scaled down and selected for the slideshow. */
export async function addFiles(files: File[], onProgress?: (done: number) => void): Promise<number> {
  await ensureLoaded();
  let ok = 0;
  for (const f of files) {
    try {
      await store(f, { source: 'local' }, true);
      ok++;
    } catch {
      /* unreadable file (e.g. unsupported format) – skip */
    }
    onProgress?.(ok);
  }
  return ok;
}

/* ------------------------------------------------------------------ free motifs (picsum.photos, Unsplash licence) */

export interface Motif {
  id: string;
  author: string;
  width: number;
  height: number;
}

const MOTIF_PAGES = 10;

/** Pages 1…10 of the picsum catalogue in random order, so every visit shows other motifs first. */
export function shuffledPages(): number[] {
  return shuffle(Array.from({ length: MOTIF_PAGES }, (_, i) => i + 1));
}

export async function fetchMotifs(page: number): Promise<Motif[]> {
  const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=100`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = (await res.json()) as Motif[];
  return shuffle(list.map((m) => ({ id: String(m.id), author: m.author, width: m.width, height: m.height })));
}

export const motifThumb = (m: Motif) => `https://picsum.photos/id/${m.id}/360/240`;

/** Downloads a motif once; afterwards it works offline like an own photo. */
export async function addMotif(m: Motif, demo = false): Promise<Photo> {
  await ensureLoaded();
  const f = Math.min(1, FULL_EDGE / Math.max(m.width, m.height));
  const res = await fetch(`https://picsum.photos/id/${m.id}/${Math.round(m.width * f)}/${Math.round(m.height * f)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return store(await res.blob(), { source: 'picsum', credit: m.author, motifId: m.id }, true, demo);
}

/* ------------------------------------------------------------------ demo photos and reset */

/**
 * Downloads picsum motifs as demo photos (ids marked with the demo prefix) and selects them for the
 * slideshow. Motifs already on the device are skipped; without network the frame just gets fewer.
 */
export async function addDemoPhotos(motifIds: string[]): Promise<number> {
  await ensureLoaded();
  const have = new Set(photos.map((p) => p.motifId));
  let ok = 0;
  for (const id of motifIds.filter((x) => !have.has(x))) {
    try {
      const res = await fetch(`https://picsum.photos/id/${id}/info`);
      if (!res.ok) continue;
      const info = (await res.json()) as Motif;
      await addMotif({ id, author: info.author, width: info.width, height: info.height }, true);
      ok++;
    } catch {
      /* offline or unreadable – skip */
    }
  }
  return ok;
}

/** Deletes the demo photos, keeps the family's own. */
export async function removeDemoPhotos(): Promise<void> {
  await ensureLoaded();
  const ids = photos.filter((p) => isDemoId(p.id)).map((p) => p.id);
  if (ids.length) await removePhotos(ids);
}

/** Deletes the whole photo database of this device (factory reset). */
export async function deletePhotoDatabase(): Promise<void> {
  if (demoAlbum) {
    demoAlbum.clear();
    emitPhotos([]);
    return;
  }
  const open = dbPromise && (await dbPromise.catch(() => null));
  open?.close();
  dbPromise = null;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
