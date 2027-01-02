import { describe, expect, it } from 'vitest';
import { expandNativeCalendarEvents, nativeCalendarFeed, nativeCalendarStore, sanitizeNativeCalendarSettings } from './calendarBridge';

const DAY = 86_400_000;
const item = (over: object) => ({ id: '1', calendarId: '7', title: 'Termin', startMs: 0, endMs: 0, allDay: false, ...over });
const state = (events: object[], options = {}) => ({
  ...nativeCalendarStore.get(),
  enabled: true,
  selectedIds: ['7'],
  options,
  cachedCalendars: [],
  cachedEvents: events as ReturnType<typeof nativeCalendarStore.get>['cachedEvents'],
});
const range = { start: new Date(2027, 0, 1), end: new Date(2027, 1, 1) };
const utc = Date.UTC(2027, 0, 20);

describe('calendars of the phone', () => {
  it('shows whole days on their calendar day, not from one o’clock at night', () => {
    const [e] = expandNativeCalendarEvents(state([item({ allDay: true, startMs: utc, endMs: utc + DAY })]), range);
    expect(e.start).toEqual(new Date(2027, 0, 20));
    expect(e.end).toEqual(new Date(2027, 0, 21));
  });
  it('hides details of private events and leaves out declined ones', () => {
    const events = expandNativeCalendarEvents(
      state([
        item({ title: 'Arzt', location: 'Praxis', isPrivate: true, startMs: utc, endMs: utc + 1000 }),
        item({ id: '2', declined: true, startMs: utc, endMs: utc + 1000 }),
      ]),
      range,
    );
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events)).not.toMatch(/Arzt|Praxis/);
  });
  it('takes people per calendar and names the original day of a series', () => {
    const s = state([item({ uid: 'u', occurrenceMs: Date.UTC(2027, 0, 20, 12), startMs: utc + DAY, endMs: utc + DAY + 1000 })], {
      '7': { memberIds: ['a'] },
    });
    const [e] = expandNativeCalendarEvents(s, range);
    expect(e.memberIds).toEqual(['a']);
    expect(e.sourceModuleId).toBeUndefined();
    expect(nativeCalendarFeed(s, '7')[0]).toMatchObject({ uid: 'u', occurrence: '2027-01-20' });
  });
  it('reads settings of older versions', () => {
    expect(sanitizeNativeCalendarSettings({ enabled: true, selectedIds: ['7'] }).options).toEqual({});
  });
});
