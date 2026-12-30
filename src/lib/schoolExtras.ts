import type { CalEvent, DateRange, Member } from '../types';
import { configStore } from './config';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureEnabled, normalizeFeatureOrder as normalizeGenericFeatureOrder, reorderFeatureToIndex } from './featureOrder';
import { registerCalendarProvider } from '../modules/calendarProviders';
import {
  addToShoppingSink,
  registerShoppingCatalogProvider,
  removeFromShoppingSink,
  type ExternalShoppingCategory,
} from '../modules/shoppingProviders';
import { t } from '../i18n';

const KEY = 'fc.schoolExtras';
const SETTINGS_KEY = 'fc.school.settings';

/** All modular features of the School Wapp. */
export const SCHOOL_FEATURES = ['overview', 'timetable', 'teachers', 'tasks', 'grades', 'supplies', 'pack'] as const;
export type SchoolFeatureId = (typeof SCHOOL_FEATURES)[number];

/** Basic features that are always active and can never be disabled. */
export const BASIC_SCHOOL_FEATURES: readonly SchoolFeatureId[] = ['overview', 'timetable'];

export function isBasicSchoolFeature(id: SchoolFeatureId): boolean {
  return BASIC_SCHOOL_FEATURES.includes(id);
}

/** Subject label mode inside the timetable grid: full text or stylish colored short code (never both). */
export type SubjectDisplayMode = 'name' | 'short';

export interface SchoolSettings {
  /** Ordered list of all school features; the first enabled feature becomes the start view. */
  featureOrder: SchoolFeatureId[];
  /** Per-feature enabled toggles. Basic features are always forced to `true`. */
  enabledFeatures: Record<SchoolFeatureId, boolean>;
  /** How subjects render inside timetable cells (`name` = full name, `short` = centered styled short code). */
  subjectDisplay: SubjectDisplayMode;
  /** open homework also appears in the family calendar */
  homeworkInCalendar: boolean;
  savedSubjects?: { teachers: boolean; grades: boolean; pack?: boolean };
}

export const DEFAULT_SCHOOL_ENABLED_FEATURES: Record<SchoolFeatureId, boolean> = {
  overview: true,
  timetable: true,
  teachers: true,
  tasks: true,
  grades: false,
  supplies: false,
  pack: true,
};

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  featureOrder: [...SCHOOL_FEATURES],
  enabledFeatures: { ...DEFAULT_SCHOOL_ENABLED_FEATURES },
  subjectDisplay: 'name',
  homeworkInCalendar: true,
};

function normalizeFeatureOrder(raw: unknown): SchoolFeatureId[] {
  // Setups from before the overview existed get it in front and keep their own order behind it.
  const known = Array.isArray(raw) && !raw.includes('overview') ? ['overview', ...raw] : raw;
  return normalizeGenericFeatureOrder(known, SCHOOL_FEATURES);
}

function normalizeEnabledFeatures(raw: unknown): Record<SchoolFeatureId, boolean> {
  // A saved setup without these entries comes from a time when they were off: never switch them on silently.
  const defaults = isRecord(raw) ? { ...DEFAULT_SCHOOL_ENABLED_FEATURES, tasks: false, pack: false } : DEFAULT_SCHOOL_ENABLED_FEATURES;
  return normalizeFeatureEnabled(raw, SCHOOL_FEATURES, defaults, isBasicSchoolFeature);
}

export function parseSchoolSettings(raw: unknown): SchoolSettings {
  if (!isRecord(raw)) {
    return {
      featureOrder: [...DEFAULT_SCHOOL_SETTINGS.featureOrder],
      enabledFeatures: { ...DEFAULT_SCHOOL_ENABLED_FEATURES },
      subjectDisplay: DEFAULT_SCHOOL_SETTINGS.subjectDisplay,
      homeworkInCalendar: true,
    };
  }
  return {
    ...(isRecord(raw.savedSubjects) &&
    (raw.savedSubjects.teachers === true || raw.savedSubjects.grades === true || raw.savedSubjects.pack === true)
      ? {
          savedSubjects: {
            teachers: raw.savedSubjects.teachers === true,
            grades: raw.savedSubjects.grades === true,
            ...(raw.savedSubjects.pack === true ? { pack: true } : {}),
          },
        }
      : {}),
    featureOrder: normalizeFeatureOrder(raw.featureOrder),
    enabledFeatures: normalizeEnabledFeatures(raw.enabledFeatures),
    subjectDisplay: raw.subjectDisplay === 'short' ? 'short' : 'name',
    homeworkInCalendar: raw.homeworkInCalendar !== false,
  };
}

export const schoolSettingsStore = persisted<SchoolSettings>(SETTINGS_KEY, parseSchoolSettings);

export function isSchoolFeatureEnabled(settings: SchoolSettings, id: SchoolFeatureId): boolean {
  return isBasicSchoolFeature(id) || settings.enabledFeatures[id] === true;
}

/** Teachers, grades and packing hints share one tab: the subjects. */
export function isSchoolSubjectsEnabled({ enabledFeatures: on }: Pick<SchoolSettings, 'enabledFeatures'>): boolean {
  return on.teachers || on.grades || on.pack;
}

/** Parts of the overview: they can be switched off, but have no tab of their own. */
const OVERVIEW_PARTS: readonly SchoolFeatureId[] = ['tasks', 'pack'];

/** Homework and packing are shown in the overview; packing hints are maintained with the subjects. Older backups stored two independently positioned entries for the same tab. */
export function schoolTabOrder(settings: SchoolSettings): SchoolFeatureId[] {
  const order = settings.featureOrder;
  const anchor = order.find((id) => (id === 'teachers' || id === 'grades') && settings.enabledFeatures[id]) ?? 'teachers';
  return order
    .filter((id) => !OVERVIEW_PARTS.includes(id) && ((id !== 'teachers' && id !== 'grades') || id === anchor))
    .map((id) => (id === anchor && settings.enabledFeatures.grades ? 'grades' : id));
}

function expandTabOrder(order: SchoolFeatureId[]) {
  return [
    ...order.flatMap((id): SchoolFeatureId[] => (id === 'grades' || id === 'teachers' ? ['teachers', 'grades'] : [id])),
    ...OVERVIEW_PARTS,
  ];
}

export function visibleSchoolFeatures(settings: SchoolSettings): SchoolFeatureId[] {
  const list = schoolTabOrder(settings).filter((id) =>
    id === 'teachers' || id === 'grades' ? isSchoolSubjectsEnabled(settings) : isSchoolFeatureEnabled(settings, id),
  );
  return list.length > 0 ? list : ['overview'];
}

/** Start view of the School Wapp: always the first enabled feature in `featureOrder`. */
export function defaultSchoolFeature(settings: SchoolSettings): SchoolFeatureId {
  return visibleSchoolFeatures(settings)[0];
}

export function updateSchoolSettings(patch: Partial<SchoolSettings>): void {
  schoolSettingsStore.set((cur) =>
    parseSchoolSettings({
      ...cur,
      featureOrder: expandTabOrder(schoolTabOrder(cur)),
      ...patch,
      ...(patch.enabledFeatures &&
      isSchoolSubjectsEnabled(cur) &&
      !isSchoolSubjectsEnabled({ enabledFeatures: { ...cur.enabledFeatures, ...patch.enabledFeatures } })
        ? {
            savedSubjects: {
              teachers: cur.enabledFeatures.teachers,
              grades: cur.enabledFeatures.grades,
              pack: cur.enabledFeatures.pack,
            },
          }
        : {}),
      enabledFeatures: patch.enabledFeatures ? { ...cur.enabledFeatures, ...patch.enabledFeatures } : cur.enabledFeatures,
    }),
  );
}

export function setSchoolSubjectsEnabled(on: boolean) {
  const { enabledFeatures, savedSubjects } = schoolSettingsStore.get();
  const next = on
    ? { pack: false, ...(savedSubjects ?? { teachers: true, grades: false }) }
    : { teachers: false, grades: false, pack: false };
  updateSchoolSettings({ enabledFeatures: { ...enabledFeatures, ...next } });
}

export function setSchoolFeatureEnabled(id: SchoolFeatureId, enabled: boolean): void {
  if (isBasicSchoolFeature(id)) return;
  updateSchoolSettings({ enabledFeatures: { ...schoolSettingsStore.get().enabledFeatures, [id]: enabled } });
}

export function moveSchoolFeatureInOrder(id: SchoolFeatureId, by: -1 | 1): void {
  const from = schoolTabOrder(schoolSettingsStore.get()).indexOf(id);
  if (from >= 0) moveSchoolFeatureToIndex(id, from + by);
}

export function moveSchoolFeatureToIndex(id: SchoolFeatureId, toIndex: number): void {
  schoolSettingsStore.set((cur) => {
    const next = reorderFeatureToIndex(schoolTabOrder(cur), id, toIndex);
    return next ? { ...cur, featureOrder: expandTabOrder(next) } : cur;
  });
}

export function useSchoolSettings() {
  const settings = usePersisted(schoolSettingsStore);
  return {
    settings,
    update: updateSchoolSettings,
    setFeatureEnabled: setSchoolFeatureEnabled,
    moveFeatureInOrder: moveSchoolFeatureInOrder,
    moveFeatureToIndex: moveSchoolFeatureToIndex,
  };
}

export const SUPPLY_PRESETS = [
  'gridA4',
  'linedA4',
  'gridA5',
  'linedA5',
  'vocabA5',
  'vocabA4',
  'musicBook',
  'drawingPad',
  'folder',
  'ruler',
  'setSquare',
  'compass',
  'pen',
  'pencil',
  'coloredPencils',
  'eraser',
  'sharpener',
  'glue',
  'scissors',
  'gymBag',
] as const;
export type SupplyPresetId = (typeof SUPPLY_PRESETS)[number];

export interface SchoolSupply {
  id: string;
  name: string;
  /** optional details like cover colour or line type */
  detail?: string;
  memberId?: string;
  subjectId?: string;
  status: 'needed' | 'have';
  createdAt: number;
}

export type SchoolExamKind = 'exam' | 'presentation';

export interface PresentationSteps {
  topic: boolean;
  research: boolean;
  slides: boolean;
  practiced: boolean;
}

export interface StudySessionSlot {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  durationMin: number;
  topic?: string;
  done: boolean;
}

export interface SchoolStudyPlan {
  daysBefore: number;
  durationMin: number;
  /** HH:MM default study time */
  time: string;
  sessions: StudySessionSlot[];
}

export interface SchoolExam {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  kind?: SchoolExamKind;
  memberId?: string;
  subjectId?: string;
  notes?: string;
  /** Optional achieved grade (1.0 .. 6.0) once returned */
  grade?: number;
  presentationSteps?: PresentationSteps;
  studyPlan?: SchoolStudyPlan;
  createdAt: number;
}

export interface SchoolHomework {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  dueDate: string;
  memberId?: string;
  subjectId?: string;
  notes?: string;
  done: boolean;
  showInCalendar?: boolean;
  createdAt: number;
}

export interface SchoolTeacher {
  id: string;
  memberId: string;
  name: string;
  subjectIds: string[];
  isClassTeacher: boolean;
  room?: string;
  note?: string;
}

export type SchoolGradeKind = 'written' | 'test' | 'oral' | 'presentation';

/** Suggested half-year for new entries only. Historical records have no implicit term. */
export function schoolTermForDate(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return `${month < 8 ? year - 1 : year}-${month >= 2 && month < 8 ? 2 : 1}`;
}

function parseTerm(raw: unknown): string | undefined {
  return typeof raw === 'string' && /^\d{4}-[12]$/.test(raw) ? raw : undefined;
}

export interface SchoolGrade {
  id: string;
  memberId: string;
  subjectId: string;
  /** German scale 1.0 (best) .. 6.0 (worst), supports +/- steps like 1.3, 1.7, 2.3 */
  value: number;
  kind: SchoolGradeKind;
  /** Starting year and half-year, e.g. 2026-1. Missing for unassigned historical grades. */
  term?: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** Optional link to an exam/presentation */
  examId?: string;
}

export interface SchoolReportCard {
  id: string;
  memberId: string;
  term?: string;
  /** e.g. "2025/26 Halbjahr" or "2025/26 Endjahr" */
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** subjectId -> numeric grade (1.0 .. 6.0) */
  grades: Record<string, number>;
}

export interface SchoolDayOverride {
  id: string;
  memberId: string;
  /** YYYY-MM-DD */
  date: string;
  /** 0-based period indices cancelled on this day */
  cancelledPeriods?: number[];
  /** optional override end time HH:MM (e.g. early dismissal or field trip) */
  endTime?: string;
  /** optional short note (e.g. "Wandertag") */
  note?: string;
}

export interface SchoolExtrasState {
  supplies: SchoolSupply[];
  exams: SchoolExam[];
  homework: SchoolHomework[];
  teachers: SchoolTeacher[];
  grades: SchoolGrade[];
  reportCards: SchoolReportCard[];
  /** subjectId -> short packing reminder (e.g. "Hallenschuhe & Trinkflasche") */
  packHints: Record<string, string>;
  /** `${memberId}|${ymd}` -> checked subject IDs for the next-day packing checklist */
  packChecked?: Record<string, string[]>;
  /** Manual single-day exceptions (cancelled lessons, early end, field trips) */
  dayOverrides?: SchoolDayOverride[];
  /** Automatically sync needed school supplies into the Shopping list under a dedicated "School" category. */
  syncSuppliesToShopping?: boolean;
}

/** Curated German school grade options for 1-tap pill selection (1+ through 6). */
export const GRADE_PILLS: readonly { value: number; label: string }[] = [
  { value: 0.7, label: '1+' },
  { value: 1.0, label: '1' },
  { value: 1.3, label: '1−' },
  { value: 1.7, label: '2+' },
  { value: 2.0, label: '2' },
  { value: 2.3, label: '2−' },
  { value: 2.7, label: '3+' },
  { value: 3.0, label: '3' },
  { value: 3.3, label: '3−' },
  { value: 3.7, label: '4+' },
  { value: 4.0, label: '4' },
  { value: 4.3, label: '4−' },
  { value: 4.7, label: '5+' },
  { value: 5.0, label: '5' },
  { value: 5.3, label: '5−' },
  { value: 6.0, label: '6' },
];

export const REPORT_CARD_GRADES: readonly number[] = [1, 2, 3, 4, 5, 6];

export function formatGrade(value: number): string {
  const exact = GRADE_PILLS.find((g) => Math.abs(g.value - value) < 0.04);
  if (exact) return exact.label;
  return value.toFixed(1).replace('.', ',');
}

export function formatAverage(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function gradeColor(value: number): string {
  if (value <= 1.5) return '#10b981';
  if (value <= 2.5) return '#22c55e';
  if (value <= 3.5) return '#f59e0b';
  if (value <= 4.5) return '#f97316';
  return '#ef4444';
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

function clampGrade(n: unknown): number | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  if (n < 0.7 || n > 6) return undefined;
  return Math.round(n * 10) / 10;
}

function parseSupply(raw: unknown): SchoolSupply | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  return {
    id: raw.id,
    name,
    detail: typeof raw.detail === 'string' && raw.detail.trim() ? raw.detail.trim() : undefined,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : undefined,
    status: raw.status === 'have' ? 'have' : 'needed',
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseStudySession(raw: unknown): StudySessionSlot | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!date) return null;
  const time = typeof raw.time === 'string' && HM_RE.test(raw.time) ? raw.time : '16:00';
  const durationMin =
    typeof raw.durationMin === 'number' && Number.isFinite(raw.durationMin) ? Math.max(10, Math.min(240, Math.round(raw.durationMin))) : 30;
  return {
    id: raw.id,
    date,
    time,
    durationMin,
    topic: typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim() : undefined,
    done: raw.done === true,
  };
}

function parseStudyPlan(raw: unknown): SchoolStudyPlan | undefined {
  if (!isRecord(raw)) return undefined;
  const sessions = Array.isArray(raw.sessions) ? raw.sessions.map(parseStudySession).filter((x): x is StudySessionSlot => !!x) : [];
  const daysBefore =
    typeof raw.daysBefore === 'number' && Number.isFinite(raw.daysBefore) ? Math.max(1, Math.min(30, Math.round(raw.daysBefore))) : 5;
  const durationMin =
    typeof raw.durationMin === 'number' && Number.isFinite(raw.durationMin) ? Math.max(10, Math.min(180, Math.round(raw.durationMin))) : 30;
  const time = typeof raw.time === 'string' && HM_RE.test(raw.time) ? raw.time : '16:00';
  return { daysBefore, durationMin, time, sessions };
}

function parsePresentationSteps(raw: unknown): PresentationSteps | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    topic: raw.topic === true,
    research: raw.research === true,
    slides: raw.slides === true,
    practiced: raw.practiced === true,
  };
}

function parseExam(raw: unknown): SchoolExam | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!title || !date) return null;
  const kind: SchoolExamKind | undefined = raw.kind === 'presentation' ? 'presentation' : raw.kind === 'exam' ? 'exam' : undefined;
  return {
    id: raw.id,
    title,
    date,
    kind,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    grade: clampGrade(raw.grade),
    presentationSteps: parsePresentationSteps(raw.presentationSteps),
    studyPlan: parseStudyPlan(raw.studyPlan),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseHomework(raw: unknown): SchoolHomework | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const dueDate = typeof raw.dueDate === 'string' && YMD_RE.test(raw.dueDate) ? raw.dueDate : '';
  if (!title || !dueDate) return null;
  return {
    id: raw.id,
    title,
    dueDate,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    done: raw.done === true,
    showInCalendar: raw.showInCalendar === true,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseTeacher(raw: unknown): SchoolTeacher | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : '';
  if (!name || !memberId) return null;
  const subjectIds = Array.isArray(raw.subjectIds)
    ? [...new Set(raw.subjectIds.filter((s): s is string => typeof s === 'string' && s.length > 0))]
    : [];
  return {
    id: raw.id,
    memberId,
    name,
    subjectIds,
    isClassTeacher: raw.isClassTeacher === true,
    room: typeof raw.room === 'string' && raw.room.trim() ? raw.room.trim() : undefined,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
  };
}

function parseGrade(raw: unknown): SchoolGrade | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : '';
  const subjectId = typeof raw.subjectId === 'string' ? raw.subjectId : '';
  const value = clampGrade(raw.value);
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!memberId || !subjectId || value == null || !date) return null;
  const kind: SchoolGradeKind = raw.kind === 'oral' || raw.kind === 'presentation' || raw.kind === 'test' ? raw.kind : 'written';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  return {
    id: raw.id,
    memberId,
    subjectId,
    value,
    kind,
    term: parseTerm(raw.term),
    title,
    date,
    examId: typeof raw.examId === 'string' && raw.examId ? raw.examId : undefined,
  };
}

function parseReportCard(raw: unknown): SchoolReportCard | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!memberId || !title || !date) return null;
  const grades: Record<string, number> = {};
  if (isRecord(raw.grades)) {
    for (const [sub, val] of Object.entries(raw.grades)) {
      const clamped = clampGrade(val);
      if (sub && clamped != null) grades[sub] = clamped;
    }
  }
  return { id: raw.id, memberId, title, date, grades, term: parseTerm(raw.term) };
}

function parseDayOverride(raw: unknown): SchoolDayOverride | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!memberId || !date) return null;
  const cancelledPeriods = Array.isArray(raw.cancelledPeriods)
    ? [...new Set(raw.cancelledPeriods.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 16))].sort(
        (a, b) => a - b,
      )
    : undefined;
  const endTime = typeof raw.endTime === 'string' && HM_RE.test(raw.endTime) ? raw.endTime : undefined;
  const note = typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 120) : undefined;
  if (!cancelledPeriods?.length && !endTime && !note) return null;
  return {
    id: raw.id,
    memberId,
    date,
    ...(cancelledPeriods?.length ? { cancelledPeriods } : {}),
    ...(endTime ? { endTime } : {}),
    ...(note ? { note } : {}),
  };
}

function parseState(raw: unknown): SchoolExtrasState {
  const r = isRecord(raw) ? raw : {};
  const supplies = Array.isArray(r.supplies) ? r.supplies.map(parseSupply).filter((s): s is SchoolSupply => !!s) : [];
  const exams = Array.isArray(r.exams) ? r.exams.map(parseExam).filter((e): e is SchoolExam => !!e) : [];
  const homework = Array.isArray(r.homework) ? r.homework.map(parseHomework).filter((h): h is SchoolHomework => !!h) : [];
  const teachers = Array.isArray(r.teachers) ? r.teachers.map(parseTeacher).filter((x): x is SchoolTeacher => !!x) : [];
  const grades = Array.isArray(r.grades) ? r.grades.map(parseGrade).filter((x): x is SchoolGrade => !!x) : [];
  const reportCards = Array.isArray(r.reportCards) ? r.reportCards.map(parseReportCard).filter((x): x is SchoolReportCard => !!x) : [];
  const packHints: Record<string, string> = {};
  if (isRecord(r.packHints)) {
    for (const [k, v] of Object.entries(r.packHints)) {
      if (k && typeof v === 'string' && v.trim()) packHints[k] = v.trim();
    }
  }
  let packChecked: Record<string, string[]> | undefined;
  if (isRecord(r.packChecked)) {
    const clean: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(r.packChecked)) {
      if (!k || !Array.isArray(v)) continue;
      const ids = [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0))];
      if (ids.length) clean[k] = ids;
    }
    if (Object.keys(clean).length) packChecked = clean;
  }
  const dayOverrides = Array.isArray(r.dayOverrides) ? r.dayOverrides.map(parseDayOverride).filter((x): x is SchoolDayOverride => !!x) : [];
  return {
    supplies,
    exams,
    homework,
    teachers,
    grades,
    reportCards,
    packHints,
    ...(packChecked ? { packChecked } : {}),
    ...(dayOverrides.length ? { dayOverrides } : {}),
    syncSuppliesToShopping: r.syncSuppliesToShopping === true,
  };
}

export function supplyEmojiFor(name: string): string {
  const low = name.toLowerCase();
  if (low.includes('vokabel') || low.includes('vocab')) return '📙';
  if (low.includes('kariert') || low.includes('squared')) return '📘';
  if (low.includes('liniert') || low.includes('lined')) return '📗';
  if (low.includes('noten') || low.includes('music')) return '🎵';
  if (low.includes('zeichen') || low.includes('drawing')) return '🎨';
  if (low.includes('hefter') || low.includes('folder')) return '📂';
  if (low.includes('geodreieck') || low.includes('set square')) return '📐';
  if (low.includes('lineal') || low.includes('ruler')) return '📏';
  if (low.includes('zirkel') || low.includes('compass')) return '🧭';
  if (low.includes('füller') || low.includes('pen')) return '🖋️';
  if (low.includes('buntstift') || low.includes('colour')) return '🖍️';
  if (low.includes('radier') || low.includes('eraser')) return '🧽';
  if (low.includes('klebe') || low.includes('glue')) return '🧴';
  if (low.includes('schere') || low.includes('scissor')) return '✂️';
  if (low.includes('turn') || low.includes('pe ')) return '👟';
  return '✏️';
}

export const schoolExtrasStore = persisted<SchoolExtrasState>(KEY, parseState);

export const schoolShoppingItemId = (supplyId: string) => `ext:school:${supplyId}`;

/* ------------------------------------------------------------------ Supplies */

export function addSchoolSupply(item: Omit<SchoolSupply, 'id' | 'createdAt' | 'status'>): SchoolSupply {
  const entry: SchoolSupply = {
    ...item,
    id: uid(),
    name: item.name.trim(),
    detail: item.detail?.trim() || undefined,
    status: 'needed',
    createdAt: Date.now(),
  };
  schoolExtrasStore.set((s) => ({ ...s, supplies: [entry, ...s.supplies] }));
  if (schoolExtrasStore.get().syncSuppliesToShopping) {
    addToShoppingSink(schoolShoppingItemId(entry.id), 1);
  }
  return entry;
}

export function toggleSchoolSupply(id: string): void {
  let nextStatus: 'needed' | 'have' | null = null;
  schoolExtrasStore.set((s) => ({
    ...s,
    supplies: s.supplies.map((x) => {
      if (x.id !== id) return x;
      nextStatus = x.status === 'needed' ? 'have' : 'needed';
      return { ...x, status: nextStatus };
    }),
  }));
  if (schoolExtrasStore.get().syncSuppliesToShopping && nextStatus) {
    if (nextStatus === 'needed') addToShoppingSink(schoolShoppingItemId(id), 1);
    else removeFromShoppingSink(schoolShoppingItemId(id));
  }
}

export function removeSchoolSupply(id: string): void {
  schoolExtrasStore.set((s) => ({ ...s, supplies: s.supplies.filter((x) => x.id !== id) }));
  removeFromShoppingSink(schoolShoppingItemId(id));
}

export function clearNeededSchoolSupplies(memberId?: string, visibleIds?: string[]): void {
  const cur = schoolExtrasStore.get();
  const toClear = cur.supplies.filter(
    (x) => x.status === 'needed' && (!visibleIds || visibleIds.includes(x.id)) && (!memberId || !x.memberId || x.memberId === memberId),
  );
  if (toClear.length === 0) return;
  const ids = new Set(toClear.map((x) => x.id));
  schoolExtrasStore.set((s) => ({ ...s, supplies: s.supplies.filter((x) => !ids.has(x.id)) }));
  for (const x of toClear) removeFromShoppingSink(schoolShoppingItemId(x.id));
}

export function setSyncSuppliesToShopping(enabled: boolean): void {
  schoolExtrasStore.set((s) => ({ ...s, syncSuppliesToShopping: enabled }));
  if (enabled) {
    for (const sup of schoolExtrasStore.get().supplies) {
      if (sup.status === 'needed') addToShoppingSink(schoolShoppingItemId(sup.id), 1);
    }
  }
}

/* ------------------------------------------------------------------ Exams, Presentations & Study Planner */

/** Builds an evenly spaced study plan ending the day before the exam/presentation. */
export function buildStudyPlan(
  examDate: string,
  daysBefore: number,
  sessionCount: number,
  durationMin: number,
  time = '16:00',
  today = new Date(),
): SchoolStudyPlan {
  const [y, m, d] = examDate.split('-').map(Number);
  const examDay = new Date(y, m - 1, d);
  const minDay = startOfDay(today);
  const startDay = new Date(Math.max(minDay.getTime(), addDays(examDay, -Math.max(1, daysBefore)).getTime()));
  const endDay = addDays(examDay, -1);
  const spanDays = Math.max(0, Math.round((endDay.getTime() - startDay.getTime()) / 86_400_000));
  const count = Math.max(1, Math.min(14, Math.min(sessionCount, spanDays + 1)));

  const sessions: StudySessionSlot[] = [];
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? spanDays : Math.round((i * spanDays) / (count - 1));
    const slotDay = addDays(startDay, offset);
    sessions.push({
      id: uid(),
      date: dayKey(slotDay),
      time: HM_RE.test(time) ? time : '16:00',
      durationMin: Math.max(10, Math.min(180, Math.round(durationMin))),
      done: false,
    });
  }
  return {
    daysBefore: Math.max(1, Math.round(daysBefore)),
    durationMin: Math.max(10, Math.min(180, Math.round(durationMin))),
    time: HM_RE.test(time) ? time : '16:00',
    sessions,
  };
}

export function addSchoolExam(exam: Omit<SchoolExam, 'id' | 'createdAt' | 'grade'>): SchoolExam {
  const entry: SchoolExam = {
    ...exam,
    grade: undefined,
    id: uid(),
    title: exam.title.trim(),
    notes: exam.notes?.trim() || undefined,
    presentationSteps:
      exam.kind === 'presentation'
        ? (exam.presentationSteps ?? { topic: true, research: false, slides: false, practiced: false })
        : undefined,
    createdAt: Date.now(),
  };
  schoolExtrasStore.set((s) => ({ ...s, exams: [...s.exams, entry].sort((a, b) => a.date.localeCompare(b.date)) }));
  return entry;
}

export function updateSchoolExam(id: string, patch: Partial<Omit<SchoolExam, 'id' | 'createdAt' | 'grade'>>): void {
  schoolExtrasStore.set((s) => {
    const exam = s.exams.find((x) => x.id === id);
    if (!exam) return s;
    const next = { ...exam, ...patch, grade: exam.grade };
    const changed = next.memberId !== exam.memberId || next.subjectId !== exam.subjectId;
    if (changed) next.grade = undefined;
    return {
      ...s,
      exams: s.exams.map((x) => (x.id === id ? next : x)).sort((a, b) => a.date.localeCompare(b.date)),
      grades: changed ? unlinkExam(s.grades, id) : s.grades,
    };
  });
}

export function toggleStudySession(examId: string, sessionId: string): boolean {
  let nextDone = false;
  schoolExtrasStore.set((s) => ({
    ...s,
    exams: s.exams.map((x) => {
      if (x.id !== examId || !x.studyPlan) return x;
      return {
        ...x,
        studyPlan: {
          ...x.studyPlan,
          sessions: x.studyPlan.sessions.map((slot) => {
            if (slot.id !== sessionId) return slot;
            nextDone = !slot.done;
            return { ...slot, done: nextDone };
          }),
        },
      };
    }),
  }));
  return nextDone;
}

export function togglePresentationStep(examId: string, step: keyof PresentationSteps): boolean {
  let nextVal = false;
  schoolExtrasStore.set((s) => ({
    ...s,
    exams: s.exams.map((x) => {
      if (x.id !== examId) return x;
      const cur = x.presentationSteps ?? { topic: true, research: false, slides: false, practiced: false };
      nextVal = !cur[step];
      return { ...x, presentationSteps: { ...cur, [step]: nextVal } };
    }),
  }));
  return nextVal;
}

/** Records a grade directly on an exam/presentation and syncs it to `grades` when member & subject are set. */
export function setExamGrade(examId: string, value: number | undefined, term?: string, kind?: SchoolGradeKind): void {
  if (!schoolSettingsStore.get().enabledFeatures.grades) return;
  const clamped = value != null ? clampGrade(value) : undefined;
  if (value != null && clamped == null) return;
  schoolExtrasStore.set((s) => {
    const exam = s.exams.find((x) => x.id === examId);
    if (!exam) return s;
    const exams = s.exams.map((x) => (x.id === examId ? { ...x, grade: clamped } : x));
    // An exam may have been reassigned since its grade was entered. Never transfer a child's old mark.
    const sameAssignment = (g: SchoolGrade) => g.memberId === exam.memberId && g.subjectId === exam.subjectId;
    const existing = s.grades.find((g) => g.examId === examId && sameAssignment(g));
    const grades = s.grades.flatMap((g) => {
      if (g.examId !== examId) return [g];
      return sameAssignment(g) ? [] : [{ ...g, examId: undefined }];
    });
    if (clamped != null && exam.memberId && exam.subjectId) {
      grades.unshift({
        id: existing?.id ?? uid(),
        memberId: exam.memberId,
        subjectId: exam.subjectId,
        value: clamped,
        kind: exam.kind === 'presentation' ? 'presentation' : (kind ?? existing?.kind) === 'test' ? 'test' : 'written',
        term: parseTerm(term) ?? (existing ? existing.term : schoolTermForDate(exam.date)),
        title: exam.title,
        date: exam.date,
        examId,
      });
    }
    return { ...s, exams, grades };
  });
}

function unlinkExam(grades: SchoolGrade[], id: string) {
  return grades.map((g) => (g.examId === id ? { ...g, examId: undefined } : g));
}

export function removeSchoolExam(id: string): void {
  schoolExtrasStore.set((s) => ({
    ...s,
    exams: s.exams.filter((x) => x.id !== id),
    grades: unlinkExam(s.grades, id),
  }));
}

/* ------------------------------------------------------------------ Homework */

export function addSchoolHomework(hw: Omit<SchoolHomework, 'id' | 'createdAt' | 'done'>): SchoolHomework {
  const entry: SchoolHomework = {
    ...hw,
    id: uid(),
    title: hw.title.trim(),
    notes: hw.notes?.trim() || undefined,
    done: false,
    createdAt: Date.now(),
  };
  schoolExtrasStore.set((s) => ({
    ...s,
    homework: [...s.homework, entry].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  }));
  return entry;
}

export function toggleSchoolHomework(id: string): boolean {
  let nextDone = false;
  schoolExtrasStore.set((s) => ({
    ...s,
    homework: s.homework.map((h) => {
      if (h.id !== id) return h;
      nextDone = !h.done;
      return { ...h, done: nextDone };
    }),
  }));
  return nextDone;
}

export function removeSchoolHomework(id: string): void {
  schoolExtrasStore.set((s) => ({ ...s, homework: s.homework.filter((h) => h.id !== id) }));
}

/* ------------------------------------------------------------------ Teachers */

export function upsertSchoolTeacher(teacher: Omit<SchoolTeacher, 'id'> & { id?: string }): SchoolTeacher {
  const entry: SchoolTeacher = {
    id: teacher.id || uid(),
    memberId: teacher.memberId,
    name: teacher.name.trim(),
    subjectIds: [...new Set(teacher.subjectIds)],
    isClassTeacher: teacher.isClassTeacher,
    room: teacher.room?.trim() || undefined,
    note: teacher.note?.trim() || undefined,
  };
  schoolExtrasStore.set((s) => ({
    ...s,
    teachers: s.teachers.some((x) => x.id === entry.id) ? s.teachers.map((x) => (x.id === entry.id ? entry : x)) : [...s.teachers, entry],
  }));
  return entry;
}

export function toggleClassTeacher(id: string): boolean {
  let next = false;
  schoolExtrasStore.set((s) => ({
    ...s,
    teachers: s.teachers.map((x) => {
      if (x.id !== id) return x;
      next = !x.isClassTeacher;
      return { ...x, isClassTeacher: next };
    }),
  }));
  return next;
}

export function removeSchoolTeacher(id: string): void {
  schoolExtrasStore.set((s) => ({ ...s, teachers: s.teachers.filter((x) => x.id !== id) }));
}

function detachSubjectFromList(teachers: readonly SchoolTeacher[], memberId: string, subjectId: string, keepId?: string): SchoolTeacher[] {
  const out: SchoolTeacher[] = [];
  for (const teacher of teachers) {
    if (teacher.memberId !== memberId || teacher.id === keepId || !teacher.subjectIds.includes(subjectId)) {
      out.push(teacher);
      continue;
    }
    const subjectIds = teacher.subjectIds.filter((id) => id !== subjectId);
    if (subjectIds.length > 0 || teacher.isClassTeacher || teacher.note) {
      out.push({ ...teacher, subjectIds });
    }
  }
  return out;
}

/** Assigns, updates, or clears the primary teacher (and class-teacher flag) for a child's subject atomically. */
export function setSubjectTeacher(memberId: string, subjectId: string, teacherName: string, isClassTeacher: boolean): void {
  const trimmed = teacherName.trim();
  schoolExtrasStore.set((s) => {
    if (!trimmed) {
      return { ...s, teachers: detachSubjectFromList(s.teachers, memberId, subjectId) };
    }
    const lower = trimmed.toLocaleLowerCase();
    const assigned = s.teachers.filter((x) => x.memberId === memberId && x.subjectIds.includes(subjectId));
    const byName = s.teachers.find((x) => x.memberId === memberId && x.name.toLocaleLowerCase() === lower);
    const renameTarget = !byName && assigned.length === 1 && assigned[0].subjectIds.length === 1 ? assigned[0] : undefined;
    const target = byName ?? renameTarget;

    if (target) {
      const cleaned = detachSubjectFromList(s.teachers, memberId, subjectId, target.id);
      return {
        ...s,
        teachers: cleaned.map((x) =>
          x.id === target.id
            ? { ...x, name: byName ? x.name : trimmed, subjectIds: [...new Set([...x.subjectIds, subjectId])], isClassTeacher }
            : x,
        ),
      };
    }

    const cleaned = detachSubjectFromList(s.teachers, memberId, subjectId);
    return {
      ...s,
      teachers: [...cleaned, { id: uid(), memberId, name: trimmed, subjectIds: [subjectId], isClassTeacher }],
    };
  });
}

/** Detaches a subject from all teachers of a child (used when deleting an extra subject). */
export function detachSubjectFromTeachers(memberId: string, subjectId: string): void {
  schoolExtrasStore.set((s) => ({ ...s, teachers: detachSubjectFromList(s.teachers, memberId, subjectId) }));
}

/** Finds teachers assigned to a given child + subject (optional). */
export function teachersForSubject(teachers: readonly SchoolTeacher[], memberId: string, subjectId: string): SchoolTeacher[] {
  return teachers.filter((t) => t.memberId === memberId && t.subjectIds.includes(subjectId));
}

export function schoolSubjectRoom(teachers: readonly SchoolTeacher[], kid: Member, subjectId: string): string | undefined {
  const rooms = kid.timetable?.subjectRooms;
  if (rooms && Object.hasOwn(rooms, subjectId)) return rooms[subjectId] || undefined;
  return teachersForSubject(teachers, kid.id, subjectId).find((teacher) => teacher.room)?.room;
}

export function classTeachersForMember(teachers: readonly SchoolTeacher[], memberId: string): SchoolTeacher[] {
  return teachers.filter((t) => t.memberId === memberId && t.isClassTeacher);
}

/* ------------------------------------------------------------------ Grades, Report Cards & Trend Engine */

export function addSchoolGrade(grade: Omit<SchoolGrade, 'id'> & { id?: string }): SchoolGrade | undefined {
  if (!schoolSettingsStore.get().enabledFeatures.grades) return;
  const state = schoolExtrasStore.get();
  const previous = state.grades.find((g) => g.id === grade.id);
  if (grade.id && (!previous || previous.memberId !== grade.memberId || previous.subjectId !== grade.subjectId)) return;
  const entry = parseGrade({ ...grade, id: grade.id || uid() });
  if (!entry) return;
  if (entry.examId) {
    const exam = state.exams.find((e) => e.id === entry.examId);
    if (!exam || exam.memberId !== grade.memberId || exam.subjectId !== grade.subjectId) return;
    if (previous && previous.examId !== exam.id) return;
    setExamGrade(exam.id, entry.value, entry.term, entry.kind);
    return schoolExtrasStore.get().grades.find((g) => g.examId === exam.id);
  }
  if (
    previous?.examId &&
    state.exams.some((e) => e.id === previous.examId && e.memberId === previous.memberId && e.subjectId === previous.subjectId)
  )
    return;
  schoolExtrasStore.set((s) => ({
    ...s,
    grades: [entry, ...s.grades.filter((g) => g.id !== entry.id)].sort((a, b) => b.date.localeCompare(a.date)),
  }));
  return entry;
}

export function removeSchoolGrade(id: string): void {
  if (!schoolSettingsStore.get().enabledFeatures.grades) return;
  schoolExtrasStore.set((s) => {
    const grade = s.grades.find((g) => g.id === id);
    if (!grade) return s;
    const examId = s.exams.find((e) => e.id === grade.examId && e.memberId === grade.memberId && e.subjectId === grade.subjectId)?.id;
    return {
      ...s,
      grades: s.grades.filter(
        (g) => g.id !== id && (!examId || g.examId !== examId || g.memberId !== grade.memberId || g.subjectId !== grade.subjectId),
      ),
      exams: examId ? s.exams.map((e) => (e.id === examId ? { ...e, grade: undefined } : e)) : s.exams,
    };
  });
}

export function upsertReportCard(rc: Omit<SchoolReportCard, 'id'> & { id?: string }): SchoolReportCard | undefined {
  if (!schoolSettingsStore.get().enabledFeatures.grades) return;
  const cards = schoolExtrasStore.get().reportCards;
  const previous = cards.find((r) => r.id === rc.id);
  if (previous && previous.memberId !== rc.memberId) return;
  const term = parseTerm(rc.term) ?? previous?.term;
  const matching = term ? cards.find((r) => r.memberId === rc.memberId && r.term === term) : undefined;
  if (matching && rc.id && matching.id !== rc.id) return;
  const entry = parseReportCard({
    ...rc,
    term,
    id: rc.id || matching?.id || uid(),
    grades: !rc.id && matching ? { ...matching.grades, ...rc.grades } : rc.grades,
  });
  if (!entry) return;
  schoolExtrasStore.set((s) => ({
    ...s,
    reportCards: (s.reportCards.some((x) => x.id === entry.id)
      ? s.reportCards.map((x) => (x.id === entry.id ? entry : x))
      : [...s.reportCards, entry]
    ).sort((a, b) => a.date.localeCompare(b.date)),
  }));
  return entry;
}

export function removeReportCard(id: string): void {
  if (!schoolSettingsStore.get().enabledFeatures.grades) return;
  schoolExtrasStore.set((s) => ({ ...s, reportCards: s.reportCards.filter((x) => x.id !== id) }));
}

export interface SubjectGradeSummary {
  subjectId: string;
  currentAvg: number | null;
  writtenAvg: number | null;
  oralAvg: number | null;
  lastReportGrade: number | null;
  /** Positive means improved (e.g. +0.5 when moving from 2.5 to 2.0 on German 1..6 scale) */
  delta: number | null;
  entries: SchoolGrade[];
}

export interface MemberGradesOverview {
  currentOverall: number | null;
  lastReportOverall: number | null;
  lastReportTitle: string | null;
  /** Positive = improved vs last report card (German scale: lower number is better!) */
  overallDelta: number | null;
  bySubject: SubjectGradeSummary[];
  /** Chronological report card averages + current running average for sparkline visualization */
  timeline: { label: string; avg: number; isCurrent?: boolean }[];
}

const avg = (nums: number[]): number | null =>
  nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;

export function reportCardAverage(rc: SchoolReportCard): number | null {
  return avg(Object.values(rc.grades));
}

/**
 * Computes per-subject and overall grade averages plus motivating trends vs. the most recent report card.
 * German grading convention: 1.0 is best, 6.0 is worst, so moving 2.5 -> 2.0 gives `delta = +0.5` (improvement).
 * When a subject has both written (exams) and oral/presentation grades, they are weighted 50/50.
 */
export function computeMemberGrades(
  memberId: string,
  allGrades: readonly SchoolGrade[],
  allReportCards: readonly SchoolReportCard[],
  term?: string,
): MemberGradesOverview {
  const seenExams = new Set<string>();
  const memberGrades = allGrades.filter((g) => {
    if (g.memberId !== memberId || (term && g.term !== term)) return false;
    if (!g.examId) return true;
    if (seenExams.has(g.examId)) return false;
    seenExams.add(g.examId);
    return true;
  });
  const memberReports = allReportCards
    .filter((r) => r.memberId === memberId && (!term || r.term === term))
    .sort((a, b) => a.date.localeCompare(b.date));
  const latestReport = memberReports[memberReports.length - 1];

  const subjectIds = new Set<string>();
  for (const g of memberGrades) subjectIds.add(g.subjectId);
  if (latestReport) {
    for (const sub of Object.keys(latestReport.grades)) subjectIds.add(sub);
  }

  const bySubject: SubjectGradeSummary[] = [];
  for (const subjectId of subjectIds) {
    const entries = memberGrades.filter((g) => g.subjectId === subjectId).sort((a, b) => b.date.localeCompare(a.date));
    const written = entries.filter((e) => e.kind === 'written' || e.kind === 'test').map((e) => e.value);
    const oral = entries.filter((e) => e.kind === 'oral' || e.kind === 'presentation').map((e) => e.value);
    const writtenAvg = avg(written);
    const oralAvg = avg(oral);
    const currentAvg =
      writtenAvg != null && oralAvg != null ? Math.round(((writtenAvg + oralAvg) / 2) * 100) / 100 : (writtenAvg ?? oralAvg);

    const lastReportGrade = latestReport?.grades[subjectId] ?? null;
    const delta = currentAvg != null && lastReportGrade != null ? Math.round((lastReportGrade - currentAvg) * 100) / 100 : null;
    bySubject.push({ subjectId, currentAvg, writtenAvg, oralAvg, lastReportGrade, delta, entries });
  }

  bySubject.sort((a, b) => {
    const avA = a.currentAvg ?? a.lastReportGrade ?? 9;
    const avB = b.currentAvg ?? b.lastReportGrade ?? 9;
    return avA - avB;
  });

  const activeSubjectAvgs = bySubject.map((s) => s.currentAvg).filter((n): n is number => n != null);
  const currentOverall = avg(activeSubjectAvgs);
  const lastReportOverall = latestReport ? reportCardAverage(latestReport) : null;
  const overallDelta =
    currentOverall != null && lastReportOverall != null ? Math.round((lastReportOverall - currentOverall) * 100) / 100 : null;

  const timeline: { label: string; avg: number; isCurrent?: boolean }[] = [];
  for (const rc of memberReports) {
    const a = reportCardAverage(rc);
    if (a != null) timeline.push({ label: rc.title, avg: a });
  }
  if (currentOverall != null) {
    timeline.push({ label: t('schoolExtras.currentTermShort'), avg: currentOverall, isCurrent: true });
  }

  return {
    currentOverall,
    lastReportOverall,
    lastReportTitle: latestReport?.title ?? null,
    overallDelta,
    bySubject,
    timeline,
  };
}

/* ------------------------------------------------------------------ Pack Hints & Pruning */

export function setPackHint(subjectId: string, hint: string): void {
  const clean = hint.trim();
  schoolExtrasStore.set((s) => {
    const next = { ...s.packHints };
    if (clean) next[subjectId] = clean;
    else delete next[subjectId];
    return { ...s, packHints: next };
  });
}

export function packCheckKey(memberId: string, ymd: string): string {
  return `${memberId}|${ymd}`;
}

export function togglePackChecked(memberId: string, ymd: string, itemId: string, today = new Date()): void {
  if (!memberId || !YMD_RE.test(ymd) || !itemId) return;
  const cutoff = dayKey(addDays(today, -14));
  schoolExtrasStore.set((s) => {
    const next: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(s.packChecked ?? {})) {
      const d = k.split('|')[1] ?? '';
      if (!YMD_RE.test(d) || d >= cutoff) next[k] = v;
    }
    const key = packCheckKey(memberId, ymd);
    const cur = next[key] ?? [];
    const updated = cur.includes(itemId) ? cur.filter((x) => x !== itemId) : [...cur, itemId];
    if (updated.length) next[key] = updated;
    else delete next[key];
    return { ...s, packChecked: Object.keys(next).length ? next : undefined };
  });
}

export function upsertSchoolDayOverride(override: Omit<SchoolDayOverride, 'id'> & { id?: string }): void {
  const clean = parseDayOverride({ ...override, id: override.id ?? `${override.memberId}:${override.date}` });
  schoolExtrasStore.set((s) => {
    const list = (s.dayOverrides ?? []).filter(
      (x) => !(x.memberId === override.memberId && x.date === override.date) && x.id !== override.id,
    );
    if (!clean) return { ...s, dayOverrides: list.length ? list : undefined };
    return { ...s, dayOverrides: [...list, clean].sort((a, b) => a.date.localeCompare(b.date)) };
  });
}

export function removeSchoolDayOverride(memberId: string, date: string): void {
  schoolExtrasStore.set((s) => {
    const list = (s.dayOverrides ?? []).filter((x) => !(x.memberId === memberId && x.date === date));
    return { ...s, dayOverrides: list.length ? list : undefined };
  });
}

export function pruneSchoolExtrasMember(memberId: string): void {
  schoolExtrasStore.set((s) => ({
    ...s,
    supplies: s.supplies.map((x) => (x.memberId === memberId ? { ...x, memberId: undefined } : x)),
    exams: s.exams.map((x) => (x.memberId === memberId ? { ...x, memberId: undefined } : x)),
    homework: s.homework.map((x) => (x.memberId === memberId ? { ...x, memberId: undefined } : x)),
    teachers: s.teachers.filter((x) => x.memberId !== memberId),
    grades: s.grades.filter((x) => x.memberId !== memberId),
    reportCards: s.reportCards.filter((x) => x.memberId !== memberId),
    dayOverrides: (s.dayOverrides ?? []).filter((x) => x.memberId !== memberId),
  }));
}

export function useSchoolExtras() {
  const state = usePersisted(schoolExtrasStore);
  return {
    ...state,
    addSupply: addSchoolSupply,
    toggleSupply: toggleSchoolSupply,
    removeSupply: removeSchoolSupply,
    clearNeededSupplies: clearNeededSchoolSupplies,
    setSyncSuppliesToShopping,
    addExam: addSchoolExam,
    updateExam: updateSchoolExam,
    toggleStudySession,
    togglePresentationStep,
    setExamGrade,
    removeExam: removeSchoolExam,
    addHomework: addSchoolHomework,
    toggleHomework: toggleSchoolHomework,
    removeHomework: removeSchoolHomework,
    upsertTeacher: upsertSchoolTeacher,
    toggleClassTeacher,
    removeTeacher: removeSchoolTeacher,
    addGrade: addSchoolGrade,
    removeGrade: removeSchoolGrade,
    upsertReportCard,
    removeReportCard,
    setPackHint,
    togglePackChecked,
    upsertDayOverride: upsertSchoolDayOverride,
    removeDayOverride: removeSchoolDayOverride,
  };
}

/** Returns unique packing hints for a list of subject IDs on a school day. */
export function packHintsForSubjects(subjectIds: readonly (string | null | undefined)[], packHints: Record<string, string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of subjectIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const hint = packHints[id];
    if (hint) out.push(hint);
  }
  return out;
}

/* ------------------------------------------------------------------ Calendar Integration */

/** Expands exams, presentations, study-plan sessions, and opt-in homework into Calendar events. */
export function expandSchoolEvents(state: Pick<SchoolExtrasState, 'exams' | 'homework'>, range: DateRange): CalEvent[] {
  const calName = t('nav.timetable');
  const out: CalEvent[] = [];

  for (const ex of state.exams) {
    const [y, m, d] = ex.date.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    const icon = ex.kind === 'presentation' ? '🎤' : '📝';
    if (end > range.start && start < range.end) {
      out.push({
        key: `school-exam:${ex.id}`,
        title: `${icon} ${ex.title}`,
        start,
        end,
        allDay: true,
        notes: ex.notes,
        calendarName: calName,
        sourceModuleId: 'timetable',
        memberIds: ex.memberId ? [ex.memberId] : [],
      });
    }

    // Study plan timed blocks
    if (ex.studyPlan) {
      for (const slot of ex.studyPlan.sessions) {
        const [sy, sm, sd] = slot.date.split('-').map(Number);
        const [hh, mm] = slot.time.split(':').map(Number);
        const sStart = new Date(sy, sm - 1, sd, hh, mm);
        const sEnd = new Date(sStart.getTime() + slot.durationMin * 60_000);
        if (sEnd <= range.start || sStart >= range.end) continue;
        const prefix = slot.done ? '✓ 📖' : '📖';
        out.push({
          key: `school-study:${ex.id}:${slot.id}`,
          title: `${prefix} ${t('schoolExtras.calendarStudyTitle', { title: ex.title })}`,
          start: sStart,
          end: sEnd,
          allDay: false,
          notes: slot.topic || ex.notes,
          calendarName: calName,
          sourceModuleId: 'timetable',
          memberIds: ex.memberId ? [ex.memberId] : [],
        });
      }
    }
  }

  for (const hw of state.homework) {
    if (!hw.showInCalendar || hw.done) continue;
    const [y, m, d] = hw.dueDate.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `school-hw:${hw.id}`,
      title: `📚 ${hw.title}`,
      start,
      end,
      allDay: true,
      notes: hw.notes,
      calendarName: calName,
      sourceModuleId: 'timetable',
      memberIds: hw.memberId ? [hw.memberId] : [],
    });
  }

  return out;
}

/** Kept as an alias for existing callers/tests. */
export function expandSchoolExams(exams: SchoolExam[], range: DateRange): CalEvent[] {
  return expandSchoolEvents({ exams, homework: [] }, range);
}

const NO_HOMEWORK: SchoolHomework[] = [];
let calendarData: { members: Member[]; exams: SchoolExam[]; homework: SchoolHomework[] } | undefined;
function schoolCalendarSnapshot() {
  const { enabledFeatures, homeworkInCalendar } = schoolSettingsStore.get();
  if (!enabledFeatures.tasks) return null;
  const { members } = configStore.get();
  const { exams, homework: all } = schoolExtrasStore.get();
  const homework = homeworkInCalendar ? all : NO_HOMEWORK;
  if (calendarData?.members !== members || calendarData.exams !== exams || calendarData.homework !== homework) {
    calendarData = { members, exams, homework };
  }
  return calendarData;
}
registerCalendarProvider({
  moduleId: 'timetable',
  subscribe: (fn) => {
    const offs = [schoolExtrasStore.subscribe(fn), schoolSettingsStore.subscribe(fn), configStore.subscribe(fn)];
    return () => offs.forEach((off) => off());
  },
  getSnapshot: schoolCalendarSnapshot,
  expand: (range) => {
    const data = schoolCalendarSnapshot();
    if (!data) return [];
    const participants = new Set(data.members.filter((m) => m.timetable).map((m) => m.id));
    if (!participants.size) return [];
    const visible = (item: { memberId?: string }) => !item.memberId || participants.has(item.memberId);
    return expandSchoolEvents({ exams: data.exams.filter(visible), homework: data.homework.filter(visible) }, range);
  },
});

// Register School supplies & custom "School" category with the generic Shopping collector
registerShoppingCatalogProvider({
  moduleId: 'timetable',
  subscribe: (fn) => schoolExtrasStore.subscribe(fn),
  getSnapshot: () => {
    const s = schoolExtrasStore.get();
    return `${s.supplies.length}:${s.supplies.map((x) => `${x.id}:${x.status}`).join(',')}:${s.syncSuppliesToShopping ? 1 : 0}`;
  },
  getCategories: (): ExternalShoppingCategory[] => [
    {
      id: 'school',
      label: t('schoolExtras.shoppingCategoryLabel'),
      short: t('schoolExtras.shoppingCategoryShort'),
      icon: '🎒',
      color: '#4f46e5',
      sourceModuleId: 'timetable',
    },
  ],
  getItems: () =>
    schoolExtrasStore
      .get()
      .supplies.filter((s) => s.status === 'needed')
      .map((s) => ({
        id: schoolShoppingItemId(s.id),
        name: s.detail ? `${s.name} (${s.detail})` : s.name,
        emoji: supplyEmojiFor(s.name),
        cat: 'school',
        sourceModuleId: 'timetable' as const,
      })),
});
