import { beforeEach, describe, expect, it } from 'vitest';
import {
  collectionsInRange,
  defaultWasteSettings,
  defaultWasteState,
  detectWasteKind,
  expandWasteEvents,
  importWasteFromIcs,
  pruneWasteMember,
  recentPastCollectionDays,
  sanitizeWasteSettings,
  sanitizeWasteState,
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

    const res = importWasteFromIcs(ics, new Date(2026, 6, 1));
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
