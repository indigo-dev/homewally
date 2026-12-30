import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { configStore, demoMembers } from './config';
import { createDomainStoreAdapters } from './familyDomainBridge';
import { parseTimetable } from './school';
import {
  BASIC_SCHOOL_FEATURES,
  DEFAULT_SCHOOL_SETTINGS,
  SUPPLY_PRESETS,
  addSchoolExam,
  addSchoolGrade,
  addSchoolHomework,
  addSchoolSupply,
  buildStudyPlan,
  classTeachersForMember,
  computeMemberGrades,
  defaultSchoolFeature,
  detachSubjectFromTeachers,
  expandSchoolEvents,
  expandSchoolExams,
  isSchoolFeatureEnabled,
  moveSchoolFeatureInOrder,
  moveSchoolFeatureToIndex,
  packHintsForSubjects,
  parseSchoolSettings,
  pruneSchoolExtrasMember,
  removeSchoolExam,
  schoolExtrasStore,
  schoolSubjectRoom,
  schoolSettingsStore,
  schoolShoppingItemId,
  setExamGrade,
  setPackHint,
  setSchoolSubjectsEnabled,
  setSchoolFeatureEnabled,
  setSubjectTeacher,
  setSyncSuppliesToShopping,
  teachersForSubject,
  toggleClassTeacher,
  togglePresentationStep,
  toggleSchoolHomework,
  toggleSchoolSupply,
  toggleStudySession,
  updateSchoolSettings,
  upsertReportCard,
  upsertSchoolTeacher,
  visibleSchoolFeatures,
} from './schoolExtras';
import { shopping } from './shopping';
import { getCalendarProviders } from '../modules/calendarProviders';
import { getShoppingCatalogProviders } from '../modules/shoppingProviders';

describe('school extras (supplies, exams, study plan, homework, teachers & grades)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    schoolSettingsStore.restore({});
    schoolExtrasStore.set({
      supplies: [],
      exams: [],
      homework: [],
      teachers: [],
      grades: [],
      reportCards: [],
      packHints: {},
    });
  });

  it('includes vocabulary notebooks in supply presets and exposes needed supplies to Shopping', () => {
    expect(SUPPLY_PRESETS).toContain('vocabA5');
    expect(SUPPLY_PRESETS).toContain('vocabA4');

    const s = addSchoolSupply({ name: 'Vokabelheft A5', detail: 'Englisch', memberId: 'k1', subjectId: 'en' });
    const shopProv = getShoppingCatalogProviders().find((p) => p.moduleId === 'timetable');
    expect(shopProv).toBeDefined();
    expect(shopProv!.getCategories?.().map((c) => c.id)).toEqual(['school']);
    expect(shopProv!.getItems()).toEqual([
      { id: schoolShoppingItemId(s.id), name: 'Vokabelheft A5 (Englisch)', emoji: '📙', cat: 'school', sourceModuleId: 'timetable' },
    ]);

    shopping.set({ list: [], custom: [], hidden: [], bought: {} });
    setSyncSuppliesToShopping(true);
    expect(shopping.get().list.some((e) => e.itemId === schoolShoppingItemId(s.id))).toBe(true);

    toggleSchoolSupply(s.id);
    expect(shopProv!.getItems()).toEqual([]);
    expect(shopping.get().list.some((e) => e.itemId === schoolShoppingItemId(s.id))).toBe(false);
  });

  it('expands exams, presentations, study-plan sessions, and opt-in homework into Calendar events', () => {
    const plan = buildStudyPlan('2026-06-12', 5, 3, 45, '16:30', new Date(2026, 5, 1));
    expect(plan.sessions).toHaveLength(3);
    expect(plan.sessions[0].date).toBe('2026-06-07');
    expect(plan.sessions[2].date).toBe('2026-06-11');

    const ex = addSchoolExam({
      title: 'Mathe: Bruchrechnen',
      date: '2026-06-12',
      kind: 'exam',
      memberId: 'k1',
      subjectId: 'ma',
      studyPlan: plan,
    });
    const pres = addSchoolExam({
      title: 'Bio: Wald',
      date: '2026-06-15',
      kind: 'presentation',
      memberId: 'k1',
      subjectId: 'bi',
    });
    const hwCal = addSchoolHomework({ title: 'S. 12 Nr. 1', dueDate: '2026-06-09', memberId: 'k1', showInCalendar: true });
    addSchoolHomework({ title: 'S. 14 lesen', dueDate: '2026-06-09', memberId: 'k1', showInCalendar: false });

    const range = { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) };
    expect(expandSchoolExams(schoolExtrasStore.get().exams, range).length).toBeGreaterThanOrEqual(2);
    const events = expandSchoolEvents(schoolExtrasStore.get(), range);
    // 1 exam + 3 study sessions + 1 presentation + 1 opt-in homework = 6 events
    expect(events).toHaveLength(6);
    expect(events.filter((e) => !e.allDay)).toHaveLength(3);
    expect(events.some((e) => e.title.startsWith('🎤'))).toBe(true);
    expect(events.some((e) => e.title.startsWith('📚'))).toBe(true);
    expect(getCalendarProviders().some((p) => p.moduleId === 'timetable')).toBe(true);

    // Toggling study session, presentation step & homework works
    expect(toggleStudySession(ex.id, plan.sessions[0].id)).toBe(true);
    expect(togglePresentationStep(pres.id, 'research')).toBe(true);
    expect(toggleSchoolHomework(hwCal.id)).toBe(true);
    // Done homework no longer crowds the calendar
    expect(expandSchoolEvents(schoolExtrasStore.get(), range)).toHaveLength(5);

    pruneSchoolExtrasMember('k1');
    expect(schoolExtrasStore.get().exams[0].memberId).toBeUndefined();
    expect(schoolExtrasStore.get().homework[0].memberId).toBeUndefined();
  });

  it('supports subject teachers and multiple class teachers per child', () => {
    const t1 = upsertSchoolTeacher({ memberId: 'k1', name: 'Frau Weber', subjectIds: ['ma', 'ph'], isClassTeacher: false, room: 'R204' });
    const t2 = upsertSchoolTeacher({ memberId: 'k1', name: 'Herr Brandt', subjectIds: ['de'], isClassTeacher: true });
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'k1', 'ma').map((t) => t.name)).toEqual(['Frau Weber']);
    expect(classTeachersForMember(schoolExtrasStore.get().teachers, 'k1').map((t) => t.name)).toEqual(['Herr Brandt']);

    // Flag an existing subject teacher as a second class teacher
    expect(toggleClassTeacher(t1.id)).toBe(true);
    expect(classTeachersForMember(schoolExtrasStore.get().teachers, 'k1').map((t) => t.id)).toEqual([t1.id, t2.id]);

    pruneSchoolExtrasMember('k1');
    expect(schoolExtrasStore.get().teachers).toEqual([]);
  });

  it('computes report card averages, weighted subject averages, motivating trends and syncs exam grades', () => {
    setSchoolFeatureEnabled('grades', true);
    upsertReportCard({ memberId: 'k1', title: '2025/26 Halbjahr', date: '2026-01-30', grades: { ma: 3, de: 2 } });
    addSchoolGrade({ memberId: 'k1', subjectId: 'ma', value: 2.0, kind: 'written', title: 'Arbeit 1', date: '2026-03-10' });
    addSchoolGrade({ memberId: 'k1', subjectId: 'ma', value: 1.0, kind: 'oral', title: 'Mitarbeit', date: '2026-03-12' });

    const ex = addSchoolExam({ title: 'Deutsch Aufsatz', date: '2026-03-20', memberId: 'k1', subjectId: 'de' });
    setExamGrade(ex.id, 1.7);

    const overview = computeMemberGrades('k1', schoolExtrasStore.get().grades, schoolExtrasStore.get().reportCards);
    // Maths: written 2.0 + oral 1.0 -> 50/50 = 1.5; German: 1.7 -> overall = 1.6
    const math = overview.bySubject.find((s) => s.subjectId === 'ma')!;
    expect(math.currentAvg).toBe(1.5);
    expect(math.lastReportGrade).toBe(3);
    expect(math.delta).toBe(1.5); // improved by 1.5 grades!
    expect(overview.lastReportOverall).toBe(2.5);
    expect(overview.currentOverall).toBe(1.6);
    expect(overview.overallDelta).toBe(0.9);
    expect(overview.timeline).toHaveLength(2);
    removeSchoolExam(ex.id);
    expect(schoolExtrasStore.get().grades.find((g) => g.subjectId === 'de')).toMatchObject({ value: 1.7, examId: undefined });
  });

  it('uses subject rooms per child and falls back to legacy teacher rooms only for unmanaged subjects', () => {
    const kid = demoMembers().find((m) => m.timetable)!;
    const teacher = upsertSchoolTeacher({
      memberId: kid.id,
      name: 'Weber',
      room: '101',
      subjectIds: ['ma', 'en', 'de'],
      isClassTeacher: false,
    });
    const restored = { ...kid, timetable: parseTimetable({ ...kid.timetable, subjectRooms: { ma: '202', en: '' } }) };
    expect(schoolSubjectRoom([teacher], restored, 'ma')).toBe('202');
    expect(schoolSubjectRoom([teacher], restored, 'en')).toBeUndefined();
    expect(schoolSubjectRoom([teacher], restored, 'de')).toBe('101');
  });

  it('preserves subject rooms and terms through the school sync adapter', () => {
    const previous = configStore.get();
    const kid = demoMembers().find((m) => m.timetable)!;
    const student = { ...kid, id: 'student1', demo: false, timetable: { ...kid.timetable!, subjectRooms: { ma: '204', de: '' } } };
    const adapter = createDomainStoreAdapters().school;
    try {
      configStore.set({ ...previous, members: [student] });
      schoolExtrasStore.restore({
        grades: [{ id: 'g', memberId: student.id, subjectId: 'ma', value: 2, kind: 'test', date: '2026-11-02', term: '2026-1' }],
        reportCards: [{ id: 'r', memberId: student.id, title: 'HJ', date: '2027-01-31', grades: { ma: 3 }, term: '2026-1' }],
      });
      const records = adapter.read();
      configStore.set({ ...previous, members: [{ ...student, timetable: undefined }] });
      schoolExtrasStore.restore({});
      adapter.apply(records, []);
      expect(configStore.get().members[0].timetable?.subjectRooms).toEqual({ ma: '204', de: '' });
      expect(schoolExtrasStore.get().grades[0]).toMatchObject({ kind: 'test', term: '2026-1' });
      expect(schoolExtrasStore.get().reportCards[0]).toMatchObject({ grades: { ma: 3 }, term: '2026-1' });
    } finally {
      configStore.set(previous);
    }
  });

  it('only contributes tasks for active students while tasks are enabled', () => {
    const previous = configStore.get();
    const kid = demoMembers().find((m) => m.timetable)!;
    const provider = getCalendarProviders().find((p) => p.moduleId === 'timetable')!;
    const range = { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) };
    try {
      configStore.set({ ...previous, members: [kid] });
      addSchoolExam({ memberId: kid.id, date: '2026-06-14', title: 'Test' });
      setSchoolFeatureEnabled('tasks', false);
      const disabled = provider.getSnapshot();
      expect(provider.expand(range)).toHaveLength(0);
      setSchoolFeatureEnabled('tasks', true);
      expect(provider.getSnapshot()).not.toBe(disabled);
      expect(provider.expand(range)).toHaveLength(1);
      configStore.set({ ...previous, members: [{ ...kid, timetable: undefined }] });
      expect(provider.expand(range)).toHaveLength(0);
      expect(schoolExtrasStore.get().exams).toHaveLength(1);
    } finally {
      configStore.set(previous);
    }
  });

  it('collects unique packing hints for a school day', () => {
    setPackHint('sport', 'Hallenschuhe & Trinkflasche');
    setPackHint('math', 'Geodreieck');
    expect(packHintsForSubjects(['math', 'math', 'sport', null], schoolExtrasStore.get().packHints)).toEqual([
      'Geodreieck',
      'Hallenschuhe & Trinkflasche',
    ]);
  });

  it.each([
    [true, true],
    [false, true],
    [true, false],
  ])('restores subject choices %s / %s after reloading', (teachers, grades) => {
    schoolSettingsStore.restore({ enabledFeatures: { teachers, grades } });
    setSchoolSubjectsEnabled(false);
    const saved = schoolSettingsStore.get();
    expect(saved.enabledFeatures).toMatchObject({ teachers: false, grades: false });
    schoolSettingsStore.restore(JSON.parse(JSON.stringify(saved)));
    setSchoolSubjectsEnabled(true);
    expect(schoolSettingsStore.get().enabledFeatures).toMatchObject({ teachers, grades });
  });
  it('merges old tabs at the first enabled position and keeps that position across toggles', () => {
    schoolSettingsStore.restore({
      featureOrder: ['teachers', 'tasks', 'grades', 'timetable'],
      enabledFeatures: { teachers: false, grades: true, tasks: true },
    });
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['overview', 'grades', 'timetable']);
    setSchoolFeatureEnabled('teachers', true);
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['overview', 'grades', 'timetable']);
    moveSchoolFeatureInOrder('grades', -1);
    setSchoolFeatureEnabled('grades', false);
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['teachers', 'overview', 'timetable']);
    setSchoolFeatureEnabled('teachers', false);
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['overview', 'timetable']);
  });

  it('keeps packing hints with the subjects instead of a tab of their own', () => {
    schoolSettingsStore.restore({
      featureOrder: ['pack', 'tasks', 'timetable', 'teachers', 'grades', 'supplies'],
      enabledFeatures: { teachers: false, grades: false, pack: true, tasks: true },
    });
    // An older setup that started with „Packen“ starts with the overview, and the hints stay editable.
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['overview', 'timetable', 'teachers']);
    moveSchoolFeatureToIndex('timetable', 0);
    expect(schoolSettingsStore.get().featureOrder).toContain('pack');
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['timetable', 'overview', 'teachers']);

    setSchoolSubjectsEnabled(false);
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['timetable', 'overview']);
    schoolSettingsStore.restore(JSON.parse(JSON.stringify(schoolSettingsStore.get())));
    setSchoolSubjectsEnabled(true);
    expect(schoolSettingsStore.get().enabledFeatures).toMatchObject({ teachers: false, grades: false, pack: true });
  });

  it('defaults School to basic overview + timetable and teachers enabled, locks basic features, and derives start view from feature order', () => {
    schoolSettingsStore.restore({});
    const initial = schoolSettingsStore.get();
    expect(BASIC_SCHOOL_FEATURES).toEqual(['overview', 'timetable']);
    expect(initial.subjectDisplay).toBe('name');
    // Setups from before the switch keep their homework in the calendar.
    expect(parseSchoolSettings({}).homeworkInCalendar).toBe(true);
    expect(parseSchoolSettings({ homeworkInCalendar: false }).homeworkInCalendar).toBe(false);
    expect(visibleSchoolFeatures(initial)).toEqual(['overview', 'timetable', 'teachers']);
    expect(initial.enabledFeatures).toMatchObject({ tasks: true, pack: true, grades: false });
    expect(defaultSchoolFeature(initial)).toBe('overview');

    // Basic feature 'timetable' can never be disabled (neither via setter nor via corrupted input)
    setSchoolFeatureEnabled('timetable', false);
    expect(isSchoolFeatureEnabled(schoolSettingsStore.get(), 'timetable')).toBe(true);
    expect(parseSchoolSettings({ enabledFeatures: { timetable: false, teachers: false } }).enabledFeatures.timetable).toBe(true);

    // Enabling advanced features & reordering changes the start view to the first enabled feature
    setSchoolFeatureEnabled('grades', true);
    moveSchoolFeatureToIndex('grades', 0);
    expect(visibleSchoolFeatures(schoolSettingsStore.get())).toEqual(['grades', 'overview', 'timetable']);
    expect(defaultSchoolFeature(schoolSettingsStore.get())).toBe('grades');

    // Moving by +1 shifts grades back after the overview
    moveSchoolFeatureInOrder('grades', 1);
    expect(defaultSchoolFeature(schoolSettingsStore.get())).toBe('overview');

    // Subject display mode switches cleanly between 'name' and 'short'
    updateSchoolSettings({ subjectDisplay: 'short' });
    expect(schoolSettingsStore.get().subjectDisplay).toBe('short');
    expect(parseSchoolSettings({ subjectDisplay: 'invalid' }).subjectDisplay).toBe(DEFAULT_SCHOOL_SETTINGS.subjectDisplay);
  });

  it('puts the overview in front of older setups and respects switched-off parts', () => {
    const old = {
      featureOrder: ['teachers', 'timetable', 'tasks', 'grades', 'supplies', 'pack'],
      enabledFeatures: { timetable: true, teachers: true, tasks: false, grades: false, supplies: true, pack: false },
    };
    const parsed = parseSchoolSettings(old);
    expect(visibleSchoolFeatures(parsed)).toEqual(['overview', 'teachers', 'timetable', 'supplies']);
    expect(parsed.enabledFeatures).toMatchObject({ tasks: false, pack: false });
    // Moving it away later is a decision, not an old setup.
    const moved = parseSchoolSettings({ ...old, featureOrder: ['timetable', 'overview', 'teachers'] });
    expect(defaultSchoolFeature(moved)).toBe('timetable');
  });

  it('assigns, reuses, renames, toggles class-teacher flag, and detaches subject teachers cleanly', () => {
    setSubjectTeacher('mia', 'de', 'Frau Weber', true);
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'mia', 'de').map((t) => t.name)).toEqual(['Frau Weber']);
    expect(classTeachersForMember(schoolExtrasStore.get().teachers, 'mia').map((t) => t.name)).toEqual(['Frau Weber']);

    // Assign same teacher to a second subject (reuses single teacher entry)
    setSubjectTeacher('mia', 'ma', 'frau weber', true);
    expect(schoolExtrasStore.get().teachers).toHaveLength(1);
    expect(schoolExtrasStore.get().teachers[0].subjectIds).toEqual(['de', 'ma']);

    // Reassigning Math to another teacher keeps Frau Weber on German untouched
    setSubjectTeacher('mia', 'ma', 'Herr Brandt', false);
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'mia', 'de').map((t) => t.name)).toEqual(['Frau Weber']);
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'mia', 'ma').map((t) => t.name)).toEqual(['Herr Brandt']);

    // Renaming a single-subject teacher updates them in place without leaving orphans
    setSubjectTeacher('mia', 'ma', 'Herr Dr. Brandt', true);
    expect(schoolExtrasStore.get().teachers).toHaveLength(2);
    expect(classTeachersForMember(schoolExtrasStore.get().teachers, 'mia').map((t) => t.name)).toEqual(['Frau Weber', 'Herr Dr. Brandt']);

    // Clearing teacher detaches and removes empty non-class teacher cleanly
    setSubjectTeacher('mia', 'ma', 'Herr Dr. Brandt', false);
    setSubjectTeacher('mia', 'ma', '', false);
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'mia', 'ma')).toHaveLength(0);
    expect(schoolExtrasStore.get().teachers).toHaveLength(1);

    // Detaching extra subject keeps class teacher intact as class lead
    detachSubjectFromTeachers('mia', 'de');
    expect(teachersForSubject(schoolExtrasStore.get().teachers, 'mia', 'de')).toHaveLength(0);
    expect(classTeachersForMember(schoolExtrasStore.get().teachers, 'mia')).toHaveLength(1);
  });
});
