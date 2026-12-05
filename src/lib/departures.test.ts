import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeLeaveBy,
  defaultDeparturesState,
  departuresStore,
  evaluateWalkStatus,
  filterDeparturesForStop,
  googleMapsDirectionsUrl,
  fetchStopDepartures,
  fetchTransitJourneys,
  nearbyTransitStops,
  pruneDeparturesMember,
  sanitizeDeparturesState,
  type DepartureStop,
  type LiveDeparture,
  type SavedRoute,
} from './departures';
import { parseApiDepartures, parseApiJourneys, parseTransitPlaces } from './transitous';
import { isEmpty, parseCommand } from '../voice/command';

beforeEach(() => {
  departuresStore.set(defaultDeparturesState());
});
afterEach(() => vi.unstubAllGlobals());

const berlinStation = {
  type: 'STOP',
  id: 'de-VBB_de:11000:900003201',
  name: 'Berlin Hbf',
  lat: 52.5251,
  lon: 13.3694,
  modes: ['BUS', 'SUBURBAN'],
};

describe('Transitous requests', () => {
  it('uses the device coordinates to find nearby stops and ranks valid results by distance', async () => {
    const far = { ...berlinStation, id: 'de-VBB_second', name: 'Second stop', lat: 52.5261, modes: ['TRAM', 'TRAM', 'invalid'] };
    const fetch = vi.fn().mockResolvedValue(Response.json([far, { ...berlinStation, name: '' }, berlinStation, null]));
    vi.stubGlobal('fetch', fetch);

    const results = await nearbyTransitStops(52.5251, 13.3694);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/v1/reverse-geocode');
    expect(url.searchParams.get('place')).toBe('52.5251,13.3694');
    expect(url.searchParams.get('type')).toBe('STOP');
    expect(results).toMatchObject([
      { id: berlinStation.id, distanceM: 0, products: ['bus', 'suburban'] },
      { id: far.id, distanceM: 111, products: ['tram'] },
    ]);
    await expect(nearbyTransitStops(NaN, 13.3694)).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(nearbyTransitStops(52.5251, 13.3694)).rejects.toThrow('503');
    expect(() => parseTransitPlaces({})).toThrow();
  });

  it('preserves older saved stops and routes when fetching from the new provider', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json([berlinStation]))
      .mockResolvedValueOnce(Response.json({ stopTimes: [] }))
      .mockResolvedValueOnce(Response.json({ itineraries: [] }));
    vi.stubGlobal('fetch', fetch);

    const legacy = { id: '8011160', name: 'Berlin Hauptbahnhof' };
    await expect(fetchStopDepartures(legacy)).resolves.toEqual([]);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('text')).toBe(legacy.name);
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get('stopId')).toBe(berlinStation.id);
    await expect(fetchStopDepartures(legacy)).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);

    await expect(
      fetchTransitJourneys({
        id: 'r1',
        label: 'Work',
        icon: '💼',
        mode: 'transit',
        memberIds: [],
        from: { ...legacy, lat: 52.5251, lon: 13.3694 },
        to: { ...berlinStation },
      }),
    ).resolves.toEqual([]);
    const url = new URL(fetch.mock.calls[2][0]);
    expect(url.searchParams.get('fromPlace')).toBe('52.5251,13.3694');
    expect(url.searchParams.get('toPlace')).toBe(berlinStation.id);
  });

  it('rejects ambiguous legacy stop matches instead of querying the wrong board', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json([berlinStation, { ...berlinStation, id: 'de-other' }]));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchStopDepartures({ id: '8011161', name: berlinStation.name })).rejects.toThrow('could not be matched');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('departures parsing, walk-time check & filtering', () => {
  it('normalizes Transitous departures with real-time delays and cancellations', () => {
    const raw = {
      stopTimes: [
        {
          tripId: 't1',
          displayName: 'S1',
          mode: 'SUBURBAN',
          headsign: 'Hauptbahnhof',
          place: { departure: '2026-06-10T08:15:00+02:00', scheduledDeparture: '2026-06-10T08:10:00+02:00', track: '3' },
        },
        {
          tripId: 't2',
          routeShortName: '12',
          mode: 'BUS',
          tripTo: { name: 'Campus' },
          place: { scheduledDeparture: '2026-06-10T08:12:00+02:00' },
          tripCancelled: true,
        },
        { place: { departure: 'invalid' } },
      ],
    };
    expect(parseApiDepartures(raw)).toMatchObject([
      { line: '12', cancelled: true, direction: 'Campus' },
      { line: 'S1', delayMin: 5, platform: '3', product: 'suburban' },
    ]);
    expect(() => parseApiDepartures({ stopTimes: null })).toThrow();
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

  it('parses Transitous journeys with encoded geometry, walking legs, transfers, and delays', () => {
    const home = { name: 'Zuhause', lat: 52.5, lon: 13.3 };
    const station = { name: 'S-Bhf', lat: 52.502, lon: 13.305, track: '2' };
    const station2 = { name: 'Friedrichstraße', lat: 52.52, lon: 13.387 };
    const work = { name: 'Büro', lat: 52.53, lon: 13.38 };
    const raw = {
      itineraries: [
        {
          id: 'j1',
          transfers: 1,
          legs: [
            {
              mode: 'WALK',
              distance: 250,
              from: home,
              to: station,
              startTime: '2026-06-10T08:00:00+02:00',
              endTime: '2026-06-10T08:04:00+02:00',
              legGeometry: { precision: 6, points: 'wa{dcBob_oX{AzA' },
            },
            {
              mode: 'SUBURBAN',
              displayName: 'S1',
              headsign: 'Oranienburg',
              from: station,
              to: station2,
              startTime: '2026-06-10T08:06:00+02:00',
              scheduledStartTime: '2026-06-10T08:04:00+02:00',
              endTime: '2026-06-10T08:20:00+02:00',
              scheduledEndTime: '2026-06-10T08:17:00+02:00',
            },
            {
              mode: 'SUBWAY',
              displayName: 'U6',
              headsign: 'Alt-Tegel',
              from: station2,
              to: work,
              startTime: '2026-06-10T08:23:00+02:00',
              endTime: '2026-06-10T08:30:00+02:00',
            },
          ],
        },
        { legs: [null] },
      ],
    };
    const journeys = parseApiJourneys(raw);
    expect(journeys).toHaveLength(1);
    const j = journeys[0];
    expect(j).toMatchObject({ durationMin: 30, transfers: 1, delayMin: 3 });
    expect(j.legs[0]).toMatchObject({ walking: true, distanceM: 250 });
    expect(j.legs[0].coords).toHaveLength(2);
    expect(j.legs[0].coords[0][0]).toBeCloseTo(52.5251, 5);
    expect(j.legs[0].coords[0][1]).toBeCloseTo(13.3694, 5);
    expect(j.legs[1]).toMatchObject({ product: 'suburban', departureDelayMin: 2, departurePlatform: '2' });
    expect(j.legs[2].coords).toEqual([
      [52.52, 13.387],
      [52.53, 13.38],
    ]);
    expect(() => parseApiJourneys({ itineraries: null })).toThrow();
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
