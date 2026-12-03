import { beforeEach, describe, expect, it } from 'vitest';
import {
  defaultDeparturesState,
  departuresStore,
  evaluateWalkStatus,
  filterDeparturesForStop,
  parseApiDepartures,
  pruneDeparturesMember,
  type DepartureStop,
  type LiveDeparture,
} from './departures';
import { parseCommand } from '../voice/command';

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

  it('filters departures by product, line, and direction and prunes deleted members', () => {
    const stop: DepartureStop = {
      id: '8000105',
      name: 'Hbf',
      walkMin: 5,
      products: ['bus', 'suburban'],
      lineFilter: 'S1, 12',
      directionFilter: 'campus',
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

    departuresStore.set({ stops: [stop] });
    pruneDeparturesMember('m-del');
    expect(departuresStore.get().stops[0].memberIds).toEqual(['m-keep']);
  });

  it('parses askDepartures voice intent', () => {
    const cmd = parseCommand({ transcript: 'Wann fährt der nächste Bus?', askDepartures: true });
    expect(cmd.askDepartures).toBe(true);
  });
});
