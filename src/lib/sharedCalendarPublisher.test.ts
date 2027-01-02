import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchIcs = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock('./icsFetch', async (original) => ({ ...(await original<typeof import('./icsFetch')>()), fetchIcs }));

import { configStore } from './config';
import { icsKey, publishNow, refreshShares, shareableSources, startCalendarSharing } from './sharedCalendarPublisher';
import {
  calendarShares,
  createSharedCalendarsAdapter,
  resetSharedCalendars,
  sharedCalendars,
  startSharing,
  stopSharing,
} from './sharedCalendarStore';

const ics = (title = 'Training') =>
  [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:geheim@verein',
    'DTSTART:20270120T170000Z',
    'DTEND:20270120T180000Z',
    `SUMMARY:${title}`,
    'LOCATION:Halle',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
const EMPTY = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR';
const KEY = icsKey('c1');
const text = () => JSON.stringify(sharedCalendars.get());
const flush = () => vi.advanceTimersByTimeAsync(10);
let stop: () => void;

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2027, 0, 15, 12) });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  fetchIcs.mockReset().mockResolvedValue(ics());
  resetSharedCalendars();
  configStore.set((cur) => ({
    ...cur,
    members: [{ id: 'a', name: 'Lena', color: '#a855f7', avatar: { type: 'initials' } }],
    calendars: [{ id: 'c1', name: 'lena@example.com', url: 'https://kalender.test/geheim.ics', memberIds: ['a'], enabled: true }],
  }));
  stop = startCalendarSharing();
  await flush();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function share() {
  startSharing(KEY);
  publishNow(KEY);
  await flush();
}

describe('sharing a calendar', () => {
  it('shares nothing on its own', () => {
    expect(fetchIcs).not.toHaveBeenCalled();
    expect(sharedCalendars.get()).toEqual({});
  });
  it('shares events without link, id or mail address', async () => {
    await share();
    expect(text()).toContain('Training');
    expect(text()).not.toMatch(/kalender\.test|geheim@verein|lena@example/);
    expect(shareableSources().get(KEY)?.name).toBe('Lena');
  });
  it('keeps the events when loading fails or the calendar is empty once', async () => {
    await share();
    fetchIcs.mockRejectedValueOnce(Error('offline'));
    await refreshShares(0);
    expect(text()).toContain('Training');
    expect(text()).toContain('"status":"error"');
    fetchIcs.mockResolvedValue(EMPTY);
    await refreshShares(0);
    expect(text()).toContain('Training');
    await refreshShares(0);
    expect(text()).not.toContain('Training');
  });
  it('hides details at once, also without network', async () => {
    await share();
    fetchIcs.mockRejectedValue(Error('offline'));
    configStore.set((cur) => ({ ...cur, calendars: cur.calendars.map((c) => ({ ...c, busyOnly: true })) }));
    expect(text()).not.toMatch(/Training|Halle/);
    expect(text()).toContain('"busy":true');
  });
  it.each([
    ['paused', { enabled: false }],
    ['without a person', { memberIds: [] }],
  ])('ends when the calendar is %s', async (_name, patch) => {
    await share();
    configStore.set((cur) => ({ ...cur, calendars: cur.calendars.map((c) => ({ ...c, ...patch })) }));
    expect(sharedCalendars.get()).toEqual({});
    expect(Object.values(calendarShares.get().removing)).toEqual([KEY]);
  });
  it('ends when the subscription is deleted', async () => {
    await share();
    configStore.set((cur) => ({ ...cur, calendars: [] }));
    expect(sharedCalendars.get()).toEqual({});
  });
  it('does not come back through a load that was still running', async () => {
    let answer: (value: string) => void = () => {};
    fetchIcs.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    startSharing(KEY);
    publishNow(KEY);
    await flush();
    stopSharing(KEY);
    answer(ics());
    await flush();
    expect(sharedCalendars.get()).toEqual({});
  });
  it('switching off and on again uses a new id and leaves one copy', async () => {
    await share();
    const first = calendarShares.get().active[KEY];
    stopSharing(KEY);
    await share();
    expect(calendarShares.get().active[KEY]).not.toBe(first);
    expect(Object.keys(sharedCalendars.get()).filter((id) => id.startsWith('cal:'))).toHaveLength(1);
  });
});

describe('the sync adapter', () => {
  it('stays off after another device ended it', async () => {
    await share();
    const id = calendarShares.get().active[KEY];
    createSharedCalendarsAdapter().apply({}, [`cal:${id}`]);
    expect(calendarShares.get().active).toEqual({});
    expect(calendarShares.get().ended).toEqual([KEY]);
    expect(sharedCalendars.get()).toEqual({});
  });
  it('only changes own calendars and only deletes what was ended', async () => {
    await share();
    const adapter = createSharedCalendarsAdapter();
    const id = calendarShares.get().active[KEY];
    expect(adapter.mayWrite('put', `cal:${id}`)).toBe(true);
    expect(adapter.mayWrite('put', 'cal:fremd')).toBe(false);
    expect(adapter.mayWrite('delete', 'cal:fremd')).toBe(false);
    adapter.removeShared(['cal:fremd']);
    expect(adapter.mayWrite('delete', 'mon:fremd:2027-01')).toBe(true);
    stopSharing(KEY);
    adapter.synced({ pending: 0, ids: [`cal:${id}`] });
    expect(calendarShares.get().removing[id]).toBe(KEY);
    adapter.synced({ pending: 0, ids: [] });
    expect(calendarShares.get().removing).toEqual({});
  });
});
