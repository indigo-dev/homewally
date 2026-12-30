import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_MOTIFS } from './demoData';
import { MOTIFS } from './motifs';
import {
  computeClockDrift,
  deletePhotoDatabase,
  frameSettings,
  orderPhotoAlbum,
  orderedSelectedIds,
  readPhoto,
  readPhotoAlbum,
  reorderPhotos,
  retainLatestSlide,
  resolveFramePresentation,
} from './frame';

describe('photo album indexes', () => {
  beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
  afterEach(async () => {
    await deletePhotoDatabase();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('starts with an empty album on a new device', async () => {
    expect(await readPhotoAlbum()).toEqual([]);
    expect(await readPhoto('missing')).toBeUndefined();
  });

  it('indexes existing photos in date order and reads image data only on demand', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('fc-frame', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('photos', { keyPath: 'id' });
        const images = { full: new Blob(['original']), thumb: new Blob(['preview']), width: 1200, height: 800 };
        store.put({ id: 'a', addedAt: 20, source: 'local', ...images });
        store.put({ id: 'z', addedAt: 10, source: 'picsum', motifId: '42', ...images });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

    const readOne = vi.spyOn(IDBObjectStore.prototype, 'get');
    const readAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const readCursor = vi.spyOn(IDBObjectStore.prototype, 'openCursor');
    expect(await readPhotoAlbum()).toEqual([
      { id: 'z', motifId: '42' },
      { id: 'a', motifId: undefined },
    ]);
    expect(readOne).not.toHaveBeenCalled();
    expect(readAll).not.toHaveBeenCalled();
    expect(readCursor).not.toHaveBeenCalled();

    const photo = await readPhoto('z');
    expect(readOne).toHaveBeenCalledWith('z');
    expect(await photo?.full.text()).toBe('original');
    expect(await photo?.thumb.text()).toBe('preview');
  });
});

describe('resolveFramePresentation', () => {
  it('honours clockLayout even when no photos are selected', () => {
    expect(resolveFramePresentation({ clockFace: 'a-classic', clockLayout: 'corner' }, 0)).toEqual({
      noPhotos: true,
      layout: 'corner',
      face: 'a-classic',
    });
    expect(resolveFramePresentation({ clockFace: 'a-minimal', clockLayout: 'center' }, 0)).toEqual({
      noPhotos: true,
      layout: 'center',
      face: 'a-minimal',
    });
    expect(resolveFramePresentation({ clockFace: 'd-bold', clockLayout: 'solo' }, 0)).toEqual({
      noPhotos: true,
      layout: 'solo',
      face: 'd-bold',
    });
  });

  it('falls back to d-light when no photos are shown and clockFace is none', () => {
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'corner' }, 0)).toEqual({
      noPhotos: true,
      layout: 'corner',
      face: 'd-light',
    });
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'solo' }, 5)).toEqual({
      noPhotos: true,
      layout: 'solo',
      face: 'd-light',
    });
  });

  it('shows photos with the chosen layout when photos are selected and layout is not solo', () => {
    expect(resolveFramePresentation({ clockFace: 'a-dots', clockLayout: 'corner' }, 3)).toEqual({
      noPhotos: false,
      layout: 'corner',
      face: 'a-dots',
    });
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'center' }, 2)).toEqual({
      noPhotos: false,
      layout: 'center',
      face: 'none',
    });
  });
});

describe('computeClockDrift', () => {
  it('returns null when photos are displayed', () => {
    expect(computeClockDrift('corner', false, 600)).toBeNull();
    expect(computeClockDrift('center', false, 600)).toBeNull();
  });

  it('drifts strictly inward (right and up) in corner mode so the clock never gets closer to screen edges', () => {
    for (let m = 0; m < 120; m++) {
      const d = computeClockDrift('corner', true, m);
      expect(d).not.toBeNull();
      expect(d!.x).toBeGreaterThanOrEqual(0);
      expect(d!.y).toBeLessThanOrEqual(0);
    }
  });

  it('keeps centered drift within safe bounds', () => {
    for (let m = 0; m < 120; m++) {
      const d = computeClockDrift('solo', true, m);
      expect(d).not.toBeNull();
      expect(d!.x).toBeGreaterThanOrEqual(-4);
      expect(d!.x).toBeLessThanOrEqual(4);
      expect(d!.y).toBeGreaterThanOrEqual(-3);
      expect(d!.y).toBeLessThanOrEqual(3);
    }
  });
});

it('releases displaced slides even when swipes interrupt consecutive fades', () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  try {
    let slides: { url: string }[] = [];
    for (const url of ['a', 'b', 'c', 'd']) slides = [...retainLatestSlide(slides), { url }];
    expect(slides.map((s) => s.url)).toEqual(['c', 'd']);
    expect(retainLatestSlide(slides)).toEqual([{ url: 'd' }]);
    expect(revoke.mock.calls.flat()).toEqual(['a', 'b', 'c']);
  } finally {
    revoke.mockRestore();
  }
});

describe('photo ordering & drag-and-drop reorder', () => {
  beforeEach(() => {
    localStorage.clear();
    frameSettings.restore(undefined);
  });

  it('orders album & selected IDs by custom photoOrder and appends new photos', () => {
    const album = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }];
    expect(orderPhotoAlbum(album, ['p3', 'p1']).map((p) => p.id)).toEqual(['p3', 'p1', 'p2', 'p4']);
    expect(orderedSelectedIds(album, { selected: ['p1', 'p3', 'p4'], photoOrder: ['p3', 'p1'] })).toEqual(['p3', 'p1', 'p4']);
  });

  it('persists reordered positions via reorderPhotos', () => {
    const album = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const next = reorderPhotos(album, 'c', 'a');
    expect(next).toEqual(['c', 'a', 'b']);
    expect(frameSettings.get().photoOrder).toEqual(['c', 'a', 'b']);
  });
});

describe('free motifs', () => {
  it('offers a fixed selection of unique landscape photos that includes the demo photos', () => {
    const ids = MOTIFS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(100);
    expect(MOTIFS.every((m) => m.author && m.width > m.height && m.width >= 1600)).toBe(true);
    expect(ids).toEqual(expect.arrayContaining(DEMO_MOTIFS));
  });
});
