import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import { agendaDay, mergeSameEvents } from './agendaDay';

const at = (h: number, m = 0) => new Date(2026, 11, 30, h, m);
const ev = (key: string, from: number, to: number, extra: Partial<CalEvent> = {}): CalEvent => ({
  key,
  title: key,
  start: at(from),
  end: at(to),
  allDay: false,
  memberIds: [],
  ...extra,
});

describe('agendaDay', () => {
  const school = ev('school', 8, 13, { sourceModuleId: 'timetable' });
  const football = ev('football', 16, 17);
  const pill = ev('pill', 18, 19, { sourceModuleId: 'meds' });
  const homework = ev('school-hw:1', 0, 24, { allDay: true, sourceModuleId: 'timetable' });

  it('puts the next appointment first and keeps things to do apart', () => {
    const day = agendaDay([homework, school, football, pill], at(12));
    expect(day.next?.key).toBe('football');
    expect(day.rows.map((e) => e.key)).toEqual(['school']);
    expect(day.tasks.map((e) => e.key)).toEqual(['school-hw:1', 'pill']);
  });

  it('falls back to the running appointment and never highlights all-day entries or tasks', () => {
    expect(agendaDay([school, pill], at(12)).next?.key).toBe('school');
    const trip = ev('trip', 0, 24, { allDay: true });
    const day = agendaDay([trip, pill], at(12));
    expect(day.next).toBeUndefined();
    expect(day.rows).toEqual([trip]);
    expect(agendaDay([football]).next).toBeUndefined();
  });

  it('merges the same appointment of several people without losing anyone', () => {
    const lena = ev('a', 8, 13, { title: 'Schule', memberIds: ['lena'] });
    const max = ev('b', 8, 13, { title: 'Schule', memberIds: ['max'] });
    const later = ev('c', 9, 13, { title: 'Schule', memberIds: ['mia'] });
    const all = ev('d', 8, 13, { title: 'Schule' });
    expect(mergeSameEvents([lena, max, later, all]).map((e) => e.memberIds)).toEqual([['lena', 'max'], ['mia'], []]);
  });

  it('shares a line despite different ends, but never shows a wrong end', () => {
    const lena = ev('a', 8, 13, { title: 'Schule', memberIds: ['lena'] });
    const max = ev('b', 8, 12, { title: 'Schule', memberIds: ['max'] });
    expect(agendaDay([lena, max], at(7)).next?.memberIds).toEqual(['lena', 'max']);
    const day = agendaDay([lena, max], at(9));
    expect([day.next?.memberIds, day.next?.end]).toEqual([['lena'], at(13)]);
    expect(day.rows.map((e) => e.memberIds)).toEqual([['max']]);
  });
});
