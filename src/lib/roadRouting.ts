import { useCallback, useEffect, useState } from 'react';
import { locale } from '../i18n';
import { isRecord, persisted, usePersisted } from './persisted';
import type { SavedRoute } from './departures';

export type TrafficProvider = 'osrm' | 'tomtom' | 'google';
export type TrafficLevel = 'free' | 'slow' | 'jam' | 'none';

export interface RoadRouteSegment {
  coords: [number, number][];
  level: TrafficLevel;
}

export interface LiveRoadRoute {
  provider: TrafficProvider;
  /** Effective travel time in minutes (including live traffic when available) */
  durationMin: number;
  /** Free-flow duration without traffic in minutes */
  baseDurationMin?: number;
  /** Traffic delay in minutes (>= 0) */
  delayMin: number;
  /** Distance in meters */
  distanceM: number;
  /** Traffic status light */
  traffic: TrafficLevel;
  /** True if live traffic data was used */
  hasLiveTraffic: boolean;
  /** Full polyline [lat, lon][] */
  coords: [number, number][];
  /** Optional traffic-colored segments along the route */
  segments: RoadRouteSegment[];
  /** Optional road summary (e.g. "A3") */
  summary?: string;
}

export interface TrafficSecrets {
  tomtomKey: string;
  googleKey: string;
}

function sanitizeSecrets(raw: unknown): TrafficSecrets {
  if (!isRecord(raw)) return { tomtomKey: '', googleKey: '' };
  return {
    tomtomKey: typeof raw.tomtomKey === 'string' ? raw.tomtomKey.trim() : '',
    googleKey: typeof raw.googleKey === 'string' ? raw.googleKey.trim() : '',
  };
}

/** Local-only API keys for optional live traffic providers — never exported in backups. */
export const trafficSecretsStore = persisted<TrafficSecrets>('fc.departuresSecrets', sanitizeSecrets);

export function useTrafficSecrets() {
  const secrets = usePersisted(trafficSecretsStore);
  const setSecrets = useCallback((patch: Partial<TrafficSecrets>) => {
    trafficSecretsStore.set((cur) => sanitizeSecrets({ ...cur, ...patch }));
  }, []);
  return { secrets, setSecrets };
}

export function classifyTraffic(delayMin: number, baseDurationMin?: number): TrafficLevel {
  if (delayMin <= 2) return 'free';
  const ratio = baseDurationMin && baseDurationMin > 0 ? delayMin / baseDurationMin : 0;
  if (delayMin <= 8 && ratio < 0.28) return 'slow';
  return 'jam';
}

export function formatDistanceKm(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return km >= 100
    ? `${Math.round(km)} km`
    : `${new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(km)} km`;
}

/** Standard Google Encoded Polyline Algorithm Format decoder → [lat, lon][]. */
export function decodeGooglePolyline(encoded: string, precision = 5): [number, number][] {
  const out: [number, number][] = [];
  const scale = 10 ** precision;
  let index = 0;
  let lat = 0;
  let lon = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dLon = result & 1 ? ~(result >> 1) : result >> 1;
    lon += dLon;

    out.push([lat / scale, lon / scale]);
  }
  return out;
}

/* ----------------------------------------------------- Response normalizers */

export function parseOsrmRoute(raw: unknown): LiveRoadRoute | null {
  if (!isRecord(raw) || !Array.isArray(raw.routes) || raw.routes.length === 0) return null;
  const r = raw.routes[0];
  if (!isRecord(r) || typeof r.duration !== 'number' || typeof r.distance !== 'number') return null;

  const coords: [number, number][] = [];
  if (isRecord(r.geometry) && Array.isArray(r.geometry.coordinates)) {
    for (const pt of r.geometry.coordinates) {
      if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        coords.push([pt[1], pt[0]]);
      }
    }
  }
  const durationMin = Math.max(1, Math.round(r.duration / 60));
  return {
    provider: 'osrm',
    durationMin,
    baseDurationMin: durationMin,
    delayMin: 0,
    distanceM: Math.round(r.distance),
    traffic: 'none',
    hasLiveTraffic: false,
    coords,
    segments: coords.length >= 2 ? [{ coords, level: 'none' }] : [],
  };
}

export function parseTomTomRoute(raw: unknown, withTraffic = true): LiveRoadRoute | null {
  if (!isRecord(raw) || !Array.isArray(raw.routes) || raw.routes.length === 0) return null;
  const r = raw.routes[0];
  if (!isRecord(r) || !isRecord(r.summary)) return null;
  const sum = r.summary;
  if (typeof sum.travelTimeInSeconds !== 'number' || typeof sum.lengthInMeters !== 'number') return null;

  const durationMin = Math.max(1, Math.round(sum.travelTimeInSeconds / 60));
  const noTrafficSec = typeof sum.noTrafficTravelTimeInSeconds === 'number' ? sum.noTrafficTravelTimeInSeconds : sum.travelTimeInSeconds;
  const baseDurationMin = Math.max(1, Math.round(noTrafficSec / 60));
  const delaySec =
    typeof sum.trafficDelayInSeconds === 'number' ? sum.trafficDelayInSeconds : Math.max(0, sum.travelTimeInSeconds - noTrafficSec);
  const delayMin = withTraffic ? Math.max(0, Math.round(delaySec / 60)) : 0;

  const coords: [number, number][] = [];
  if (Array.isArray(r.legs)) {
    for (const leg of r.legs) {
      if (!isRecord(leg) || !Array.isArray(leg.points)) continue;
      for (const pt of leg.points) {
        if (isRecord(pt) && typeof pt.latitude === 'number' && typeof pt.longitude === 'number') {
          coords.push([pt.latitude, pt.longitude]);
        }
      }
    }
  }

  const segments: RoadRouteSegment[] = [];
  if (coords.length >= 2) {
    // Base free-flow track, then overlay traffic jam/slow sections if present
    segments.push({ coords, level: withTraffic ? 'free' : 'none' });
    if (withTraffic && Array.isArray(r.sections)) {
      for (const sec of r.sections) {
        if (!isRecord(sec) || sec.sectionType !== 'TRAFFIC') continue;
        const start = typeof sec.startPointIndex === 'number' ? sec.startPointIndex : -1;
        const end = typeof sec.endPointIndex === 'number' ? sec.endPointIndex : -1;
        if (start < 0 || end <= start || end >= coords.length) continue;
        const mag = typeof sec.magnitudeOfDelay === 'number' ? sec.magnitudeOfDelay : 1;
        const level: TrafficLevel = mag >= 3 || sec.simpleCategory === 'JAM' ? 'jam' : 'slow';
        segments.push({ coords: coords.slice(start, end + 1), level });
      }
    }
  }

  return {
    provider: 'tomtom',
    durationMin,
    baseDurationMin,
    delayMin,
    distanceM: Math.round(sum.lengthInMeters),
    traffic: withTraffic ? classifyTraffic(delayMin, baseDurationMin) : 'none',
    hasLiveTraffic: withTraffic,
    coords,
    segments,
  };
}

function parseGoogleDurationSec(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^(\d+(?:\.\d+)?)s$/);
  return m ? Number(m[1]) : null;
}

export function parseGoogleRoute(raw: unknown, withTraffic = true): LiveRoadRoute | null {
  if (!isRecord(raw) || !Array.isArray(raw.routes) || raw.routes.length === 0) return null;
  const r = raw.routes[0];
  if (!isRecord(r)) return null;
  const durSec = parseGoogleDurationSec(r.duration);
  if (durSec === null || typeof r.distanceMeters !== 'number') return null;

  const staticSec = parseGoogleDurationSec(r.staticDuration) ?? durSec;
  const durationMin = Math.max(1, Math.round(durSec / 60));
  const baseDurationMin = Math.max(1, Math.round(staticSec / 60));
  const delayMin = withTraffic ? Math.max(0, Math.round((durSec - staticSec) / 60)) : 0;

  const encoded = isRecord(r.polyline) && typeof r.polyline.encodedPolyline === 'string' ? r.polyline.encodedPolyline : '';
  const coords = encoded ? decodeGooglePolyline(encoded) : [];

  const segments: RoadRouteSegment[] = [];
  const advisory = isRecord(r.travelAdvisory) ? r.travelAdvisory : null;
  const intervals = advisory && Array.isArray(advisory.speedReadingIntervals) ? advisory.speedReadingIntervals : [];

  if (coords.length >= 2 && withTraffic && intervals.length > 0) {
    for (const iv of intervals) {
      if (!isRecord(iv)) continue;
      const start = typeof iv.startPolylinePointIndex === 'number' ? iv.startPolylinePointIndex : 0;
      const end = typeof iv.endPolylinePointIndex === 'number' ? iv.endPolylinePointIndex : coords.length - 1;
      if (end <= start || start >= coords.length) continue;
      const speed = iv.speed;
      const level: TrafficLevel = speed === 'TRAFFIC_JAM' ? 'jam' : speed === 'SLOW' ? 'slow' : 'free';
      segments.push({ coords: coords.slice(start, Math.min(end + 1, coords.length)), level });
    }
  } else if (coords.length >= 2) {
    segments.push({ coords, level: withTraffic ? 'free' : 'none' });
  }

  return {
    provider: 'google',
    durationMin,
    baseDurationMin,
    delayMin,
    distanceM: Math.round(r.distanceMeters),
    traffic: withTraffic ? classifyTraffic(delayMin, baseDurationMin) : 'none',
    hasLiveTraffic: withTraffic,
    coords,
    segments,
    summary: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : undefined,
  };
}

/* ----------------------------------------------------------- Network clients */

const roadCache = new Map<string, { fetchedAt: number; data: LiveRoadRoute }>();
const ROAD_CACHE_TTL_MS = 10 * 60_000; // 10 minutes to stay comfortably inside free tiers

export function clearRoadCache(): void {
  roadCache.clear();
}

export async function fetchRoadRoute(
  route: SavedRoute,
  provider: TrafficProvider,
  secrets: TrafficSecrets,
  force = false,
): Promise<LiveRoadRoute> {
  const isBike = route.mode === 'bike';
  const effectiveProvider: TrafficProvider =
    provider === 'tomtom' && secrets.tomtomKey ? 'tomtom' : provider === 'google' && secrets.googleKey ? 'google' : 'osrm';

  const cacheKey = `${effectiveProvider}:${route.mode}:${route.from.lat},${route.from.lon}->${route.to.lat},${route.to.lon}`;
  const cached = roadCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < ROAD_CACHE_TTL_MS) {
    return cached.data;
  }

  let parsed: LiveRoadRoute | null;

  if (effectiveProvider === 'tomtom') {
    const travelMode = isBike ? 'bicycle' : 'car';
    const trafficFlag = isBike ? 'false' : 'true';
    const url =
      `https://api.tomtom.com/routing/1/calculateRoute/${route.from.lat},${route.from.lon}:${route.to.lat},${route.to.lon}/json` +
      `?key=${encodeURIComponent(secrets.tomtomKey)}&traffic=${trafficFlag}&travelMode=${travelMode}&sectionType=traffic`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`TomTom HTTP ${res.status}`);
    parsed = parseTomTomRoute(await res.json(), !isBike);
  } else if (effectiveProvider === 'google') {
    const body: Record<string, unknown> = {
      origin: { location: { latLng: { latitude: route.from.lat, longitude: route.from.lon } } },
      destination: { location: { latLng: { latitude: route.to.lat, longitude: route.to.lon } } },
      travelMode: isBike ? 'BICYCLE' : 'DRIVE',
    };
    if (!isBike) {
      body.routingPreference = 'TRAFFIC_AWARE_OPTIMAL';
      body.extraComputations = ['TRAFFIC_ON_POLYLINE'];
    }
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': secrets.googleKey,
        'X-Goog-FieldMask':
          'routes.duration,routes.staticDuration,routes.distanceMeters,routes.description,routes.polyline.encodedPolyline,routes.travelAdvisory.speedReadingIntervals',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Google Routes HTTP ${res.status}`);
    parsed = parseGoogleRoute(await res.json(), !isBike);
  } else {
    const profile = isBike ? 'cycling' : 'driving';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${route.from.lon},${route.from.lat};${route.to.lon},${route.to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    parsed = parseOsrmRoute(await res.json());
  }

  if (!parsed) throw new Error('No road route returned');
  roadCache.set(cacheKey, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

/** Live-polling hook for car/bike routes (auto-refreshes every 10 min while visible). */
export function useLiveRoadRoutes(routes: SavedRoute[], provider: TrafficProvider, secrets: TrafficSecrets) {
  const [byRoute, setByRoute] = useState<Record<string, LiveRoadRoute>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const routeKey = `${provider}:${secrets.tomtomKey ? 't' : ''}:${secrets.googleKey ? 'g' : ''}:${routes
    .map((r) => `${r.id}:${r.mode}:${r.from.lat},${r.from.lon}->${r.to.lat},${r.to.lon}`)
    .join('|')}`;

  const refresh = useCallback(
    async (force = false) => {
      if (routes.length === 0) return;
      setLoading(true);
      try {
        const entries = await Promise.all(routes.map(async (r) => [r.id, await fetchRoadRoute(r, provider, secrets, force)] as const));
        setByRoute(Object.fromEntries(entries));
        setError(null);
        setUpdatedAt(new Date());
      } catch {
        setError('network');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  );

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void refresh(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, ROAD_CACHE_TTL_MS);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [refresh]);

  return { byRoute, loading, error, updatedAt, refresh };
}
