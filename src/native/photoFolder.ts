import { registerPlugin } from '@capacitor/core';
import { addFiles } from '../lib/frame';
import { isRecord, persisted, usePersisted } from '../lib/persisted';
import { capabilities } from './platform';

interface FolderImagePayload {
  id: string;
  name: string;
  base64: string;
}

interface PhotoFolderBridgePlugin {
  pickImages(): Promise<{ picked: boolean; images?: FolderImagePayload[] }>;
  pickFolder(): Promise<{ picked: boolean; uri?: string; name?: string }>;
  syncFolderImages(opts: { uri: string; knownIds: string[] }): Promise<{ images?: FolderImagePayload[] }>;
}

const PhotoFolderBridge = registerPlugin<PhotoFolderBridgePlugin>('PhotoFolderBridge');

export interface AndroidPhotoFolderState {
  uri?: string;
  name?: string;
  importedIds: string[];
  lastSyncedAt?: number;
}

function sanitizeFolderState(raw: unknown): AndroidPhotoFolderState {
  if (!isRecord(raw)) return { importedIds: [] };
  const uri = typeof raw.uri === 'string' && raw.uri ? raw.uri : undefined;
  const name = typeof raw.name === 'string' && raw.name ? raw.name : undefined;
  const importedIds = Array.isArray(raw.importedIds)
    ? [...new Set(raw.importedIds.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const lastSyncedAt = typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? raw.lastSyncedAt : undefined;
  return { ...(uri ? { uri } : {}), ...(name ? { name } : {}), importedIds, ...(lastSyncedAt ? { lastSyncedAt } : {}) };
}

export const androidPhotoFolderStore = persisted<AndroidPhotoFolderState>('fc.frame.folder', sanitizeFolderState);

export function useAndroidPhotoFolder() {
  return usePersisted(androidPhotoFolderStore);
}

function base64ToFile(base64: string, name: string): File {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name, { type: 'image/jpeg' });
}

/** Opens Android's full DocumentsUI picker (with top navigation/cancel bar) to select one or more images. */
export async function pickAndroidPhotos(): Promise<File[] | null> {
  if (!capabilities.nativePhotoFolder) return null;
  const res = await PhotoFolderBridge.pickImages();
  if (!res?.picked) return [];
  const imgs = Array.isArray(res.images) ? res.images : [];
  return imgs.map((i) => base64ToFile(i.base64, i.name));
}

export async function pickAndroidPhotoFolder(): Promise<boolean> {
  if (!capabilities.nativePhotoFolder) return false;
  const res = await PhotoFolderBridge.pickFolder();
  if (!res?.picked || !res.uri) return false;
  androidPhotoFolderStore.set({
    uri: res.uri,
    name: res.name || 'Ordner',
    importedIds: [],
  });
  return true;
}

export function disconnectAndroidPhotoFolder(): void {
  androidPhotoFolderStore.set({ importedIds: [] });
}

export async function syncAndroidPhotoFolder(): Promise<number> {
  if (!capabilities.nativePhotoFolder) return 0;
  const cur = androidPhotoFolderStore.get();
  if (!cur.uri) return 0;
  const res = await PhotoFolderBridge.syncFolderImages({ uri: cur.uri, knownIds: cur.importedIds });
  const imgs = Array.isArray(res?.images) ? res.images : [];
  if (!imgs.length) {
    androidPhotoFolderStore.set((prev) => ({ ...prev, lastSyncedAt: Date.now() }));
    return 0;
  }
  const files = imgs.map((i) => base64ToFile(i.base64, i.name));
  const added = await addFiles(files);
  androidPhotoFolderStore.set((prev) => ({
    ...prev,
    importedIds: [...new Set([...prev.importedIds, ...imgs.map((i) => i.id)])],
    lastSyncedAt: Date.now(),
  }));
  return added;
}
