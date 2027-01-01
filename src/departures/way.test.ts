import { describe, expect, it } from 'vitest';
import { departureBoard, type DepartureStop, type LiveDeparture, type LiveJourney } from '../lib/departures';
import { parseTomTomRoute, type LiveRoadRoute } from '../lib/roadRouting';
import { parseWalkMinutes } from '../lib/transitous';
import {
  isTallWay,
  journeyStretches,
  nextTimes,
  placeRides,
  pointAlong,
  rideKey,
  roadStretches,
  stretchAt,
  trackSpan,
  trackTicks,
  worstStretch,
  type BoardRow,
} from './way';

const now = new Date('2026-12-30T07:40:00');
const iso = (min: number) => new Date(now.getTime() + min * 60_000).toISOString();
const stop: DepartureStop = { id: 's', name: 'Markt', walkMin: 6, products: ['bus'], memberIds: [] };
const ride = (line: string, min: number, more: Partial<LiveDeparture> = {}): LiveDeparture => ({
  tripId: line + min,
  line,
  product: 'bus',
  direction: 'Westpark',
  when: iso(min),
  plannedWhen: iso(min - (more.delayMin ?? 0)),
  delayMin: 0,
  cancelled: false,
  ...more,
});
const size = { width: 400, vehicle: 52, levels: 2 };

describe('track to the front door', () => {
  it('grows in steps until the next reachable ride fits', () => {
    expect(trackSpan(6)).toBe(30);
    expect(trackSpan(6, { mins: 11 })).toBe(30);
    expect(trackSpan(6, { mins: 38 })).toBe(45);
    expect(trackSpan(30, { mins: 80 })).toBe(90);
  });

  it('places rides by minutes, keeps the planned spot of a late one and never overlaps on a level', () => {
    const { rows } = departureBoard(
      [ride('1', 3), ride('2', 5, { cancelled: true }), ride('3', 12, { delayMin: 4 }), ride('4', 29)],
      stop,
      now,
    );
    const items = placeRides(rows, now, 30, size);
    expect(items.map((i) => [i.row.dep.line, i.at, i.planned])).toEqual([
      ['1', 3, undefined],
      ['2', 5, undefined],
      ['3', 12, 8],
    ]);
    expect(items[0].level).not.toBe(items[1].level);
  });

  it('prefers reachable rides over missed ones and always shows the picked ride', () => {
    const list = [ride('gone', 5.5), ride('a', 7), ride('b', 7.5), ride('c', 8)];
    const { rows } = departureBoard(list, stop, now);
    expect(placeRides(rows, now, 30, size).map((i) => i.row.dep.line)).toEqual(['a', 'b']);
    expect(placeRides(rows, now, 30, size, rideKey(list[3])).map((i) => i.row.dep.line)).toContain('c');
    expect(placeRides(rows, now, 30, { ...size, width: 0 })).toEqual([]);
  });

  it('labels the wall clock without running into the door', () => {
    expect(trackTicks(now, 30, [2, 9]).map((tick) => tick.at)).toEqual([10, 20]);
    expect(trackTicks(now, 30, [5, 12]).map((tick) => tick.at)).toEqual([20]);
  });
});

describe('route strip', () => {
  const points = [0, 1, 2, 3, 4].map((i) => ({ latitude: 50, longitude: 8 + i / 100 }));
  const tomtom = {
    routes: [
      {
        summary: { travelTimeInSeconds: 1440, lengthInMeters: 2860, trafficDelayInSeconds: 360 },
        legs: [{ points }],
        sections: [{ sectionType: 'TRAFFIC', startPointIndex: 1, endPointIndex: 2, simpleCategory: 'JAM' }],
      },
    ],
  };

  it('flattens traffic lying on top of the route into neighbouring stretches', () => {
    const stretches = roadStretches(parseTomTomRoute(tomtom)!);
    expect(stretches.map((s) => s.level)).toEqual(['free', 'jam', 'free']);
    expect(stretches[1].from).toBeCloseTo(0.25, 2);
    expect(stretches[1].to).toBeCloseTo(0.5, 2);
    expect(worstStretch(stretches)).toBe(stretches[1]);
    expect(stretchAt(stretches, 0.375)?.point?.[1]).toBeCloseTo(8.015, 3);
  });

  it('never claims free roads without live traffic', () => {
    const road = { ...parseTomTomRoute(tomtom, false)! } satisfies LiveRoadRoute;
    expect(roadStretches(road).map((s) => s.level)).toEqual(['none']);
    expect(roadStretches({ ...road, segments: [] }).map((s) => s.level)).toEqual(['none']);
    expect(roadStretches({ ...road, coords: [] })).toEqual([]);
  });

  it('splits a journey by travel time and marks waiting', () => {
    const leg = { originName: '', destinationName: '', departureDelayMin: 0, arrivalDelayMin: 0, cancelled: false };
    const span = (from: number, to: number) => ({
      departure: iso(from),
      plannedDeparture: iso(from),
      arrival: iso(to),
      plannedArrival: iso(to),
    });
    const journey: LiveJourney = {
      id: 'j',
      departure: iso(0),
      arrival: iso(20),
      durationMin: 20,
      delayMin: 0,
      transfers: 0,
      cancelled: false,
      legs: [
        {
          ...leg,
          ...span(0, 5),
          walking: true,
          coords: [
            [50, 8],
            [50, 8.01],
          ],
        },
        {
          ...leg,
          ...span(10, 20),
          walking: false,
          line: 'S7',
          coords: [
            [50, 8.01],
            [50, 8.05],
          ],
        },
      ],
    };
    const stretches = journeyStretches(journey);
    expect(stretches.map((s) => [s.from, s.to])).toEqual([
      [0, 0.25],
      [0.5, 1],
    ]);
    expect(stretchAt(stretches, 0.1)).toMatchObject({ waiting: false, stretch: { leg: 0 } });
    expect(stretchAt(stretches, 0.4)).toMatchObject({ waiting: true, stretch: { leg: 0 } });
    expect(stretchAt(stretches, 0.75)?.point?.[1]).toBeCloseTo(8.03, 3);
  });

  it('finds points on short and empty lines', () => {
    expect(pointAlong([], 0.5)).toBeUndefined();
    expect(pointAlong([[1, 2]], 0.5)).toEqual([1, 2]);
    expect(
      pointAlong(
        [
          [1, 2],
          [1, 2],
        ],
        0.5,
      ),
    ).toEqual([1, 2]);
  });
});

describe('sharing out the room', () => {
  it('puts the map beside the times only for ways from north to south', () => {
    expect(
      isTallWay([
        [52.52, 13.4],
        [52.43, 13.4],
      ]),
    ).toBe(true);
    expect(
      isTallWay([
        [52.52, 13.4],
        [52.53, 13.2],
      ]),
    ).toBe(false);
    // the same number of degrees is a shorter way from east to west
    expect(
      isTallWay([
        [52.5, 13.4],
        [52.6, 13.5],
      ]),
    ).toBe(true);
    expect(
      isTallWay([
        [0, 0],
        [0.1, 0.1],
      ]),
    ).toBe(false);
    expect(isTallWay([[52.5, 13.4]])).toBe(false);
  });

  it('offers only rides that can be reached and fills whole lines', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ status: i % 2 ? 'ok' : 'missed' })) as BoardRow[];
    expect(nextTimes(rows, 330, false)).toHaveLength(5);
    expect(nextTimes(rows, 1100, false)).toHaveLength(6);
    expect(nextTimes(rows, 500, true)).toHaveLength(8);
    expect(nextTimes(rows, 0, false).every((row) => row.status === 'ok')).toBe(true);
  });

  it('rounds the way on foot up and takes the shortest', () => {
    expect(parseWalkMinutes({ direct: [{ duration: 400 }, { duration: 301 }] })).toBe(6);
    expect(parseWalkMinutes({ direct: [] })).toBeUndefined();
    expect(parseWalkMinutes(null)).toBeUndefined();
  });
});
