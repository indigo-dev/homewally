import { describe, expect, it } from 'vitest';
import { demoMembers, parseConfig } from './config';
import { demoEvents } from './demo';
import { newTimetable, schoolDayBlocks, schoolHours, subjectMap, subjectsFor } from './school';
import { schoolZoomTier } from '../views/TimeGridView';
import { colorScheme, painter } from './colors';

describe('schoolHours', () => {
  it('spans the first to the last lesson, free lessons in between included', () => {
    const t = newTimetable('grundschule');
    t.cells[0][1] = 'de';
    t.cells[0][4] = 'ma';
    expect(schoolHours(t, 0)).toEqual({ start: '08:50', end: '12:30' });
  });

  it('is null on a day without lessons', () => {
    expect(schoolHours(newTimetable('gymnasium'), 2)).toBeNull();
  });
});

describe('demo family', () => {
  const members = demoMembers();
  const [, , lena, max] = members;

  it('has a timetable for both kids that survives export and import', () => {
    expect(lena.timetable?.schoolType).toBe('gymnasium');
    expect(max.timetable?.schoolType).toBe('grundschule');
    const back = parseConfig({ schemaVersion: 3, members, calendars: [], settings: {} });
    expect(back.members[2].timetable).toEqual(lena.timetable);
    expect(back.members[3].timetable).toEqual(max.timetable);
  });

  it('only uses subjects of the matching school type', () => {
    const paint = painter(colorScheme('vivid'));
    for (const kid of [lena, max]) {
      const t = kid.timetable!;
      const allowed = new Set(subjectsFor(t.schoolType, { colors: {}, custom: [] }, paint).map((s) => s.id));
      t.cells.flat().forEach((id) => id && expect(allowed).toContain(id));
    }
  });

  it('puts the school day from the timetable into the calendar', () => {
    // Thursday 2026-11-19: Lena has eight lessons, Max five
    const day = { start: new Date(2026, 10, 19), end: new Date(2026, 10, 20) };
    const school = demoEvents(members, day).filter((e) => e.title === 'Schule');
    const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const of = (id: string) => school.find((e) => e.memberIds[0] === id)!;
    expect([hhmm(of(lena.id).start), hhmm(of(lena.id).end)]).toEqual(['08:00', '15:35']);
    expect([hhmm(of(max.id).start), hhmm(of(max.id).end)]).toEqual(['08:00', '12:30']);
  });
});

describe('schoolDayBlocks & semantic zoom tiers', () => {
  it('merges double lessons across short change breaks but keeps big breaks separate', () => {
    const paint = painter(colorScheme('vivid'));
    const subjects = subjectMap({ colors: {}, custom: [] }, paint);
    const tt = newTimetable('gymnasium');
    // Period 0 (08:00-08:45) + Period 1 (08:50-09:35): 5 min break -> merged double lesson
    tt.cells[0][0] = 'ma';
    tt.cells[0][1] = 'ma';
    // Period 2 (09:55-10:40): 20 min recess -> stays separate even with same subject
    tt.cells[0][2] = 'ma';
    // Period 3 (10:45-11:30): different subject
    tt.cells[0][3] = 'de';

    const blocks = schoolDayBlocks(tt, 0, subjects);
    expect(blocks.map((b) => [b.subject.id, b.start, b.end, b.periods])).toEqual([
      ['ma', '08:00', '09:35', 2],
      ['ma', '09:55', '10:40', 1],
      ['de', '10:45', '11:30', 1],
    ]);
  });

  it('switches school zoom tiers cleanly between summary, compact lessons and full detail', () => {
    expect(schoolZoomTier(52, 1)).toBe('summary');
    expect(schoolZoomTier(95, 1)).toBe('compact');
    expect(schoolZoomTier(150, 1)).toBe('detail');
    // week view stays quiet longer before revealing individual lessons
    expect(schoolZoomTier(95, 7)).toBe('summary');
    expect(schoolZoomTier(115, 7)).toBe('compact');
    expect(schoolZoomTier(150, 7)).toBe('detail');
  });
});
