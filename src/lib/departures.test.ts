import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeLeaveBy,
  defaultDeparturesState,
  departuresStore,
  evaluateWalkStatus,
  filterDeparturesForStop,
  googleMapsDirectionsUrl,
  parseApiDepartures,
  parseApiJourneys,
  pruneDeparturesMember,
  sanitizeDeparturesState,
  type DepartureStop,
  type LiveDeparture,
  type SavedRoute,
} from './departures';
import { isEmpty, parseCommand } from '../voice/command';

beforeEach(() => {
  departuresStore.set(defaultDeparturesState());
});

describe('departures parsing, walk-time check & filtering', () => {
  it('normalizes HAFAS API departures with real-time delays and cancellations', () => {
    const raw = {
      departures: [
        {
          tripId: 't1',
          line: { name: 'S 1', product: 'suburban' },
          direction: 'Hauptbahnhof',
          when: '2026-06-10T08:15:00+02:00',
          plannedWhen: '2026-06-10T08:10:00+02:00',
          delay: 300,
          platform: '3',
        },
        {
          tripId: 't2',
          line: { name: 'Bus 12', product: 'bus' },
          direction: 'Campus',
          plannedWhen: '2026-06-10T08:12:00+02:00',
          cancelled: true,
        },
      ],
    };
    const list = parseApiDepartures(raw);
    expect(list).toHaveLength(2);
    expect(list[0].line).toBe('Bus 12');
    expect(list[0].cancelled).toBe(true);
    expect(list[1].line).toBe('S 1');
    expect(list[1].delayMin).toBe(5);
    expect(list[1].platform).toBe('3');
  });

  it('evaluates walk-time status accurately (missed, goNow, ok, cancelled)', () => {
    const now = new Date('2026-06-10T08:00:00Z');
    const make = (offsetMin: number, cancelled = false): LiveDeparture => ({
      tripId: `t-${offsetMin}`,
      line: 'S1',
      product: 'suburban',
      direction: 'Hbf',
      when: new Date(now.getTime() + offsetMin * 60_000).toISOString(),
      plannedWhen: new Date(now.getTime() + offsetMin * 60_000).toISOString(),
      delayMin: 0,
      cancelled,
    });

    expect(evaluateWalkStatus(make(3), 5, now).status).toBe('missed');
    expect(evaluateWalkStatus(make(5), 5, now).status).toBe('goNow');
    expect(evaluateWalkStatus(make(8), 5, now).status).toBe('goNow');
    expect(evaluateWalkStatus(make(12), 5, now).status).toBe('ok');
    expect(evaluateWalkStatus(make(12, true), 5, now).status).toBe('cancelled');
  });

  it('filters departures by product, line, and direction and prunes deleted members from stops and routes', () => {
    const stop: DepartureStop = {
      id: '8000105',
      name: 'Hbf',
      walkMin: 5,
      products: ['bus', 'suburban'],
      lineFilter: 'S1, 12',
      directionFilter: 'campus',
      memberIds: ['m-del', 'm-keep'],
    };
    const route: SavedRoute = {
      id: 'rt-1',
      label: 'Arbeit',
      icon: '💼',
      mode: 'transit',
      from: { name: 'Zuhause', lat: 52.52, lon: 13.4 },
      to: { name: 'Büro', lat: 52.53, lon: 13.42 },
      memberIds: ['m-del', 'm-keep'],
    };
    const deps: LiveDeparture[] = [
      {
        tripId: '1',
        line: 'Bus 12',
        product: 'bus',
        direction: 'Uni Campus',
        when: '2026-06-10T08:10:00Z',
        plannedWhen: '2026-06-10T08:10:00Z',
        delayMin: 0,
        cancelled: false,
      },
      {
        tripId: '2',
        line: 'Bus 99',
        product: 'bus',
        direction: 'Uni Campus',
        when: '2026-06-10T08:12:00Z',
        plannedWhen: '2026-06-10T08:12:00Z',
        delayMin: 0,
        cancelled: false,
      },
      {
        tripId: '3',
        line: 'S1',
        product: 'suburban',
        direction: 'Flughafen',
        when: '2026-06-10T08:14:00Z',
        plannedWhen: '2026-06-10T08:14:00Z',
        delayMin: 0,
        cancelled: false,
      },
    ];
    expect(filterDeparturesForStop(deps, stop).map((d) => d.tripId)).toEqual(['1']);

    departuresStore.set({ stops: [stop], routes: [route] });
    pruneDeparturesMember('m-del');
    expect(departuresStore.get().stops[0].memberIds).toEqual(['m-keep']);
    expect(departuresStore.get().routes[0].memberIds).toEqual(['m-keep']);
  });

  it('parses HAFAS journeys including GeoJSON polylines, walking legs, transfers, and delays', () => {
    const raw = {
      journeys: [
        {
          refreshToken: 'j1',
          legs: [
            {
              walking: true,
              distance: 250,
              origin: { name: 'Zuhause', location: { latitude: 52.5, longitude: 13.3 } },
              destination: { name: 'S-Bhf', location: { latitude: 52.502, longitude: 13.305 } },
              departure: '2026-06-10T08:00:00+02:00',
              arrival: '2026-06-10T08:04:00+02:00',
            },
            {
              line: { name: 'S 1', product: 'suburban' },
              direction: 'Oranienburg',
              origin: { name: 'S-Bhf', location: { latitude: 52.502, longitude: 13.305 } },
              destination: { name: 'Friedrichstraße', location: { latitude: 52.52, longitude: 13.387 } },
              departure: '2026-06-10T08:06:00+02:00',
              plannedDeparture: '2026-06-10T08:04:00+02:00',
              departureDelay: 120,
              arrival: '2026-06-10T08:20:00+02:00',
              arrivalDelay: 180,
              departurePlatform: '2',
              polyline: {
                type: 'FeatureCollection',
                features: [
                  { type: 'Feature', geometry: { type: 'Point', coordinates: [13.305, 52.502] } },
                  { type: 'Feature', geometry: { type: 'Point', coordinates: [13.35, 52.51] } },
                  { type: 'Feature', geometry: { type: 'Point', coordinates: [13.387, 52.52] } },
                ],
              },
            },
            {
              line: { name: 'U 6', product: 'subway' },
              direction: 'Alt-Tegel',
              origin: { name: 'Friedrichstraße', location: { latitude: 52.52, longitude: 13.387 } },
              destination: { name: 'Büro', location: { latitude: 52.53, longitude: 13.38 } },
              departure: '2026-06-10T08:23:00+02:00',
              arrival: '2026-06-10T08:30:00+02:00',
            },
          ],
        },
      ],
    };

    const journeys = parseApiJourneys(raw);
    expect(journeys).toHaveLength(1);
    const j = journeys[0];
    expect(j.durationMin).toBe(30);
    expect(j.transfers).toBe(1);
    expect(j.delayMin).toBe(3);
    expect(j.legs[0].walking).toBe(true);
    expect(j.legs[1].coords).toEqual([
      [52.502, 13.305],
      [52.51, 13.35],
      [52.52, 13.387],
    ]);
    expect(j.legs[2].coords).toEqual([
      [52.52, 13.387],
      [52.53, 13.38],
    ]);
  });

  it('computes leave-by times, Google Maps links, and keeps older backups backward compatible', () => {
    expect(computeLeaveBy('08:30', 26)).toBe('08:04');
    expect(computeLeaveBy('00:10', 25)).toBe('23:45');
    expect(computeLeaveBy('invalid', 15)).toBeNull();

    const url = googleMapsDirectionsUrl({
      id: 'r1',
      label: 'Arbeit',
      icon: '💼',
      mode: 'transit',
      from: { name: 'A', lat: 52.5, lon: 13.3 },
      to: { name: 'B', lat: 52.6, lon: 13.4 },
      memberIds: [],
    });
    expect(url).toContain('travelmode=transit');
    expect(url).toContain('52.5%2C13.3');

    const legacy = sanitizeDeparturesState({ stops: [{ id: '1', name: 'Hbf', walkMin: 4, products: ['bus'], memberIds: [] }] });
    expect(legacy.stops).toHaveLength(1);
    expect(legacy.routes).toEqual([]);
  });

  it('parses askDepartures and askRoute voice intents', () => {
    const depCmd = parseCommand({ transcript: 'Wann fährt der nächste Bus?', askDepartures: true });
    expect(depCmd.askDepartures).toBe(true);
    expect(isEmpty(depCmd)).toBe(false);

    const routeCmd = parseCommand({ transcript: 'Wie lange brauche ich zur Arbeit?', askRoute: 'Arbeit' });
    expect(routeCmd.askRoute).toBe('Arbeit');
    expect(isEmpty(routeCmd)).toBe(false);
  });
});
