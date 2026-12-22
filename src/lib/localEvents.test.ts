import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  expandLocalEvents,
  isValidTimeZone,
  parseLocalEvent,
  parseYmd,
  schoolFreeMap,
  schoolFreeReason,
  toYmd,
  zonedInstant,
  type LocalEvent,
} from './localEvents';

const ev = (over: Partial<LocalEvent>): LocalEvent => ({
  id: 'e1',
  title: 'Fußball',
  date: '2026-11-10',
  allDay: true,
  repeat: 'none',
  memberIds: ['m1'],
  createdAt: 1000,
  ...over,
});

describe('expandLocalEvents', () => {
  it('expands single, multi-day all-day, and timed events', () => {
    const items: LocalEvent[] = [
      ev({ id: 'a', title: 'Ausflug', date: '2026-11-10', endDate: '2026-11-12', allDay: true }),
      ev({ id: 'b', title: 'Zahnarzt', date: '2026-11-11', allDay: false, startTime: '15:30', endTime: '16:15' }),
    ];
    const out = expandLocalEvents(items, { start: new Date(2026, 10, 9), end: new Date(2026, 10, 15) });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ localId: 'a', allDay: true });
    expect(toYmd(out[0].start)).toBe('2026-11-10');
    expect(toYmd(out[0].end)).toBe('2026-11-13'); // exclusive end
    expect(out[1]).toMatchObject({ localId: 'b', allDay: false });
    expect(out[1].start.getHours()).toBe(15);
    expect(out[1].start.getMinutes()).toBe(30);
    expect(out[1].end.getHours()).toBe(16);
    expect(out[1].end.getMinutes()).toBe(15);
  });

  it('expands weekly, monthly (clamping month end), and yearly (clamping Feb 29) repeats', () => {
    const items: LocalEvent[] = [
      ev({ id: 'w', title: 'Training', date: '2026-11-03', repeat: 'weekly' }),
      ev({ id: 'm', title: 'Miete', date: '2026-01-31', repeat: 'monthly' }),
      ev({ id: 'y', title: 'Schalttag', date: '2024-02-29', repeat: 'yearly' }),
    ];

    const weekly = expandLocalEvents([items[0]], { start: new Date(2026, 10, 1), end: new Date(2026, 10, 25) });
    expect(weekly.map((x) => toYmd(x.start))).toEqual(['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24']);

    const monthly = expandLocalEvents([items[1]], { start: new Date(2026, 1, 1), end: new Date(2026, 4, 1) });
    expect(monthly.map((x) => toYmd(x.start))).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);

    const yearly = expandLocalEvents([items[2]], { start: new Date(2025, 0, 1), end: new Date(2029, 0, 1) });
    expect(yearly.map((x) => toYmd(x.start))).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  });

  it('filters memberIds against valid members and drops events without any remaining member', () => {
    const items: LocalEvent[] = [ev({ id: '1', memberIds: ['m1', 'm2'] }), ev({ id: '2', memberIds: ['gone'] })];
    const out = expandLocalEvents(items, { start: parseYmd('2026-11-01'), end: parseYmd('2026-11-20') }, new Set(['m1']));
    expect(out).toHaveLength(1);
    expect(out[0].memberIds).toEqual(['m1']);
  });

  it('supports series end date (until), skipped exdates, and single-occurrence overrides', () => {
    const series = ev({
      id: 'w1',
      title: 'Klavier',
      date: '2026-11-03',
      allDay: false,
      startTime: '15:00',
      endTime: '15:45',
      repeat: 'weekly',
      until: '2026-11-24',
      exdates: ['2026-11-10'],
      overrides: {
        '2026-11-17': { title: 'Klavier (verschoben)', date: '2026-11-18', startTime: '17:00', endTime: '17:45' },
      },
    });
    const out = expandLocalEvents([series], { start: new Date(2026, 10, 1), end: new Date(2026, 11, 5) });
    expect(out.map((e) => [e.occurrenceDate, toYmd(e.start), e.title, e.start.getHours()])).toEqual([
      ['2026-11-03', '2026-11-03', 'Klavier', 15],
      ['2026-11-17', '2026-11-18', 'Klavier (verschoben)', 17],
      ['2026-11-24', '2026-11-24', 'Klavier', 15],
    ]);
  });

  it('computes exact UTC instants across DST transitions and different IANA time zones', () => {
    expect(isValidTimeZone('Europe/Berlin')).toBe(true);
    expect(isValidTimeZone('Invalid/Zone')).toBe(false);

    // Europe/Berlin: 2026-03-28 15:00 is CET (UTC+1 -> 14:00Z); 2026-03-29 15:00 is CEST (UTC+2 -> 13:00Z)
    expect(zonedInstant(2026, 3, 28, 15, 0, 'Europe/Berlin').toISOString()).toBe('2026-03-28T14:00:00.000Z');
    expect(zonedInstant(2026, 3, 29, 15, 0, 'Europe/Berlin').toISOString()).toBe('2026-03-29T13:00:00.000Z');
    // America/New_York: 2026-07-15 10:00 is EDT (UTC-4 -> 14:00Z)
    expect(zonedInstant(2026, 7, 15, 10, 0, 'America/New_York').toISOString()).toBe('2026-07-15T14:00:00.000Z');

    const weeklyAcrossDst = ev({
      id: 'dst',
      title: 'Musikschule',
      date: '2026-03-22',
      allDay: false,
      startTime: '15:00',
      endTime: '16:00',
      timeZone: 'Europe/Berlin',
      repeat: 'weekly',
    });
    const out = expandLocalEvents([weeklyAcrossDst], { start: new Date('2026-03-20T00:00:00Z'), end: new Date('2026-04-02T00:00:00Z') });
    expect(out.map((e) => e.start.toISOString())).toEqual(['2026-03-22T14:00:00.000Z', '2026-03-29T13:00:00.000Z']);
  });

  it('parses and mutates exceptions and overrides while remaining backward-compatible with older records', async () => {
    const legacy = parseLocalEvent({
      id: 'old',
      title: 'Alt',
      date: '2026-11-01',
      allDay: false,
      startTime: '09:00',
      repeat: 'weekly',
      memberIds: ['m1'],
    });
    expect(legacy).toMatchObject({ id: 'old', repeat: 'weekly' });
    expect(legacy?.timeZone).toBeUndefined();
    expect(legacy?.until).toBeUndefined();
    expect(legacy?.exdates).toBeUndefined();

    vi.resetModules();
    vi.stubGlobal('localStorage', fakeStorage());
    const mod = await import('./localEvents');
    mod.upsertLocalEvent(ev({ id: 'ser', repeat: 'weekly', date: '2026-11-03' }));
    mod.addLocalEventException('ser', '2026-11-10');
    expect(mod.localEvents.get()[0].exdates).toEqual(['2026-11-10']);
    mod.upsertLocalEventOverride('ser', '2026-11-10', { title: 'Sondertermin' });
    expect(mod.localEvents.get()[0].exdates).toBeUndefined();
    expect(mod.localEvents.get()[0].overrides).toEqual({ '2026-11-10': { title: 'Sondertermin' } });
  });
});

describe('localEvents store', () => {
  it('edits and skips a moved occurrence by its original date, keeping the other weeks intact', async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', fakeStorage());
    const mod = await import('./localEvents');
    const series = ev({ repeat: 'weekly', location: 'Halle', overrides: { '2026-11-17': { date: '2026-11-18' } } });
    mod.upsertLocalEvent(series);
    const draft = mod.occurrenceDraft(series, '2026-11-17');
    expect(draft.date).toBe('2026-11-18');
    mod.saveOccurrence(series, '2026-11-17', { ...draft, location: undefined, title: 'Training' });
    const saved = mod.localEvents.get()[0];
    expect(parseLocalEvent(saved)?.overrides).toEqual({ '2026-11-17': { title: 'Training', location: '', date: '2026-11-18' } });
    mod.addLocalEventException(series.id, '2026-11-17');
    const range = { start: parseYmd('2026-11-10'), end: parseYmd('2026-11-25') };
    expect(expandLocalEvents(mod.localEvents.get(), range).map((e) => [toYmd(e.start), e.location])).toEqual([
      ['2026-11-10', 'Halle'],
      ['2026-11-24', 'Halle'],
    ]);
  });
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', fakeStorage());
  });

  it('prunes deleted family members and removes orphaned events', async () => {
    const mod = await import('./localEvents');
    mod.upsertLocalEvent(ev({ id: 'shared', memberIds: ['m1', 'm2'] }));
    mod.upsertLocalEvent(ev({ id: 'only-m2', memberIds: ['m2'] }));

    mod.pruneLocalEventsMember('m2');
    expect(mod.localEvents.get().map((x) => [x.id, x.memberIds])).toEqual([['shared', ['m1']]]);
  });

  it('tracks per-child school-free local days (single, multi-day and disabled calendar)', () => {
    const items: LocalEvent[] = [
      ev({
        id: 'sf1',
        title: 'Beweglicher Ferientag',
        date: '2026-11-12',
        endDate: '2026-11-13',
        allDay: true,
        schoolFree: true,
        memberIds: ['k1', 'k2'],
      }),
      ev({ id: 'sf2', title: 'Lehrerausflug', date: '2026-11-16', allDay: true, schoolFree: true, memberIds: ['k1'] }),
      // regular all-day event (schoolFree false/omitted) must NOT suspend school
      ev({ id: 'reg', title: 'Klassenfoto', date: '2026-11-17', allDay: true, memberIds: ['k1'] }),
    ];

    expect(schoolFreeReason(items, 'k1', parseYmd('2026-11-12'))).toBe('Beweglicher Ferientag');
    expect(schoolFreeReason(items, 'k2', parseYmd('2026-11-13'))).toBe('Beweglicher Ferientag');
    expect(schoolFreeReason(items, 'k1', parseYmd('2026-11-16'))).toBe('Lehrerausflug');
    expect(schoolFreeReason(items, 'k2', parseYmd('2026-11-16'))).toBeUndefined();
    expect(schoolFreeReason(items, 'k1', parseYmd('2026-11-17'))).toBeUndefined();
    // when local calendar is disabled, school-free days are ignored
    expect(schoolFreeReason(items, 'k1', parseYmd('2026-11-16'), false)).toBeUndefined();

    const map = schoolFreeMap(items, { start: parseYmd('2026-11-10'), end: parseYmd('2026-11-20') });
    expect(map.get('2026-11-16')?.get('k1')).toBe('Lehrerausflug');
    expect(map.get('2026-11-17')).toBeUndefined();
  });
});
