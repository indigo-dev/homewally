import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange, Member } from '../types';
import { configStore } from './config';
import { addDays, dayKey, startOfDay } from './dates';
import { demoId, uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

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
}

export interface HealthVaccine {
  id: string;
  memberId: string;
  name: string;
  /** YYYY-MM-DD date of last vaccination */
  lastDate: string;
  /** Optional YYYY-MM-DD reminder; absence says nothing about immunity. */
  validUntil?: string;
  /** Optional booster cadence in years (used when logging a booster) */
  boosterYears?: number;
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

export interface HealthCheckup {
  id: string;
  memberId: string;
  title: string;
  specialty: DoctorSpecialty;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  /** Recurring interval in months (e.g. 6, 12, 24, 36) */
  intervalMonths: number;
  doctor?: string;
  notes?: string;
  createdAt: number;
}

export interface HealthAppointment {
  id: string;
  memberId: string;
  title: string;
  specialty: DoctorSpecialty;
  /** YYYY-MM-DD */
  date: string;
  /** Optional HH:MM */
  time?: string;
  doctor?: string;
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
  return {
    id: raw.id,
    memberId,
    name,
    lastDate: raw.lastDate,
    ...(typeof raw.validUntil === 'string' && YMD_RE.test(raw.validUntil) ? { validUntil: raw.validUntil } : {}),
    ...(boosterYears ? { boosterYears } : {}),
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
  return {
    id: raw.id,
    memberId,
    title,
    specialty,
    dueDate: raw.dueDate,
    intervalMonths,
    ...(clean(raw.doctor, 100) ? { doctor: clean(raw.doctor, 100) } : {}),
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
  return {
    id: raw.id,
    memberId,
    title,
    specialty,
    date: raw.date,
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
  const seen = new Set<HealthFeatureId>();
  const out: HealthFeatureId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (HEALTH_FEATURES.includes(item as HealthFeatureId) && !seen.has(item as HealthFeatureId)) {
        seen.add(item as HealthFeatureId);
        out.push(item as HealthFeatureId);
      }
    }
  }
  for (const id of HEALTH_FEATURES) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

export function parseHealthSettings(raw: unknown): HealthSettings {
  const r = isRecord(raw) ? raw : {};
  const enabled: Record<HealthFeatureId, boolean> = { ...DEFAULT_HEALTH_ENABLED };
  if (isRecord(r.enabledFeatures)) {
    for (const id of HEALTH_FEATURES) {
      if (isBasicHealthFeature(id)) enabled[id] = true;
      else if (typeof r.enabledFeatures[id] === 'boolean') enabled[id] = r.enabledFeatures[id];
    }
  }
  return {
    showInCalendar: typeof r.showInCalendar === 'boolean' ? r.showInCalendar : true,
    featureOrder: normalizeHealthOrder(r.featureOrder),
    enabledFeatures: enabled,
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
    const order = normalizeHealthOrder(cur.featureOrder);
    const from = order.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= order.length) return cur;
    const next = [...order];
    next.splice(from, 1);
    next.splice(to, 0, id);
    return { ...cur, featureOrder: next };
  });
}

export function moveHealthFeatureToIndex(id: HealthFeatureId, toIndex: number): void {
  healthSettingsStore.set((cur) => {
    const order = normalizeHealthOrder(cur.featureOrder);
    const from = order.indexOf(id);
    const clamped = Math.max(0, Math.min(order.length - 1, toIndex));
    if (from < 0 || from === clamped) return cur;
    const next = [...order];
    next.splice(from, 1);
    next.splice(clamped, 0, id);
    return { ...cur, featureOrder: next };
  });
}

/* ------------------------------------------------------------------ CRUD Mutations */

export function upsertHealthProfile(profile: HealthProfile): void {
  healthStore.set((cur) => ({
    ...cur,
    profiles: { ...cur.profiles, [profile.memberId]: profile },
  }));
}

export function upsertHealthVaccine(draft: Omit<HealthVaccine, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): HealthVaccine {
  const saved: HealthVaccine = { ...draft, id: draft.id ?? uid(), name: draft.name.trim(), createdAt: draft.createdAt ?? Date.now() };
  healthStore.set((cur) => ({
    ...cur,
    vaccines: cur.vaccines.some((v) => v.id === saved.id)
      ? cur.vaccines.map((v) => (v.id === saved.id ? saved : v))
      : [...cur.vaccines, saved],
  }));
  return saved;
}

export function boosterDraft(v: HealthVaccine, today: Date): HealthVaccine {
  return {
    ...v,
    lastDate: dayKey(today),
    validUntil: v.boosterYears ? dayKey(addHealthMonths(today, v.boosterYears * 12)) : undefined,
  };
}

export function boostHealthVaccine(id: string, today = new Date()): void {
  healthStore.set((cur) => ({
    ...cur,
    vaccines: cur.vaccines.map((v) => (v.id === id ? boosterDraft(v, today) : v)),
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
  const saved: HealthCheckup = { ...draft, id: draft.id ?? uid(), title: draft.title.trim(), createdAt: draft.createdAt ?? Date.now() };
  healthStore.set((cur) => ({
    ...cur,
    checkups: cur.checkups.some((c) => c.id === saved.id)
      ? cur.checkups.map((c) => (c.id === saved.id ? saved : c))
      : [...cur.checkups, saved],
  }));
  return saved;
}

export function completeHealthCheckup(id: string, today = new Date()): void {
  const base = startOfDay(today);
  healthStore.set((cur) => ({
    ...cur,
    checkups: cur.checkups.map((c) => (c.id === id ? { ...c, dueDate: dayKey(addHealthMonths(base, c.intervalMonths)) } : c)),
  }));
}

export function removeHealthCheckup(id: string): void {
  healthStore.set((cur) => ({ ...cur, checkups: cur.checkups.filter((c) => c.id !== id) }));
}

export function upsertHealthAppointment(
  draft: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): HealthAppointment {
  const saved: HealthAppointment = {
    ...draft,
    id: draft.id ?? uid(),
    title: draft.title.trim(),
    createdAt: draft.createdAt ?? Date.now(),
  };
  healthStore.set((cur) => ({
    ...cur,
    appointments: cur.appointments.some((a) => a.id === saved.id)
      ? cur.appointments.map((a) => (a.id === saved.id ? saved : a))
      : [...cur.appointments, saved],
  }));
  return saved;
}

export function toggleHealthAppointmentDone(id: string): void {
  healthStore.set((cur) => ({
    ...cur,
    appointments: cur.appointments.map((a) => (a.id === id ? { ...a, done: !a.done } : a)),
  }));
}

export function removeHealthAppointment(id: string): void {
  healthStore.set((cur) => ({ ...cur, appointments: cur.appointments.filter((a) => a.id !== id) }));
}

export function pruneHealthMember(memberId: string): void {
  healthStore.set((cur) => {
    const nextProfiles = { ...cur.profiles };
    delete nextProfiles[memberId];
    return {
      profiles: nextProfiles,
      vaccines: cur.vaccines.filter((v) => v.memberId !== memberId),
      allergies: cur.allergies.filter((a) => a.memberId !== memberId),
      conditions: cur.conditions.filter((c) => c.memberId !== memberId),
      checkups: cur.checkups.filter((c) => c.memberId !== memberId),
      appointments: cur.appointments.filter((a) => a.memberId !== memberId),
    };
  });
}

export function buildDemoHealth(memberIds: readonly string[], lang: 'de' | 'en', today = new Date()): HealthState {
  const base = startOfDay(today);
  const m0 = memberIds[0] ?? demoId();
  const m1 = memberIds[1] ?? m0;
  const now = Date.now();
  const profiles: Record<string, HealthProfile> = {
    [m0]: {
      memberId: m0,
      bloodType: 'A+',
      insurance: 'TK',
      gpName: lang === 'de' ? 'Praxis Dr. Lindner' : 'Dr. Lindner Family Clinic',
      gpPhone: '030 555 8120',
      organDonor: 'yes',
    },
  };
  if (m1 !== m0) {
    profiles[m1] = {
      memberId: m1,
      bloodType: '0-',
      insurance: 'TK',
      gpName: lang === 'de' ? 'Praxis Dr. Lindner' : 'Dr. Lindner Family Clinic',
    };
  }
  return {
    profiles,
    vaccines: [
      {
        id: demoId(),
        memberId: m0,
        name: lang === 'de' ? 'Tetanus / Diphtherie / Keuchhusten' : 'Tetanus / Diphtheria / Pertussis (Tdap)',
        lastDate: dayKey(addHealthMonths(base, -118)),
        validUntil: dayKey(addDays(base, 42)),
        boosterYears: 10,
        createdAt: now - 3000,
      },
      {
        id: demoId(),
        memberId: m0,
        name: lang === 'de' ? 'FSME (Zecken)' : 'TBE (Tick-borne encephalitis)',
        lastDate: dayKey(addHealthMonths(base, -24)),
        validUntil: dayKey(addHealthMonths(base, 36)),
        boosterYears: 5,
        createdAt: now - 2000,
      },
      {
        id: demoId(),
        memberId: m1,
        name: lang === 'de' ? 'Masern / Mumps / Röteln (MMR)' : 'Measles / Mumps / Rubella (MMR)',
        lastDate: dayKey(addHealthMonths(base, -60)),
        createdAt: now - 1000,
      },
    ],
    allergies: [
      {
        id: demoId(),
        memberId: m0,
        name: lang === 'de' ? 'Birkenpollen' : 'Birch pollen',
        kind: 'allergy',
        severity: 'moderate',
        reaction: lang === 'de' ? 'Heuschnupfen im Frühjahr' : 'Hay fever in spring',
        createdAt: now - 2000,
      },
      {
        id: demoId(),
        memberId: m1,
        name: lang === 'de' ? 'Laktose' : 'Lactose',
        kind: 'intolerance',
        severity: 'mild',
        createdAt: now - 1000,
      },
    ],
    conditions: [
      {
        id: demoId(),
        memberId: m0,
        name: lang === 'de' ? 'Leichtes Belastungsasthma' : 'Mild exercise-induced asthma',
        sinceYear: '2018',
        doctor: lang === 'de' ? 'Dr. Lindner' : 'Dr. Lindner',
        createdAt: now - 1000,
      },
    ],
    checkups: [
      {
        id: demoId(),
        memberId: m0,
        title: lang === 'de' ? 'Zahnarzt-Kontrolle' : 'Dental checkup',
        specialty: 'dentist',
        dueDate: dayKey(addDays(base, 14)),
        intervalMonths: 6,
        doctor: lang === 'de' ? 'Zahnarztpraxis Bergmann' : 'Bergmann Dental',
        createdAt: now - 3000,
      },
      {
        id: demoId(),
        memberId: m0,
        title: lang === 'de' ? 'Zahnreinigung & Prophylaxe' : 'Dental cleaning & prophylaxis',
        specialty: 'dentist',
        dueDate: dayKey(addDays(base, 28)),
        intervalMonths: 12,
        doctor: lang === 'de' ? 'Zahnarztpraxis Bergmann' : 'Bergmann Dental',
        createdAt: now - 2000,
      },
      {
        id: demoId(),
        memberId: m1,
        title: lang === 'de' ? 'Augenarzt-Vorsorge' : 'Eye exam',
        specialty: 'eye',
        dueDate: dayKey(addHealthMonths(base, 5)),
        intervalMonths: 24,
        createdAt: now - 1000,
      },
    ],
    appointments: [
      {
        id: demoId(),
        memberId: m0,
        title: lang === 'de' ? 'Zahnreinigung & Kontrolle' : 'Dental cleaning & checkup',
        specialty: 'dentist',
        date: dayKey(addDays(base, 6)),
        time: '10:30',
        doctor: lang === 'de' ? 'Dr. Bergmann' : 'Dr. Bergmann',
        location: lang === 'de' ? 'Marktplatz 12' : '12 Market Sq',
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
    boostVaccine: boostHealthVaccine,
    removeVaccine: removeHealthVaccine,
    upsertAllergy: upsertHealthAllergy,
    removeAllergy: removeHealthAllergy,
    upsertCondition: upsertHealthCondition,
    removeCondition: removeHealthCondition,
    upsertCheckup: upsertHealthCheckup,
    completeCheckup: completeHealthCheckup,
    removeCheckup: removeHealthCheckup,
    upsertAppointment: upsertHealthAppointment,
    toggleAppointmentDone: toggleHealthAppointmentDone,
    removeAppointment: removeHealthAppointment,
    updateSettings: updateHealthSettings,
    setFeatureEnabled: setHealthFeatureEnabled,
    moveFeatureInOrder: moveHealthFeatureInOrder,
    moveFeatureToIndex: moveHealthFeatureToIndex,
  };
}

/* ------------------------------------------------------------------ Calendar Integration */

export function healthMembers(members: Member[], allowed?: readonly string[]) {
  return allowed?.length ? members.filter((m) => allowed.includes(m.id)) : members;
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
      memberIds: [],
    });
  }

  for (const chk of settings.enabledFeatures.appointments ? state.checkups : []) {
    if (!participants.has(chk.memberId) || chk.dueDate < startKey || chk.dueDate >= endKey) continue;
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
    if (!participants.has(vac.memberId) || !vac.validUntil || vac.validUntil < startKey || vac.validUntil >= endKey) continue;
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
