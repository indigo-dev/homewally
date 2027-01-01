import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange, Member } from '../types';
import { configStore } from './config';
import { addDays, dayKey, startOfDay } from './dates';
import { healthPins } from './healthPin';
import { demoId, uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureEnabled, normalizeFeatureOrder, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

export const ALLERGY_SEVERITIES = ['mild', 'moderate', 'severe'] as const;
export type AllergySeverity = (typeof ALLERGY_SEVERITIES)[number];

export const DOCTOR_SPECIALTIES = ['gp', 'dentist', 'pediatric', 'eye', 'skin', 'ent', 'ortho', 'gynUro', 'specialist'] as const;
export type DoctorSpecialty = (typeof DOCTOR_SPECIALTIES)[number];

export const SPECIALTY_ICON: Record<DoctorSpecialty, string> = {
  gp: '🩺',
  dentist: '🦷',
  pediatric: '🧸',
  eye: '👁️',
  skin: '🧴',
  ent: '👂',
  ortho: '🦴',
  gynUro: '🏥',
  specialist: '➕',
};

export const HEALTH_FEATURES = ['overview', 'vaccines', 'appointments'] as const;
export type HealthFeatureId = (typeof HEALTH_FEATURES)[number];

export const isBasicHealthFeature = (id: HealthFeatureId) => id === 'overview';

export interface HealthProfile {
  memberId: string;
  bloodType?: BloodType;
  insurance?: string;
  insuranceNumber?: string;
  gpName?: string;
  gpPhone?: string;
  emergencyContact?: string;
  organDonor?: 'yes' | 'no' | 'unset';
  notes?: string;
  /** Blood type, allergies, GP and emergency contact may be seen without opening the record. */
  emergencyOpen?: boolean;
}

export type HealthDatePrecision = 'day' | 'year';

/** An earlier dose. `until` is the reminder that belonged to it. */
export interface HealthDose {
  date: string;
  precision?: 'year';
  until?: string;
  aptId?: string;
}

/** A checkup that took place. `dueBefore` lets the step be taken back. */
export interface HealthVisit {
  id: string;
  date: string;
  precision?: 'year';
  aptId?: string;
  dueBefore?: string;
}

/** Everyone may see it (`true`), only the person (`false`), or nobody has decided yet, which counts as private. */
type HealthShared = { shared?: boolean };

export interface HealthVaccine extends HealthShared {
  id: string;
  memberId: string;
  name: string;
  /** YYYY-MM-DD date of last vaccination (YYYY-01-01 when datePrecision === 'year') */
  lastDate: string;
  /** 'year' when only the vaccination year is known for historical records */
  datePrecision?: 'day' | 'year';
  /** Optional YYYY-MM-DD reminder; absence says nothing about immunity. */
  validUntil?: string;
  /** Optional booster cadence in years (used when logging a booster) */
  boosterYears?: number;
  /** earlier doses, oldest first */
  history?: HealthDose[];
  /** the appointment that led to the last dose */
  aptId?: string;
  notes?: string;
  createdAt: number;
}

export interface HealthAllergy {
  id: string;
  memberId: string;
  name: string;
  kind: 'allergy' | 'intolerance';
  severity: AllergySeverity;
  reaction?: string;
  createdAt: number;
}

export interface HealthCondition {
  id: string;
  memberId: string;
  name: string;
  sinceYear?: string;
  doctor?: string;
  notes?: string;
  createdAt: number;
}

export interface HealthCheckup extends HealthShared {
  id: string;
  memberId: string;
  title: string;
  specialty: DoctorSpecialty;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  /** Recurring interval in months (e.g. 6, 12, 24, 36) */
  intervalMonths: number;
  /** earlier visits, oldest first */
  visits?: HealthVisit[];
  doctor?: string;
  phone?: string;
  notes?: string;
  createdAt: number;
}

export interface HealthAppointment extends HealthShared {
  id: string;
  memberId: string;
  title: string;
  specialty: DoctorSpecialty;
  /** YYYY-MM-DD */
  date: string;
  /** Optional HH:MM */
  time?: string;
  /** checkups and vaccines this visit is for */
  careIds?: string[];
  doctor?: string;
  phone?: string;
  location?: string;
  notes?: string;
  done?: boolean;
  createdAt: number;
}

export interface HealthState {
  profiles: Record<string, HealthProfile>;
  vaccines: HealthVaccine[];
  allergies: HealthAllergy[];
  conditions: HealthCondition[];
  checkups: HealthCheckup[];
  appointments: HealthAppointment[];
}

export interface HealthSettings {
  showInCalendar: boolean;
  featureOrder: HealthFeatureId[];
  enabledFeatures: Record<HealthFeatureId, boolean>;
}

export interface VaccinePreset {
  id: string;
  de: string;
  en: string;
  boosterYears?: number;
}

export const VACCINE_PRESETS: readonly VaccinePreset[] = [
  { id: 'tetanus', de: 'Tetanus / Diphtherie / Keuchhusten', en: 'Tetanus / Diphtheria / Pertussis (Tdap)', boosterYears: 10 },
  { id: 'fsme', de: 'FSME (Zecken)', en: 'TBE (Tick-borne encephalitis)', boosterYears: 5 },
  { id: 'flu', de: 'Grippe (Influenza)', en: 'Seasonal Flu (Influenza)', boosterYears: 1 },
  { id: 'covid', de: 'COVID-19', en: 'COVID-19', boosterYears: 1 },
  { id: 'mmr', de: 'Masern / Mumps / Röteln (MMR)', en: 'Measles / Mumps / Rubella (MMR)' },
  { id: 'polio', de: 'Polio (Kinderlähmung)', en: 'Polio', boosterYears: 10 },
  { id: 'hep', de: 'Hepatitis A / B', en: 'Hepatitis A / B', boosterYears: 10 },
  { id: 'hpv', de: 'HPV', en: 'HPV' },
  { id: 'pneumo', de: 'Pneumokokken', en: 'Pneumococcal', boosterYears: 6 },
];

export interface CheckupPreset {
  id: string;
  de: string;
  en: string;
  specialty: DoctorSpecialty;
  intervalMonths: number;
}

export const CHECKUP_PRESETS: readonly CheckupPreset[] = [
  { id: 'dentist', de: 'Zahnarzt-Kontrolle', en: 'Dental checkup', specialty: 'dentist', intervalMonths: 6 },
  { id: 'dentalCleaning', de: 'Zahnreinigung & Prophylaxe', en: 'Dental cleaning & prophylaxis', specialty: 'dentist', intervalMonths: 12 },
  { id: 'checkup35', de: 'Gesundheits-Check-up (Hausarzt)', en: 'General health checkup (GP)', specialty: 'gp', intervalMonths: 36 },
  { id: 'skin', de: 'Hautkrebs-Screening', en: 'Skin cancer screening', specialty: 'skin', intervalMonths: 24 },
  { id: 'eye', de: 'Augenarzt-Vorsorge', en: 'Eye exam', specialty: 'eye', intervalMonths: 24 },
  { id: 'gynUro', de: 'Vorsorge Gynäkologie / Urologie', en: 'Gynecology / Urology checkup', specialty: 'gynUro', intervalMonths: 12 },
  { id: 'pediatric', de: 'Kinder-Vorsorge (U-Untersuchung)', en: 'Pediatric well-child visit', specialty: 'pediatric', intervalMonths: 12 },
];

/** Specialties that say something about a person start private, everyday ones are open to the family. */
const PRIVATE_SPECIALTIES: readonly DoctorSpecialty[] = ['gynUro', 'specialist'];
const PRIVATE_VACCINES: readonly string[] = ['hep', 'hpv'];
export const startsShared = (specialty: DoctorSpecialty) => !PRIVATE_SPECIALTIES.includes(specialty);
/** Only the usual vaccinations are open; anything typed in freely starts private. */
export const vaccineStartsShared = (name: string) =>
  VACCINE_PRESETS.some((p) => (p.de === name || p.en === name) && !PRIVATE_VACCINES.includes(p.id));

const DATA_KEY = 'fc.health';
const SETTINGS_KEY = 'fc.health.settings';
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

export function parseHealthYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addHealthMonths(date: Date, months: number): Date {
  const targetMonth = date.getMonth() + months;
  const year = date.getFullYear() + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(date.getDate(), lastDay));
}

export function healthDaysUntil(ymd: string, today: Date): number {
  return Math.round((parseHealthYmd(ymd).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

export type VaccineStatus = 'expired' | 'soon' | 'valid' | 'unscheduled';

export function vaccineStatus(v: Pick<HealthVaccine, 'validUntil'>, today: Date): { status: VaccineStatus; daysLeft?: number } {
  if (!v.validUntil) return { status: 'unscheduled' };
  const daysLeft = healthDaysUntil(v.validUntil, today);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft <= 90) return { status: 'soon', daysLeft };
  return { status: 'valid', daysLeft };
}

export function formatHealthRemaining(days: number): string {
  if (days < 0) return t('health.overdueDays', { n: Math.abs(days) });
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  if (days <= 45) return t('health.inDays', { n: days });
  const months = Math.round(days / 30.4);
  if (months < 18) return t('health.inMonths', { n: months });
  return t('health.inYears', { n: Math.round(days / 365.25) });
}

const clean = (v: unknown, max = 140): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().slice(0, max);
  return s || undefined;
};

const HISTORY_MAX = 60;
const sharedOf = (v: unknown) => (typeof v === 'boolean' ? { shared: v } : {});
const ymdOf = (v: unknown) => (typeof v === 'string' && YMD_RE.test(v) ? v : undefined);

function parseDose(raw: unknown): HealthDose | null {
  if (!isRecord(raw)) return null;
  const date = ymdOf(raw.date);
  if (!date) return null;
  const until = ymdOf(raw.until);
  const aptId = clean(raw.aptId, 96);
  return { date, ...(raw.precision === 'year' ? { precision: 'year' } : {}), ...(until ? { until } : {}), ...(aptId ? { aptId } : {}) };
}

function parseVisit(raw: unknown): HealthVisit | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const date = ymdOf(raw.date);
  if (!date) return null;
  const dueBefore = ymdOf(raw.dueBefore);
  const aptId = clean(raw.aptId, 96);
  return {
    id: raw.id,
    date,
    ...(raw.precision === 'year' ? { precision: 'year' } : {}),
    ...(aptId ? { aptId } : {}),
    ...(dueBefore ? { dueBefore } : {}),
  };
}

function parseList<T extends { date: string }>(raw: unknown, parse: (v: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parse)
    .filter((x): x is T => x !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-HISTORY_MAX);
}

function parseProfile(memberId: string, raw: unknown): HealthProfile | null {
  if (!isRecord(raw) || !memberId) return null;
  const bloodType = BLOOD_TYPES.includes(raw.bloodType as BloodType) ? (raw.bloodType as BloodType) : undefined;
  const organDonor = raw.organDonor === 'yes' || raw.organDonor === 'no' || raw.organDonor === 'unset' ? raw.organDonor : undefined;
  return {
    memberId,
    ...(bloodType ? { bloodType } : {}),
    ...(clean(raw.insurance, 100) ? { insurance: clean(raw.insurance, 100) } : {}),
    ...(clean(raw.insuranceNumber, 60) ? { insuranceNumber: clean(raw.insuranceNumber, 60) } : {}),
    ...(clean(raw.gpName, 100) ? { gpName: clean(raw.gpName, 100) } : {}),
    ...(clean(raw.gpPhone, 50) ? { gpPhone: clean(raw.gpPhone, 50) } : {}),
    ...(clean(raw.emergencyContact, 120) ? { emergencyContact: clean(raw.emergencyContact, 120) } : {}),
    ...(organDonor && organDonor !== 'unset' ? { organDonor } : {}),
    ...(clean(raw.notes, 300) ? { notes: clean(raw.notes, 300) } : {}),
    ...(raw.emergencyOpen === true ? { emergencyOpen: true } : {}),
  };
}

function parseVaccine(raw: unknown): HealthVaccine | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = clean(raw.memberId, 96);
  const name = clean(raw.name, 120);
  if (!memberId || !name || typeof raw.lastDate !== 'string' || !YMD_RE.test(raw.lastDate)) return null;
  const boosterYears =
    typeof raw.boosterYears === 'number' && Number.isFinite(raw.boosterYears) && raw.boosterYears > 0
      ? Math.min(30, Math.round(raw.boosterYears))
      : undefined;
  const history = parseList(raw.history, parseDose);
  const aptId = clean(raw.aptId, 96);
  return {
    id: raw.id,
    memberId,
    name,
    lastDate: raw.lastDate,
    ...(raw.datePrecision === 'year' ? { datePrecision: 'year' as const } : {}),
    ...(typeof raw.validUntil === 'string' && YMD_RE.test(raw.validUntil) ? { validUntil: raw.validUntil } : {}),
    ...(boosterYears ? { boosterYears } : {}),
    ...(history.length ? { history } : {}),
    ...(aptId ? { aptId } : {}),
    ...sharedOf(raw.shared),
    ...(clean(raw.notes, 240) ? { notes: clean(raw.notes, 240) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseAllergy(raw: unknown): HealthAllergy | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = clean(raw.memberId, 96);
  const name = clean(raw.name, 100);
  if (!memberId || !name) return null;
  const kind = raw.kind === 'intolerance' ? 'intolerance' : 'allergy';
  const severity: AllergySeverity = ALLERGY_SEVERITIES.includes(raw.severity as AllergySeverity)
    ? (raw.severity as AllergySeverity)
    : 'moderate';
  return {
    id: raw.id,
    memberId,
    name,
    kind,
    severity,
    ...(clean(raw.reaction, 200) ? { reaction: clean(raw.reaction, 200) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseCondition(raw: unknown): HealthCondition | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = clean(raw.memberId, 96);
  const name = clean(raw.name, 120);
  if (!memberId || !name) return null;
  return {
    id: raw.id,
    memberId,
    name,
    ...(clean(raw.sinceYear, 20) ? { sinceYear: clean(raw.sinceYear, 20) } : {}),
    ...(clean(raw.doctor, 100) ? { doctor: clean(raw.doctor, 100) } : {}),
    ...(clean(raw.notes, 280) ? { notes: clean(raw.notes, 280) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseCheckup(raw: unknown): HealthCheckup | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = clean(raw.memberId, 96);
  const title = clean(raw.title, 120);
  if (!memberId || !title || typeof raw.dueDate !== 'string' || !YMD_RE.test(raw.dueDate)) return null;
  const specialty: DoctorSpecialty = DOCTOR_SPECIALTIES.includes(raw.specialty as DoctorSpecialty)
    ? (raw.specialty as DoctorSpecialty)
    : 'gp';
  const intervalMonths =
    typeof raw.intervalMonths === 'number' && Number.isFinite(raw.intervalMonths)
      ? Math.max(1, Math.min(120, Math.round(raw.intervalMonths)))
      : 12;
  const visits = parseList(raw.visits, parseVisit);
  return {
    id: raw.id,
    memberId,
    title,
    specialty,
    dueDate: raw.dueDate,
    intervalMonths,
    ...(visits.length ? { visits } : {}),
    ...sharedOf(raw.shared),
    ...(clean(raw.doctor, 100) ? { doctor: clean(raw.doctor, 100) } : {}),
    ...(clean(raw.phone, 50) ? { phone: clean(raw.phone, 50) } : {}),
    ...(clean(raw.notes, 240) ? { notes: clean(raw.notes, 240) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseAppointment(raw: unknown): HealthAppointment | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const memberId = clean(raw.memberId, 96);
  const title = clean(raw.title, 120);
  if (!memberId || !title || typeof raw.date !== 'string' || !YMD_RE.test(raw.date)) return null;
  const specialty: DoctorSpecialty = DOCTOR_SPECIALTIES.includes(raw.specialty as DoctorSpecialty)
    ? (raw.specialty as DoctorSpecialty)
    : 'gp';
  const careIds = Array.isArray(raw.careIds)
    ? [...new Set(raw.careIds.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, 20)
    : [];
  return {
    id: raw.id,
    memberId,
    title,
    specialty,
    date: raw.date,
    ...(careIds.length ? { careIds } : {}),
    ...sharedOf(raw.shared),
    ...(clean(raw.phone, 50) ? { phone: clean(raw.phone, 50) } : {}),
    ...(typeof raw.time === 'string' && HM_RE.test(raw.time) ? { time: raw.time } : {}),
    ...(clean(raw.doctor, 100) ? { doctor: clean(raw.doctor, 100) } : {}),
    ...(clean(raw.location, 120) ? { location: clean(raw.location, 120) } : {}),
    ...(clean(raw.notes, 280) ? { notes: clean(raw.notes, 280) } : {}),
    ...(raw.done === true ? { done: true } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export function parseHealthState(raw: unknown): HealthState {
  const r = isRecord(raw) ? raw : {};
  const profiles: Record<string, HealthProfile> = {};
  if (isRecord(r.profiles)) {
    for (const [k, v] of Object.entries(r.profiles)) {
      const p = parseProfile(k, v);
      if (p) profiles[k] = p;
    }
  }
  return {
    profiles,
    vaccines: Array.isArray(r.vaccines) ? r.vaccines.map(parseVaccine).filter((x): x is HealthVaccine => x !== null) : [],
    allergies: Array.isArray(r.allergies) ? r.allergies.map(parseAllergy).filter((x): x is HealthAllergy => x !== null) : [],
    conditions: Array.isArray(r.conditions) ? r.conditions.map(parseCondition).filter((x): x is HealthCondition => x !== null) : [],
    checkups: Array.isArray(r.checkups) ? r.checkups.map(parseCheckup).filter((x): x is HealthCheckup => x !== null) : [],
    appointments: Array.isArray(r.appointments)
      ? r.appointments.map(parseAppointment).filter((x): x is HealthAppointment => x !== null)
      : [],
  };
}

export const DEFAULT_HEALTH_ENABLED: Record<HealthFeatureId, boolean> = {
  overview: true,
  vaccines: true,
  appointments: true,
};

function normalizeHealthOrder(raw: unknown): HealthFeatureId[] {
  return normalizeFeatureOrder(raw, HEALTH_FEATURES);
}

export function parseHealthSettings(raw: unknown): HealthSettings {
  const r = isRecord(raw) ? raw : {};
  return {
    showInCalendar: typeof r.showInCalendar === 'boolean' ? r.showInCalendar : true,
    featureOrder: normalizeHealthOrder(r.featureOrder),
    enabledFeatures: normalizeFeatureEnabled(r.enabledFeatures, HEALTH_FEATURES, DEFAULT_HEALTH_ENABLED, isBasicHealthFeature),
  };
}

export const healthStore = persisted<HealthState>(DATA_KEY, parseHealthState);
export const healthSettingsStore = persisted<HealthSettings>(SETTINGS_KEY, parseHealthSettings);

export const isHealthFeatureEnabled = (s: HealthSettings, id: HealthFeatureId) => isBasicHealthFeature(id) || s.enabledFeatures[id];

export function visibleHealthFeatures(s: HealthSettings): HealthFeatureId[] {
  const list = s.featureOrder.filter((id) => isHealthFeatureEnabled(s, id));
  return list.length > 0 ? list : ['overview'];
}

export function healthFeatureOrderOf(s: HealthSettings): HealthFeatureId[] {
  return normalizeHealthOrder(s.featureOrder);
}

export function updateHealthSettings(patch: Partial<HealthSettings>): void {
  healthSettingsStore.set((cur) =>
    parseHealthSettings({
      ...cur,
      ...patch,
      enabledFeatures: patch.enabledFeatures ? { ...cur.enabledFeatures, ...patch.enabledFeatures } : cur.enabledFeatures,
    }),
  );
}

export function setHealthFeatureEnabled(id: HealthFeatureId, enabled: boolean): void {
  if (isBasicHealthFeature(id)) return;
  healthSettingsStore.set((cur) => ({
    ...cur,
    enabledFeatures: { ...cur.enabledFeatures, [id]: enabled },
  }));
}

export function moveHealthFeatureInOrder(id: HealthFeatureId, by: -1 | 1): void {
  healthSettingsStore.set((cur) => {
    const next = reorderFeatureBy(normalizeHealthOrder(cur.featureOrder), id, by);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

export function moveHealthFeatureToIndex(id: HealthFeatureId, toIndex: number): void {
  healthSettingsStore.set((cur) => {
    const next = reorderFeatureToIndex(normalizeHealthOrder(cur.featureOrder), id, toIndex);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

/* ------------------------------------------------------------------ CRUD Mutations */

/** Without empty fields: the family sync only takes values. */
const compact = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;

export function upsertHealthProfile(profile: HealthProfile): void {
  healthStore.set((cur) => ({
    ...cur,
    profiles: { ...cur.profiles, [profile.memberId]: compact(profile) },
  }));
}

export function upsertHealthVaccine(draft: Omit<HealthVaccine, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): HealthVaccine {
  const saved: HealthVaccine = compact({
    ...draft,
    id: draft.id ?? uid(),
    name: draft.name.trim(),
    createdAt: draft.createdAt ?? Date.now(),
  });
  healthStore.set((cur) => ({
    ...cur,
    vaccines: cur.vaccines.some((v) => v.id === saved.id)
      ? cur.vaccines.map((v) => (v.id === saved.id ? compact({ ...saved, history: v.history, aptId: v.aptId }) : v))
      : [...cur.vaccines, saved],
  }));
  return saved;
}

/** The new dose; the one before stays in the history. */
export function boosterDraft(v: HealthVaccine, date: Date, precision?: 'year'): HealthVaccine {
  const { aptId, datePrecision, validUntil, ...rest } = v;
  const before: HealthDose = {
    date: v.lastDate,
    ...(datePrecision === 'year' ? { precision: 'year' } : {}),
    ...(validUntil ? { until: validUntil } : {}),
    ...(aptId ? { aptId } : {}),
  };
  return {
    ...rest,
    lastDate: dayKey(date),
    ...(precision ? { datePrecision: precision } : {}),
    ...(v.boosterYears ? { validUntil: dayKey(addHealthMonths(date, v.boosterYears * 12)) } : {}),
    history: [...(v.history ?? []), before].sort((a, b) => a.date.localeCompare(b.date)).slice(-HISTORY_MAX),
  };
}

/** Records a dose, also an older one that was forgotten. The returned function takes exactly this dose back. */
export function boostHealthVaccine(id: string, date = new Date(), precision?: 'year'): () => void {
  const key = dayKey(date);
  let older = false;
  healthStore.set((cur) => ({
    ...cur,
    vaccines: cur.vaccines.map((v) => {
      if (v.id !== id) return v;
      older = key < v.lastDate;
      if (!older) return boosterDraft(v, date, precision);
      const dose: HealthDose = { date: key, ...(precision ? { precision } : {}) };
      return { ...v, history: [...(v.history ?? []), dose].sort((a, b) => a.date.localeCompare(b.date)).slice(-HISTORY_MAX) };
    }),
  }));
  return () => removeHealthDose(id, key);
}

/** Removes one dose. If it was the last one, the one before counts again; a single dose is the entry itself and stays. */
export function removeHealthDose(id: string, date: string): void {
  healthStore.set((cur) => ({
    ...cur,
    vaccines: cur.vaccines.map((v) => {
      if (v.id !== id) return v;
      if (v.lastDate === date) return withoutLastDose(v);
      const i = v.history?.findIndex((d) => d.date === date) ?? -1;
      if (i < 0) return v;
      const { history, ...rest } = v;
      const left = history!.filter((_d, k) => k !== i);
      return { ...rest, ...(left.length ? { history: left } : {}) };
    }),
  }));
}

export function removeHealthVaccine(id: string): void {
  healthStore.set((cur) => ({ ...cur, vaccines: cur.vaccines.filter((v) => v.id !== id) }));
}

export function upsertHealthAllergy(draft: Omit<HealthAllergy, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): HealthAllergy {
  const saved: HealthAllergy = { ...draft, id: draft.id ?? uid(), name: draft.name.trim(), createdAt: draft.createdAt ?? Date.now() };
  healthStore.set((cur) => ({
    ...cur,
    allergies: cur.allergies.some((a) => a.id === saved.id)
      ? cur.allergies.map((a) => (a.id === saved.id ? saved : a))
      : [...cur.allergies, saved],
  }));
  return saved;
}

export function removeHealthAllergy(id: string): void {
  healthStore.set((cur) => ({ ...cur, allergies: cur.allergies.filter((a) => a.id !== id) }));
}

export function upsertHealthCondition(
  draft: Omit<HealthCondition, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): HealthCondition {
  const saved: HealthCondition = { ...draft, id: draft.id ?? uid(), name: draft.name.trim(), createdAt: draft.createdAt ?? Date.now() };
  healthStore.set((cur) => ({
    ...cur,
    conditions: cur.conditions.some((c) => c.id === saved.id)
      ? cur.conditions.map((c) => (c.id === saved.id ? saved : c))
      : [...cur.conditions, saved],
  }));
  return saved;
}

export function removeHealthCondition(id: string): void {
  healthStore.set((cur) => ({ ...cur, conditions: cur.conditions.filter((c) => c.id !== id) }));
}

export function upsertHealthCheckup(draft: Omit<HealthCheckup, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): HealthCheckup {
  const saved: HealthCheckup = compact({
    ...draft,
    id: draft.id ?? uid(),
    title: draft.title.trim(),
    createdAt: draft.createdAt ?? Date.now(),
  });
  healthStore.set((cur) => ({
    ...cur,
    checkups: cur.checkups.some((c) => c.id === saved.id)
      ? cur.checkups.map((c) => (c.id === saved.id ? compact({ ...saved, visits: c.visits }) : c))
      : [...cur.checkups, saved],
  }));
  return saved;
}

function visitedCheckup(c: HealthCheckup, date: Date, extra: Partial<HealthVisit> = {}): HealthCheckup {
  const day = startOfDay(date);
  const visit: HealthVisit = { ...extra, id: uid(), date: dayKey(day), dueBefore: c.dueDate };
  const visits = [...(c.visits ?? []), visit].sort((a, b) => a.date.localeCompare(b.date)).slice(-HISTORY_MAX);
  // An older visit entered later does not move the next date.
  const newest = visits[visits.length - 1] === visit;
  return { ...c, visits, dueDate: newest ? dayKey(addHealthMonths(day, c.intervalMonths)) : c.dueDate };
}

function withoutVisit(c: HealthCheckup, match: (v: HealthVisit) => boolean): HealthCheckup {
  const visits = c.visits ?? [];
  const i = visits.findIndex(match);
  if (i < 0) return c;
  const { visits: _, ...rest } = c;
  const left = visits.filter((_v, k) => k !== i);
  // Only the date that came from this visit goes back, not one that was chosen since.
  const counted = i === visits.length - 1 && c.dueDate === dayKey(addHealthMonths(parseHealthYmd(visits[i].date), c.intervalMonths));
  return { ...rest, ...(left.length ? { visits: left } : {}), dueDate: (counted && visits[i].dueBefore) || c.dueDate };
}

/** Records the visit and counts on from it. The returned function takes exactly this visit back. */
export function completeHealthCheckup(id: string, date = new Date(), precision?: 'year'): () => void {
  let visitId = '';
  healthStore.set((cur) => ({
    ...cur,
    checkups: cur.checkups.map((c) => {
      if (c.id !== id) return c;
      const before = new Set(c.visits?.map((v) => v.id));
      const next = visitedCheckup(c, date, precision ? { precision } : {});
      visitId = next.visits?.find((v) => !before.has(v.id))?.id ?? '';
      return next;
    }),
  }));
  return () => removeHealthVisit(id, visitId);
}

export function removeHealthVisit(checkupId: string, visitId: string): void {
  healthStore.set((cur) => ({
    ...cur,
    checkups: cur.checkups.map((c) => (c.id === checkupId ? withoutVisit(c, (v) => v.id === visitId) : c)),
  }));
}

export function removeHealthCheckup(id: string): void {
  healthStore.set((cur) => ({ ...cur, checkups: cur.checkups.filter((c) => c.id !== id) }));
}

export function upsertHealthAppointment(
  draft: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): HealthAppointment {
  const saved: HealthAppointment = compact({
    ...draft,
    id: draft.id ?? uid(),
    title: draft.title.trim(),
    createdAt: draft.createdAt ?? Date.now(),
  });
  healthStore.set((cur) => ({
    ...cur,
    appointments: cur.appointments.some((a) => a.id === saved.id)
      ? cur.appointments.map((a) => (a.id === saved.id ? saved : a))
      : [...cur.appointments, saved],
  }));
  return saved;
}

/**
 * "War da": the appointment is over, and every checkup and vaccine it was for counts on from that day.
 * Done again, everything goes back to how it was before the visit.
 */
export function toggleHealthAppointmentDone(id: string, today = new Date()): void {
  healthStore.set((cur) => {
    const apt = cur.appointments.find((a) => a.id === id);
    if (!apt) return cur;
    const forThis = (x: { id: string; memberId: string }) => x.memberId === apt.memberId && Boolean(apt.careIds?.includes(x.id));
    const appointments = cur.appointments.map((a) => (a.id === id ? { ...a, done: !a.done } : a));
    if (apt.done) {
      return {
        ...cur,
        appointments,
        checkups: cur.checkups.map((c) => (forThis(c) ? withoutVisit(c, (v) => v.aptId === id) : c)),
        vaccines: cur.vaccines.map((v) => (forThis(v) && v.aptId === id ? withoutLastDose(v) : v)),
      };
    }
    const planned = parseHealthYmd(apt.date);
    const day = planned > today ? startOfDay(today) : planned;
    return {
      ...cur,
      appointments,
      checkups: cur.checkups.map((c) => (forThis(c) ? visitedCheckup(c, day, { aptId: id }) : c)),
      vaccines: cur.vaccines.map((v) => (forThis(v) ? { ...boosterDraft(v, day), aptId: id } : v)),
    };
  });
}

function withoutLastDose(v: HealthVaccine): HealthVaccine {
  const before = v.history?.at(-1);
  if (!before) return v;
  const { history, aptId: _a, datePrecision: _p, validUntil: _u, ...rest } = v;
  const left = history!.slice(0, -1);
  return {
    ...rest,
    lastDate: before.date,
    ...(before.precision ? { datePrecision: before.precision } : {}),
    ...(before.until ? { validUntil: before.until } : {}),
    ...(before.aptId ? { aptId: before.aptId } : {}),
    ...(left.length ? { history: left } : {}),
  };
}

/** Older entries stay private until the person decides. `ids` are checkups, vaccines and appointments. */
export function setHealthShared(ids: ReadonlySet<string>, shared: boolean): void {
  const set = <T extends { id: string }>(list: T[]) => list.map((x) => (ids.has(x.id) ? { ...x, shared } : x));
  healthStore.set((cur) => ({
    ...cur,
    vaccines: set(cur.vaccines),
    checkups: set(cur.checkups),
    appointments: set(cur.appointments),
  }));
}

export function removeHealthAppointment(id: string): void {
  healthStore.set((cur) => ({ ...cur, appointments: cur.appointments.filter((a) => a.id !== id) }));
}

/** The records of the people `keep` accepts. */
export function healthOf(state: HealthState, keep: (memberId: string) => boolean): HealthState {
  const own = (x: { memberId: string }) => keep(x.memberId);
  return {
    profiles: Object.fromEntries(Object.entries(state.profiles).filter(([id]) => keep(id))),
    vaccines: state.vaccines.filter(own),
    allergies: state.allergies.filter(own),
    conditions: state.conditions.filter(own),
    checkups: state.checkups.filter(own),
    appointments: state.appointments.filter(own),
  };
}

export const healthPeople = (state: HealthState): Set<string> =>
  new Set([
    ...Object.keys(state.profiles),
    ...[state.vaccines, state.allergies, state.conditions, state.checkups, state.appointments].flat().map((x) => x.memberId),
  ]);

export function pruneHealthMember(memberId: string): void {
  healthStore.set((cur) => healthOf(cur, (id) => id !== memberId));
  healthPins.removePin(memberId);
}

/** Checkups and vaccines that already have an open appointment. They must not be announced twice. */
export function bookedCareIds(state: HealthState): ReadonlySet<string> {
  return new Set(state.appointments.filter((a) => !a.done).flatMap((a) => a.careIds ?? []));
}

/** On this device the record is closed and the entry was not released: no title, no doctor, no reason. */
export const isHealthHidden = (x: { memberId: string; shared?: boolean }) => x.shared !== true && healthPins.hasPin(x.memberId);

/** Ids in the order parent, child, parent, child; missing ones are left out. */
export function buildDemoHealth(memberIds: readonly string[], lang: 'de' | 'en', today = new Date()): HealthState {
  const base = startOfDay(today);
  const de = lang === 'de';
  const [m0 = demoId(), m1 = m0, m2, m3] = memberIds;
  const now = Date.now();
  const inDays = (n: number) => dayKey(addDays(base, n));
  const inMonths = (n: number) => dayKey(addHealthMonths(base, n));
  const visit = (months: number): HealthVisit => ({ id: demoId(), date: inMonths(months) });
  const vaccineName = (id: string) => VACCINE_PRESETS.find((p) => p.id === id)![lang];
  const checkupName = (id: string) => CHECKUP_PRESETS.find((p) => p.id === id)![lang];
  const gp = de ? 'Praxis Dr. Lindner' : 'Dr. Lindner Family Clinic';
  const dental = de ? 'Zahnarztpraxis Bergmann' : 'Bergmann Dental';
  const dentist = { doctor: dental, phone: '030 555 4410' };
  const control: HealthCheckup = {
    id: demoId(),
    memberId: m0,
    title: checkupName('dentist'),
    specialty: 'dentist',
    dueDate: inDays(14),
    intervalMonths: 6,
    visits: [visit(-18), visit(-12), visit(-6)],
    ...dentist,
    shared: true,
    createdAt: now - 6000,
  };
  const cleaning: HealthCheckup = {
    id: demoId(),
    memberId: m0,
    title: checkupName('dentalCleaning'),
    specialty: 'dentist',
    dueDate: inDays(28),
    intervalMonths: 12,
    visits: [visit(-24), visit(-12)],
    ...dentist,
    shared: true,
    createdAt: now - 5000,
  };
  const profiles: Record<string, HealthProfile> = {
    [m0]: {
      memberId: m0,
      bloodType: 'A+',
      insurance: 'TK',
      insuranceNumber: 'A123456780',
      gpName: gp,
      gpPhone: '030 555 8120',
      organDonor: 'yes',
      emergencyOpen: true,
    },
  };
  if (m1 !== m0) {
    profiles[m1] = {
      memberId: m1,
      bloodType: '0-',
      insurance: 'TK',
      gpName: gp,
      gpPhone: '030 555 8120',
      emergencyContact: de ? 'Oma Renate, 030 555 2203' : 'Grandma Renate, 030 555 2203',
      emergencyOpen: true,
    };
  }
  if (m2) profiles[m2] = { memberId: m2, bloodType: 'B+', gpName: gp, gpPhone: '030 555 8120' };
  return {
    profiles,
    vaccines: [
      {
        id: demoId(),
        memberId: m0,
        name: vaccineName('tetanus'),
        lastDate: inMonths(-118),
        validUntil: inDays(42),
        boosterYears: 10,
        history: [{ date: `${base.getFullYear() - 20}-01-01`, precision: 'year' }],
        shared: true,
        createdAt: now - 3000,
      },
      {
        id: demoId(),
        memberId: m0,
        name: vaccineName('fsme'),
        lastDate: inMonths(-24),
        validUntil: inMonths(36),
        boosterYears: 5,
        shared: true,
        createdAt: now - 2000,
      },
      { id: demoId(), memberId: m1, name: vaccineName('mmr'), lastDate: inMonths(-60), shared: true, createdAt: now - 1000 },
      ...(m1 === m0
        ? []
        : [
            {
              id: demoId(),
              memberId: m1,
              name: vaccineName('fsme'),
              lastDate: inMonths(-56),
              validUntil: inMonths(4),
              boosterYears: 5,
              shared: true,
              createdAt: now - 900,
            },
          ]),
    ],
    allergies: [
      {
        id: demoId(),
        memberId: m0,
        name: de ? 'Birkenpollen' : 'Birch pollen',
        kind: 'allergy',
        severity: 'moderate',
        reaction: de ? 'Heuschnupfen im Frühjahr' : 'Hay fever in spring',
        createdAt: now - 2000,
      },
      {
        id: demoId(),
        memberId: m1,
        name: de ? 'Laktose' : 'Lactose',
        kind: 'intolerance',
        severity: 'mild',
        createdAt: now - 1000,
      },
    ],
    conditions: [
      {
        id: demoId(),
        memberId: m0,
        name: de ? 'Leichtes Belastungsasthma' : 'Mild exercise-induced asthma',
        sinceYear: '2018',
        doctor: 'Dr. Lindner',
        createdAt: now - 1000,
      },
    ],
    checkups: [
      control,
      cleaning,
      {
        id: demoId(),
        memberId: m0,
        title: checkupName('eye'),
        specialty: 'eye',
        dueDate: inDays(-9),
        intervalMonths: 24,
        visits: [visit(-24)],
        shared: true,
        createdAt: now - 4000,
      },
      {
        id: demoId(),
        memberId: m0,
        title: checkupName('skin'),
        specialty: 'skin',
        dueDate: inMonths(9),
        intervalMonths: 24,
        visits: [visit(-15)],
        shared: false,
        createdAt: now - 3000,
      },
      {
        id: demoId(),
        memberId: m1,
        title: checkupName('dentist'),
        specialty: 'dentist',
        dueDate: inDays(20),
        intervalMonths: 6,
        visits: [visit(-6)],
        ...dentist,
        shared: true,
        createdAt: now - 1000,
      },
      ...(m2
        ? [
            {
              id: demoId(),
              memberId: m2,
              title: checkupName('gynUro'),
              specialty: 'gynUro' as const,
              dueDate: inDays(30),
              intervalMonths: 12,
              shared: false,
              createdAt: now - 800,
            },
          ]
        : []),
      ...(m3
        ? [
            {
              id: demoId(),
              memberId: m3,
              title: checkupName('eye'),
              specialty: 'eye' as const,
              dueDate: inMonths(5),
              intervalMonths: 24,
              visits: [visit(-19)],
              shared: true,
              createdAt: now - 700,
            },
          ]
        : []),
    ],
    appointments: [
      {
        id: demoId(),
        memberId: m0,
        title: de ? 'Zahnreinigung & Kontrolle' : 'Dental cleaning & checkup',
        specialty: 'dentist',
        date: inDays(6),
        time: '10:30',
        careIds: [control.id, cleaning.id],
        ...dentist,
        location: de ? 'Marktplatz 12' : '12 Market Sq',
        shared: true,
        createdAt: now - 1000,
      },
    ],
  };
}

export function useHealth() {
  const state = usePersisted(healthStore);
  const settings = usePersisted(healthSettingsStore);
  return {
    state,
    settings,
    upsertProfile: upsertHealthProfile,
    upsertVaccine: upsertHealthVaccine,
    removeVaccine: removeHealthVaccine,
    upsertAllergy: upsertHealthAllergy,
    removeAllergy: removeHealthAllergy,
    upsertCondition: upsertHealthCondition,
    removeCondition: removeHealthCondition,
    upsertCheckup: upsertHealthCheckup,
    removeCheckup: removeHealthCheckup,
    upsertAppointment: upsertHealthAppointment,
    removeAppointment: removeHealthAppointment,
    updateSettings: updateHealthSettings,
    setFeatureEnabled: setHealthFeatureEnabled,
    moveFeatureInOrder: moveHealthFeatureInOrder,
    moveFeatureToIndex: moveHealthFeatureToIndex,
  };
}

/* ------------------------------------------------------------------ Calendar Integration */

export function healthMembers(members: Member[], allowed?: readonly string[]) {
  return allowed ? members.filter((m) => allowed.includes(m.id)) : members;
}

export function expandHealthEvents(
  state: HealthState,
  settings: HealthSettings,
  range: DateRange,
  participants: ReadonlySet<string>,
): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const title = t('health.privateAppointment');
  const out: CalEvent[] = [];
  const booked = settings.enabledFeatures.appointments ? bookedCareIds(state) : new Set<string>();

  for (const apt of settings.enabledFeatures.appointments ? state.appointments : []) {
    if (!participants.has(apt.memberId) || apt.done || apt.date < startKey || apt.date >= endKey) continue;
    const baseDate = parseHealthYmd(apt.date);
    let start = baseDate;
    let end = addDays(baseDate, 1);
    let allDay = true;
    if (apt.time) {
      const [h, m] = apt.time.split(':').map(Number);
      start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m);
      end = new Date(start.getTime() + 45 * 60_000);
      allDay = false;
    }
    out.push({
      key: `health:apt:${apt.id}:${apt.date}`,
      title,
      start,
      end,
      allDay,
      sourceModuleId: 'health',
      appointment: true,
      memberIds: [],
    });
  }

  for (const chk of settings.enabledFeatures.appointments ? state.checkups : []) {
    if (booked.has(chk.id) || !participants.has(chk.memberId) || chk.dueDate < startKey || chk.dueDate >= endKey) continue;
    const start = parseHealthYmd(chk.dueDate);
    out.push({
      key: `health:chk:${chk.id}:${chk.dueDate}`,
      title,
      start,
      end: addDays(start, 1),
      allDay: true,
      sourceModuleId: 'health',
      memberIds: [],
    });
  }

  for (const vac of settings.enabledFeatures.vaccines ? state.vaccines : []) {
    if (booked.has(vac.id) || !participants.has(vac.memberId) || !vac.validUntil || vac.validUntil < startKey || vac.validUntil >= endKey)
      continue;
    const start = parseHealthYmd(vac.validUntil);
    out.push({
      key: `health:vac:${vac.id}:${vac.validUntil}`,
      title,
      start,
      end: addDays(start, 1),
      allDay: true,
      sourceModuleId: 'health',
      memberIds: [],
    });
  }

  return out;
}

let cachedCalSnap:
  { state: HealthState; settings: HealthSettings; members: Member[]; allowed?: string[]; participants: Set<string> } | undefined;
function getCalendarSnapshot() {
  const state = healthStore.get();
  const settings = healthSettingsStore.get();
  const { members } = configStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.health;
  if (
    cachedCalSnap?.state !== state ||
    cachedCalSnap.settings !== settings ||
    cachedCalSnap.members !== members ||
    cachedCalSnap.allowed !== allowed
  ) {
    cachedCalSnap = { state, settings, members, allowed, participants: new Set(healthMembers(members, allowed).map((m) => m.id)) };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'health',
  subscribe: (fn) => {
    const u1 = healthStore.subscribe(fn);
    const u2 = healthSettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    const u4 = configStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => {
    const { state, settings, participants } = getCalendarSnapshot();
    return expandHealthEvents(state, settings, range, participants);
  },
});
