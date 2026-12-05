import { useCallback, useEffect, useState } from 'react';
import { isRecord, persisted, usePersisted } from './persisted';
import type { TrafficProvider } from './roadRouting';
import { distanceToStop, parseApiDepartures, parseApiJourneys, parseTransitPlaces, transitRequest } from './transitous';

export type TransitProduct = 'suburban' | 'subway' | 'tram' | 'bus' | 'regional' | 'express' | 'ferry';

export const TRANSIT_PRODUCTS: readonly TransitProduct[] = ['suburban', 'subway', 'tram', 'bus', 'regional', 'express', 'ferry'];

export const PRODUCT_META: Record<TransitProduct, { short: string; color: string; icon: string }> = {
  suburban: { short: 'S', color: '#16a34a', icon: '🚆' },
  subway: { short: 'U', color: '#2563eb', icon: '🚇' },
  tram: { short: 'Tram', color: '#dc2626', icon: '🚊' },
  bus: { short: 'Bus', color: '#9333ea', icon: '🚌' },
  regional: { short: 'RE', color: '#b91c1c', icon: '🚆' },
  express: { short: 'ICE', color: '#475569', icon: '🚄' },
  ferry: { short: 'F', color: '#0284c7', icon: '⛴️' },
};

export interface DepartureStop {
  /** Transitous stop ID or the HAFAS ID from an older backup. */
  id: string;
  /** Official stop name */
  name: string;
  /** Optional custom short label (e.g. "Schulbus") */
  label?: string;
  /** Walking time from front door in minutes */
  walkMin: number;
  /** Enabled transit products */
  products: TransitProduct[];
  /** Optional case-insensitive substring filter for destination/direction */
  directionFilter?: string;
  /** Optional comma-separated line names (e.g. "S1, 12") */
  lineFilter?: string;
  /** Optional assigned family members */
  memberIds: string[];
}

export type RouteMode = 'transit' | 'car' | 'bike';

export const ROUTE_MODES: readonly RouteMode[] = ['transit', 'car', 'bike'];

export const ROUTE_ICONS = ['💼', '🏫', '🎓', '🏠', '🏋️', '🏥', '🛒', '👵', '⚽', '🎵', '🚆', '📍'] as const;

export interface RoutePlace {
  /** Provider stop ID if selected place is a transit stop. */
  id?: string;
  /** Human-readable place / stop / address name */
  name: string;
  lat: number;
  lon: number;
}

export interface SavedRoute {
  id: string;
  /** Short user label (e.g. "Arbeit", "Schule", "Uni") */
  label: string;
  /** Emoji icon */
  icon: string;
  mode: RouteMode;
  from: RoutePlace;
  to: RoutePlace;
  /** Optional target arrival time HH:MM (e.g. "08:30") */
  arriveBy?: string;
  /** Assigned family members */
  memberIds: string[];
}

export interface DeparturesState {
  stops: DepartureStop[];
  routes: SavedRoute[];
  /** Optional saved Home origin reused as default start for new routes */
  home?: RoutePlace;
  /** Selected routing/traffic provider for car & bike routes */
  trafficProvider?: TrafficProvider;
}

export interface StopSearchResult {
  id: string;
  name: string;
  products: TransitProduct[];
  distanceM?: number;
  lat?: number;
  lon?: number;
}

export interface PlaceSearchResult {
  id?: string;
  name: string;
  kind: 'stop' | 'address' | 'poi';
  lat: number;
  lon: number;
  products?: TransitProduct[];
  distanceM?: number;
}

export interface LiveDeparture {
  tripId: string;
  line: string;
  product: TransitProduct;
  direction: string;
  /** Effective ISO departure timestamp (real-time if available, else planned) */
  when: string;
  /** Planned ISO departure timestamp */
  plannedWhen: string;
  /** Delay in minutes (0 = on time, >0 = late, <0 = early) */
  delayMin: number;
  platform?: string;
  cancelled: boolean;
  remark?: string;
}

export interface JourneyLeg {
  walking: boolean;
  line?: string;
  product?: TransitProduct;
  direction?: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLon?: number;
  destLat?: number;
  destLon?: number;
  departure: string;
  plannedDeparture: string;
  arrival: string;
  plannedArrival: string;
  departureDelayMin: number;
  arrivalDelayMin: number;
  departurePlatform?: string;
  cancelled: boolean;
  distanceM?: number;
  /** [lat, lon][] polyline coordinates for map rendering */
  coords: [number, number][];
}

export interface LiveJourney {
  id: string;
  departure: string;
  arrival: string;
  durationMin: number;
  delayMin: number;
  transfers: number;
  cancelled: boolean;
  legs: JourneyLeg[];
}

export type WalkStatus = 'cancelled' | 'missed' | 'goNow' | 'ok';

const PRODUCT_SET = new Set<string>(TRANSIT_PRODUCTS);
const DEFAULT_PRODUCTS: TransitProduct[] = ['suburban', 'subway', 'tram', 'bus', 'regional'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function defaultDeparturesState(): DeparturesState {
  return { stops: [], routes: [] };
}

function sanitizeStop(v: unknown): DepartureStop | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  const id = v.id.trim();
  const name = v.name.trim();
  if (!id || !name) return null;
  const walkMin = typeof v.walkMin === 'number' && Number.isFinite(v.walkMin) ? Math.max(0, Math.min(60, Math.round(v.walkMin))) : 5;
  const products = Array.isArray(v.products)
    ? [...new Set(v.products.filter((p): p is TransitProduct => typeof p === 'string' && PRODUCT_SET.has(p)))]
    : DEFAULT_PRODUCTS;
  const memberIds = Array.isArray(v.memberIds)
    ? [...new Set(v.memberIds.filter((m): m is string => typeof m === 'string' && m.length > 0))]
    : [];
  return {
    id,
    name,
    label: typeof v.label === 'string' && v.label.trim() ? v.label.trim() : undefined,
    walkMin,
    products: products.length ? products : DEFAULT_PRODUCTS,
    directionFilter: typeof v.directionFilter === 'string' && v.directionFilter.trim() ? v.directionFilter.trim() : undefined,
    lineFilter: typeof v.lineFilter === 'string' && v.lineFilter.trim() ? v.lineFilter.trim() : undefined,
    memberIds,
  };
}

function sanitizePlace(v: unknown): RoutePlace | null {
  if (!isRecord(v) || typeof v.name !== 'string') return null;
  const name = v.name.trim();
  if (!name) return null;
  if (typeof v.lat !== 'number' || typeof v.lon !== 'number' || !Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return null;
  return {
    id: typeof v.id === 'string' && v.id.trim() ? v.id.trim() : undefined,
    name,
    lat: v.lat,
    lon: v.lon,
  };
}

function sanitizeRoute(v: unknown): SavedRoute | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.label !== 'string') return null;
  const id = v.id.trim();
  const label = v.label.trim();
  const from = sanitizePlace(v.from);
  const to = sanitizePlace(v.to);
  if (!id || !label || !from || !to) return null;
  const memberIds = Array.isArray(v.memberIds)
    ? [...new Set(v.memberIds.filter((m): m is string => typeof m === 'string' && m.length > 0))]
    : [];
  const arriveBy = typeof v.arriveBy === 'string' && TIME_RE.test(v.arriveBy.trim()) ? v.arriveBy.trim() : undefined;
  const mode: RouteMode = v.mode === 'car' || v.mode === 'bike' ? v.mode : 'transit';
  return {
    id,
    label,
    icon: typeof v.icon === 'string' && v.icon.trim() ? v.icon.trim() : '🧭',
    mode,
    from,
    to,
    arriveBy,
    memberIds,
  };
}

export function sanitizeDeparturesState(raw: unknown): DeparturesState {
  if (!isRecord(raw)) return defaultDeparturesState();
  const stops = Array.isArray(raw.stops) ? raw.stops.map(sanitizeStop).filter((x): x is DepartureStop => Boolean(x)) : [];
  const routes = Array.isArray(raw.routes) ? raw.routes.map(sanitizeRoute).filter((x): x is SavedRoute => Boolean(x)) : [];
  const home = sanitizePlace(raw.home) ?? undefined;
  const trafficProvider: TrafficProvider =
    raw.trafficProvider === 'tomtom' || raw.trafficProvider === 'google' ? raw.trafficProvider : 'osrm';
  return { stops, routes, home, trafficProvider };
}

export const departuresStore = persisted<DeparturesState>('fc.departures', sanitizeDeparturesState);

export function pruneDeparturesMember(memberId: string): void {
  departuresStore.set((cur) => {
    const inStops = cur.stops.some((s) => s.memberIds.includes(memberId));
    const inRoutes = cur.routes.some((r) => r.memberIds.includes(memberId));
    if (!inStops && !inRoutes) return cur;
    return {
      ...cur,
      stops: cur.stops.map((s) => ({ ...s, memberIds: s.memberIds.filter((id) => id !== memberId) })),
      routes: cur.routes.map((r) => ({ ...r, memberIds: r.memberIds.filter((id) => id !== memberId) })),
    };
  });
}

/* --------------------------------------------------- Status & filtering logic */

export function minutesUntilDeparture(whenIso: string, now = new Date()): number {
  const ts = Date.parse(whenIso);
  if (!Number.isFinite(ts)) return 0;
  return Math.round((ts - now.getTime()) / 60_000);
}

export function evaluateWalkStatus(dep: LiveDeparture, walkMin: number, now = new Date()): { mins: number; status: WalkStatus } {
  const mins = minutesUntilDeparture(dep.when, now);
  if (dep.cancelled) return { mins, status: 'cancelled' };
  if (mins < walkMin) return { mins, status: 'missed' };
  if (mins <= walkMin + 3) return { mins, status: 'goNow' };
  return { mins, status: 'ok' };
}

export function filterDeparturesForStop(departures: LiveDeparture[], stop: DepartureStop): LiveDeparture[] {
  const allowedProducts = new Set(stop.products);
  const dirNeedle = stop.directionFilter?.trim().toLowerCase() ?? '';
  const lineTokens = (stop.lineFilter ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return departures.filter((d) => {
    if (!allowedProducts.has(d.product)) return false;
    if (dirNeedle && !d.direction.toLowerCase().includes(dirNeedle)) return false;
    if (lineTokens.length > 0) {
      const lineLow = d.line.toLowerCase();
      if (!lineTokens.some((tok) => lineLow.replace(/\s+/g, '') === tok.replace(/\s+/g, '') || lineLow.endsWith(` ${tok}`))) return false;
    }
    return true;
  });
}

/** Computes "leave by HH:MM" given a target arrival time and journey duration in minutes. */
export function computeLeaveBy(arriveBy: string | undefined, durationMin: number): string | null {
  if (!arriveBy || !TIME_RE.test(arriveBy) || durationMin <= 0) return null;
  const [h, m] = arriveBy.split(':').map(Number);
  const total = (((h * 60 + m - durationMin) % 1440) + 1440) % 1440;
  const lh = Math.floor(total / 60);
  const lm = total % 60;
  return `${String(lh).padStart(2, '0')}:${String(lm).padStart(2, '0')}`;
}

export function googleMapsDirectionsUrl(route: SavedRoute): string {
  const origin = `${route.from.lat},${route.from.lon}`;
  const dest = `${route.to.lat},${route.to.lon}`;
  const travelmode = route.mode === 'car' ? 'driving' : route.mode === 'bike' ? 'bicycling' : 'transit';
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=${travelmode}`;
}

/* ----------------------------------------------------- Transitous requests */

type TransitStopPlace = PlaceSearchResult & { id: string };

function isTransitStop(place: PlaceSearchResult): place is TransitStopPlace {
  return place.kind === 'stop' && place.id !== undefined;
}

function stopResult(place: TransitStopPlace): StopSearchResult {
  return {
    id: place.id,
    name: place.name,
    lat: place.lat,
    lon: place.lon,
    products: place.products?.length ? place.products : DEFAULT_PRODUCTS,
  };
}

export async function searchTransitStops(query: string, signal?: AbortSignal): Promise<StopSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await transitRequest('v1/geocode', { text: q, type: 'STOP' }, signal);
  return parseTransitPlaces(data).filter(isTransitStop).slice(0, 8).map(stopResult);
}

export async function searchTransitPlaces(query: string): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await transitRequest('v1/geocode', { text: q });
  return parseTransitPlaces(data).slice(0, 8);
}

export async function nearbyTransitStops(lat: number, lon: number, signal?: AbortSignal): Promise<StopSearchResult[]> {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) return [];
  const data = await transitRequest('v1/reverse-geocode', { place: String(lat) + ',' + String(lon), type: 'STOP' }, signal);
  return parseTransitPlaces(data)
    .filter(isTransitStop)
    .map((place) => ({ ...stopResult(place), distanceM: distanceToStop(lat, lon, place) }))
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 6);
}

const depCache = new Map<string, { fetchedAt: number; data: LiveDeparture[] }>();
const journeyCache = new Map<string, { fetchedAt: number; data: LiveJourney[] }>();
const stopIdCache = new Map<string, string>();
const CACHE_TTL_MS = 45_000;
const JOURNEY_CACHE_TTL_MS = 90_000;

// Old backups have numeric HAFAS IDs. Keep saved boards intact and only use an unambiguous name match.
async function resolveStopId(stop: Pick<DepartureStop, 'id' | 'name'>): Promise<string> {
  if (!/^\d+$/.test(stop.id)) return stop.id;
  const cached = stopIdCache.get(stop.id);
  if (cached) return cached;
  const normalize = (name: string) =>
    name
      .toLowerCase()
      .replace(/\bhauptbahnhof\b/g, 'hbf')
      .replace(/\s+/g, ' ')
      .trim();
  const matches = (await searchTransitStops(stop.name)).filter((candidate) => normalize(candidate.name) === normalize(stop.name));
  if (matches.length !== 1) throw new Error('Legacy transit stop could not be matched');
  const resolved = matches[0].id;
  stopIdCache.set(stop.id, resolved);
  return resolved;
}

export async function fetchStopDepartures(stop: Pick<DepartureStop, 'id' | 'name'>, force = false): Promise<LiveDeparture[]> {
  const cached = depCache.get(stop.id);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.data;
  const stopId = await resolveStopId(stop);
  const json = await transitRequest('v6/stoptimes', { stopId, n: '24' });
  const end = Date.now() + 90 * 60_000;
  const parsed = parseApiDepartures(json).filter((departure) => Date.parse(departure.when) <= end);
  depCache.set(stop.id, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

function transitEndpoint(place: RoutePlace): string {
  return place.id && !/^\d+$/.test(place.id) ? place.id : String(place.lat) + ',' + String(place.lon);
}

export async function fetchTransitJourneys(route: SavedRoute, force = false): Promise<LiveJourney[]> {
  const fromPlace = transitEndpoint(route.from);
  const toPlace = transitEndpoint(route.to);
  const cacheKey = fromPlace + '->' + toPlace;
  const cached = journeyCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < JOURNEY_CACHE_TTL_MS) return cached.data;

  const json = await transitRequest('v6/plan', { fromPlace, toPlace, numItineraries: '3' });
  const parsed = parseApiJourneys(json);
  journeyCache.set(cacheKey, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

/* ---------------------------------------------------------------- React hooks */

export function useDeparturesStore() {
  const state = usePersisted(departuresStore);

  const upsertStop = useCallback((stop: DepartureStop, previousId = stop.id) => {
    departuresStore.set((cur) => {
      const clean = sanitizeStop(stop);
      if (!clean) return cur;
      if (previousId !== clean.id && cur.stops.some((s) => s.id === clean.id)) return cur;
      const idx = cur.stops.findIndex((s) => s.id === previousId);
      const stops = idx < 0 ? [...cur.stops, clean] : cur.stops.map((s, i) => (i === idx ? clean : s));
      return { ...cur, stops };
    });
  }, []);

  const removeStop = useCallback((id: string) => {
    departuresStore.set((cur) => ({ ...cur, stops: cur.stops.filter((s) => s.id !== id) }));
  }, []);

  const moveStop = useCallback((id: string, dir: -1 | 1) => {
    departuresStore.set((cur) => {
      const i = cur.stops.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cur.stops.length) return cur;
      const stops = [...cur.stops];
      [stops[i], stops[j]] = [stops[j], stops[i]];
      return { ...cur, stops };
    });
  }, []);

  const upsertRoute = useCallback((route: SavedRoute) => {
    departuresStore.set((cur) => {
      const clean = sanitizeRoute(route);
      if (!clean) return cur;
      const idx = cur.routes.findIndex((r) => r.id === clean.id);
      const routes = idx >= 0 ? cur.routes.map((r, i) => (i === idx ? clean : r)) : [...cur.routes, clean];
      return { ...cur, routes, home: cur.home ?? clean.from };
    });
  }, []);

  const removeRoute = useCallback((id: string) => {
    departuresStore.set((cur) => ({ ...cur, routes: cur.routes.filter((r) => r.id !== id) }));
  }, []);

  const setHome = useCallback((place: RoutePlace | undefined) => {
    departuresStore.set((cur) => ({ ...cur, home: place ? (sanitizePlace(place) ?? undefined) : undefined }));
  }, []);

  const setTrafficProvider = useCallback((trafficProvider: TrafficProvider) => {
    departuresStore.set((cur) => ({ ...cur, trafficProvider }));
  }, []);

  return {
    stops: state.stops,
    routes: state.routes,
    home: state.home,
    trafficProvider: state.trafficProvider ?? 'osrm',
    upsertStop,
    removeStop,
    moveStop,
    upsertRoute,
    removeRoute,
    setHome,
    setTrafficProvider,
  };
}

/** Live-polling hook for one or more stops (auto-refreshes every 60s while tab is visible). */
export function useLiveDepartures(stops: DepartureStop[]) {
  const [byStop, setByStop] = useState<Record<string, LiveDeparture[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const stopKey = JSON.stringify(stops.map(({ id, name }) => [id, name]));

  const refresh = useCallback(
    async (force = false) => {
      if (stops.length === 0) return;
      setLoading(true);
      try {
        const results = await Promise.allSettled(stops.map(async (s) => [s.id, await fetchStopDepartures(s, force)] as const));
        const entries = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
        if (entries.length) {
          setByStop((previous) => ({ ...previous, ...Object.fromEntries(entries) }));
          setUpdatedAt(new Date());
        }
        setError(entries.length === stops.length ? null : 'network');
      } catch {
        setError('network');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopKey],
  );

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void refresh(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [refresh]);

  return { byStop, loading, error, updatedAt, refresh };
}

/** Live-polling hook for saved transit routes (auto-refreshes every 5 min while visible). */
export function useLiveJourneys(routes: SavedRoute[]) {
  const [byRoute, setByRoute] = useState<Record<string, LiveJourney[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const routeKey = JSON.stringify(routes.map((r) => [r.id, transitEndpoint(r.from), transitEndpoint(r.to)]));

  const refresh = useCallback(
    async (force = false) => {
      if (routes.length === 0) return;
      setLoading(true);
      try {
        const entries = await Promise.all(routes.map(async (r) => [r.id, await fetchTransitJourneys(r, force)] as const));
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
    }, 300_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [refresh]);

  return { byRoute, loading, error, updatedAt, refresh };
}
