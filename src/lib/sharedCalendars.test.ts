import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import {
  buildShare,
  combineCalendars,
  eventId,
  HEARTBEAT_MS,
  headId,
  indexShared,
  maskShare,
  parseSharedRecord,
  recordsOf,
  sameRecords,
  shareWindow,
  type FeedEvent,
  type SharedRecords,
} from './sharedCalendars';

const NOW = new Date(2027, 0, 15, 12);
const at = (day: number, hour = 18, month = 0) => new Date(2027, month, day, hour);
const feed = (over: Partial<FeedEvent> = {}): FeedEvent => ({
  uid: 'grill@example.com',
  localId: 'l1',
  title: 'Grillen',
  start: at(20),
  end: at(20, 21),
  allDay: false,
  ...over,
});
const build = (share: string, memberIds: string[], events: FeedEvent[], over: Partial<Parameters<typeof buildShare>[0]> = {}) =>
  buildShare({
    share,
    source: 'ics',
    name: share,
    memberIds,
    busyOnly: false,
    events,
    previous: {},
    secret: `s-${share}`,
    now: NOW,
    ...over,
  })!;
const PEOPLE = new Set(['a', 'b', 'c']);
const index = (...parts: SharedRecords[]) => indexShared(Object.assign({}, ...parts) as SharedRecords, new Set(), PEOPLE);
const range = { start: at(1, 0), end: at(1, 0, 1) };
const own = (over: Partial<CalEvent> & { uid?: string; calendar?: string } = {}): CalEvent => {
  const { uid = 'grill@example.com', calendar = 'ics:mine', ...rest } = over;
  return {
    key: `${uid}|${(rest.start ?? at(20)).getTime()}`,
    origin: { calendar, uid },
    title: 'Grillen',
    start: at(20),
    end: at(20, 21),
    allDay: false,
    calendarName: 'Meiner',
    calendarIds: [calendar],
    memberIds: ['a'],
    ...rest,
  };
};

describe('buildShare', () => {
  it('never contains the original id, and nothing but the time of hidden events', () => {
    const records = build(
      'x',
      ['a'],
      [feed({ notes: 'n'.repeat(900) }), feed({ uid: 'p@x', title: 'Arzt', location: 'Praxis', isPrivate: true })],
    );
    const text = JSON.stringify(records);
    expect(text).not.toContain('grill@example.com');
    expect(text).not.toMatch(/Arzt|Praxis|p@x/);
    const month = records['mon:x:2027-01'];
    if (month.kind !== 'month') throw Error();
    expect(month.events.find((e) => !e.busy)?.notes).toHaveLength(500);
    expect(month.events.find((e) => e.busy)?.id).not.toBe(eventId('p@x'));
  });
  it('leaves out declined events and those outside 14 months', () => {
    const w = shareWindow(NOW);
    expect(w.start).toEqual(new Date(2026, 11, 1));
    expect(w.end).toEqual(new Date(2028, 1, 1));
    const records = build('x', ['a'], [feed({ declined: true }), feed({ uid: '2', start: w.end, end: new Date(2028, 1, 2) })]);
    expect(Object.keys(records)).toEqual(['cal:x']);
  });
  it('sends whole days as dates', () => {
    const records = build('x', ['a'], [feed({ allDay: true, start: at(31, 0), end: at(1, 0, 1) })]);
    expect(records['mon:x:2027-01']).toMatchObject({ events: [{ allDay: true, start: '2027-01-31', end: '2027-02-01' }] });
  });
  it('writes nothing new for the same content until the heartbeat', () => {
    const first = build('x', ['a'], [feed()]);
    const soon = new Date(NOW.getTime() + HEARTBEAT_MS - 1000);
    expect(sameRecords(build('x', ['a'], [feed()], { previous: first, now: soon }), first)).toBe(true);
    const late = new Date(NOW.getTime() + HEARTBEAT_MS);
    expect(build('x', ['a'], [feed()], { previous: first, now: late })[headId('x')]).toMatchObject({ loadedAt: late.getTime() });
  });
  it('notes when an event changed', () => {
    const first = build('x', ['a'], [feed()]);
    const later = new Date(NOW.getTime() + 1000);
    const moved = build('x', ['a'], [feed({ start: at(21), end: at(21, 21) })], { previous: first, now: later });
    expect(moved['mon:x:2027-01']).toMatchObject({ events: [{ changedAt: later.getTime() }] });
  });
  it('drops notes before it refuses a month that is too large', () => {
    const many = (title: string) =>
      Array.from({ length: 500 }, (_, i) => feed({ uid: `u${i}`, title, notes: 'n'.repeat(500), start: at(20, 0), end: at(20, 1) }));
    const records = build('x', ['a'], many('kurz'));
    expect(JSON.stringify(records)).not.toContain('nnn');
    expect(buildShareOrNull(many('t'.repeat(500)))).toBeNull();
  });
  const buildShareOrNull = (events: FeedEvent[]) =>
    buildShare({ share: 'x', source: 'ics', name: 'x', memberIds: ['a'], busyOnly: false, events, previous: {}, secret: 's', now: NOW });
  it('hides details that are already shared without loading again', () => {
    const shared = build('x', ['a'], [feed({ location: 'Garten' })]);
    const masked = maskShare(shared, 'x', 's');
    expect(JSON.stringify(masked)).not.toMatch(/Grillen|Garten/);
    expect(JSON.stringify(masked)).not.toContain(eventId('grill@example.com'));
  });
});

describe('parseSharedRecord', () => {
  it('drops broken events and unknown records', () => {
    expect(parseSharedRecord('cal:x', { kind: 'calendar', name: 3, memberIds: ['a', 4] })).toMatchObject({ name: '', memberIds: ['a'] });
    expect(
      parseSharedRecord('mon:x:2027-01', { kind: 'month', events: [{ id: 'a' }, null, { id: 'b', title: 'x', startMs: 2, endMs: 1 }] }),
    ).toEqual({
      kind: 'month',
      events: [],
    });
    expect(parseSharedRecord('cal:x', { kind: 'month', events: [] })).toBeNull();
    expect(parseSharedRecord('other', { kind: 'month', events: [] })).toBeNull();
  });
  it('ignores a title next to "busy"', () => {
    const raw = { kind: 'month', events: [{ id: 'a', busy: true, title: 'Geheim', allDay: false, startMs: 1, endMs: 2 }] };
    expect(JSON.stringify(parseSharedRecord('mon:x:2027-01', raw))).not.toContain('Geheim');
  });
});

describe('combineCalendars', () => {
  it('shows an invitation of three people once, with all of them', () => {
    const all = index(build('x', ['a'], [feed()]), build('y', ['b'], [feed()]), build('z', ['c'], [feed()]));
    const shown = combineCalendars([], all, range);
    expect(shown).toHaveLength(1);
    expect(shown[0].memberIds.sort()).toEqual(['a', 'b', 'c']);
    // One copy less: the event stays for the others
    const two = combineCalendars([], index(build('x', ['a'], [feed()]), build('z', ['c'], [feed()])), range);
    expect(two[0].memberIds.sort()).toEqual(['a', 'c']);
  });
  it('joins an own event with the copies of others and ignores the own copy', () => {
    const all = index(build('mine', ['a'], [feed()]), build('y', ['b'], [feed()]));
    const shown = combineCalendars([own()], all, range, new Set(['mine']));
    expect(shown).toHaveLength(1);
    expect(shown[0].memberIds.sort()).toEqual(['a', 'b']);
    expect(shown[0].aliasKeys).toContain(own().key);
  });
  it('keeps an event that only exists here exactly as it is', () => {
    const event = own();
    expect(combineCalendars([event], index(), range)).toEqual([event]);
  });
  it('shows only the newer time of a moved event, for everybody', () => {
    const before = build('x', ['a'], [feed()]);
    const moved = build('x', ['a'], [feed({ start: at(21), end: at(21, 21) })], { previous: before, now: new Date(NOW.getTime() + 1) });
    const shown = combineCalendars([], index(moved, build('y', ['b'], [feed()])), range);
    expect(shown).toHaveLength(1);
    expect(shown[0].start).toEqual(at(21));
    expect(shown[0].memberIds.sort()).toEqual(['a', 'b']);
    // The old day alone shows nothing any more
    expect(combineCalendars([], index(moved, build('y', ['b'], [feed()])), { start: at(20, 0), end: at(21, 0) })).toEqual([]);
  });
  it('prefers the higher version counter to the time of loading', () => {
    const old = build('x', ['a'], [feed({ sequence: 1 })], { now: new Date(NOW.getTime() + 5000) });
    const next = build('y', ['b'], [feed({ sequence: 2, title: 'Grillen im Park' })]);
    expect(combineCalendars([], index(old, next), range)[0].title).toBe('Grillen im Park');
  });
  it('joins single occurrences of a series only with the same occurrence', () => {
    const series = (day: number) => feed({ occurrence: `2027-01-${day}`, start: at(day), end: at(day, 21) });
    const shown = combineCalendars(
      [],
      index(build('x', ['a'], [series(20), series(27)]), build('y', ['b'], [series(20), series(27)])),
      range,
    );
    expect(shown).toHaveLength(2);
  });
  it('keeps two dates of the same series on one day apart', () => {
    const twice = [feed({ occurrence: '2027-01-20', start: at(20, 9), end: at(20, 10) }), feed({ occurrence: '2027-01-20' })];
    expect(combineCalendars([], index(build('x', ['a'], twice), build('y', ['b'], twice)), range)).toHaveLength(2);
  });
  it('never joins busy with readable events', () => {
    const all = index(build('x', ['a'], [feed()]), build('y', ['b'], [feed()], { busyOnly: true }));
    const shown = combineCalendars([], all, range);
    expect(shown.map((e) => [e.title === 'Grillen', e.memberIds])).toEqual([
      [true, ['a']],
      [false, ['b']],
    ]);
  });
  it('hides the busy copy of an event this device shows itself', () => {
    const busy = index(build('y', ['a'], [feed()], { busyOnly: true }));
    expect(combineCalendars([own()], busy, range)).toHaveLength(1);
    expect(combineCalendars([own({ memberIds: ['b'] })], busy, range)).toHaveLength(2);
  });
  it('without a common id joins only exactly equal events', () => {
    const plain = (share: string, over: Partial<FeedEvent>) =>
      build(share, [share === 'x' ? 'a' : 'b'], [feed({ uid: undefined, ...over })]);
    const pair = (over: Partial<FeedEvent>) => combineCalendars([], index(plain('x', { location: 'Park' }), plain('y', over)), range);
    expect(pair({ title: ' grillen ' })).toHaveLength(1);
    expect(pair({ title: ' grillen ' })[0].location).toBe('Park');
    expect(pair({ location: 'Garten' })).toHaveLength(2);
    expect(pair({ title: 'Grillen!' })).toHaveLength(2);
    expect(pair({ end: at(20, 22) })).toHaveLength(2);
  });
  it('hides calendars without a known person, without a head, or on their way out', () => {
    const records = build('x', ['a'], [feed()]);
    expect(combineCalendars([], index(build('x', ['weg'], [feed()])), range)).toEqual([]);
    expect(combineCalendars([], indexShared(records, new Set(['x']), PEOPLE), range)).toEqual([]);
    expect(combineCalendars([], index({ 'mon:x:2027-01': records['mon:x:2027-01'] }), range)).toEqual([]);
    expect(Object.keys(recordsOf(records, 'x'))).toHaveLength(2);
  });
});
