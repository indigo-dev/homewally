import { describe, expect, it, vi } from 'vitest';
import type { CalEvent, CalendarSource } from '../types';
import { cachedEventsOf, calendarRefreshFallback, filterCalendarEvents, merge, readOverlappingCache, writeCache } from './events';
import { fetchIcs } from './icsFetch';

const cal = (id: string, name: string, memberIds: string[]): CalendarSource => ({
  id,
  name,
  url: 'https://x/' + id,
  memberIds,
  enabled: true,
});
const ev = (key: string, calendarId: string, name: string, memberIds: string[]): CalEvent => ({
  key,
  title: key,
  start: new Date('2026-05-04T08:00:00Z'),
  end: new Date('2026-05-04T09:00:00Z'),
  allDay: false,
  calendarName: name,
  calendarIds: [calendarId],
  memberIds,
});

describe('merge', () => {
  it('joins the same event of several calendars and keeps all calendar ids', () => {
    const [e] = merge([[ev('a', 'c1', 'Papa', ['papa'])], [ev('a', 'c2', 'Mama', ['mama'])]]);
    expect(e.memberIds).toEqual(['papa', 'mama']);
    expect(e.calendarIds).toEqual(['c1', 'c2']);
  });
});

describe('calendar person filter', () => {
  const known = new Map([
    ['lena', 1],
    ['max', 1],
  ]);
  const wapp = (key: string, sourceModuleId: string, memberIds: string[], extra: Partial<CalEvent> = {}): CalEvent => ({
    ...ev(key, 'c1', 'Wapp', memberIds),
    sourceModuleId,
    ...extra,
  });
  const all = [
    ev('lena-date', 'c1', 'Lena', ['lena']),
    ev('max-date', 'c1', 'Max', ['max']),
    ev('both', 'c1', 'Both', ['lena', 'max']),
    ev('nobody', 'c1', 'Unassigned calendar', []),
    wapp('pin-lena', 'pinboard', ['lena']),
    wapp('pin-max', 'pinboard', ['max']),
    wapp('pin-shared', 'pinboard', []),
    wapp('day-max', 'myday', ['max']),
    wapp('clean-max', 'cleaning', ['max']),
    wapp('pin-removed', 'pinboard', ['gone']),
    wapp('dinner', 'meals', ['max']),
    wapp('birthday', 'birthdays', [], { birthdayId: 'b1' }),
    wapp('money-max', 'finance', ['max'], { calendarMemberScoped: true }),
  ];
  const keys = (...selected: string[]) => filterCalendarEvents(all, new Set(selected), known).map((e) => e.key);

  it('hides entries of other people but keeps shared ones for a selected person', () => {
    expect(keys('lena')).toEqual(['lena-date', 'both', 'pin-lena', 'pin-shared', 'dinner', 'birthday']);
  });

  it('combines several selected people', () => {
    expect(keys('lena', 'max')).toEqual(all.map((e) => e.key).filter((k) => k !== 'nobody' && k !== 'pin-removed'));
  });

  it('shows every Wapp entry under "All" and drops unknown people from the assignment', () => {
    expect(keys()).toEqual(all.map((e) => e.key).filter((k) => k !== 'nobody'));
    expect(filterCalendarEvents(all, new Set(), known).find((e) => e.key === 'pin-removed')?.memberIds).toEqual([]);
  });
});

describe('calendar refresh fallback', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 4, n));
  const allDay = (key: string, from: number, to: number) => ({
    ...ev(key, 'c1', 'School', ['m1']),
    start: day(from),
    end: day(to),
    allDay: true,
  });

  it('keeps already loaded all-day events when the disk cache is empty or stale', () => {
    const range = { start: day(4), end: day(5) };
    const known = allDay('known', 3, 5);
    const previous = { startMs: day(3).getTime(), endMs: day(6).getTime(), events: [known] };
    expect(calendarRefreshFallback(range, [], previous)).toEqual([known]);
    expect(calendarRefreshFallback(range, [allDay('removed', 4, 5)], previous)).toEqual([known]);
  });

  it('uses cached dates outside the previous range and respects exclusive day boundaries', () => {
    const range = { start: day(4), end: day(8) };
    const before = allDay('before', 4, 5);
    const multiDay = allDay('multi-day', 5, 7);
    const after = allDay('after', 7, 8);
    const outside = allDay('outside', 8, 9);
    const previous = { startMs: day(5).getTime(), endMs: day(7).getTime(), events: [multiDay] };
    expect(calendarRefreshFallback(range, [before, multiDay, after, outside], previous)).toEqual([before, multiDay, after]);
    expect(calendarRefreshFallback(range, [before, outside])).toEqual([before]);
  });
});

describe('cachedEventsOf', () => {
  it('finds the events of a renamed calendar by its id', () => {
    const cached = [ev('a', 'c1', 'Arbeit', ['papa'])];
    expect(cachedEventsOf(cached, cal('c1', 'Büro', ['papa']))).toHaveLength(1);
  });

  it('keeps calendars with the same name apart', () => {
    const cached = [ev('a', 'c1', 'Schule', ['lena']), ev('b', 'c2', 'Schule', ['max'])];
    expect(cachedEventsOf(cached, cal('c2', 'Schule', ['max'])).map((e) => e.key)).toEqual(['b']);
  });

  it('returns shared events with only the people of this calendar', () => {
    const [shared] = merge([[ev('a', 'c1', 'Papa', ['papa'])], [ev('a', 'c2', 'Mama', ['mama'])]]);
    const [e] = cachedEventsOf([shared], cal('c2', 'Mama', ['mama']));
    expect(e.memberIds).toEqual(['mama']);
    expect(e.calendarIds).toEqual(['c2']);
  });

  it('falls back to the name for caches written before calendar ids were stored', () => {
    const old: CalEvent = { ...ev('a', 'c1', 'Arbeit', ['papa']), calendarIds: undefined };
    expect(cachedEventsOf([old], cal('c1', 'Arbeit', ['papa']))).toHaveLength(1);
    expect(cachedEventsOf([old], cal('c1', 'Büro', ['papa']))).toHaveLength(0);
  });

  it('reuses overlapping cached week/month ranges for 1–6 day views', () => {
    const c = cal('c1', 'Arbeit', ['papa']);
    const weekStart = new Date('2026-05-04T00:00:00Z');
    const weekEnd = new Date('2026-05-11T00:00:00Z');
    // store week cache using the same key format as useEvents
    const sig = c.id + ':' + c.memberIds.join(',');
    let h = 0;
    for (let i = 0; i < sig.length; i++) h = (Math.imul(31, h) + sig.charCodeAt(i)) | 0;
    const weekKey = `${weekStart.getTime()}-${weekEnd.getTime()}-${(h >>> 0).toString(36)}`;
    const day1 = ev('day1', 'c1', 'Arbeit', ['papa']);
    const day3: CalEvent = {
      ...ev('day3', 'c1', 'Arbeit', ['papa']),
      start: new Date('2026-05-06T10:00:00Z'),
      end: new Date('2026-05-06T11:00:00Z'),
    };
    writeCache(weekKey, [day1, day3]);

    const oneDay = readOverlappingCache({ start: new Date('2026-05-04T00:00:00Z'), end: new Date('2026-05-05T00:00:00Z') }, [c]);
    expect(oneDay?.map((e) => e.key)).toEqual(['day1']);

    const threeDays = readOverlappingCache({ start: new Date('2026-05-04T00:00:00Z'), end: new Date('2026-05-07T00:00:00Z') }, [c]);
    expect(threeDays?.map((e) => e.key)).toEqual(['day1', 'day3']);
  });
});

it('shares overlapping feed loads, preserving a newer forced refresh', async () => {
  const fetcher = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetcher);
  const target = 'https://test.invalid/shared-feed';
  const proxy = { url: 'https://proxy.invalid', key: '' };
  try {
    let finish!: (r: Response) => void;
    fetcher.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = fetchIcs(proxy, target);
    const second = fetchIcs(proxy, target);
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockResolvedValueOnce(new Response('BEGIN:VCALENDAR new'));
    await expect(fetchIcs(proxy, target, true)).resolves.toBe('BEGIN:VCALENDAR new');
    finish(new Response('BEGIN:VCALENDAR old'));
    await Promise.all([first, second]);
    expect(await fetchIcs(proxy, target)).toBe('BEGIN:VCALENDAR new');
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
