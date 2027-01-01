import type { departureBoard, LiveDeparture, LiveJourney } from '../lib/departures';
import { distanceToStop } from '../lib/transitous';
import type { LiveRoadRoute, TrafficLevel } from '../lib/roadRouting';

/* ------------------------------------------------ Vehicles on their way to the stop */

export type BoardRow = ReturnType<typeof departureBoard>['rows'][number];

export const rideKey = (dep: LiveDeparture) => `${dep.tripId}:${dep.plannedWhen}`;

const SPANS = [30, 45, 60, 90] as const;

/** Minutes shown on the track: calm steps, always wide enough for the walk and the next reachable ride. */
export function trackSpan(walkMin: number, first?: Pick<BoardRow, 'mins'>): number {
  const need = Math.max(walkMin + 20, (first?.mins ?? 0) + 6);
  return SPANS.find((span) => span >= need) ?? SPANS[SPANS.length - 1];
}

export interface TrackItem {
  row: BoardRow;
  /** Minutes from now until the vehicle leaves the stop. */
  at: number;
  /** Planned position of a noticeably delayed ride. */
  planned?: number;
  level: number;
}

interface TrackSize {
  /** Width of the track and of one vehicle in pixels */
  width: number;
  vehicle: number;
  levels: number;
}

const minutesTo = (iso: string, now: Date) => (Date.parse(iso) - now.getTime()) / 60_000;

/**
 * Places rides without overlap. Reachable rides and cancellations go first, so a busy station never hides
 * the ride that matters behind one that is already gone. What finds no room stays in the full list.
 */
export function placeRides(rows: BoardRow[], now: Date, span: number, { width, vehicle, levels }: TrackSize, picked?: string): TrackItem[] {
  if (width <= vehicle) return [];
  const perMin = width / span;
  const length = vehicle / perMin;
  const gap = 6 / perMin;
  const rank = (row: BoardRow) => (rideKey(row.dep) === picked ? 0 : row.status === 'missed' ? 2 : 1);
  const taken: [number, number][][] = Array.from({ length: levels }, () => []);
  const placed: TrackItem[] = [];
  for (const row of [...rows].sort((a, b) => rank(a) - rank(b))) {
    const at = minutesTo(row.dep.when, now);
    if (at < 0 || at + length > span) continue;
    const planned = !row.dep.cancelled && row.dep.delayMin >= 3 ? Math.max(0, minutesTo(row.dep.plannedWhen, now)) : undefined;
    const from = planned ?? at;
    const to = at + length + gap;
    const level = taken.findIndex((used) => used.every(([a, b]) => to <= a || from >= b));
    if (level < 0) continue;
    taken[level].push([from, to]);
    placed.push({ row, at, planned, level });
  }
  return placed.sort((a, b) => a.at - b.at);
}

/** Full ten minutes (every quarter hour on long tracks) on the wall clock, leaving out what the door label covers. */
export function trackTicks(now: Date, span: number, blocked: [number, number]) {
  const step = (span > 45 ? 15 : 10) * 60_000;
  const ticks: { at: number; time: Date }[] = [];
  for (let ms = Math.ceil(now.getTime() / step) * step; ms < now.getTime() + span * 60_000; ms += step) {
    const at = (ms - now.getTime()) / 60_000;
    const share = at / span;
    if (share > 0.03 && share < 0.96 && (at < blocked[0] || at > blocked[1])) ticks.push({ at, time: new Date(ms) });
  }
  return ticks;
}

/* ------------------------------------------------------------ How a map sits in its card */

/** Does the way go rather north to south? Then its map stands beside the times instead of lying below them. */
export function isTallWay(points: readonly (readonly [number, number])[]): boolean {
  if (points.length < 2) return false;
  let [south, north, west, east] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lat, lon] of points) {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lon);
    east = Math.max(east, lon);
  }
  // a degree of longitude is shorter than one of latitude
  return north - south > (east - west) * Math.cos((((south + north) / 2) * Math.PI) / 180) * 1.15;
}

/** How many of the next rides are offered as clock times. */
export function nextTimes(rows: readonly BoardRow[], width: number, roomy: boolean): BoardRow[] {
  const perLine = Math.max(2, Math.floor((width + 8) / 158));
  // whole lines; the last place belongs to “all departures”
  const lines = Math.max(Math.ceil(5 / perLine), roomy ? 3 : 1);
  return rows.filter((row) => row.status === 'ok' || row.status === 'goNow').slice(0, lines * perLine - 1);
}

/* ------------------------------------------------------- A route as a strip under its map */

type Point = [number, number];

export interface Stretch {
  /** Share of the whole route, 0 to 1 */
  from: number;
  to: number;
  coords: Point[];
  level?: TrafficLevel;
  /** Index into `journey.legs` */
  leg?: number;
}

const legLength = (a: Point, b: Point) => distanceToStop(a[0], a[1], { lat: b[0], lon: b[1] });

/** The point at a share of the line's length. */
export function pointAlong(coords: Point[], share: number): Point | undefined {
  if (coords.length < 2) return coords[0];
  const lengths = coords.slice(1).map((point, i) => legLength(coords[i], point));
  let rest = lengths.reduce((sum, length) => sum + length, 0) * Math.max(0, Math.min(1, share));
  for (let i = 0; i < lengths.length; i++) {
    if (rest <= lengths[i] && lengths[i] > 0) {
      const part = rest / lengths[i];
      const [a, b] = [coords[i], coords[i + 1]];
      return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    }
    rest -= lengths[i];
  }
  return coords[coords.length - 1];
}

/**
 * Flattens the provider's segments, which may lie on top of each other, into neighbouring stretches.
 * Segments are slices of `coords`, so their points are the same objects.
 */
export function roadStretches(road: LiveRoadRoute): Stretch[] {
  const { coords } = road;
  if (coords.length < 2) return [];
  const index = new Map(coords.map((point, i) => [point, i]));
  const levels: TrafficLevel[] = Array.from({ length: coords.length - 1 }, () => 'none');
  for (const segment of road.segments) {
    const start = index.get(segment.coords[0]);
    if (start === undefined) continue;
    levels.fill(segment.level, start, Math.min(levels.length, start + segment.coords.length - 1));
  }
  const lengths = levels.map((_, i) => legLength(coords[i], coords[i + 1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (!total) return [];
  const out: Stretch[] = [];
  let done = 0;
  for (let i = 0; i < levels.length; i++) {
    const from = done / total;
    done += lengths[i];
    const last = out[out.length - 1];
    if (last?.level === levels[i]) {
      last.to = done / total;
      last.coords.push(coords[i + 1]);
    } else out.push({ from, to: done / total, coords: [coords[i], coords[i + 1]], level: levels[i] });
  }
  return out;
}

/** Legs by their share of the travel time. A gap between two stretches is waiting time. */
export function journeyStretches(journey: LiveJourney): Stretch[] {
  const start = Date.parse(journey.departure);
  const total = Date.parse(journey.arrival) - start;
  if (!(total > 0)) return [];
  const share = (iso: string) => Math.max(0, Math.min(1, (Date.parse(iso) - start) / total));
  return journey.legs.map((leg, i) => ({ from: share(leg.departure), to: share(leg.arrival), coords: leg.coords, leg: i }));
}

/** The stretch at a position. While waiting that is the leg just finished. */
export function stretchAt(stretches: Stretch[], at: number) {
  let found = stretches[0];
  for (const stretch of stretches) if (stretch.from <= at) found = stretch;
  if (!found) return;
  const length = found.to - found.from;
  const waiting = at > found.to + 0.001;
  return { stretch: found, waiting, point: pointAlong(found.coords, length > 0 ? (at - found.from) / length : 1) };
}

/** Where it gets stuck: the longest jam, or else the longest slow stretch. */
export function worstStretch(stretches: Stretch[]): Stretch | undefined {
  for (const level of ['jam', 'slow'] as const) {
    const found = stretches.filter((s) => s.level === level).sort((a, b) => b.to - b.from - (a.to - a.from))[0];
    if (found) return found;
  }
}
