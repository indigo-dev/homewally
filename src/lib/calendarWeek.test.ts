import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import { dayDots, fitLane, isAside, openInSight, overviewAt, overviewMonth, planWeek } from './calendarWeek';

const ev = (key: string, day: number, extra: Partial<CalEvent> = {}, days = 0): CalEvent => ({
  key,
  title: key,
  start: new Date(2027, 0, 4 + day, days ? 0 : 9),
  end: days ? new Date(2027, 0, 4 + day + days) : new Date(2027, 0, 4 + day, 10),
  allDay: days > 0,
  memberIds: ['lena'],
  ...extra,
});
const week = (...events: CalEvent[]) =>
  planWeek(
    Array.from({ length: 7 }, (_, i) => events.filter((e) => e.start < new Date(2027, 0, 5 + i) && e.end > new Date(2027, 0, 4 + i))),
  );

describe('calendarWeek', () => {
  it('keeps things to do, routines and meals out of the rows', () => {
    expect(isAside(ev('a', 0, { sourceModuleId: 'cleaning' }))).toBe(true);
    expect(isAside(ev('b', 0, { sourceModuleId: 'meals' }, 1))).toBe(true);
    expect(isAside(ev('c', 0, { sourceModuleId: 'birthdays' }, 1))).toBe(false);
    expect(isAside(ev('d', 0))).toBe(false);
  });

  it('leaves it to the Wapp to say what is an agreed date', () => {
    expect(isAside(ev('vet', 0, { sourceModuleId: 'pets', appointment: true }, 1))).toBe(false);
    expect(isAside(ev('food', 0, { sourceModuleId: 'pets' }, 1))).toBe(true);
    expect(isAside(ev('doctor', 0, { sourceModuleId: 'health', appointment: true }))).toBe(false);
    expect(isAside(ev('checkup', 0, { sourceModuleId: 'health' }, 1))).toBe(true);
  });

  it('treats a workout with a time as an appointment and one without as an aside', () => {
    expect(isAside(ev('run', 0, { sourceModuleId: 'training' }))).toBe(false);
    expect(isAside(ev('run', 0, { sourceModuleId: 'training' }, 1))).toBe(true);
  });

  it('lets what repeats on three days step back, but not a holiday of a whole week', () => {
    const office = [0, 1, 2].map((d) => ev(`office-${d}`, d, { title: 'Büro' }));
    const twice = [0, 1].map((d) => ev(`piano-${d}`, d, { title: 'Klavier' }));
    const plan = week(...office, ...twice, ev('ski', 0, {}, 7));
    expect([...plan.routine]).toEqual(['office-0', 'office-1', 'office-2']);
    expect(plan.spans).toMatchObject([{ from: 0, to: 6 }]);
  });

  it('does not mix up the same title of different people', () => {
    const plan = week(...['lena', 'max', 'mia'].map((id, d) => ev(`s-${id}`, d, { title: 'Schule', memberIds: [id] })));
    expect(plan.routine.size).toBe(0);
  });

  it('shows dots only for what is out of the ordinary', () => {
    const office = [0, 1, 2].map((d) => ev(`office-${d}`, d, { title: 'Büro', memberIds: ['papa'] }));
    const plan = week(...office, ev('dentist', 0), ev('party', 1, { memberIds: [] }), ev('trip', 0, {}, 3));
    expect(dayDots(plan, 0)).toEqual(['lena']);
    expect(dayDots(plan, 1)).toEqual([null]);
    expect(dayDots(plan, 2)).toEqual([]);
  });

  it('gives the dentist the place of the school and counts what is left out', () => {
    const lane = [
      { id: 'school', routine: true },
      { id: 'club', routine: true },
      { id: 'dentist', routine: false },
    ];
    expect(fitLane(lane, 2)).toEqual({ shown: [lane[0], lane[2]], more: 1 });
    expect(fitLane(lane, 3).more).toBe(0);
    expect(fitLane(lane, 0).shown).toEqual([lane[2]]);
  });

  it('changes the signature only when something visible changes', () => {
    expect(week(ev('a', 0)).sig).toBe(week(ev('a', 0)).sig);
    expect(week(ev('a', 0)).sig).not.toBe(week(ev('a', 0, { location: 'Praxis' })).sig);
  });

  it('names the month of today, not of the weeks below', () => {
    const today = new Date(2026, 11, 31);
    const { open, anchor } = overviewAt(today, 1);
    expect(open.week).toEqual(new Date(2026, 11, 28));
    expect(anchor).toEqual(new Date(2026, 11, 21));
    expect(overviewMonth(open, anchor, today)).toEqual(new Date(2026, 11, 1));
    expect(overviewMonth({ ...open, day: new Date(2027, 0, 2) }, anchor, today)).toEqual(new Date(2027, 0, 1));
    // scrolled away from the open week, or the whole month
    expect(openInSight(open, new Date(2027, 2, 1))).toBe(false);
    expect(overviewMonth(open, new Date(2027, 2, 1), today)).toEqual(new Date(2027, 2, 1));
    expect(overviewMonth({ week: null, day: null }, anchor, today)).toEqual(new Date(2027, 0, 1));
  });
});
