import { describe, expect, it } from 'vitest';
import { googleMapsDirectionsUrl } from './departures';
import { classifyTraffic, decodeGooglePolyline, formatDistanceKm, parseGoogleRoute, parseOsrmRoute, parseTomTomRoute } from './roadRouting';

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

  it('parses OSRM routes without live traffic', () => {
    const res = parseOsrmRoute({
      routes: [
        {
          duration: 1320,
          distance: 15400,
          geometry: {
            coordinates: [
              [13.4, 52.52],
              [13.45, 52.55],
            ],
          },
        },
      ],
    });
    expect(res).not.toBeNull();
    expect(res!.provider).toBe('osrm');
    expect(res!.durationMin).toBe(22);
    expect(res!.distanceM).toBe(15400);
    expect(res!.hasLiveTraffic).toBe(false);
    expect(res!.traffic).toBe('none');
    expect(res!.coords).toEqual([
      [52.52, 13.4],
      [52.55, 13.45],
    ]);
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
