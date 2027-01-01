import { useEffect, useState, useSyncExternalStore } from 'react';
import { uid } from './id';
import { publicDemo } from './publicDemo';

/**
 * Pictures of passports and papers. They live in IndexedDB on this device only: neither the family sync
 * nor the backup carries images. The pet record says so wherever a picture can be added.
 */
export interface PetDoc {
  id: string;
  petId: string;
  title: string;
  addedAt: number;
  full: Blob;
  thumb: Blob;
}
export type PetDocEntry = Pick<PetDoc, 'id' | 'petId' | 'title' | 'addedAt'>;

const DB = 'fc-pet-docs';
const STORE = 'docs';
/** small print of a vaccination record stays readable */
const FULL_EDGE = 2200;
const THUMB_EDGE = 360;

const demo = publicDemo ? new Map<string, PetDoc>() : undefined;
let opened: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        opened = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
  }).catch((error: unknown) => {
    opened = null;
    throw error;
  });
  return opened;
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error ?? new Error('IndexedDB'));
  });
}

let entries: PetDocEntry[] = [];
const listeners = new Set<() => void>();
const toEntry = ({ id, petId, title, addedAt }: PetDocEntry): PetDocEntry => ({ id, petId, title, addedAt });
async function refresh() {
  const all = demo ? [...demo.values()] : await tx<PetDoc[]>('readonly', (s) => s.getAll() as IDBRequest<PetDoc[]>);
  entries = all.map(toEntry).sort((a, b) => a.addedAt - b.addedAt);
  listeners.forEach((fn) => fn());
}

export function usePetDocs(petId: string): PetDocEntry[] {
  const all = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => entries,
  );
  useEffect(() => void refresh().catch(() => undefined), []);
  return all.filter((x) => x.petId === petId);
}

const read = (id: string): Promise<PetDoc | undefined> =>
  demo ? Promise.resolve(demo.get(id)) : tx<PetDoc | undefined>('readonly', (s) => s.get(id) as IDBRequest<PetDoc | undefined>);
const write = (doc: PetDoc): Promise<unknown> => (demo ? Promise.resolve(demo.set(doc.id, doc)) : tx('readwrite', (s) => s.put(doc)));

/** Object URL of a picture, released when it is no longer shown. `null` when it cannot be read. */
export function usePetDocImage(id: string, size: 'full' | 'thumb'): string | null | undefined {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let active = true;
    let made: string | undefined;
    void read(id)
      .then((doc) => {
        if (!active) return;
        made = doc && URL.createObjectURL(doc[size]);
        setUrl(made ?? null);
      })
      .catch(() => active && setUrl(null));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, size]);
  return url;
}

async function scaled(source: Blob, edge: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  const f = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * f));
  canvas.height = Math.max(1, Math.round(bitmap.height * f));
  const g = canvas.getContext('2d')!;
  // a transparent scan would turn black as JPEG
  g.fillStyle = 'white';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
  if (!out) throw new Error('Image conversion failed');
  return out;
}

export async function addPetDoc(petId: string, title: string, file: Blob): Promise<string> {
  const full = await scaled(file, FULL_EDGE, 0.86);
  const doc: PetDoc = {
    id: uid(),
    petId,
    title: title.trim().slice(0, 80),
    addedAt: Date.now(),
    full,
    thumb: await scaled(full, THUMB_EDGE, 0.8),
  };
  await write(doc);
  await refresh();
  return doc.id;
}
export async function renamePetDoc(id: string, title: string): Promise<void> {
  const doc = await read(id);
  if (doc) await write({ ...doc, title: title.trim().slice(0, 80) });
  await refresh();
}
/** The papers of an animal that moved in with another one. */
export async function movePetDocs(from: string, to: string): Promise<void> {
  await refresh();
  for (const { id } of entries.filter((x) => x.petId === from)) {
    const doc = await read(id);
    if (doc) await write({ ...doc, petId: to });
  }
  await refresh();
}
export async function removePetDocs(match: (doc: PetDocEntry) => boolean): Promise<void> {
  await refresh();
  for (const { id } of entries.filter(match)) {
    if (demo) demo.delete(id);
    else await tx('readwrite', (s) => s.delete(id));
  }
  await refresh();
}
export async function deletePetDocsDatabase(): Promise<void> {
  demo?.clear();
  entries = [];
  listeners.forEach((fn) => fn());
  if (demo) return;
  (await opened?.catch(() => null))?.close();
  opened = null;
  await new Promise<void>((done) => {
    const req = indexedDB.deleteDatabase(DB);
    req.onsuccess = req.onerror = req.onblocked = () => done();
  });
}
