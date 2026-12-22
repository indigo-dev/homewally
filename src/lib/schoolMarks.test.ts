import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  addSchoolExam,
  addSchoolGrade,
  computeMemberGrades,
  removeReportCard,
  removeSchoolGrade,
  schoolExtrasStore,
  schoolTermForDate,
  setExamGrade,
  setSchoolFeatureEnabled,
  updateSchoolExam,
  upsertReportCard,
} from './schoolExtras';

const mark = { memberId: 'mia', subjectId: 'ma', date: '2026-11-13', term: '2026-1', title: 'Test', kind: 'test', value: 1 } as const;
const card = { memberId: 'mia', title: 'Halbjahr', date: '2027-01-29', term: '2026-1', grades: { ma: 5 } };

describe('school term grades', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    schoolExtrasStore.restore({});
    setSchoolFeatureEnabled('grades', true);
  });

  it('keeps ambiguous legacy entries out of the selected half-year across restore', () => {
    schoolExtrasStore.restore({
      grades: [
        { ...mark, id: 'a' },
        { ...mark, id: 'b', kind: 'written', value: 3 },
        { ...mark, id: 'c', kind: 'presentation', value: 4 },
        { ...mark, id: 'd', term: undefined, value: 6 },
        { ...mark, id: 'e', term: '2026-2', value: 6 },
        { ...mark, id: 'f', memberId: 'ben', value: 6 },
      ],
      reportCards: [
        { ...card, id: 'r' },
        { ...card, id: 'old', term: 'unknown' },
      ],
    });
    const { grades, reportCards } = schoolExtrasStore.get();
    expect(grades).toHaveLength(6);
    expect(reportCards[1].term).toBeUndefined();
    const summary = computeMemberGrades('mia', grades, reportCards, '2026-1');
    expect(summary.bySubject[0]).toMatchObject({ writtenAvg: 2, oralAvg: 4, currentAvg: 3, lastReportGrade: 5 });
    expect(computeMemberGrades('mia', grades, reportCards, '2026-2').currentOverall).toBe(6);
    expect(schoolTermForDate('2027-01-31')).toBe('2026-1');
    expect(schoolTermForDate('2027-02-01')).toBe('2026-2');
  });

  it('updates a single report per child and term without overwriting other subjects', () => {
    const first = upsertReportCard(card)!;
    upsertReportCard({ ...card, grades: { de: 2 } });
    upsertReportCard({ ...card, memberId: 'ben' });
    upsertReportCard({ ...card, term: '2026-2' });
    const { reportCards, grades } = schoolExtrasStore.get();
    expect(reportCards).toHaveLength(3);
    expect(reportCards.find((r) => r.id === first.id)?.grades).toEqual({ ma: 5, de: 2 });
    expect(computeMemberGrades('mia', grades, reportCards, '2026-1').currentOverall).toBeNull();
  });

  it('shares one record with an existing exam in both directions and rejects cross-child links', () => {
    const exam = addSchoolExam({ memberId: 'mia', subjectId: 'ma', date: mark.date, title: 'Geometry' });
    setExamGrade(exam.id, 3);
    const first = schoolExtrasStore.get().grades[0];
    addSchoolGrade({ ...mark, examId: exam.id });
    addSchoolGrade({ ...mark, memberId: 'ben', examId: exam.id, value: 6 });
    expect(schoolExtrasStore.get().exams[0].grade).toBe(1);
    setExamGrade(exam.id, 2);
    expect(schoolExtrasStore.get().grades).toEqual([{ ...first, value: 2, kind: 'test' }]);
    removeSchoolGrade(first.id);
    expect(schoolExtrasStore.get().grades).toEqual([]);
    expect(schoolExtrasStore.get().exams[0].grade).toBeUndefined();
  });

  it('keeps the previous child’s result when grading a reassigned exam', () => {
    const exam = addSchoolExam({ memberId: 'mia', subjectId: 'ma', date: mark.date, title: 'Geometry' });
    setExamGrade(exam.id, 1);
    updateSchoolExam(exam.id, { memberId: 'ben' });
    expect(schoolExtrasStore.get().exams[0].grade).toBeUndefined();
    expect(schoolExtrasStore.get().grades[0].examId).toBeUndefined();
    setExamGrade(exam.id, 3);
    const { grades } = schoolExtrasStore.get();
    expect(grades.find((g) => g.memberId === 'mia')).toMatchObject({ value: 1, examId: undefined });
    expect(grades.find((g) => g.memberId === 'ben')).toMatchObject({ value: 3, examId: exam.id });
  });

  it('prevents creation, updates and deletion while disabled', () => {
    const exam = addSchoolExam({ memberId: 'mia', subjectId: 'ma', date: mark.date, title: 'Geometry' });
    const grade = addSchoolGrade(mark)!;
    const report = upsertReportCard(card)!;
    setSchoolFeatureEnabled('grades', false);
    const before = schoolExtrasStore.get();
    addSchoolGrade(mark);
    removeSchoolGrade(grade.id);
    upsertReportCard({ ...report, grades: { ma: 1 } });
    removeReportCard(report.id);
    setExamGrade(exam.id, 2);
    expect(schoolExtrasStore.get()).toEqual(before);
  });
});
