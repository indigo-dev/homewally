import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { storage } from './persisted';
import {
  wasteReminderEvents,
  collectionsInRange,
  defaultWasteSettings,
  defaultWasteState,
  detectWasteKind,
  expandWasteEvents,
  previewWasteImport,
  applyWasteImport,
  planWasteImport,
  canMarkWaste,
  moveWaste,
  normalizeWasteIcsUrl,
  syncWasteFromIcs,
  wasteDays,
  wasteStatus,
  pruneWasteMember,
  recentPastCollectionDays,
  sanitizeWasteSettings,
  sanitizeWasteState,
  settleWasteCalendarDefault,
  WASTE_DARK_BODY,
  WASTE_GREY_BODY,
  wasteBinBodyColor,
  wasteSettingsStore,
  wasteStore,
  type WasteState,
} from './waste';

beforeEach(() => {
  wasteStore.set(defaultWasteState());
  wasteSettingsStore.set(defaultWasteSettings());
});
describe('waste day review', () => {
  const today = new Date(2026, 5, 10);
  const paper = {
    id: 'p',
    kind: 'paper',
    active: true,
    name: 'Paper',
    color: 'blue',
    schedule: { kind: 'dates', customDates: ['2026-06-11', '2026-06-12'] },
  } as const;
  function sample(): WasteState {
    return {
      bins: [{ ...paper, schedule: { kind: 'dates', customDates: [...paper.schedule.customDates] } }],
      putOut: { 'p:2026-06-11': 'marked' },
    };
  }
  it('groups only identical days, includes sparse dates and skips past and paused bins', () => {
    const state = sample();
    const bin = state.bins[0];
    state.bins.push(
      { ...bin, id: 'b', schedule: { kind: 'dates', customDates: ['2026-06-10', '2026-06-11'] } },
      { ...bin, id: 'far', schedule: { kind: 'dates', customDates: ['2027-10-10'] } },
      { ...bin, id: 'paused', active: false },
    );
    const days = wasteDays(state, today);
    expect(days.map((d) => d.date)).toEqual(['2026-06-10', '2026-06-11', '2026-06-12', '2027-10-10']);
    expect(days[1].list).toHaveLength(2);
    expect(days[1].out).toBe(1);
    expect(wasteStatus(days[1])).toContain('1');
    expect(wasteStatus(days[1])).toContain('2');
    expect(wasteDays(state, new Date(2028, 0, 1))).toEqual([]);
    expect(canMarkWaste(today, '2026-06-12', false)).toBe(true);
    expect(canMarkWaste(today, '2026-06-13', false)).toBe(false);
    expect(canMarkWaste(today, '2026-06-13', true)).toBe(true);
    expect(canMarkWaste(today, '2026-06-09', true)).toBe(false);
  });
  it('moves the mark atomically, rejects collisions and stale undo, and supports distant moves', () => {
    const state = sample();
    const change = { binId: 'p', original: '2026-06-11', from: '2026-06-11', to: '2026-08-03' };
    for (const to of ['2026-06-12', '2026-06-11', '2026-06-31', 'bad']) expect(moveWaste(state, { ...change, to })).toBeNull();
    const moved = moveWaste(state, change)!;
    expect(moved.putOut).toEqual({ 'p:2026-08-03': 'marked' });
    expect(wasteDays(moved, new Date(2026, 7, 2))[0].list[0]).toMatchObject({
      date: change.to,
      shiftedFrom: change.original,
      putOut: true,
    });
    expect(wasteDays(moved, today).map((d) => d.date)).toEqual(['2026-06-12', change.to]);
    const correction = { title: 'Paper', dates: [change.to], target: 'bin:p', replace: false };
    expect(planWasteImport(moved, [correction]).datesImported).toBe(0);
    const undo = { ...change, from: change.to, to: change.from };
    const again = moveWaste(moved, { ...undo, to: '2026-08-05' })!;
    expect(moveWaste(again, undo)).toBeNull();
    expect(moveWaste(moved, undo)).toEqual(state);
    expect(defaultWasteSettings().showInCalendar).toBe(true);
    expect(
      expandWasteEvents(
        moved,
        { ...defaultWasteSettings(), showInCalendar: false },
        { start: new Date(2026, 7, 2), end: new Date(2026, 7, 4) },
      ),
    ).toHaveLength(0);
    expect(
      expandWasteEvents(
        moved,
        { ...defaultWasteSettings(), showInCalendar: true },
        { start: new Date(2026, 7, 2), end: new Date(2026, 7, 4) },
      ),
    ).toHaveLength(2);
  });
  it('counts unique changes per target and ignores skipped and invalid entries', () => {
    const state = sample();
    const row = { title: 'Paper', dates: ['2026-06-11', '2026-06-18', '2026-06-31'], target: 'bin:p', replace: false };
    const plan = planWasteImport(state, [row, row, { ...row, target: 'skip' }]);
    expect(plan).toMatchObject({ datesImported: 1, binsUpdated: 1, blocked: false });
    expect(plan.bins[0].schedule.customDates).toEqual(['2026-06-11', '2026-06-12', '2026-06-18']);
    expect(previewWasteImport('no calendar', state.bins, today)).toEqual([]);
    expect(planWasteImport(state, [{ ...row, target: 'bin:gone' }]).blocked).toBe(true);
  });
  it('requires explicit mapping and permission to replace a rhythm and never resumes a paused bin', () => {
    const state = sample();
    state.bins[0].schedule = { kind: 'weekly', weekday: 1 };
    state.bins[0].active = false;
    wasteStore.set(state);
    const file = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:test',
      'DTSTART;VALUE=DATE:20260611',
      'DTEND;VALUE=DATE:20260612',
      'SUMMARY:Paper',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    expect(previewWasteImport(file.replace('Paper', 'Unknown'), state.bins, today)[0].target).toBe('');
    expect(previewWasteImport(file, [...state.bins, ...state.bins], today)[0].target).toBe('');
    const rows = previewWasteImport(file, state.bins, today);
    expect(applyWasteImport(state, rows)).toBe(false);
    expect(wasteStore.get().bins[0].schedule.kind).toBe('weekly');
    rows[0].replace = true;
    expect(applyWasteImport(state, rows)).toBe(true);
    expect(wasteStore.get().bins[0]).toMatchObject({ active: false, schedule: { kind: 'dates', customDates: ['2026-06-11'] } });
    expect(applyWasteImport(state, rows)).toBe(false);
    expect(planWasteImport(wasteStore.get(), rows).datesImported).toBe(0);
  });
});

describe('waste schedules & overrides', () => {
  it('expands weekly, biweekly, fourweekly, monthly, and custom dates', () => {
    const state: WasteState = {
      bins: [
        {
          id: 'b-week',
          kind: 'bio',
          name: 'Biomüll',
          color: '#16a34a',
          active: true,
          schedule: { kind: 'weekly', weekday: 1 }, // Mondays
        },
        {
          id: 'b-bi',
          kind: 'residual',
          name: 'Restmüll',
          color: '#475569',
          active: true,
          schedule: { kind: 'biweekly', weekday: 2, anchorDate: '2026-06-02' }, // Tue Jun 2, 16, 30
        },
        {
          id: 'b-month',
          kind: 'garden',
          name: 'Grünschnitt',
          color: '#84cc16',
          active: true,
          schedule: { kind: 'monthly', dayOfMonth: 15 },
        },
        {
          id: 'b-dates',
          kind: 'bulky',
          name: 'Sperrmüll',
          color: '#f97316',
          active: true,
          schedule: { kind: 'dates', customDates: ['2026-06-10'] },
        },
      ],
      putOut: {},
    };

    const cols = collectionsInRange(state, { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) });
    expect(cols.filter((c) => c.bin.id === 'b-week').map((c) => c.date)).toEqual([
      '2026-06-01',
      '2026-06-08',
      '2026-06-15',
      '2026-06-22',
      '2026-06-29',
    ]);
    expect(cols.filter((c) => c.bin.id === 'b-bi').map((c) => c.date)).toEqual(['2026-06-02', '2026-06-16', '2026-06-30']);
    expect(cols.filter((c) => c.bin.id === 'b-month').map((c) => c.date)).toEqual(['2026-06-15']);
    expect(cols.filter((c) => c.bin.id === 'b-dates').map((c) => c.date)).toEqual(['2026-06-10']);
  });

  it('applies holiday shifts and cancellations cleanly', () => {
    const state: WasteState = {
      bins: [
        {
          id: 'b1',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          active: true,
          schedule: { kind: 'weekly', weekday: 1 },
          overrides: {
            '2026-06-08': '2026-06-09',
            '2026-06-15': null,
          },
        },
      ],
      putOut: { 'b1:2026-06-09': '2026-06-08T19:00:00Z' },
    };

    const cols = collectionsInRange(state, { start: new Date(2026, 5, 1), end: new Date(2026, 5, 22) });
    expect(cols.map((c) => ({ d: c.date, from: c.shiftedFrom, out: c.putOut }))).toEqual([
      { d: '2026-06-01', from: undefined, out: false },
      { d: '2026-06-09', from: '2026-06-08', out: true },
    ]);
  });

  it('returns up to the last 3 past collection days strictly before today in chronological order', () => {
    const state: WasteState = {
      bins: [
        {
          id: 'b-week',
          kind: 'bio',
          name: 'Biomüll',
          color: '#16a34a',
          active: true,
          schedule: { kind: 'weekly', weekday: 1 }, // Mondays: Jun 1, 8, 15, 22, 29
        },
        {
          id: 'b-bi',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          active: true,
          schedule: { kind: 'dates', customDates: ['2026-06-18', '2026-06-29'] },
        },
      ],
      putOut: {},
    };

    const past = recentPastCollectionDays(state, new Date(2026, 5, 29), 3);
    expect(past.map(([ymd]) => ymd)).toEqual(['2026-06-15', '2026-06-18', '2026-06-22']);
    expect(past.every(([ymd]) => ymd < '2026-06-29')).toBe(true);
  });
});

describe('waste ICS import', () => {
  it('detects German and English bin kinds from event titles', () => {
    expect(detectWasteKind('Blaue Tonne (Altpapier)')).toBe('paper');
    expect(detectWasteKind('Gelber Sack / Wertstoff')).toBe('plastic');
    expect(detectWasteKind('Biomüll Leerung')).toBe('bio');
    expect(detectWasteKind('Restabfall 120L')).toBe('residual');
    expect(detectWasteKind('Sperrmüll Abholung')).toBe('bulky');
  });

  it('imports municipal ICS events into matching bins', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:w1',
      'DTSTART;VALUE=DATE:20260710',
      'DTEND;VALUE=DATE:20260711',
      'SUMMARY:Altpapier',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:w2',
      'DTSTART;VALUE=DATE:20260714',
      'DTEND;VALUE=DATE:20260715',
      'SUMMARY:Gelber Sack',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const state = wasteStore.get();
    const rows = previewWasteImport(ics, state.bins, new Date(2026, 6, 1));
    const res = planWasteImport(state, rows);
    expect(applyWasteImport(state, rows)).toBe(true);
    const repeat = previewWasteImport(ics, wasteStore.get().bins, new Date(2026, 6, 1));
    expect(planWasteImport(wasteStore.get(), repeat)).toMatchObject({ datesImported: 0, binsUpdated: 0 });
    expect(res.binsUpdated).toBe(2);
    expect(res.datesImported).toBe(2);
    const kinds = wasteStore
      .get()
      .bins.map((b) => b.kind)
      .sort();
    expect(kinds).toEqual(['paper', 'plastic']);
  });
});

describe('waste calendar expansion & member pruning', () => {
  it('emits all-day collection events and grouped evening-before reminder', () => {
    const state: WasteState = {
      bins: [
        {
          id: 'b1',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          active: true,
          memberId: 'm1',
          schedule: { kind: 'dates', customDates: ['2026-08-12'] },
        },
        {
          id: 'b2',
          kind: 'plastic',
          name: 'Gelber Sack',
          color: '#eab308',
          active: true,
          schedule: { kind: 'dates', customDates: ['2026-08-12'] },
        },
      ],
      putOut: {},
    };

    const neutralEvents = expandWasteEvents(
      state,
      { showInCalendar: true, remindEveningBefore: true, remindTime: '19:30', defaultView: 'upcoming', assignMembers: false },
      { start: new Date(2026, 7, 10), end: new Date(2026, 7, 15) },
    );
    expect(neutralEvents.every((e) => e.memberIds.length === 0)).toBe(true);

    const events = expandWasteEvents(
      state,
      { showInCalendar: true, remindEveningBefore: true, remindTime: '19:30', defaultView: 'list', assignMembers: true },
      { start: new Date(2026, 7, 10), end: new Date(2026, 7, 15) },
    );

    const allDay = events.filter((e) => e.allDay);
    const timed = events.filter((e) => !e.allDay);
    expect(allDay).toHaveLength(2);
    expect(allDay.find((e) => e.key.includes('b1'))?.memberIds).toEqual(['m1']);
    expect(timed).toHaveLength(1);
    expect(timed[0].start.getDate()).toBe(11);
    expect(timed[0].start.getHours()).toBe(19);
    expect(timed[0].start.getMinutes()).toBe(30);
    expect(timed[0].memberIds).toEqual(['m1']);

    const quiet = { ...defaultWasteSettings(), showInCalendar: false, remindEveningBefore: true, remindTime: '19:30' };
    const range = { start: new Date(2026, 7, 10), end: new Date(2026, 7, 15) };
    expect(expandWasteEvents(state, quiet, range)).toEqual([]);
    expect(wasteReminderEvents(state, quiet, range).map((e) => e.key)).toEqual([timed[0].key]);
    expect(wasteReminderEvents(state, { ...quiet, remindEveningBefore: false }, range)).toEqual([]);
  });

  it('prunes deleted member assignments cleanly', () => {
    wasteStore.set({
      bins: [
        {
          id: 'b1',
          kind: 'residual',
          name: 'Restmüll',
          color: '#475569',
          active: true,
          memberId: 'm-del',
          schedule: { kind: 'weekly', weekday: 1 },
        },
      ],
      putOut: {},
    });
    pruneWasteMember('m-del');
    expect(wasteStore.get().bins[0].memberId).toBeUndefined();
  });

  it('sanitizes waste defaultView and assignMembers with backward-compatible legacy viewMode migration', () => {
    expect(sanitizeWasteSettings({ showInCalendar: false, remindTime: '18:30' })).toEqual({
      showInCalendar: false,
      remindEveningBefore: true,
      remindTime: '18:30',
      defaultView: 'upcoming',
      assignMembers: false,
    });
    expect(sanitizeWasteSettings({ viewMode: 'list' }).defaultView).toBe('list');
    expect(sanitizeWasteSettings({ viewMode: 'horizontal' }).defaultView).toBe('upcoming');
    expect(sanitizeWasteSettings({ defaultView: 'bins', assignMembers: true })).toMatchObject({
      defaultView: 'bins',
      assignMembers: true,
    });
    expect(sanitizeWasteSettings({ defaultView: 'unknown' }).defaultView).toBe('upcoming');
  });

  it('resolves bin designer variants (full, black/grey body with coloured lid, custom) and sanitizes safely', () => {
    expect(wasteBinBodyColor({ color: '#eab308' })).toBe('#eab308');
    expect(wasteBinBodyColor({ color: '#eab308', binStyle: 'full' })).toBe('#eab308');
    expect(wasteBinBodyColor({ color: '#eab308', binStyle: 'lid-dark' })).toBe(WASTE_DARK_BODY);
    expect(wasteBinBodyColor({ color: '#2563eb', binStyle: 'lid-grey' })).toBe(WASTE_GREY_BODY);
    expect(wasteBinBodyColor({ color: '#2563eb', binStyle: 'custom', bodyColor: '#78350f' })).toBe('#78350f');

    const sanitized = sanitizeWasteState({
      bins: [
        {
          id: 'b-lid',
          kind: 'plastic',
          name: 'Gelbe Tonne',
          color: '#eab308',
          binStyle: 'lid-dark',
          emblem: 'none',
          schedule: { kind: 'biweekly', weekday: 4 },
        },
        {
          id: 'b-custom',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          binStyle: 'custom',
          bodyColor: '#475569',
          schedule: { kind: 'fourweekly', weekday: 3 },
        },
      ],
      putOut: {},
    });
    expect(sanitized.bins[0].binStyle).toBe('lid-dark');
    expect(sanitized.bins[0].emblem).toBe('none');
    expect(sanitized.bins[0].bodyColor).toBeUndefined();
    expect(sanitized.bins[1].binStyle).toBe('custom');
    expect(sanitized.bins[1].bodyColor).toBe('#475569');
  });
});

describe('waste live ICS subscription', () => {
  it('normalizes and sanitizes municipal ICS URLs and sync timestamps', () => {
    expect(normalizeWasteIcsUrl('  webcal://stadt.example.de/abfall.ics  ')).toBe('https://stadt.example.de/abfall.ics');
    expect(normalizeWasteIcsUrl('webcals://stadt.example.de/abfall.ics')).toBe('https://stadt.example.de/abfall.ics');
    expect(normalizeWasteIcsUrl('javascript:alert(1)')).toBeUndefined();
    expect(normalizeWasteIcsUrl('not a url')).toBeUndefined();

    const s = sanitizeWasteSettings({
      icsUrl: 'webcal://stadt.example.de/muell.ics',
      icsLastSyncedAt: 1700000000123.4,
    });
    expect(s.icsUrl).toBe('https://stadt.example.de/muell.ics');
    expect(s.icsLastSyncedAt).toBe(1700000000123);

    const bad = sanitizeWasteSettings({ icsUrl: 'ftp://bad.example/file.ics', icsLastSyncedAt: 1700000000000 });
    expect(bad.icsUrl).toBeUndefined();
    expect(bad.icsLastSyncedAt).toBeUndefined();
  });

  it('quietly appends new dates for date-based bins without overwriting rhythmic schedules', () => {
    const initial: WasteState = {
      bins: [
        {
          id: 'b-paper',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          active: true,
          schedule: { kind: 'dates', customDates: ['2026-07-10'] },
        },
        {
          id: 'b-bio',
          kind: 'bio',
          name: 'Biomüll',
          color: '#16a34a',
          active: true,
          schedule: { kind: 'weekly', weekday: 1 },
        },
      ],
      putOut: {},
    };
    wasteStore.set(initial);

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:p1',
      'DTSTART;VALUE=DATE:20260710',
      'DTEND;VALUE=DATE:20260711',
      'SUMMARY:Altpapier',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:p2',
      'DTSTART;VALUE=DATE:20260807',
      'DTEND;VALUE=DATE:20260808',
      'SUMMARY:Altpapier',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:b1',
      'DTSTART;VALUE=DATE:20260713',
      'DTEND;VALUE=DATE:20260714',
      'SUMMARY:Biomüll',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const manual = syncWasteFromIcs(ics, wasteStore.get(), new Date(2026, 6, 1), 'manual');
    expect(manual).toMatchObject({ applied: false, needsReview: true, datesImported: 0 });
    expect(manual.rows).toHaveLength(2);
    expect(wasteStore.get().bins[0].schedule.customDates).toEqual(['2026-07-10']);

    const res = syncWasteFromIcs(ics, wasteStore.get(), new Date(2026, 6, 1));
    expect(res.applied).toBe(true);
    expect(res.datesImported).toBe(1);
    expect(res.binsUpdated).toBe(1);
    // Rhythmic Bio bin must NOT be silently overwritten, so needsReview is flagged
    expect(res.needsReview).toBe(true);
    expect(wasteStore.get().bins[0].schedule.customDates).toEqual(['2026-07-10', '2026-08-07']);
    expect(wasteStore.get().bins[1].schedule.kind).toBe('weekly');

    // Second run with same feed imports 0 new dates
    const second = syncWasteFromIcs(ics, wasteStore.get(), new Date(2026, 6, 1));
    expect(second.applied).toBe(false);
    expect(second.datesImported).toBe(0);
  });
});

describe('dates withdrawn from the subscription', () => {
  const now = new Date(2026, 6, 1);
  const feed = (...entries: string[]) =>
    [
      'BEGIN:VCALENDAR',
      ...entries.flatMap((entry, i) => {
        const [date, title = 'Altpapier'] = entry.split(' ');
        return ['BEGIN:VEVENT', `UID:${i}`, `DTSTART;VALUE=DATE:${date.replace(/-/g, '')}`, `SUMMARY:${title}`, 'END:VEVENT'];
      }),
      'END:VCALENDAR',
    ].join('\r\n');
  const sync = (...entries: string[]) => syncWasteFromIcs(feed(...entries), wasteStore.get(), now);
  const dates = () => wasteStore.get().bins[0].schedule.customDates;
  function start(customDates: string[] = []) {
    wasteStore.set({
      bins: [{ id: 'p', kind: 'paper', name: 'Papier', color: 'blue', active: true, schedule: { kind: 'dates', customDates } }],
      putOut: {},
    });
    wasteSettingsStore.set({ ...defaultWasteSettings(), icsUrl: 'https://example.org/a.ics' });
  }

  it('replaces a shifted date and keeps a date the feed never listed', () => {
    start(['2026-07-15']);
    sync('2026-07-06', '2026-07-13', '2026-07-27');
    const res = sync('2026-07-06', '2026-07-14', '2026-07-27');
    expect(res).toMatchObject({ applied: true, datesImported: 1, datesRemoved: 1, binsUpdated: 1 });
    expect(dates()).toEqual(['2026-07-06', '2026-07-14', '2026-07-15', '2026-07-27']);
  });

  it('removes a cancelled date without a replacement', () => {
    start();
    sync('2026-07-06', '2026-07-13', '2026-07-27');
    expect(sync('2026-07-06', '2026-07-27')).toMatchObject({ applied: true, datesImported: 0, datesRemoved: 1 });
    expect(dates()).toEqual(['2026-07-06', '2026-07-27']);
  });

  it('replaces a shift at the edge of the feed', () => {
    start();
    sync('2026-07-06', '2026-07-20');
    sync('2026-07-07', '2026-07-20');
    expect(dates()).toEqual(['2026-07-07', '2026-07-20']);
  });

  it('keeps remaining dates when the feed ends earlier, is empty or starts with a later period', () => {
    start();
    sync('2026-07-06', '2026-07-20', '2026-08-03');
    sync('2026-07-06');
    sync();
    sync('2026-08-17');
    expect(dates()).toEqual(['2026-07-06', '2026-07-20', '2026-08-03', '2026-08-17']);
  });

  it('keeps past and current dates and dates under an unclear title', () => {
    start();
    sync('2026-06-29', '2026-07-01', '2026-07-13', '2026-07-27');
    sync('2026-06-28 Biotonne', '2026-07-13 Papier/Bio', '2026-07-27');
    expect(dates()).toEqual(['2026-06-29', '2026-07-01', '2026-07-13', '2026-07-27']);
  });

  it('never loses a collection the household moved itself', () => {
    start();
    sync('2026-07-06', '2026-07-13', '2026-07-27');
    const move = (to: string) => {
      const bin = wasteStore.get().bins[0];
      wasteStore.set({ ...wasteStore.get(), bins: [{ ...bin, overrides: { '2026-07-13': to } }] });
    };
    // moved to the date the council publishes later: exactly one collection remains
    move('2026-07-14');
    sync('2026-07-06', '2026-07-14', '2026-07-27');
    expect(dates()).toEqual(['2026-07-06', '2026-07-14', '2026-07-27']);
    expect(wasteStore.get().bins[0].overrides).toBeUndefined();

    start();
    sync('2026-07-06', '2026-07-13', '2026-07-27');
    move('2026-07-16');
    sync('2026-07-06', '2026-07-14', '2026-07-27');
    expect(dates()).toContain('2026-07-13');
    expect(wasteStore.get().bins[0].overrides).toEqual({ '2026-07-13': '2026-07-16' });
  });

  it('forgets the listed dates when the link changes', () => {
    start();
    sync('2026-07-06', '2026-07-13', '2026-07-27');
    expect(wasteSettingsStore.get().icsDates?.bins.p).toHaveLength(3);
    wasteSettingsStore.set((cur) => sanitizeWasteSettings({ ...cur, icsUrl: 'https://example.org/b.ics' }));
    expect(wasteSettingsStore.get().icsDates).toBeUndefined();
    sync('2026-07-06', '2026-07-27');
    expect(dates()).toContain('2026-07-13');
  });
});

describe('collections in the calendar by default', () => {
  const stored = () => storage.read('fc.waste.settings') as { showInCalendar: boolean } | undefined;
  const bin = {
    id: 'p',
    kind: 'paper',
    active: true,
    name: 'Paper',
    color: 'blue',
    schedule: { kind: 'dates', customDates: ['2026-06-11'] },
  };

  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is on for a new household and stays off where bins already existed', () => {
    settleWasteCalendarDefault();
    expect(stored()?.showInCalendar).toBe(true);

    vi.stubGlobal('localStorage', fakeStorage());
    storage.write('fc.waste', { bins: [bin], putOut: {} });
    settleWasteCalendarDefault();
    expect(stored()?.showInCalendar).toBe(false);
  });

  it('never changes a stored choice', () => {
    storage.write('fc.waste.settings', { showInCalendar: false });
    settleWasteCalendarDefault();
    expect(stored()?.showInCalendar).toBe(false);
    expect(sanitizeWasteSettings({ remindTime: '18:00' }).showInCalendar).toBe(false);
  });
});
