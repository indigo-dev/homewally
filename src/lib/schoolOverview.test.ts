import { describe, expect, it } from 'vitest';
import type { Member } from '../types';
import { newTimetable } from './school';
import type { SchoolExam, SchoolHomework } from './schoolExtras';
import { bandAxis, placeCards, recentSubjects, schoolAgenda, schoolBand, stepSchoolDay, subjectDates } from './schoolOverview';

function student(id = 'mia', cells: (string | null)[] = ['bi', 'ma', 'ma', 'en']): Member {
  const timetable = newTimetable('gymnasium');
  timetable.cells[1] = cells;
  return { id, name: id, avatar: { type: 'initials' }, color: '#000000', timetable };
}
const tuesday = new Date(2027, 0, 12);
const ymd = '2027-01-12';
const hw = (id: string, patch: Partial<SchoolHomework> = {}): SchoolHomework => ({
  id,
  title: id,
  dueDate: ymd,
  done: false,
  createdAt: 0,
  ...patch,
});
const exam = (id: string, patch: Partial<SchoolExam> = {}): SchoolExam => ({ id, title: id, date: ymd, createdAt: 0, ...patch });
const empty = { homework: [], exams: [], packHints: {} };

describe('homework note', () => {
  const never = () => false;
  const kid = student('mia', ['bi', 'ma', 'ma', 'en']);
  kid.timetable!.cells[3] = ['ma'];

  it('is due in the next lesson that really takes place', () => {
    expect(subjectDates(kid, 'ma', tuesday, never, [], 9)).toEqual(['2027-01-14', '2027-01-19', '2027-01-21']);
    const cancelled = [{ id: 'o', memberId: 'mia', date: '2027-01-14', cancelledPeriods: [0] }];
    expect(subjectDates(kid, 'ma', tuesday, never, cancelled, 7)).toEqual(['2027-01-19']);
    expect(subjectDates(kid, 'ma', tuesday, (d) => d.getDate() < 20, [], 9)).toEqual(['2027-01-21']);
    expect(subjectDates(kid, 'bi', tuesday, never, [], 7)).toEqual(['2027-01-19']);
    expect(subjectDates(kid, undefined, tuesday, never, [], 7)).toEqual(['2027-01-14', '2027-01-19']);
    expect(subjectDates(kid, 'ku', tuesday, never)).toEqual([]);
  });

  it('offers the subjects already had today, before school those of the last school day', () => {
    const at = (day: number, h: number) => new Date(2027, 0, day, h, 0);
    expect(recentSubjects(kid, at(12, 9), never)).toEqual({ date: ymd, ids: ['bi', 'ma'] });
    expect(recentSubjects(kid, at(12, 15), never)?.ids).toEqual(['bi', 'ma', 'en']);
    expect(recentSubjects(kid, at(12, 7), never)).toEqual({ date: '2027-01-07', ids: ['ma'] });
    expect(recentSubjects(student('leo', []), at(12, 9), never)).toBeNull();
  });
});

describe('school overview', () => {
  it('hangs homework, exams and packing on the first matching lesson', () => {
    const band = schoolBand(student('mia', ['ma', 'bi', 'en', 'ma']), tuesday, undefined, {
      homework: [
        hw('sheet', { subjectId: 'ma', memberId: 'mia' }),
        hw('done', { subjectId: 'en', done: true }),
        hw('ben', { subjectId: 'ma', memberId: 'ben' }),
        hw('form'),
        hw('later', { subjectId: 'ma', dueDate: '2027-01-13' }),
      ],
      exams: [exam('test', { subjectId: 'bi' }), exam('art', { subjectId: 'ku' })],
      packHints: { ma: 'Ruler', sp: 'Shoes' },
      packChecked: { [`mia|${ymd}`]: ['ma'] },
    });
    expect(band.lessons.map((l) => [l.id, l.homework.map((h) => h.id), l.exams.map((e) => e.id), l.pack])).toEqual([
      ['ma', ['sheet'], [], 'Ruler'],
      ['bi', [], ['test'], undefined],
      ['en', ['done'], [], undefined],
      ['ma', [], [], undefined],
    ]);
    expect(band.loose.homework.map((h) => h.id)).toEqual(['form']);
    expect(band.loose.exams.map((e) => e.id)).toEqual(['art']);
    expect(band.pack).toEqual([{ subjectId: 'ma', hint: 'Ruler', done: true }]);
  });

  it('keeps cancelled lessons visible without packing for them and shortens the day', () => {
    const kid = student();
    const band = schoolBand(kid, tuesday, undefined, {
      homework: [hw('bio', { subjectId: 'bi' })],
      exams: [],
      packHints: { bi: 'Book' },
      dayOverrides: [{ id: 'o', memberId: 'mia', date: ymd, cancelledPeriods: [0], endTime: '10:00', note: 'Trip' }],
    });
    expect(band).toMatchObject({ note: 'Trip', end: '10:00', start: '08:50', pack: [] });
    expect(band.lessons.map((l) => [l.id, l.cancelled])[0]).toEqual(['bi', true]);
    expect(band.lessons.some((l) => l.id === 'en')).toBe(false);
    expect(band.lessons.at(-1)!.end <= '10:00').toBe(true);
    expect(band.loose.homework.map((h) => h.id)).toEqual(['bio']);
  });

  it('shows due entries on days off and weekends', () => {
    const source = { ...empty, homework: [hw('a', { subjectId: 'ma' })] };
    const off = schoolBand(student(), tuesday, 'Holiday', source);
    expect(off).toMatchObject({ off: 'Holiday', lessons: [], end: undefined });
    expect(off.loose.homework).toHaveLength(1);
    expect(schoolBand(student(), new Date(2027, 0, 10), undefined, source).lessons).toEqual([]);
  });

  it('spans one axis across children', () => {
    const long = schoolBand(student('mia'), tuesday, undefined, empty);
    const short = schoolBand(student('ben', [null, 'ma']), tuesday, undefined, empty);
    expect(bandAxis([short, long])).toEqual(bandAxis([long]));
    expect(bandAxis([])).toBeNull();
  });

  it('lists open entries by due date with overdue homework first', () => {
    const groups = schoolAgenda(
      [student()],
      {
        homework: [
          hw('today'),
          hw('old', { dueDate: '2027-01-04' }),
          hw('older', { dueDate: '2027-01-03' }),
          hw('done', { done: true }),
          hw('ben', { memberId: 'ben' }),
        ],
        exams: [exam('test'), exam('past', { date: '2027-01-05' })],
      },
      ymd,
    );
    expect(groups.map((g) => [g.key, g.entries.map((e) => e.id)])).toEqual([
      ['overdue', ['older', 'old']],
      [ymd, ['test', 'today']],
    ]);
  });

  it('steps over days without lessons and places cards near their lesson', () => {
    expect(stepSchoolDay(tuesday, 1, (d) => d.getDay() === 2)?.getDate()).toBe(19);
    expect(stepSchoolDay(tuesday, 1, () => false)).toBeUndefined();
    expect(placeCards([50, 60, 580], 180, 10, 600)).toEqual([0, 190, 420]);
    expect(placeCards([560, 580], 180, 10, 600)).toEqual([230, 420]);
    expect(placeCards([1, 2, 3, 4], 180, 10, 600)).toBeNull();
  });
});
