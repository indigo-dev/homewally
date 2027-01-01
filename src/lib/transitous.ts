import { nativeRequest } from '../native/http';
import pkg from '../../package.json';
import { capabilities } from '../native/platform';
import type { JourneyLeg, LiveDeparture, LiveJourney, PlaceSearchResult, TransitProduct } from './departuresTypes';
import { isRecord } from './persisted';
import { decodeGooglePolyline } from './roadRouting';

export const TRANSIT_API = 'https://api.transitous.org/api';
export const TRANSIT_SOURCES = 'https://transitous.org/sources/';

const PRODUCTS: Partial<Record<string, TransitProduct>> = {
  SUBURBAN: 'suburban',
  SUBWAY: 'subway',
  TRAM: 'tram',
  BUS: 'bus',
  COACH: 'bus',
  REGIONAL_RAIL: 'regional',
  REGIONAL_FAST_RAIL: 'regional',
  LONG_DISTANCE: 'express',
  HIGHSPEED_RAIL: 'express',
  NIGHT_RAIL: 'express',
  FERRY: 'ferry',
};

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function product(mode: unknown): TransitProduct | undefined {
  return typeof mode === 'string' && Object.hasOwn(PRODUCTS, mode) ? PRODUCTS[mode] : undefined;
}

function minutesBetween(later: string, earlier: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 60_000);
}

function timestamp(value: unknown): string | undefined {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined;
}

export async function transitRequest(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  const url = `${TRANSIT_API}/${path}?${new URLSearchParams(params)}`;
  if (capabilities.nativeHttp) {
    signal?.throwIfAborted();
    const res = await nativeRequest('get', {
      url,
      headers: { Accept: 'application/json', 'User-Agent': `HomeWally/${pkg.version} (+https://github.com/indigo-dev/homewally)` },
      responseType: 'json',
      connectTimeout: 10_000,
      readTimeout: 10_000,
    });
    signal?.throwIfAborted();
    if (res.status < 200 || res.status >= 300) throw new Error(`Transitous HTTP ${res.status}`);
    return res.data;
  }
  const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(12000), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Transitous HTTP ${res.status}`);
  return res.json();
}

/** The shortest way on foot in full minutes, always rounded up: nobody misses a bus because of a friendly estimate. */
export function parseWalkMinutes(raw: unknown): number | undefined {
  const ways = isRecord(raw) && Array.isArray(raw.direct) ? raw.direct : [];
  const seconds = ways.flatMap((way) => (isRecord(way) ? (number(way.duration) ?? []) : [])).filter((value) => value >= 0);
  return seconds.length ? Math.ceil(Math.min(...seconds) / 60) : undefined;
}

export function parseTransitPlaces(raw: unknown): PlaceSearchResult[] {
  if (!Array.isArray(raw)) throw new Error('Invalid Transitous geocoding response');
  return raw.flatMap((row): PlaceSearchResult[] => {
    if (!isRecord(row)) return [];
    const name = text(row.name);
    const lat = number(row.lat);
    const lon = number(row.lon);
    if (!name || lat === undefined || lon === undefined) return [];
    if (row.type !== 'STOP') return [{ name, lat, lon, kind: row.type === 'POI' ? 'poi' : 'address' }];
    const id = text(row.id);
    if (!id) return [];
    const products = Array.isArray(row.modes) ? [...new Set(row.modes.map(product).filter((value) => value !== undefined))] : [];
    return [{ id, name, lat, lon, kind: 'stop', products }];
  });
}

export function distanceToStop(lat: number, lon: number, stop: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((stop.lat - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(stop.lat * rad) * Math.sin(((stop.lon - lon) * rad) / 2) ** 2;
  return Math.round(12_742_000 * Math.asin(Math.sqrt(Math.min(1, a))));
}

export function parseApiDepartures(raw: unknown): LiveDeparture[] {
  if (!isRecord(raw) || !Array.isArray(raw.stopTimes)) throw new Error('Invalid Transitous departure response');
  return raw.stopTimes
    .flatMap((row): LiveDeparture[] => {
      if (!isRecord(row) || !isRecord(row.place)) return [];
      const { place } = row;
      const plannedWhen = timestamp(place.scheduledDeparture) ?? timestamp(place.departure);
      if (!plannedWhen) return [];
      const when = timestamp(place.departure) ?? plannedWhen;
      const line = text(row.displayName) ?? text(row.routeShortName) ?? '?';
      const direction = text(row.headsign) ?? (isRecord(row.tripTo) ? text(row.tripTo.name) : undefined) ?? '';
      return [
        {
          tripId: text(row.tripId) ?? `${line}:${plannedWhen}:${direction}`,
          line,
          product: product(row.mode) ?? 'bus',
          direction,
          when,
          realtime:
            !!timestamp(place.departure) &&
            (row.realTime === true || place.realTime === true || Date.parse(when) !== Date.parse(plannedWhen)),
          plannedWhen,
          delayMin: minutesBetween(when, plannedWhen),
          platform: text(place.track) ?? text(place.scheduledTrack),
          cancelled: row.cancelled === true || row.tripCancelled === true || place.cancelled === true,
        },
      ];
    })
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
}

function parseLeg(raw: unknown): JourneyLeg | undefined {
  if (!isRecord(raw) || !isRecord(raw.from) || !isRecord(raw.to)) return;
  const { from, to } = raw;
  const departure = timestamp(raw.startTime) ?? timestamp(raw.scheduledStartTime);
  const arrival = timestamp(raw.endTime) ?? timestamp(raw.scheduledEndTime);
  if (!departure || !arrival) return;
  const plannedDeparture = timestamp(raw.scheduledStartTime) ?? departure;
  const plannedArrival = timestamp(raw.scheduledEndTime) ?? arrival;
  const originLat = number(from.lat);
  const originLon = number(from.lon);
  const destLat = number(to.lat);
  const destLon = number(to.lon);
  const geometry = isRecord(raw.legGeometry) ? raw.legGeometry : {};
  const points = text(geometry.points);
  const coords = points ? decodeGooglePolyline(points, geometry.precision === 6 ? 6 : 5) : [];
  if (coords.length < 2 && originLat !== undefined && originLon !== undefined && destLat !== undefined && destLon !== undefined) {
    coords.splice(0, coords.length, [originLat, originLon], [destLat, destLon]);
  }
  return {
    walking: raw.mode === 'WALK',
    realtime:
      raw.realTime === true || Date.parse(departure) !== Date.parse(plannedDeparture) || Date.parse(arrival) !== Date.parse(plannedArrival),
    line: text(raw.displayName) ?? text(raw.routeShortName),
    product: product(raw.mode),
    direction: text(raw.headsign),
    originName: text(from.name) ?? '',
    destinationName: text(to.name) ?? '',
    originLat,
    originLon,
    destLat,
    destLon,
    departure,
    plannedDeparture,
    arrival,
    plannedArrival,
    departureDelayMin: minutesBetween(departure, plannedDeparture),
    arrivalDelayMin: minutesBetween(arrival, plannedArrival),
    departurePlatform: text(from.track) ?? text(from.scheduledTrack),
    cancelled: raw.cancelled === true || from.cancelled === true || to.cancelled === true,
    distanceM: number(raw.distance),
    coords,
  };
}

export function parseApiJourneys(raw: unknown): LiveJourney[] {
  if (!isRecord(raw) || !Array.isArray(raw.itineraries)) throw new Error('Invalid Transitous journey response');
  return raw.itineraries
    .flatMap((item, index): LiveJourney[] => {
      if (!isRecord(item) || !Array.isArray(item.legs) || item.legs.length === 0) return [];
      const legs = item.legs.map(parseLeg).filter((leg) => leg !== undefined);
      if (legs.length !== item.legs.length) return [];
      const departure = legs[0].departure;
      const arrival = legs[legs.length - 1].arrival;
      return [
        {
          id: text(item.id) ?? `${departure}:${arrival}:${index}`,
          departure,
          arrival,
          durationMin: Math.max(1, minutesBetween(arrival, departure)),
          delayMin: Math.max(0, ...legs.map((leg) => Math.max(leg.departureDelayMin, leg.arrivalDelayMin))),
          transfers: number(item.transfers) ?? Math.max(0, legs.filter((leg) => !leg.walking).length - 1),
          cancelled: legs.some((leg) => leg.cancelled),
          legs,
        },
      ];
    })
    .sort((a, b) => Date.parse(a.departure) - Date.parse(b.departure));
}
