import { describe, expect, it, vi } from 'vitest';
import { googleMapsDirectionsUrl } from './departures';
import type { SavedRoute } from './departuresTypes';
import {
  classifyTraffic,
  clearRoadCache,
  decodeGooglePolyline,
  fetchRoadRoute,
  formatDistanceKm,
  parseGoogleRoute,
  parseTomTomRoute,
  parseValhallaRoute,
} from './roadRouting';

describe('road routing & live traffic normalizers', () => {
  it('decodes Google Encoded Polylines into [lat, lon] tuples', () => {
    // Official Google Maps Polyline Algorithm example
    const pts = decodeGooglePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toHaveLength(3);
    expect(pts[0][0]).toBeCloseTo(38.5, 4);
    expect(pts[0][1]).toBeCloseTo(-120.2, 4);
    expect(pts[1][0]).toBeCloseTo(40.7, 4);
    expect(pts[1][1]).toBeCloseTo(-120.95, 4);
    expect(pts[2][0]).toBeCloseTo(43.252, 4);
    expect(pts[2][1]).toBeCloseTo(-126.453, 4);
  });

  it('parses Valhalla routes without live traffic', () => {
    // Same digits as the Google example, read with Valhalla's six decimal places
    const res = parseValhallaRoute({ trip: { summary: { time: 1320, length: 15.4 }, legs: [{ shape: '_p~iF~ps|U_ulLnnqC' }] } });
    expect(res).toMatchObject({ provider: 'valhalla', durationMin: 22, distanceM: 15400, hasLiveTraffic: false, traffic: 'none' });
    expect(res!.coords).toEqual([
      [3.85, -12.02],
      [4.07, -12.095],
    ]);
    expect(parseValhallaRoute({ error_code: 154, error: 'Path distance exceeds the max distance limit' })).toBeNull();
  });

  it('asks Valhalla for a real bike route, identifies the app and spaces requests', async () => {
    vi.useFakeTimers();
    const answer = { trip: { summary: { time: 633, length: 2.992 }, legs: [] } };
    const fetch = vi.fn().mockImplementation(async () => Response.json(answer));
    vi.stubGlobal('fetch', fetch);
    clearRoadCache();
    try {
      const from = { name: 'A', lat: 52.5163, lon: 13.3777 };
      const to = { name: 'B', lat: 52.5208, lon: 13.4094 };
      const secrets = { tomtomKey: '', googleKey: '' };
      const bike = fetchRoadRoute({ id: 'b', mode: 'bike', from, to } as SavedRoute, 'valhalla', secrets);
      const car = fetchRoadRoute({ id: 'c', mode: 'car', from, to } as SavedRoute, 'valhalla', secrets);
      await vi.advanceTimersByTimeAsync(500);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(700);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect((await bike).durationMin).toBe(11);
      await car;
      const queries = fetch.mock.calls.map(([url]) => JSON.parse(new URL(url).searchParams.get('json')!));
      expect(queries.map((q) => q.costing)).toEqual(['bicycle', 'auto']);
      expect(queries[0].locations).toEqual([
        { lat: 52.5163, lon: 13.3777 },
        { lat: 52.5208, lon: 13.4094 },
      ]);
      expect(fetch.mock.calls[0][1].headers['X-Client-Id']).toBe('indigo-dev.github.io/homewally');
    } finally {
      clearRoadCache();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('parses TomTom routes with live traffic delay and jam sections', () => {
    const res = parseTomTomRoute({
      routes: [
        {
          summary: {
            travelTimeInSeconds: 1800,
            noTrafficTravelTimeInSeconds: 1200,
            trafficDelayInSeconds: 600,
            lengthInMeters: 18500,
          },
          legs: [
            {
              points: [
                { latitude: 52.5, longitude: 13.3 },
                { latitude: 52.51, longitude: 13.35 },
                { latitude: 52.52, longitude: 13.4 },
              ],
            },
          ],
          sections: [{ sectionType: 'TRAFFIC', startPointIndex: 1, endPointIndex: 2, magnitudeOfDelay: 3, simpleCategory: 'JAM' }],
        },
      ],
    });
    expect(res).not.toBeNull();
    expect(res!.provider).toBe('tomtom');
    expect(res!.durationMin).toBe(30);
    expect(res!.baseDurationMin).toBe(20);
    expect(res!.delayMin).toBe(10);
    expect(res!.traffic).toBe('jam');
    expect(res!.hasLiveTraffic).toBe(true);
    expect(res!.segments.some((s) => s.level === 'jam')).toBe(true);
  });

  it('parses Google Routes v2 responses with speedReadingIntervals', () => {
    const res = parseGoogleRoute({
      routes: [
        {
          duration: '1500s',
          staticDuration: '1200s',
          distanceMeters: 21000,
          description: 'A100',
          polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
          travelAdvisory: {
            speedReadingIntervals: [
              { startPolylinePointIndex: 0, endPolylinePointIndex: 1, speed: 'NORMAL' },
              { startPolylinePointIndex: 1, endPolylinePointIndex: 2, speed: 'SLOW' },
            ],
          },
        },
      ],
    });
    expect(res).not.toBeNull();
    expect(res!.provider).toBe('google');
    expect(res!.durationMin).toBe(25);
    expect(res!.baseDurationMin).toBe(20);
    expect(res!.delayMin).toBe(5);
    expect(res!.traffic).toBe('slow');
    expect(res!.summary).toBe('A100');
    expect(res!.segments.map((s) => s.level)).toEqual(['free', 'slow']);
  });

  it('classifies traffic, formats distances, and builds Google Maps URLs per travel mode', () => {
    expect(classifyTraffic(0, 20)).toBe('free');
    expect(classifyTraffic(5, 25)).toBe('slow');
    expect(classifyTraffic(12, 20)).toBe('jam');

    expect(formatDistanceKm(650)).toBe('650 m');
    expect(formatDistanceKm(18400)).toBe('18,4 km');

    const base = {
      id: 'r1',
      label: 'Arbeit',
      icon: '💼',
      from: { name: 'A', lat: 52.5, lon: 13.3 },
      to: { name: 'B', lat: 52.6, lon: 13.4 },
      memberIds: [],
    };
    expect(googleMapsDirectionsUrl({ ...base, mode: 'car' })).toContain('travelmode=driving');
    expect(googleMapsDirectionsUrl({ ...base, mode: 'bike' })).toContain('travelmode=bicycling');
  });
});
