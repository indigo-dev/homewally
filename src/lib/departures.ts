import { useCallback } from 'react';
import pkg from '../../package.json';
import { getLanguage } from '../i18n';
import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import { departureFeed, type DepartureFeed } from './departureFeed';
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

export const MAP_STYLE_IDS = [
  'auto',
  'ofm-bright',
  'ofm-positron',
  'ofm-liberty',
  'ofm-dark',
  'ofm-fiord',
  'osm-standard',
  'osm-de',
  'osm-hot',
  'cyclosm',
  'opentopomap',
] as const;

export type MapStyleId = (typeof MAP_STYLE_IDS)[number];

export function isMapStyleId(v: unknown): v is MapStyleId {
  return typeof v === 'string' && (MAP_STYLE_IDS as readonly string[]).includes(v);
}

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
  /** Preferred map style for route cards, widgets & map modal */
  mapStyle?: MapStyleId;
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
  /** Optional formatted address / city / postcode line for disambiguation */
  subtitle?: string;
  /** Full display label saved when picked (falls back to `name`) */
  fullName?: string;
  kind: 'stop' | 'address' | 'poi';
  lat: number;
  lon: number;
  products?: TransitProduct[];
  distanceM?: number;
}

export interface LiveDeparture {
  realtime?: boolean;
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
  realtime?: boolean;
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
  const mapStyle = isMapStyleId(raw.mapStyle) && raw.mapStyle !== 'auto' ? raw.mapStyle : undefined;
  return mapStyle ? { stops, routes, home, trafficProvider, mapStyle } : { stops, routes, home, trafficProvider };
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

export function evaluateWalkStatus(dep: LiveDeparture, walkMin: number, now = new Date()) {
  const mins = minutesUntilDeparture(dep.when, now);
  const leave = new Date(Date.parse(dep.when) - walkMin * 60_000);
  const remaining = Math.floor((leave.getTime() - now.getTime()) / 60_000);
  const status: WalkStatus = dep.cancelled
    ? 'cancelled'
    : !Number.isFinite(remaining) || remaining < 0
      ? 'missed'
      : remaining <= 3
        ? 'goNow'
        : 'ok';
  return { mins, status, leave, remaining };
}

export function scopedDepartures<T extends { memberIds: string[] }>(items: T[], selected: ReadonlySet<string>) {
  if (!selected.size) return items;
  return [...items.filter((item) => item.memberIds.some((id) => selected.has(id))), ...items.filter((item) => !item.memberIds.length)];
}

export function departureBoard(list: LiveDeparture[], stop: DepartureStop, now: Date) {
  const rows = filterDeparturesForStop(list, stop)
    .filter((dep) => Date.parse(dep.when) >= now.getTime())
    .map((dep) => ({ dep, ...evaluateWalkStatus(dep, stop.walkMin, now) }));
  const reachable = rows.filter((row) => row.status === 'ok' || row.status === 'goNow');
  return { rows, reachable, first: reachable[0] };
}

/** A recurring time refers to its next local occurrence, including across midnight. */
export function arrivalTarget(arriveBy: string | undefined, now: Date) {
  if (!arriveBy || !TIME_RE.test(arriveBy)) return;
  const [hours, minutes] = arriveBy.split(':').map(Number);
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target < now) target.setDate(target.getDate() + 1);
  return target;
}

export function journeyBoard(list: LiveJourney[], route: SavedRoute, now: Date) {
  const target = arrivalTarget(route.arriveBy, now);
  const rows = list.filter((item) => Date.parse(item.departure) >= now.getTime());
  const usable = rows.filter((item) => !item.cancelled && (!target || Date.parse(item.arrival) <= target.getTime()));
  return { target, rows, usable, first: usable[0] };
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

const PHOTON_API = 'https://photon.komoot.io';

async function photonRequest(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  const url = `${PHOTON_API}/${path}?${new URLSearchParams(params)}`;
  if (capabilities.nativeHttp) {
    signal?.throwIfAborted();
    const res = await nativeRequest('get', {
      url,
      headers: { Accept: 'application/json', 'User-Agent': `HomeWally/${pkg.version} (+https://github.com/indigo-dev/homewally)` },
      responseType: 'json',
      connectTimeout: 8_000,
      readTimeout: 8_000,
    });
    signal?.throwIfAborted();
    if (res.status < 200 || res.status >= 300) throw new Error(`Photon HTTP ${res.status}`);
    return res.data;
  }
  const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
  return res.json();
}

const strProp = (obj: Record<string, unknown>, key: string): string | undefined => {
  const v = obj[key];
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

/** Parses Photon (OpenStreetMap) GeoJSON features into clean address & POI autocomplete results. */
export function parsePhotonPlaces(raw: unknown): PlaceSearchResult[] {
  if (!isRecord(raw) || !Array.isArray(raw.features)) return [];
  const seen = new Set<string>();
  const out: PlaceSearchResult[] = [];
  for (const feat of raw.features) {
    if (!isRecord(feat) || !isRecord(feat.geometry) || !isRecord(feat.properties)) continue;
    const coords = feat.geometry.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const p = feat.properties;
    const propName = strProp(p, 'name');
    const street = strProp(p, 'street');
    const house = strProp(p, 'housenumber');
    const postcode = strProp(p, 'postcode');
    const city = strProp(p, 'city') ?? strProp(p, 'town') ?? strProp(p, 'village') ?? strProp(p, 'municipality') ?? strProp(p, 'county');
    const district = strProp(p, 'district') ?? strProp(p, 'locality');
    const state = strProp(p, 'state');
    const country = strProp(p, 'country');
    const osmKey = strProp(p, 'osm_key');
    const streetLine = street ? (house ? `${street} ${house}` : street) : undefined;
    const cityLine = [postcode, city].filter(Boolean).join(' ') || undefined;

    const isPoi = Boolean(
      propName &&
      propName !== street &&
      propName !== city &&
      (osmKey === 'amenity' ||
        osmKey === 'shop' ||
        osmKey === 'tourism' ||
        osmKey === 'leisure' ||
        osmKey === 'office' ||
        osmKey === 'railway'),
    );

    const primary = isPoi ? propName! : (streetLine ?? propName ?? cityLine);
    if (!primary) continue;

    const subParts: string[] = [];
    const pushUnique = (val?: string) => {
      if (!val) return;
      const lower = val.toLowerCase();
      if (lower === primary.toLowerCase()) return;
      if (subParts.some((s) => s.toLowerCase() === lower || s.toLowerCase().includes(lower))) return;
      subParts.push(val);
    };
    if (isPoi) pushUnique(streetLine);
    if (district && district !== city) pushUnique(district);
    pushUnique(cityLine);
    if (!cityLine) pushUnique(state);
    if (!subParts.length) pushUnique(country);
    const subtitle = subParts.join(', ') || undefined;
    const fullName = city && !primary.toLowerCase().includes(city.toLowerCase()) ? `${primary}, ${city}` : primary;

    const dedupeKey = `${primary.toLowerCase()}|${(city ?? '').toLowerCase()}|${lat.toFixed(3)},${lon.toFixed(3)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    out.push({
      name: primary,
      subtitle,
      fullName,
      kind: isPoi ? 'poi' : 'address',
      lat,
      lon,
    });
  }
  return out;
}

export async function searchAddressPlaces(
  query: string,
  opts?: { lang?: string; bias?: { lat: number; lon: number }; signal?: AbortSignal },
): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const lang = (opts?.lang ?? getLanguage()).startsWith('de') ? 'de' : 'en';
  const params: Record<string, string> = { q, limit: '8', lang };
  if (opts?.bias && Number.isFinite(opts.bias.lat) && Number.isFinite(opts.bias.lon)) {
    params.lat = String(opts.bias.lat);
    params.lon = String(opts.bias.lon);
  }
  const data = await photonRequest('api', params, opts?.signal);
  return parsePhotonPlaces(data).slice(0, 8);
}

export async function reverseGeocodeAddress(
  lat: number,
  lon: number,
  opts?: { lang?: string; signal?: AbortSignal },
): Promise<PlaceSearchResult | null> {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) return null;
  const lang = (opts?.lang ?? getLanguage()).startsWith('de') ? 'de' : 'en';
  const data = await photonRequest('reverse', { lat: String(lat), lon: String(lon), lang, limit: '1' }, opts?.signal);
  return parsePhotonPlaces(data)[0] ?? null;
}

export async function searchTransitPlaces(query: string, signal?: AbortSignal): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await transitRequest('v1/geocode', { text: q }, signal);
  return parseTransitPlaces(data).slice(0, 8);
}

/** Mode-aware autocomplete: Photon address search for car/bike; merged Transitous stops + Photon addresses for transit. */
export async function searchRoutePlaces(
  query: string,
  mode: RouteMode,
  opts?: { lang?: string; bias?: { lat: number; lon: number }; signal?: AbortSignal },
): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  if (mode === 'car' || mode === 'bike') {
    try {
      const addresses = await searchAddressPlaces(q, opts);
      if (addresses.length > 0) return addresses;
    } catch (e) {
      if (opts?.signal?.aborted) throw e;
    }
    return searchTransitPlaces(q, opts?.signal);
  }
  const [transitRes, addrRes] = await Promise.allSettled([searchTransitPlaces(q, opts?.signal), searchAddressPlaces(q, opts)]);
  if (opts?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const transit = transitRes.status === 'fulfilled' ? transitRes.value : [];
  const addresses = addrRes.status === 'fulfilled' ? addrRes.value : [];
  if (transit.length === 0 && addresses.length === 0) {
    if (transitRes.status === 'rejected') throw transitRes.reason;
    if (addrRes.status === 'rejected') throw addrRes.reason;
    return [];
  }
  const merged: PlaceSearchResult[] = [];
  const seen = new Set<string>();
  const addUnique = (r: PlaceSearchResult) => {
    const key = `${r.kind}:${r.name.toLowerCase()}:${r.lat.toFixed(2)},${r.lon.toFixed(2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(r);
  };
  // Prioritize transit stops, then street addresses & POIs
  transit
    .filter((r) => r.kind === 'stop')
    .slice(0, 5)
    .forEach(addUnique);
  addresses.slice(0, 5).forEach(addUnique);
  transit
    .filter((r) => r.kind !== 'stop')
    .slice(0, 3)
    .forEach(addUnique);
  return merged.slice(0, 8);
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

const depCache = new Map<string, DepartureFeed<LiveDeparture[]>>();
const journeyCache = new Map<string, DepartureFeed<LiveJourney[]>>();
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

export function stopFeed(stop: Pick<DepartureStop, 'id' | 'name'>) {
  const key = JSON.stringify([stop.id, stop.name]);
  const cached = depCache.get(key);
  if (cached) return cached;
  const feed = departureFeed(
    async () => {
      const stopId = await resolveStopId(stop);
      const json = await transitRequest('v6/stoptimes', { stopId, n: '24' });
      const end = Date.now() + 90 * 60_000;
      const parsed = parseApiDepartures(json).filter((departure) => Date.parse(departure.when) <= end);
      return parsed;
    },
    CACHE_TTL_MS,
    60_000,
  );
  depCache.set(key, feed);
  return feed;
}

export function fetchStopDepartures(stop: Pick<DepartureStop, 'id' | 'name'>, force = false) {
  return stopFeed(stop).fetchData(force);
}

function transitEndpoint(place: RoutePlace): string {
  return place.id && !/^\d+$/.test(place.id) ? place.id : String(place.lat) + ',' + String(place.lon);
}

export function journeyFeed(route: SavedRoute) {
  const fromPlace = transitEndpoint(route.from);
  const toPlace = transitEndpoint(route.to);
  const cacheKey = fromPlace + '->' + toPlace;
  const cached = journeyCache.get(cacheKey);
  if (cached) return cached;
  const feed = departureFeed(
    async () => {
      const json = await transitRequest('v6/plan', { fromPlace, toPlace, numItineraries: '3' });
      return parseApiJourneys(json);
    },
    JOURNEY_CACHE_TTL_MS,
    300_000,
  );
  journeyCache.set(cacheKey, feed);
  return feed;
}

export function fetchTransitJourneys(route: SavedRoute, force = false) {
  return journeyFeed(route).fetchData(force);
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

  const upsertRoute = useCallback((route: SavedRoute, rememberStart = false) => {
    departuresStore.set((cur) => {
      const clean = sanitizeRoute(route);
      if (!clean) return cur;
      const idx = cur.routes.findIndex((r) => r.id === clean.id);
      const routes = idx >= 0 ? cur.routes.map((r, i) => (i === idx ? clean : r)) : [...cur.routes, clean];
      return { ...cur, routes, home: rememberStart ? clean.from : cur.home };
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

  const setMapStyle = useCallback((mapStyle: MapStyleId) => {
    departuresStore.set((cur) => {
      if (mapStyle === 'auto') {
        const next = { ...cur };
        delete next.mapStyle;
        return next;
      }
      return { ...cur, mapStyle };
    });
  }, []);

  return {
    stops: state.stops,
    routes: state.routes,
    home: state.home,
    trafficProvider: state.trafficProvider ?? 'osrm',
    mapStyle: state.mapStyle ?? 'auto',
    upsertStop,
    removeStop,
    moveStop,
    upsertRoute,
    removeRoute,
    setHome,
    setTrafficProvider,
    setMapStyle,
  };
}
