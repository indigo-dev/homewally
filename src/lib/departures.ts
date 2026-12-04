import { useCallback, useEffect, useState } from 'react';
import { isRecord, persisted, usePersisted } from './persisted';
import type { TrafficProvider } from './roadRouting';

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
  /** HAFAS / EVA stop ID (e.g. "8000105") */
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
  /** HAFAS stop ID if selected place is a transit stop */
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

export const TRANSPORT_API_BASE = 'https://v6.db.transport.rest';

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
      if (!lineTokens.some((tok) => lineLow === tok || lineLow.endsWith(` ${tok}`))) return false;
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

/* ----------------------------------------------------- HAFAS API normalization */

function mapApiProduct(raw: unknown): TransitProduct {
  switch (raw) {
    case 'suburban':
      return 'suburban';
    case 'subway':
      return 'subway';
    case 'tram':
      return 'tram';
    case 'bus':
      return 'bus';
    case 'regional':
    case 'regionalExpress':
      return 'regional';
    case 'national':
    case 'nationalExpress':
    case 'express':
      return 'express';
    case 'ferry':
      return 'ferry';
    default:
      return 'bus';
  }
}

function extractProductsMap(raw: unknown): TransitProduct[] {
  if (!isRecord(raw)) return DEFAULT_PRODUCTS;
  const out: TransitProduct[] = [];
  if (raw.suburban) out.push('suburban');
  if (raw.subway) out.push('subway');
  if (raw.tram) out.push('tram');
  if (raw.bus) out.push('bus');
  if (raw.regional || raw.regionalExpress) out.push('regional');
  if (raw.national || raw.nationalExpress) out.push('express');
  if (raw.ferry) out.push('ferry');
  return out.length ? out : DEFAULT_PRODUCTS;
}

export function parseApiDepartures(raw: unknown): LiveDeparture[] {
  const list = isRecord(raw) && Array.isArray(raw.departures) ? raw.departures : Array.isArray(raw) ? raw : [];
  const out: LiveDeparture[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const lineObj = isRecord(item.line) ? item.line : {};
    const line = typeof lineObj.name === 'string' && lineObj.name.trim() ? lineObj.name.trim() : '?';
    const product = mapApiProduct(lineObj.product);
    const direction = typeof item.direction === 'string' ? item.direction.trim() : '';
    const plannedWhen = typeof item.plannedWhen === 'string' ? item.plannedWhen : typeof item.when === 'string' ? item.when : '';
    const when = typeof item.when === 'string' ? item.when : plannedWhen;
    if (!when) continue;
    const delaySec = typeof item.delay === 'number' && Number.isFinite(item.delay) ? item.delay : 0;
    const platform =
      typeof item.platform === 'string' && item.platform.trim()
        ? item.platform.trim()
        : typeof item.plannedPlatform === 'string' && item.plannedPlatform.trim()
          ? item.plannedPlatform.trim()
          : undefined;
    let remark: string | undefined;
    if (Array.isArray(item.remarks)) {
      const warn = item.remarks.find((r) => isRecord(r) && (r.type === 'warning' || r.type === 'status') && typeof r.text === 'string');
      if (isRecord(warn) && typeof warn.text === 'string') remark = warn.text.trim();
    }
    out.push({
      tripId: typeof item.tripId === 'string' ? item.tripId : `${line}:${plannedWhen}:${direction}`,
      line,
      product,
      direction,
      when,
      plannedWhen,
      delayMin: Math.round(delaySec / 60),
      platform,
      cancelled: item.cancelled === true,
      remark,
    });
  }
  return out.sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
}

function extractLatLon(obj: unknown): { lat?: number; lon?: number } {
  if (!isRecord(obj)) return {};
  const loc = isRecord(obj.location) ? obj.location : obj;
  const lat = typeof loc.latitude === 'number' ? loc.latitude : undefined;
  const lon = typeof loc.longitude === 'number' ? loc.longitude : undefined;
  return { lat, lon };
}

function extractPolylineCoords(
  rawLeg: Record<string, unknown>,
  oLat?: number,
  oLon?: number,
  dLat?: number,
  dLon?: number,
): [number, number][] {
  const coords: [number, number][] = [];
  const poly = rawLeg.polyline;
  if (isRecord(poly) && Array.isArray(poly.features)) {
    for (const f of poly.features) {
      if (!isRecord(f) || !isRecord(f.geometry)) continue;
      const geom = f.geometry;
      if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
        const [lon, lat] = geom.coordinates;
        if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)) {
          coords.push([lat, lon]);
        }
      } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
        for (const pair of geom.coordinates) {
          if (Array.isArray(pair) && pair.length >= 2 && typeof pair[0] === 'number' && typeof pair[1] === 'number') {
            coords.push([pair[1], pair[0]]);
          }
        }
      }
    }
  }
  if (coords.length >= 2) return coords;
  if (oLat !== undefined && oLon !== undefined && dLat !== undefined && dLon !== undefined) {
    return [
      [oLat, oLon],
      [dLat, dLon],
    ];
  }
  return coords;
}

export function parseApiJourneys(raw: unknown): LiveJourney[] {
  const list = isRecord(raw) && Array.isArray(raw.journeys) ? raw.journeys : Array.isArray(raw) ? raw : [];
  const out: LiveJourney[] = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!isRecord(item) || !Array.isArray(item.legs) || item.legs.length === 0) continue;
    const legs: JourneyLeg[] = [];
    for (const rl of item.legs) {
      if (!isRecord(rl)) continue;
      const walking = rl.walking === true || !isRecord(rl.line);
      const lineObj = isRecord(rl.line) ? rl.line : {};
      const origin = isRecord(rl.origin) ? rl.origin : {};
      const dest = isRecord(rl.destination) ? rl.destination : {};
      const plannedDeparture =
        typeof rl.plannedDeparture === 'string' ? rl.plannedDeparture : typeof rl.departure === 'string' ? rl.departure : '';
      const departure = typeof rl.departure === 'string' ? rl.departure : plannedDeparture;
      const plannedArrival = typeof rl.plannedArrival === 'string' ? rl.plannedArrival : typeof rl.arrival === 'string' ? rl.arrival : '';
      const arrival = typeof rl.arrival === 'string' ? rl.arrival : plannedArrival;
      if (!departure || !arrival) continue;

      const depDelaySec = typeof rl.departureDelay === 'number' && Number.isFinite(rl.departureDelay) ? rl.departureDelay : 0;
      const arrDelaySec = typeof rl.arrivalDelay === 'number' && Number.isFinite(rl.arrivalDelay) ? rl.arrivalDelay : 0;
      const { lat: originLat, lon: originLon } = extractLatLon(origin);
      const { lat: destLat, lon: destLon } = extractLatLon(dest);
      const originName =
        typeof origin.name === 'string' && origin.name.trim()
          ? origin.name.trim()
          : typeof origin.address === 'string'
            ? origin.address.trim()
            : '';
      const destinationName =
        typeof dest.name === 'string' && dest.name.trim() ? dest.name.trim() : typeof dest.address === 'string' ? dest.address.trim() : '';
      const departurePlatform =
        typeof rl.departurePlatform === 'string' && rl.departurePlatform.trim()
          ? rl.departurePlatform.trim()
          : typeof rl.plannedDeparturePlatform === 'string' && rl.plannedDeparturePlatform.trim()
            ? rl.plannedDeparturePlatform.trim()
            : undefined;

      legs.push({
        walking,
        line: !walking && typeof lineObj.name === 'string' ? lineObj.name.trim() : undefined,
        product: !walking ? mapApiProduct(lineObj.product) : undefined,
        direction: typeof rl.direction === 'string' ? rl.direction.trim() : undefined,
        originName,
        destinationName,
        originLat,
        originLon,
        destLat,
        destLon,
        departure,
        plannedDeparture,
        arrival,
        plannedArrival,
        departureDelayMin: Math.round(depDelaySec / 60),
        arrivalDelayMin: Math.round(arrDelaySec / 60),
        departurePlatform,
        cancelled: rl.cancelled === true,
        distanceM: typeof rl.distance === 'number' ? Math.round(rl.distance) : undefined,
        coords: extractPolylineCoords(rl, originLat, originLon, destLat, destLon),
      });
    }
    if (legs.length === 0) continue;
    const first = legs[0];
    const last = legs[legs.length - 1];
    const depTs = Date.parse(first.departure);
    const arrTs = Date.parse(last.arrival);
    const durationMin = Number.isFinite(depTs) && Number.isFinite(arrTs) ? Math.max(1, Math.round((arrTs - depTs) / 60_000)) : 0;
    const transitLegCount = legs.filter((l) => !l.walking).length;
    const delayMin = Math.max(0, ...legs.map((l) => Math.max(l.departureDelayMin, l.arrivalDelayMin)));

    out.push({
      id: typeof item.refreshToken === 'string' ? item.refreshToken : `${first.departure}:${last.arrival}:${i}`,
      departure: first.departure,
      arrival: last.arrival,
      durationMin,
      delayMin,
      transfers: Math.max(0, transitLegCount - 1),
      cancelled: legs.some((l) => l.cancelled),
      legs,
    });
  }

  return out.sort((a, b) => Date.parse(a.departure) - Date.parse(b.departure));
}

export async function searchTransitStops(query: string): Promise<StopSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `${TRANSPORT_API_BASE}/locations?query=${encodeURIComponent(q)}&results=8&stops=true&addresses=false&poi=false`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .filter((x): x is Record<string, unknown> => isRecord(x) && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => {
      const { lat, lon } = extractLatLon(x);
      return {
        id: String(x.id),
        name: String(x.name),
        products: extractProductsMap(x.products),
        lat,
        lon,
      };
    });
}

export async function searchTransitPlaces(query: string): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `${TRANSPORT_API_BASE}/locations?query=${encodeURIComponent(q)}&results=8&stops=true&addresses=true&poi=true`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  const out: PlaceSearchResult[] = [];
  for (const x of data) {
    if (!isRecord(x)) continue;
    const { lat, lon } = extractLatLon(x);
    if (lat === undefined || lon === undefined) continue;
    const name =
      typeof x.name === 'string' && x.name.trim()
        ? x.name.trim()
        : typeof x.address === 'string' && x.address.trim()
          ? x.address.trim()
          : '';
    if (!name) continue;
    const isStop = x.type === 'stop' || x.type === 'station';
    const kind: PlaceSearchResult['kind'] = isStop ? 'stop' : x.poi === true ? 'poi' : 'address';
    out.push({
      id: isStop && typeof x.id === 'string' ? x.id : undefined,
      name,
      kind,
      lat,
      lon,
      products: isStop ? extractProductsMap(x.products) : undefined,
    });
  }
  return out;
}

export async function nearbyTransitStops(lat: number, lon: number): Promise<StopSearchResult[]> {
  const url = `${TRANSPORT_API_BASE}/locations/nearby?latitude=${lat}&longitude=${lon}&results=6&stops=true&poi=false`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .filter((x): x is Record<string, unknown> => isRecord(x) && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => {
      const coords = extractLatLon(x);
      return {
        id: String(x.id),
        name: String(x.name),
        products: extractProductsMap(x.products),
        distanceM: typeof x.distance === 'number' ? Math.round(x.distance) : undefined,
        lat: coords.lat,
        lon: coords.lon,
      };
    });
}

const depCache = new Map<string, { fetchedAt: number; data: LiveDeparture[] }>();
const journeyCache = new Map<string, { fetchedAt: number; data: LiveJourney[] }>();
const CACHE_TTL_MS = 45_000;
const JOURNEY_CACHE_TTL_MS = 90_000;

export async function fetchStopDepartures(stopId: string, force = false): Promise<LiveDeparture[]> {
  const cached = depCache.get(stopId);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  const url = `${TRANSPORT_API_BASE}/stops/${encodeURIComponent(stopId)}/departures?duration=90&results=24&remarks=true`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: unknown = await res.json();
  const parsed = parseApiDepartures(json);
  depCache.set(stopId, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

function appendEndpointParams(params: URLSearchParams, prefix: 'from' | 'to', place: RoutePlace) {
  if (place.id) {
    params.set(prefix, place.id);
  } else {
    params.set(`${prefix}.latitude`, String(place.lat));
    params.set(`${prefix}.longitude`, String(place.lon));
    params.set(`${prefix}.address`, place.name);
  }
}

export async function fetchTransitJourneys(route: SavedRoute, force = false): Promise<LiveJourney[]> {
  const cacheKey = `${route.from.id ?? `${route.from.lat},${route.from.lon}`}->${route.to.id ?? `${route.to.lat},${route.to.lon}`}`;
  const cached = journeyCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < JOURNEY_CACHE_TTL_MS) {
    return cached.data;
  }
  const params = new URLSearchParams({
    results: '3',
    polylines: 'true',
    remarks: 'true',
  });
  appendEndpointParams(params, 'from', route.from);
  appendEndpointParams(params, 'to', route.to);
  const url = `${TRANSPORT_API_BASE}/journeys?${params.toString()}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: unknown = await res.json();
  const parsed = parseApiJourneys(json);
  journeyCache.set(cacheKey, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

/* ---------------------------------------------------------------- React hooks */

export function useDeparturesStore() {
  const state = usePersisted(departuresStore);

  const upsertStop = useCallback((stop: DepartureStop) => {
    departuresStore.set((cur) => {
      const clean = sanitizeStop(stop);
      if (!clean) return cur;
      const idx = cur.stops.findIndex((s) => s.id === clean.id);
      const stops = idx >= 0 ? cur.stops.map((s, i) => (i === idx ? clean : s)) : [...cur.stops, clean];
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
  const stopKey = stops.map((s) => s.id).join(',');

  const refresh = useCallback(
    async (force = false) => {
      if (stops.length === 0) return;
      setLoading(true);
      try {
        const entries = await Promise.all(stops.map(async (s) => [s.id, await fetchStopDepartures(s.id, force)] as const));
        setByStop(Object.fromEntries(entries));
        setError(null);
        setUpdatedAt(new Date());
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

/** Live-polling hook for saved transit routes (auto-refreshes every 2 min while visible). */
export function useLiveJourneys(routes: SavedRoute[]) {
  const [byRoute, setByRoute] = useState<Record<string, LiveJourney[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const routeKey = routes.map((r) => `${r.id}:${r.from.lat},${r.from.lon}->${r.to.lat},${r.to.lon}`).join('|');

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
    }, 120_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [refresh]);

  return { byRoute, loading, error, updatedAt, refresh };
}
