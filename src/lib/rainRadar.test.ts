import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearRainRadarCache,
  fetchRainRadar,
  hasRadarCoverage,
  paintRadar,
  parseRadarPayload,
  radarColor,
  radarLookup,
  radarPixel,
  radarValues,
  roundRadarCoord,
} from './rainRadar';

/** zlib-packed 16-bit grids, as Bright Sky sends them */
const GRID = { first: 'eJxjZGBiYGZgYQAAADAACw==', second: 'eJxjZWBjYGfgYAAAAIAAGw==', rain: 'eJxjYAABXQYAAGIALg==' };
const source = 'RADARCOMP::RV::2026-12-30T01:15:00+00:00';
const payload = () => ({
  radar: [
    { timestamp: '2026-12-30T01:20:00+00:00', source, precipitation_5: GRID.rain },
    { timestamp: '2026-12-30T01:10:00+00:00', source: 'RADARCOMP::RV::2026-12-30T01:10:00+00:00', precipitation_5: GRID.first },
    { timestamp: '2026-12-30T01:15:00+00:00', source, precipitation_5: GRID.second },
    { timestamp: 'broken', source, precipitation_5: '' },
  ],
  bbox: [416, 783, 417, 784],
  geometry: {
    type: 'Polygon',
    // the corners come directly, without the outer ring of regular GeoJSON
    coordinates: [
      [13.39, 52.53],
      [13.39, 52.51],
      [13.42, 52.51],
      [13.42, 52.53],
    ],
  },
});

describe('rain radar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearRainRadarCache();
  });

  it('projects coordinates onto the DWD grid as documented by Bright Sky', () => {
    // the grid starts at x = -500 m and y = 500 m, so its outer corners are half a pixel outside
    const corners: [number, number, number, number][] = [
      [55.86208711, 1.46330151, -0.5, -0.5],
      [55.84543856, 18.73161645, 1099.5, -0.5],
      [45.68460578, 16.58086935, 1099.5, 1199.5],
      [45.69642538, 3.566994635, -0.5, 1199.5],
    ];
    for (const [lat, lon, x, y] of corners) {
      const p = radarPixel(lat, lon);
      expect(p.x).toBeCloseTo(x, 1);
      expect(p.y).toBeCloseTo(y, 1);
    }
    // Berlin in a real response: latlon_position (199.855, 200.239) in a section that starts at (584, 216)
    const berlin = radarPixel(52.52, 13.41);
    expect(berlin.x).toBeCloseTo(783.855, 1);
    expect(berlin.y).toBeCloseTo(416.239, 1);
  });

  it('sorts frames and separates the latest measurement from the forecast', () => {
    const data = parseRadarPayload(payload(), true)!;
    expect(data.frames.map((f) => f.kind)).toEqual(['past', 'past', 'forecast']);
    expect(data.nowIndex).toBe(1);
    expect(data.grid).toEqual({ top: 416, left: 783, width: 2, height: 2 });
    expect(data.bounds).toEqual({ south: 52.51, west: 13.39, north: 52.53, east: 13.42 });
  });

  it('also reads corners in a regular GeoJSON ring', () => {
    const p = payload();
    const ring = { ...p, geometry: { coordinates: [p.geometry.coordinates] } };
    expect(parseRadarPayload(ring, true)?.bounds).toEqual(parseRadarPayload(p, true)?.bounds);
  });

  it('rejects malformed payloads', () => {
    expect(parseRadarPayload(null, true)).toBeNull();
    expect(parseRadarPayload({ ...payload(), radar: [] }, true)).toBeNull();
    expect(parseRadarPayload({ ...payload(), bbox: [1, 2] }, true)).toBeNull();
    expect(parseRadarPayload({ ...payload(), geometry: { coordinates: [] } }, true)).toBeNull();
  });

  it('unpacks values and paints rain, but leaves dry and uncovered pixels transparent', async () => {
    const data = parseRadarPayload(payload(), true)!;
    const values = await radarValues(data.frames[2], true);
    expect([...values]).toEqual([0, 0, 0, 45]);
    const rgba = new Uint8ClampedArray(3 * 4);
    paintRadar(values, new Int32Array([3, 0, -1]), rgba);
    expect([...rgba.slice(0, 4)]).toEqual([...radarColor(45)!]);
    expect([...rgba.slice(4)]).toEqual(new Array(8).fill(0));
    expect(radarColor(0)).toBeNull();
  });

  it('maps the image around Berlin to the right grid pixel', () => {
    const data = parseRadarPayload(payload(), true)!;
    const lookup = radarLookup({ ...data, bounds: { south: 52.5199, west: 13.4099, north: 52.5201, east: 13.4101 } }, 1, 1);
    // pixel (784, 416) is the second one of the section
    expect([...lookup]).toEqual([1]);
  });

  it('knows where the DWD measures', () => {
    expect(hasRadarCoverage(52.52, 13.41)).toBe(true);
    expect(hasRadarCoverage(47.8, 13.04)).toBe(true); // Salzburg
    expect(hasRadarCoverage(48.21, 16.37)).toBe(false); // Vienna
    expect(hasRadarCoverage(39.57, 2.65)).toBe(false); // Mallorca
  });

  it('sends only rounded coordinates and caches per place', async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify(payload())));
    vi.stubGlobal('fetch', fetchMock);
    await fetchRainRadar(52.52437, 13.41053);
    await fetchRainRadar(52.5244, 13.4105);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('lat=52.52&lon=13.41&');
    await fetchRainRadar(48.14, 11.58);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(roundRadarCoord(13.41053)).toBe(13.41);
  });
});
