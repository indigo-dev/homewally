import { describe, expect, it } from 'vitest';
import type { DayMarks, Member } from '../types';
import { dayKey } from './dates';
import { newTimetable } from './school';
import { schoolDay, schoolDayEnd, schoolHoursByDay } from './schoolDay';

function student(id = 'mia') {
  const timetable = newTimetable('gymnasium');
  timetable.cells[1] = ['bi', 'bi', 'bi', 'ma'];
  const kid: Member = { id, name: id, avatar: { type: 'initials' }, color: '#000000', timetable };
  return { kid, timetable };
}

describe('school day', () => {
  const tuesday = (h: number, m: number) => new Date(2026, 11, 22, h, m);
  const hints = { bi: 'Book', ma: 'Ruler' };

  it('offers the hours of the days on which school takes place', () => {
    const { kid } = student();
    const at = (free?: Map<string, Map<string, string>>, overrides?: Parameters<typeof schoolHoursByDay>[5]) =>
      schoolHoursByDay([kid], new Date(2026, 11, 21), 7, new Map(), free, overrides, new Map()).get('2026-12-22');
    expect([...schoolHoursByDay([kid], new Date(2026, 11, 21), 7, new Map(), undefined, undefined, new Map()).keys()]).toEqual([
      '2026-12-22',
    ]);
    expect(at()?.[0]).toMatchObject({ memberId: 'mia', start: '08:00', end: '11:30' });
    expect(at(new Map([['2026-12-22', new Map([['mia', 'Free']])]]))).toBeUndefined();
    const day = { id: 'o', memberId: 'mia', date: '2026-12-22' };
    expect(at(undefined, [{ ...day, cancelledPeriods: [3] }])?.[0].end).toBe('10:40');
    expect(at(undefined, [{ ...day, cancelledPeriods: [0, 1, 2, 3] }])).toBeUndefined();
    expect(at(undefined, [{ ...day, cancelledPeriods: [0, 1, 2, 3], note: 'Trip', endTime: '15:00' }])?.[0]).toMatchObject({
      start: '08:00',
      end: '15:00',
      lessons: [],
    });
  });

  it('combines consecutive periods but separates the same subject across a long break', () => {
    const { kid } = student();
    const at = (h: number, m: number) => schoolDay(kid, tuesday(h, m), false, new Map(), new Map(), hints);
    expect(at(7, 59)).toMatchObject({ paused: false, next: { start: '08:00' } });
    expect(at(8, 46)).toMatchObject({
      current: { id: 'bi', start: '08:00', end: '09:35' },
      next: { id: 'bi', start: '09:55' },
      end: '11:30',
      packs: ['Book', 'Ruler'],
    });
    expect(at(9, 35)).toMatchObject({ paused: true, current: undefined, next: { start: '09:55' } });
    expect(at(9, 55).current?.end).toBe('10:40');
    expect(at(11, 30)).toMatchObject({ current: undefined, next: undefined, paused: false, packs: [] });
    expect(schoolDay(kid, tuesday(9, 12), false, new Map(), new Map()).packs).toEqual([]);
  });

  it('keeps an empty tomorrow and finds the next occupied day past holidays and individual days off', () => {
    const { kid } = student();
    const marks = new Map<string, DayMarks>([
      ['2026-12-29', { schoolNames: ['Winter'], publicNames: [] }],
      ['2027-01-05', { schoolNames: [], publicNames: ['Holiday'] }],
    ]);
    const free = new Map([['2027-01-12', new Map([[kid.id, 'Trip']])]]);
    const tomorrow = schoolDay(kid, tuesday(15, 0), true, marks, free, hints);
    expect(tomorrow).toMatchObject({ end: undefined, next: undefined, packs: [] });
    expect(dayKey(tomorrow.following!)).toBe('2027-01-19');
    const day = new Date(2027, 0, 12, 9, 12);
    expect(schoolDay(kid, day, false, marks, free, hints)).toMatchObject({ off: 'Trip', end: undefined, packs: [] });
    expect(schoolDay(student('ben').kid, day, false, marks, free).current?.id).toBe('bi');
  });

  it('does not treat a future lesson as running or invent a next date for an empty plan', () => {
    const { kid, timetable } = student();
    const monday = new Date(2026, 11, 21, 9, 12);
    expect(schoolDay(kid, monday, true, new Map(), new Map(), hints)).toMatchObject({
      current: undefined,
      next: { start: '08:00' },
      packs: ['Book', 'Ruler'],
    });
    timetable.cells[1] = [];
    expect(schoolDay(kid, monday, true, new Map(), new Map()).following).toBeUndefined();
  });

  it('keeps a trip day although every lesson is cancelled, but skips a day that is simply cancelled', () => {
    const { kid } = student();
    const day = tuesday(7, 0);
    const base = { id: 'ov', memberId: kid.id, date: '2026-12-22' };
    expect(schoolDayEnd(kid, day)).toBe('11:30');
    expect(schoolDayEnd(kid, day, { ...base, cancelledPeriods: [3] })).toBe('10:40');
    expect(schoolDayEnd(kid, day, { ...base, cancelledPeriods: [0, 1, 2, 3] })).toBeNull();
    expect(schoolDayEnd(kid, day, { ...base, cancelledPeriods: [0, 1, 2, 3], note: 'Trip' })).toBe('11:30');
    expect(schoolDayEnd(kid, day, { ...base, cancelledPeriods: [0, 1, 2, 3], endTime: '15:00' })).toBe('15:00');
    expect(schoolDayEnd(kid, new Date(2026, 11, 23), undefined)).toBeNull();
  });

  it('resolves A/B week cells and applies single-day overrides to lessons, end time and note', () => {
    const { kid, timetable } = student();
    timetable.cellsB = timetable.cells.map((row) => [...row]);
    timetable.cellsB[1] = ['en', 'en', 'ma'];
    // 2026-12-22 is ISO week 52 (even -> B week)
    const bDay = schoolDay(kid, tuesday(8, 15), false, new Map(), new Map(), hints);
    expect(bDay.current?.id).toBe('en');
    expect(bDay.end).toBe('10:40');

    // Override cancels period 2 (ma) and sets early end + note
    const overridden = schoolDay(kid, tuesday(8, 15), false, new Map(), new Map(), hints, [
      { id: 'ov1', memberId: kid.id, date: '2026-12-22', cancelledPeriods: [2], endTime: '09:35', note: 'Wandertag' },
    ]);
    expect(overridden.cells[2]).toBeNull();
    expect(overridden.end).toBe('09:35');
    expect(overridden.overrideNote).toBe('Wandertag');
  });
});
