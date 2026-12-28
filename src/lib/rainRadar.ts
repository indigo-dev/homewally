import pkg from '../../package.json';
import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import { isRecord } from './persisted';

const RAINVIEWER_URL = 'https://api.rainviewer.com/public/weather-maps.json';
const CACHE_TTL_MS = 5 * 60_000;

export interface RadarFrame {
  /** Unix timestamp in seconds */
  time: number;
  /** Relative RainViewer tile path (e.g. "/v2/radar/1700000000") */
  path: string;
  kind: 'past' | 'nowcast';
}

export interface RadarData {
  host: string;
  generated: number;
  frames: RadarFrame[];
  /** Index of the most recent observed ('past') frame */
  nowIndex: number;
}

/** Rounds coordinates to ~1.1 km precision for calm privacy-friendly map centering. */
export function roundRadarCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseFrameList(raw: unknown, kind: 'past' | 'nowcast'): RadarFrame[] {
  if (!Array.isArray(raw)) return [];
  const out: RadarFrame[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const time = item.time;
    const path = item.path;
    if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) continue;
    if (typeof path !== 'string' || !path.startsWith('/')) continue;
    out.push({ time: Math.round(time), path, kind });
  }
  return out;
}

/** Parses RainViewer public weather-maps.json payload into normalized radar frames. */
export function parseRainViewerPayload(raw: unknown): RadarData | null {
  if (!isRecord(raw) || !isRecord(raw.radar)) return null;
  const rawHost = typeof raw.host === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(raw.host.trim()) ? raw.host.trim() : '';
  const host = rawHost || 'https://tilecache.rainviewer.com';
  const past = parseFrameList(raw.radar.past, 'past').slice(-12);
  const nowcast = parseFrameList(raw.radar.nowcast, 'nowcast').slice(0, 6);
  const frames = [...past, ...nowcast];
  if (frames.length === 0) return null;
  const nowIndex = past.length > 0 ? past.length - 1 : 0;
  const generated = typeof raw.generated === 'number' && Number.isFinite(raw.generated) ? raw.generated : Math.floor(Date.now() / 1000);
  return { host, generated, frames, nowIndex };
}

/** Builds a RainViewer precipitation tile URL (universal blue-green-red scheme, smooth + snow). */
export function radarTileUrl(host: string, frame: Pick<RadarFrame, 'path'>): string {
  return `${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
}

let cached: { data: RadarData; fetchedAt: number } | null = null;

export function clearRainRadarCache(): void {
  cached = null;
}

export async function fetchRainRadar(force = false, signal?: AbortSignal): Promise<RadarData> {
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  let raw: unknown;
  if (capabilities.nativeHttp) {
    signal?.throwIfAborted();
    const res = await nativeRequest('get', {
      url: RAINVIEWER_URL,
      headers: { Accept: 'application/json', 'User-Agent': `HomeWally/${pkg.version}` },
      responseType: 'json',
      connectTimeout: 8_000,
      readTimeout: 8_000,
    });
    signal?.throwIfAborted();
    if (res.status < 200 || res.status >= 300) throw new Error(`RainViewer HTTP ${res.status}`);
    raw = res.data;
  } else {
    const res = await fetch(RAINVIEWER_URL, { signal: signal ?? AbortSignal.timeout(8_000), headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`RainViewer HTTP ${res.status}`);
    raw = await res.json();
  }
  const parsed = parseRainViewerPayload(raw);
  if (!parsed) throw new Error('RainViewer payload empty');
  cached = { data: parsed, fetchedAt: Date.now() };
  return parsed;
}
