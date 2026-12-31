import { describe, expect, it } from 'vitest';
import { sanitizeStudyState, type StudyCourse, type StudyDeadline } from './study';
import {
  activeInWeek,
  buildHorizon,
  courseLanes,
  dateAt,
  findCrunch,
  focusAt,
  foldWeeks,
  personLanes,
  posOf,
  splitOverlaps,
  startOfWork,
  toPos,
  toShare,
  weekForPick,
  weekOf,
} from './studyHorizon';

const term = { termStart: '2026-10-01', termEnd: '2027-03-31' };
const now = new Date(2027, 0, 13, 9);
const due = (id: string, date: string, more: Partial<StudyDeadline> = {}): StudyDeadline => ({
  id,
  title: id,
  kind: 'exam',
  date,
  progress: 0,
  done: false,
  memberId: 'lea',
  ...more,
});

describe('study outlook', () => {
  it('spans the term in Monday weeks and keeps days exact across the clock change', () => {
    const h = buildHorizon([], term, now);
    expect([h.start.getFullYear(), h.start.getMonth(), h.start.getDate()]).toEqual([2026, 8, 28]);
    expect(h.weeks).toBe(27);
    expect(h.today).toBe(15);
    for (const date of ['2026-10-24', '2026-10-25', '2026-10-26', '2027-03-28', '2027-03-29']) expect(dateAt(h, posOf(h, date))).toBe(date);
    expect(weekOf(h, '2027-03-28')).toBe(25);
    expect(weekOf(h, '2027-03-29')).toBe(26);
  });

  it('never loses open work: the strip grows, and what is too far away is named', () => {
    const h = buildHorizon([due('late', '2027-04-20'), due('thesis', '2028-01-10')], term, now);
    expect(weekOf(h, '2027-04-20')).toBeLessThan(h.weeks);
    expect(h.beyond.map((d) => d.id)).toEqual(['thesis']);
    const after = buildHorizon([due('retry', '2027-05-10')], term, new Date(2027, 3, 14));
    expect(after.today).toBe(2);
    expect(weekOf(after, '2027-05-10')).toBeLessThan(after.weeks);
    const early = buildHorizon([], term, new Date(2026, 8, 10));
    expect(early.today).toBe(0);
    const endless = buildHorizon([], { termStart: '2020-01-01', termEnd: '2030-01-01' }, now);
    expect(endless.today).toBeLessThan(endless.weeks);
  });

  it('unfolds exactly the week under the finger and maps both ways', () => {
    const fold = { weeks: 27, today: 15, open: 11 };
    for (const share of [0.02, 0.3, 0.5, 0.77, 0.98]) {
      const focus = focusAt(fold, share);
      const edges = foldWeeks(fold, focus);
      expect(edges[0]).toBe(0);
      expect(edges.at(-1)).toBeCloseTo(1);
      expect(edges.every((v, i) => !i || v > edges[i - 1])).toBe(true);
      expect(toShare(edges, toPos(edges, share))).toBeCloseTo(share);
      const widths = edges.slice(1).map((v, i) => v - edges[i]);
      expect(widths[Math.floor(focus)]).toBeGreaterThan(0.12);
    }
  });

  it('starts work at the usual lead until somebody moves it', () => {
    expect(startOfWork(due('a', '2027-02-11'))).toBe('2027-01-21');
    expect(startOfWork(due('b', '2027-02-11', { kind: 'paper' }))).toBe('2027-02-04');
    expect(startOfWork(due('c', '2027-02-11', { startOn: '2027-01-04' }))).toBe('2027-01-04');
    const [kept, dropped] = sanitizeStudyState({
      deadlines: [due('c', '2027-02-11', { startOn: '2027-01-04' }), due('d', '2027-02-11', { startOn: '2027-03-01' })],
    }).deadlines;
    expect(kept.startOn).toBe('2027-01-04');
    expect(dropped).not.toHaveProperty('startOn');
  });

  it('shows what is on in a week and names a tight fortnight per person', () => {
    const list = [
      due('sheet', '2027-01-15', { kind: 'paper' }),
      due('gone', '2027-01-11', { kind: 'paper' }),
      due('algo', '2027-02-11', { startOn: '2027-01-17' }),
      due('project', '2027-02-12', { kind: 'project' }),
      due('ana', '2027-02-16'),
      due('stat', '2027-02-18'),
      due('ben', '2027-02-12', { memberId: 'ben' }),
      due('passed', '2027-02-17', { done: true }),
    ];
    const h = buildHorizon(list, term, now);
    expect(activeInWeek(h, list, h.today, '2027-01-13').map((d) => d.id)).toEqual(['sheet', 'algo', 'project']);
    expect(findCrunch(h, list, '2027-01-13')).toEqual({ week: 19, span: 2, n: 4, memberId: 'lea' });
    expect(findCrunch(h, list.slice(0, 4), '2027-01-13')).toBeUndefined();
  });

  it('opens the week of a picked entry unless its card is already there', () => {
    expect(weekForPick(due('far', '2027-02-11'), now)).toBe('2027-02-08');
    expect(weekForPick(due('started', '2027-02-11', { startOn: '2027-01-10' }), now)).toBeUndefined();
    expect(weekForPick(due('late', '2027-01-04'), now, '2027-02-08')).toBeUndefined();
    expect(weekForPick(due('far', '2027-02-11'), now, '2027-02-01')).toBe('2027-02-01');
  });

  it('puts lecture and exercise in one lane and never drops entries without a course', () => {
    const course = (id: string, title: string, memberId = 'lea') => ({ id, title, short: id, color: '#2563eb', memberId }) as StudyCourse;
    const courses = [course('a', 'Analysis'), course('b', 'analysis '), course('c', 'Statistik', 'ben')];
    const deadlines = [due('x', '2027-02-11', { courseId: 'b' }), due('y', '2027-02-11'), due('z', '2027-02-11', { courseId: 'removed' })];
    const lanes = courseLanes(courses, deadlines, 'Ohne Kurs');
    expect(lanes.map((l) => [l.title, l.deadlines.length])).toEqual([
      ['Analysis', 1],
      ['Statistik', 0],
      ['Ohne Kurs', 2],
    ]);
    const people = [
      { id: 'lea', name: 'Lea', color: '#111' },
      { id: 'ben', name: 'Ben', color: '#222' },
      { id: 'mia', name: 'Mia', color: '#333' },
    ];
    expect(personLanes(courses, deadlines, people, 'Ohne').map((l) => l.title)).toEqual(['Lea', 'Ben']);
  });

  it('sets overlapping classes side by side', () => {
    const at = (start: string, end: string) => ({ start, end });
    const cols = splitOverlaps([at('10:00', '11:30'), at('11:00', '12:00'), at('11:30', '12:30'), at('14:00', '15:00')]);
    expect(cols.map((c) => [c.col, c.cols])).toEqual([
      [0, 2],
      [1, 2],
      [0, 2],
      [0, 1],
    ]);
  });
});
