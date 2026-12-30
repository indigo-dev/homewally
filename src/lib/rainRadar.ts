import { isRecord } from './persisted';

/**
 * Rain radar of the German weather service (DWD, product RV, CC BY 4.0) through the free Bright Sky API:
 * the past hour and a forecast for the next two hours in 5-minute steps, 1 km grid, Germany and its border regions.
 */
const RADAR_URL = 'https://api.brightsky.dev/radar';
const CACHE_TTL_MS = 5 * 60_000;
/** Radar data around the place, in metres to each side */
const DISTANCE_M = 200_000;
const PAST_MS = 60 * 60_000;
const FORECAST_MS = 2 * 60 * 60_000;

export interface RadarFrame {
  /** Unix timestamp in seconds */
  time: number;
  /** Base64 grid of 16-bit values in 0.01 mm per 5 minutes */
  data: string;
  kind: 'past' | 'forecast';
}

/** Section of the DWD grid in pixels (edges inclusive) */
export interface RadarGrid {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface RadarData {
  frames: RadarFrame[];
  /** Index of the most recent measured frame */
  nowIndex: number;
  grid: RadarGrid;
  bounds: { south: number; west: number; north: number; east: number };
  compressed: boolean;
}

/** Rounds coordinates to ~1.1 km precision for calm privacy-friendly map centering. */
export function roundRadarCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/* ------------------------------------------------------------------ coverage */

/** DWD radar sites (lat, lon). Precipitation is measured up to 150 km around each of them. */
const SITES: readonly (readonly [number, number])[] = [
  [54.0, 10.05], // Boostedt
  [51.12, 13.77], // Dresden
  [49.54, 12.4], // Eisberg
  [53.34, 7.02], // Emden
  [51.41, 6.97], // Essen
  [47.87, 8.0], // Feldberg
  [51.31, 8.8], // Flechtdorf
  [52.46, 9.69], // Hannover
  [48.17, 12.1], // Isen
  [48.04, 10.22], // Memmingen
  [50.5, 11.13], // Neuhaus
  [50.11, 6.55], // Neuheilenbach
  [49.98, 8.71], // Offenthal
  [52.65, 13.86], // Prötzel
  [54.18, 12.06], // Rostock
  [48.59, 9.78], // Türkheim
  [52.16, 11.18], // Ummendorf
];
const SITE_RANGE_KM = 150;

/** Outside of this area the grid is always 0, which would look like "no rain". */
export function hasRadarCoverage(lat: number, lon: number): boolean {
  return SITES.some(([sLat, sLon]) => {
    const dy = (lat - sLat) * 111.2;
    const dx = (lon - sLon) * 111.2 * Math.cos((sLat * Math.PI) / 180);
    return Math.hypot(dx, dy) <= SITE_RANGE_KM;
  });
}

/* ------------------------------------------------------------------ projection */

const RAD = Math.PI / 180;
const A = 6378137;
const E = Math.sqrt(1 - (6356752.3142451802 / A) ** 2);
const isoFactor = (phi: number) => Math.tan(Math.PI / 4 - phi / 2) / ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2);
const TRUE_LAT = 60 * RAD;
const SCALE = (A * (Math.cos(TRUE_LAT) / Math.sqrt(1 - (E * Math.sin(TRUE_LAT)) ** 2))) / isoFactor(TRUE_LAT);

/** Position in the DWD grid (polar stereographic, see the Bright Sky docs) for geographic coordinates. */
export function radarPixel(lat: number, lon: number): { x: number; y: number } {
  const rho = SCALE * isoFactor(lat * RAD);
  const theta = (lon - 10) * RAD;
  const easting = rho * Math.sin(theta) + 543196.83521776402;
  const northing = -rho * Math.cos(theta) + 3622588.8619310018;
  return { x: easting / 1000, y: -northing / 1000 };
}

/** For every pixel of a Web Mercator image: the index in the radar grid, or -1 outside of it. */
export function radarLookup(data: Pick<RadarData, 'grid' | 'bounds'>, width: number, height: number): Int32Array {
  const { grid, bounds } = data;
  const mercator = (lat: number) => Math.asinh(Math.tan(lat * RAD));
  const top = mercator(bounds.north);
  const bottom = mercator(bounds.south);
  const lookup = new Int32Array(width * height);
  for (let row = 0; row < height; row++) {
    const lat = Math.atan(Math.sinh(top + ((bottom - top) * (row + 0.5)) / height)) / RAD;
    for (let col = 0; col < width; col++) {
      const lon = bounds.west + ((bounds.east - bounds.west) * (col + 0.5)) / width;
      const p = radarPixel(lat, lon);
      const x = Math.round(p.x) - grid.left;
      const y = Math.round(p.y) - grid.top;
      lookup[row * width + col] = x >= 0 && y >= 0 && x < grid.width && y < grid.height ? y * grid.width + x : -1;
    }
  }
  return lookup;
}

/* ------------------------------------------------------------------ colours */

/** From light rain to a cloudburst: lower limit in mm per hour and RGBA */
const COLORS: readonly (readonly [number, readonly [number, number, number, number]])[] = [
  [50, [150, 30, 170, 235]],
  [25, [214, 40, 57, 230]],
  [10, [245, 130, 32, 225]],
  [5, [247, 201, 48, 220]],
  [2.5, [24, 88, 196, 215]],
  [1, [38, 128, 226, 200]],
  [0.5, [82, 166, 240, 180]],
  [0.2, [134, 200, 250, 150]],
];

export function radarColor(value: number): readonly [number, number, number, number] | null {
  const mmPerHour = (value * 12) / 100;
  return COLORS.find(([from]) => mmPerHour >= from)?.[1] ?? null;
}

/** Paints one frame into RGBA pixels. */
export function paintRadar(values: Uint16Array, lookup: Int32Array, rgba: Uint8ClampedArray): void {
  rgba.fill(0);
  for (let i = 0; i < lookup.length; i++) {
    const value = lookup[i] < 0 ? 0 : values[lookup[i]];
    const color = value ? radarColor(value) : null;
    if (color) rgba.set(color, i * 4);
  }
}

/* ------------------------------------------------------------------ data */

const unpacked = new WeakMap<object, Promise<Uint16Array>>();

/** The grid of one frame, unpacked once so that repeated playback stays smooth. */
export function radarValues(frame: Pick<RadarFrame, 'data'>, compressed: boolean): Promise<Uint16Array> {
  let values = unpacked.get(frame);
  if (!values) unpacked.set(frame, (values = unpack(frame, compressed)));
  return values;
}

async function unpack(frame: Pick<RadarFrame, 'data'>, compressed: boolean): Promise<Uint16Array> {
  const bytes = Uint8Array.from(atob(frame.data), (c) => c.charCodeAt(0));
  if (!compressed) return new Uint16Array(bytes.buffer);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint16Array(await new Response(stream).arrayBuffer());
}

/** Parses a Bright Sky radar response into frames, the grid section and its geographic bounds. */
export function parseRadarPayload(raw: unknown, compressed: boolean): RadarData | null {
  if (!isRecord(raw) || !Array.isArray(raw.radar) || !Array.isArray(raw.bbox) || !isRecord(raw.geometry)) return null;
  const [top, left, bottom, right] = raw.bbox as unknown[];
  if (![top, left, bottom, right].every((n) => Number.isInteger(n))) return null;
  const grid: RadarGrid = {
    top: top as number,
    left: left as number,
    width: (right as number) - (left as number) + 1,
    height: (bottom as number) - (top as number) + 1,
  };
  if (grid.width < 2 || grid.height < 2) return null;

  // Bright Sky sends the corners directly, not wrapped in a ring as GeoJSON has it: accept both
  const coordinates: unknown[] = Array.isArray(raw.geometry.coordinates) ? raw.geometry.coordinates : [];
  const corners = (coordinates.length === 1 && Array.isArray(coordinates[0]) ? (coordinates[0] as unknown[]) : coordinates).filter(
    (p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  );
  if (corners.length < 4) return null;
  const lons = corners.map((p) => p[0]);
  const lats = corners.map((p) => p[1]);

  const frames: RadarFrame[] = [];
  for (const item of raw.radar) {
    if (!isRecord(item) || typeof item.timestamp !== 'string' || typeof item.precipitation_5 !== 'string') continue;
    const time = Date.parse(item.timestamp);
    if (!Number.isFinite(time)) continue;
    // "RADARCOMP::RV::<time of the measurement>": later timestamps from the same source are the forecast
    const measured = typeof item.source === 'string' ? Date.parse(item.source.split('::').at(-1) ?? '') : NaN;
    const forecast = time > (Number.isFinite(measured) ? measured : Date.now());
    frames.push({ time: time / 1000, data: item.precipitation_5, kind: forecast ? 'forecast' : 'past' });
  }
  if (!frames.length) return null;
  frames.sort((a, b) => a.time - b.time);
  const bounds = { south: Math.min(...lats), west: Math.min(...lons), north: Math.max(...lats), east: Math.max(...lons) };
  const nowIndex = Math.max(0, frames.filter((f) => f.kind === 'past').length - 1);
  return { frames, nowIndex, grid, bounds, compressed };
}

let cached: { key: string; data: RadarData; fetchedAt: number } | null = null;

export function clearRainRadarCache(): void {
  cached = null;
}

export async function fetchRainRadar(lat: number, lon: number, force = false, signal?: AbortSignal): Promise<RadarData> {
  const key = `${roundRadarCoord(lat)},${roundRadarCoord(lon)}`;
  if (!force && cached?.key === key && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.data;
  const compressed = typeof DecompressionStream !== 'undefined';
  const params = new URLSearchParams({
    lat: String(roundRadarCoord(lat)),
    lon: String(roundRadarCoord(lon)),
    distance: String(DISTANCE_M),
    format: compressed ? 'compressed' : 'bytes',
    date: new Date(Date.now() - PAST_MS).toISOString(),
    last_date: new Date(Date.now() + FORECAST_MS).toISOString(),
  });
  const res = await fetch(`${RADAR_URL}?${params}`, { signal: signal ?? AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Bright Sky HTTP ${res.status}`);
  const parsed = parseRadarPayload(await res.json(), compressed);
  if (!parsed) throw new Error('Radar payload empty');
  cached = { key, data: parsed, fetchedAt: Date.now() };
  return parsed;
}
