import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureOrder, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { registerShoppingCatalogProvider } from '../modules/shoppingProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import { t } from '../i18n';

const KEY = 'fc.meds';
const MAX_LOG_DAYS = 60;

export const MED_SLOTS = ['morning', 'noon', 'evening', 'night'] as const;
export type MedSlot = (typeof MED_SLOTS)[number];

export const MED_ICON_IDS = [
  'capsule',
  'capsule-soft',
  'tablet-round',
  'tablet-oval',
  'tablet-double',
  'effervescent',
  'drops',
  'syrup',
  'spray',
  'inhaler',
  'ointment',
  'eyedrops',
  'patch',
  'syringe',
  'sachet',
  'herbal',
] as const;
export type MedIconId = (typeof MED_ICON_IDS)[number];

export const MED_ICON_COLORS = [
  '#0ea5e9',
  '#e11d48',
  '#f97316',
  '#f59e0b',
  '#10b981',
  '#14b8a6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#64748b',
] as const;

export const MED_PILL_SHAPES = ['round', 'oval', 'capsule', 'diamond', 'triangle'] as const;
export type MedPillShape = (typeof MED_PILL_SHAPES)[number];

export const MED_PILL_TEXTURES = ['plain', 'scored', 'cross', 'split', 'speckled', 'ring'] as const;
export type MedPillTexture = (typeof MED_PILL_TEXTURES)[number];

export interface MedPillDesign {
  shape: MedPillShape;
  texture: MedPillTexture;
  color1: string;
  color2?: string;
}

export const MED_PILL_COLORS = [
  '#f8fafc',
  '#fef3c7',
  '#facc15',
  '#fb923c',
  '#ef4444',
  '#f472b6',
  '#a78bfa',
  '#38bdf8',
  '#2563eb',
  '#34d399',
  '#2dd4bf',
  '#94a3b8',
] as const;

export function pillUsesSecondColor(shape: MedPillShape, texture: MedPillTexture): boolean {
  return shape === 'capsule' || texture === 'split' || texture === 'speckled';
}

const MED_ICON_SET = new Set<string>(MED_ICON_IDS);
const PILL_SHAPE_SET = new Set<string>(MED_PILL_SHAPES);
const PILL_TEXTURE_SET = new Set<string>(MED_PILL_TEXTURES);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_SLOT_TIMES: Record<MedSlot, string> = {
  morning: '08:00',
  noon: '12:30',
  evening: '18:30',
  night: '21:30',
};

/** What is counted instead of single pieces. Every amount of a stock is in its unit. */
export const MED_UNITS = ['ml', 'drops', 'puffs'] as const;
export type MedUnit = (typeof MED_UNITS)[number];

/** Medicines without single pieces are measured. */
export function medUnitOf(icon: MedIconId): MedUnit | undefined {
  if (icon === 'syrup') return 'ml';
  if (icon === 'drops' || icon === 'eyedrops') return 'drops';
  return icon === 'spray' || icon === 'inhaler' ? 'puffs' : undefined;
}

export interface MedStock {
  /** missing = pieces */
  unit?: MedUnit;
  /** content of one full bottle, only together with `unit` */
  packSize?: number;
  remaining: number;
  perDose: number;
  lowThreshold: number;
  /** optional expiry date (YYYY-MM-DD) for home pharmacy / pack tracking */
  expiresAt?: string;
}

export interface MedSchedule {
  kind: 'daily' | 'prn';
  slots: MedSlot[];
  /** optional JS weekday filter (0=Sun..6=Sat); omitted/empty = every day */
  days?: number[];
  /** optional HH:MM override per slot */
  times?: Partial<Record<MedSlot, string>>;
  /** optional inclusive end date (YYYY-MM-DD) for time-limited courses (e.g. 7-day antibiotic) */
  endDate?: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  /** Pictorial icon from the Medication Icon Pack. */
  icon?: MedIconId;
  /** Accent color of the medication icon (matches the real pill/pack). */
  color?: string;
  /** Optional custom pill/capsule built with the Pill Designer (overrides icon pack). */
  pillDesign?: MedPillDesign;
  memberId?: string;
  notes?: string;
  active: boolean;
  schedule: MedSchedule;
  stock?: MedStock;
  createdAt: number;
  /** Earliest instant for which the current plan is known after a change or restart. */
  scheduleFrom?: number;
}

/** Only an omitted participant list means the whole household. Device and view filters may only narrow it. */
export function medParticipantAllowed(memberId: string | undefined, participants?: readonly string[]): boolean {
  return !participants || (!!memberId && participants.includes(memberId));
}

export function visibleMedications(meds: Medication[], participants?: readonly string[], selected?: ReadonlySet<string>) {
  return meds.filter(
    (m) => medParticipantAllowed(m.memberId, participants) && (!selected?.size || (!!m.memberId && selected.has(m.memberId))),
  );
}

function allowedNow(med: Medication) {
  return medParticipantAllowed(med.memberId, miniAppsStore.get().builtInMembers?.meds);
}

/** Smart pictorial default when a legacy medication has no explicit icon yet. */
export function medIconOf(med: Pick<Medication, 'icon' | 'name' | 'dosage' | 'schedule'>): MedIconId {
  if (med.icon && MED_ICON_SET.has(med.icon)) return med.icon;
  const text = `${med.name} ${med.dosage}`.toLowerCase();
  if (/tropfen|drop|pipett/.test(text)) return /auge|eye/.test(text) ? 'eyedrops' : 'drops';
  if (/spray|nasen|rachen/.test(text)) return 'spray';
  if (/inhal|asthma|hub|puff/.test(text)) return 'inhaler';
  if (/salbe|creme|gel|cream|ointment/.test(text)) return 'ointment';
  if (/saft|sirup|syrup|ml\b/.test(text)) return 'syrup';
  if (/brause|effervesc|magnesium/.test(text)) return 'effervescent';
  if (/pflaster|patch/.test(text)) return 'patch';
  if (/spritz|pen|insulin|inject/.test(text)) return 'syringe';
  if (/pulver|granulat|beutel|sachet/.test(text)) return 'sachet';
  if (/vitamin d|omega|öl|oil|softgel/.test(text)) return 'capsule-soft';
  if (/tablett|tablet|dragee|mg\b/.test(text)) return 'tablet-round';
  if (/pflanz|kraut|herb|baldrian|johanniskraut/.test(text)) return 'herbal';
  return med.schedule.kind === 'prn' ? 'tablet-oval' : 'capsule';
}

export function medColorOf(med: Pick<Medication, 'color' | 'icon' | 'name' | 'dosage' | 'schedule'>): string {
  if (med.color) return med.color;
  const icon = medIconOf(med);
  if (icon === 'capsule-soft') return '#f59e0b';
  if (icon === 'effervescent' || icon === 'drops' || icon === 'eyedrops') return '#0ea5e9';
  if (icon === 'herbal' || icon === 'inhaler') return '#10b981';
  if (icon === 'spray' || icon === 'syrup') return '#8b5cf6';
  if (icon === 'ointment' || icon === 'patch') return '#f97316';
  if (icon === 'syringe') return '#e11d48';
  return '#6366f1';
}

export interface MedLog {
  id: string;
  medId: string;
  /** YYYY-MM-DD */
  date: string;
  slot: MedSlot | 'prn';
  takenAt: number;
  /** Actual stock deducted at the time of this dose. Older logs lack this field. */
  stockDeducted?: number;
}

export const MED_FEATURES = ['today', 'plan'] as const;
export type MedFeatureId = (typeof MED_FEATURES)[number];

/** Basic features that are always active and can never be disabled. */
export const BASIC_MED_FEATURES: readonly MedFeatureId[] = MED_FEATURES;
type MedOption = MedFeatureId | 'history';

export function isBasicMedFeature(id: MedOption): id is MedFeatureId {
  return id !== 'history';
}

export const DEFAULT_MED_ENABLED_FEATURES: Record<MedOption, boolean> = {
  today: true,
  plan: true,
  history: true,
};

export interface MedSettings {
  showInCalendar: boolean;
  /** Banner at intake time, whether or not the doses are in the calendar */
  remind: boolean;
  calendarMode: 'grouped' | 'individual';
  /** Ordered list of Meds views; the first enabled view becomes the start view. */
  featureOrder?: MedFeatureId[];
  /** Per-feature enabled toggles. Both views are locked on. Keep the legacy history preference for the dialog. */
  enabledFeatures?: Record<MedOption, boolean>;
}

export interface MedsState {
  medications: Medication[];
  logs: MedLog[];
  settings: MedSettings;
}

/** For a household without stored medicines. Stored states from before `remind` keep their old behaviour, see `parseState`. */
const DEFAULT_MED_SETTINGS: MedSettings = {
  showInCalendar: false,
  remind: true,
  calendarMode: 'grouped',
  featureOrder: [...MED_FEATURES],
  enabledFeatures: { ...DEFAULT_MED_ENABLED_FEATURES },
};

function normalizeMedFeatureOrder(raw: unknown): MedFeatureId[] {
  return normalizeFeatureOrder(raw, MED_FEATURES);
}

function normalizeMedEnabledFeatures(raw: unknown): Record<MedOption, boolean> {
  const rec = isRecord(raw) ? raw : {};
  return { ...DEFAULT_MED_ENABLED_FEATURES, history: rec.history !== false };
}

export function medFeatureOrderOf(settings: MedSettings): MedFeatureId[] {
  return normalizeMedFeatureOrder(settings.featureOrder);
}

export function isMedFeatureEnabled(settings: MedSettings, id: MedOption): boolean {
  if (isBasicMedFeature(id)) return true;
  return settings.enabledFeatures?.history !== false;
}

export function visibleMedFeatures(settings: MedSettings): MedFeatureId[] {
  const list = medFeatureOrderOf(settings).filter((id) => isMedFeatureEnabled(settings, id));
  return list.length > 0 ? list : ['today'];
}

export function defaultMedFeature(settings: MedSettings): MedFeatureId {
  return visibleMedFeatures(settings)[0];
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

function parseStock(raw: unknown): MedStock | undefined {
  if (!isRecord(raw)) return undefined;
  const remaining =
    typeof raw.remaining === 'number' && Number.isFinite(raw.remaining) ? Math.max(0, Math.round(raw.remaining * 10) / 10) : NaN;
  if (Number.isNaN(remaining)) return undefined;
  const perDose =
    typeof raw.perDose === 'number' && Number.isFinite(raw.perDose) && raw.perDose > 0 ? Math.round(raw.perDose * 10) / 10 : 1;
  const lowThreshold =
    typeof raw.lowThreshold === 'number' && Number.isFinite(raw.lowThreshold) && raw.lowThreshold >= 0 ? Math.round(raw.lowThreshold) : 7;
  const expiresAt = typeof raw.expiresAt === 'string' && YMD_RE.test(raw.expiresAt) ? raw.expiresAt : undefined;
  const unit = MED_UNITS.find((u) => u === raw.unit);
  const packSize =
    unit && typeof raw.packSize === 'number' && Number.isFinite(raw.packSize) && raw.packSize >= 1 ? Math.round(raw.packSize) : undefined;
  return {
    ...(unit ? { unit } : {}),
    ...(packSize ? { packSize } : {}),
    remaining,
    perDose,
    lowThreshold,
    ...(expiresAt ? { expiresAt } : {}),
  };
}

function parseSchedule(raw: unknown): MedSchedule {
  if (!isRecord(raw)) return { kind: 'daily', slots: ['morning'] };
  const kind = raw.kind === 'prn' ? 'prn' : 'daily';
  const slots = Array.isArray(raw.slots) ? [...new Set(raw.slots.filter((s): s is MedSlot => MED_SLOTS.includes(s as MedSlot)))] : [];
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : undefined;
  let times: Partial<Record<MedSlot, string>> | undefined;
  if (isRecord(raw.times)) {
    const tObj: Partial<Record<MedSlot, string>> = {};
    for (const s of MED_SLOTS) {
      const v = raw.times[s];
      if (typeof v === 'string' && HM_RE.test(v)) tObj[s] = v;
    }
    if (Object.keys(tObj).length) times = tObj;
  }
  const endDate = kind === 'daily' && typeof raw.endDate === 'string' && YMD_RE.test(raw.endDate) ? raw.endDate : undefined;
  return {
    kind,
    slots: kind === 'daily' ? (slots.length ? slots : ['morning']) : [],
    days: days && days.length > 0 && days.length < 7 ? days : undefined,
    times,
    ...(endDate ? { endDate } : {}),
  };
}

function parsePillDesign(raw: unknown): MedPillDesign | undefined {
  if (!isRecord(raw)) return undefined;
  const shape = typeof raw.shape === 'string' && PILL_SHAPE_SET.has(raw.shape) ? (raw.shape as MedPillShape) : null;
  const texture = typeof raw.texture === 'string' && PILL_TEXTURE_SET.has(raw.texture) ? (raw.texture as MedPillTexture) : null;
  const color1 = typeof raw.color1 === 'string' && HEX_COLOR_RE.test(raw.color1.trim()) ? raw.color1.trim() : null;
  if (!shape || !texture || !color1) return undefined;
  const color2 = typeof raw.color2 === 'string' && HEX_COLOR_RE.test(raw.color2.trim()) ? raw.color2.trim() : undefined;
  return { shape, texture, color1, color2 };
}

function parseMedication(raw: unknown): Medication | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const dosage = typeof raw.dosage === 'string' ? raw.dosage.trim() : '';
  const icon = typeof raw.icon === 'string' && MED_ICON_SET.has(raw.icon) ? (raw.icon as MedIconId) : undefined;
  const color = typeof raw.color === 'string' && HEX_COLOR_RE.test(raw.color.trim()) ? raw.color.trim() : undefined;
  const pillDesign = parsePillDesign(raw.pillDesign);
  return {
    id: raw.id,
    name,
    dosage,
    icon,
    color,
    pillDesign,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    active: raw.active !== false,
    schedule: parseSchedule(raw.schedule),
    stock: parseStock(raw.stock),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    scheduleFrom: typeof raw.scheduleFrom === 'number' && Number.isFinite(raw.scheduleFrom) ? raw.scheduleFrom : undefined,
  };
}

function parseLog(raw: unknown): MedLog | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  if (typeof raw.medId !== 'string' || !raw.medId) return null;
  if (typeof raw.date !== 'string' || !YMD_RE.test(raw.date)) return null;
  const slot = raw.slot === 'prn' || MED_SLOTS.includes(raw.slot as MedSlot) ? (raw.slot as MedSlot | 'prn') : null;
  if (!slot) return null;
  const takenAt = typeof raw.takenAt === 'number' && Number.isFinite(raw.takenAt) ? raw.takenAt : Date.now();
  const deducted = raw.stockDeducted;
  return {
    id: raw.id,
    medId: raw.medId,
    date: raw.date,
    slot,
    takenAt,
    ...(typeof deducted === 'number' && Number.isFinite(deducted) && deducted >= 0 ? { stockDeducted: deducted } : {}),
  };
}

function parseState(raw: unknown): MedsState {
  const r = isRecord(raw) ? raw : {};
  const medications = Array.isArray(r.medications) ? r.medications.map(parseMedication).filter((m): m is Medication => !!m) : [];
  const logs = Array.isArray(r.logs) ? r.logs.map(parseLog).filter((l): l is MedLog => !!l) : [];
  const rawSet = isRecord(r.settings) ? r.settings : {};
  // Until 2026-12 doses were in the calendar by default, and only doses in the calendar were announced.
  const showInCalendar =
    typeof rawSet.showInCalendar === 'boolean' ? rawSet.showInCalendar : raw === undefined ? DEFAULT_MED_SETTINGS.showInCalendar : true;
  const settings: MedSettings = {
    showInCalendar,
    remind: typeof rawSet.remind === 'boolean' ? rawSet.remind : raw === undefined ? DEFAULT_MED_SETTINGS.remind : showInCalendar,
    calendarMode: rawSet.calendarMode === 'individual' ? 'individual' : 'grouped',
    featureOrder: normalizeMedFeatureOrder(rawSet.featureOrder),
    enabledFeatures: normalizeMedEnabledFeatures(rawSet.enabledFeatures),
  };
  return { medications, logs, settings };
}

export const medsStore = persisted<MedsState>(KEY, parseState);

function pruneOldLogs(logs: MedLog[], now = new Date()): MedLog[] {
  const cutoff = dayKey(addDays(startOfDay(now), -MAX_LOG_DAYS));
  return logs.filter((l) => l.date >= cutoff);
}

export function newMedication(memberId?: string): Medication {
  return {
    id: uid(),
    name: '',
    dosage: '',
    icon: 'capsule',
    color: '#0ea5e9',
    memberId,
    active: true,
    schedule: { kind: 'daily', slots: ['morning'] },
    createdAt: Date.now(),
  };
}

function samePlan(a: Medication, b: Medication) {
  return (
    a.memberId === b.memberId &&
    a.schedule.kind === b.schedule.kind &&
    a.schedule.endDate === b.schedule.endDate &&
    a.active === b.active &&
    MED_SLOTS.every(
      (slot) =>
        a.schedule.slots.includes(slot) === b.schedule.slots.includes(slot) &&
        (!a.schedule.slots.includes(slot) || slotTimeOf(a, slot) === slotTimeOf(b, slot)),
    ) &&
    [0, 1, 2, 3, 4, 5, 6].every(
      (day) => (!a.schedule.days?.length || a.schedule.days.includes(day)) === (!b.schedule.days?.length || b.schedule.days.includes(day)),
    )
  );
}

export function upsertMedication(med: Medication): void {
  if (!allowedNow(med)) return;
  medsStore.set((s) => {
    const previous = s.medications.find((m) => m.id === med.id);
    if (!previous) return { ...s, medications: [...s.medications, med] };
    // A legacy unassigned record can be repaired, but never reassign another participant's hidden entry.
    if (previous.memberId && !allowedNow(previous)) return s;
    const updated = {
      ...med,
      createdAt: previous.createdAt,
      scheduleFrom: samePlan(previous, med) ? previous.scheduleFrom : Date.now(),
    };
    return { ...s, medications: s.medications.map((m) => (m.id === med.id ? updated : m)) };
  });
}

export function removeMedication(id: string): void {
  const med = medsStore.get().medications.find((m) => m.id === id);
  if (!med || (med.memberId && !allowedNow(med))) return;
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.filter((x) => x.id !== id),
    logs: s.logs.filter((l) => l.medId !== id),
  }));
}

export function toggleMedicationActive(id: string): void {
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.map((x) => (x.id === id && allowedNow(x) ? { ...x, active: !x.active, scheduleFrom: Date.now() } : x)),
  }));
}

/** Toggles a scheduled dose for `(medId, date, slot)` and adjusts remaining stock automatically. */
export function toggleDoseTaken(medId: string, date: string, slot: MedSlot, now = Date.now()): boolean {
  let takenNow = false;
  medsStore.set((s) => {
    const existing = s.logs.find((l) => l.medId === medId && l.date === date && l.slot === slot);
    const med = s.medications.find((m) => m.id === medId);
    if (!med || !allowedNow(med)) return s;
    const delta = existing
      ? (existing.stockDeducted ?? med.stock?.perDose ?? 0)
      : med.stock
        ? Math.min(med.stock.remaining, med.stock.perDose)
        : 0;
    if (existing) {
      takenNow = false;
      return {
        ...s,
        logs: s.logs.filter((l) => l.id !== existing.id),
        medications: delta
          ? s.medications.map((m) =>
              m.id === medId && m.stock ? { ...m, stock: { ...m.stock, remaining: Math.round((m.stock.remaining + delta) * 10) / 10 } } : m,
            )
          : s.medications,
      };
    }
    takenNow = true;
    const entry: MedLog = { id: uid(), medId, date, slot, takenAt: now, stockDeducted: delta };
    return {
      ...s,
      logs: pruneOldLogs([...s.logs, entry], new Date(now)),
      medications: delta
        ? s.medications.map((m) =>
            m.id === medId && m.stock
              ? { ...m, stock: { ...m.stock, remaining: Math.max(0, Math.round((m.stock.remaining - delta) * 10) / 10) } }
              : m,
          )
        : s.medications,
    };
  });
  return takenNow;
}

/** Logs an as-needed (PRN) dose with current timestamp and decrements stock if tracked. Returns the created log for undo. */
export function logPrnDose(medId: string, date: string, now = Date.now()): MedLog | undefined {
  let created: MedLog | undefined;
  medsStore.set((s) => {
    const med = s.medications.find((m) => m.id === medId);
    if (!med || !allowedNow(med)) return s;
    const delta = med.stock ? Math.min(med.stock.remaining, med.stock.perDose) : 0;
    const entry: MedLog = { id: uid(), medId, date, slot: 'prn', takenAt: now, stockDeducted: delta };
    created = entry;
    return {
      ...s,
      logs: pruneOldLogs([...s.logs, entry], new Date(now)),
      medications: delta
        ? s.medications.map((m) =>
            m.id === medId && m.stock
              ? { ...m, stock: { ...m.stock, remaining: Math.max(0, Math.round((m.stock.remaining - delta) * 10) / 10) } }
              : m,
          )
        : s.medications,
    };
  });
  return created;
}

/** Removes a logged intake (e.g. PRN undo) and restores the exact stock deduction recorded on that log. */
export function removeMedLog(logId: string): boolean {
  let removed = false;
  medsStore.set((s) => {
    const existing = s.logs.find((l) => l.id === logId);
    if (!existing) return s;
    const med = s.medications.find((m) => m.id === existing.medId);
    if (!med || !allowedNow(med)) return s;
    removed = true;
    const delta = existing.stockDeducted ?? (med.stock ? med.stock.perDose : 0);
    return {
      ...s,
      logs: s.logs.filter((l) => l.id !== logId),
      medications:
        delta && med.stock
          ? s.medications.map((m) =>
              m.id === med.id && m.stock
                ? { ...m, stock: { ...m.stock, remaining: Math.round((m.stock.remaining + delta) * 10) / 10 } }
                : m,
            )
          : s.medications,
    };
  });
  return removed;
}

export function refillMedication(medId: string, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.map((m) =>
      m.id === medId && m.stock && allowedNow(m)
        ? { ...m, stock: { ...m.stock, remaining: Math.round((m.stock.remaining + amount) * 10) / 10 } }
        : m,
    ),
  }));
}

export function updateMedSettings(patch: Partial<MedSettings>): void {
  medsStore.set((s) => ({
    ...s,
    settings: {
      ...s.settings,
      ...patch,
      featureOrder: patch.featureOrder ? normalizeMedFeatureOrder(patch.featureOrder) : medFeatureOrderOf(s.settings),
      enabledFeatures: patch.enabledFeatures
        ? normalizeMedEnabledFeatures({ ...s.settings.enabledFeatures, ...patch.enabledFeatures })
        : normalizeMedEnabledFeatures(s.settings.enabledFeatures),
    },
  }));
}

export function setMedFeatureEnabled(id: MedOption, enabled: boolean): void {
  if (isBasicMedFeature(id)) return;
  updateMedSettings({
    enabledFeatures: {
      ...normalizeMedEnabledFeatures(medsStore.get().settings.enabledFeatures),
      [id]: enabled,
    },
  });
}

export function moveMedFeatureInOrder(id: MedFeatureId, by: -1 | 1): void {
  const next = reorderFeatureBy(medFeatureOrderOf(medsStore.get().settings), id, by);
  if (next) updateMedSettings({ featureOrder: next });
}

export function moveMedFeatureToIndex(id: MedFeatureId, toIndex: number): void {
  const next = reorderFeatureToIndex(medFeatureOrderOf(medsStore.get().settings), id, toIndex);
  if (next) updateMedSettings({ featureOrder: next });
}

export function pruneMedsMember(memberId: string): void {
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.map((m) => (m.memberId === memberId ? { ...m, memberId: undefined } : m)),
  }));
}

export function useMeds() {
  const state = usePersisted(medsStore);
  return {
    ...state,
    upsert: upsertMedication,
    remove: removeMedication,
    toggleActive: toggleMedicationActive,
    toggleDose: toggleDoseTaken,
    logPrn: logPrnDose,
    removeLog: removeMedLog,
    refill: refillMedication,
    updateSettings: updateMedSettings,
    setFeatureEnabled: setMedFeatureEnabled,
    moveFeatureInOrder: moveMedFeatureInOrder,
    moveFeatureToIndex: moveMedFeatureToIndex,
  };
}

/* ------------------------------------------------------------------ pure helpers */

export const medShoppingItemId = (medId: string) => `ext:meds:${medId}`;

export interface PillboxDay {
  date: Date;
  ymd: string;
  offset: number;
  kind: 'past' | 'today' | 'future';
  bySlot: Record<MedSlot, ScheduledDose[]>;
  total: number;
  taken: number;
}

/** Resolve just the visible day. Browsing never changes a dose or stock. */
export function pillboxDay(medications: Medication[], logs: MedLog[], today: Date, offset = 0): PillboxDay {
  const date = addDays(startOfDay(today), offset);
  const doses = dueDosesForDay(medications, logs, date);
  const bySlot: Record<MedSlot, ScheduledDose[]> = {
    morning: [],
    noon: [],
    evening: [],
    night: [],
  };
  for (const d of doses) bySlot[d.slot].push(d);
  const taken = doses.filter((d) => Boolean(d.log)).length;
  return {
    date,
    ymd: dayKey(date),
    offset,
    kind: offset < 0 ? 'past' : offset === 0 ? 'today' : 'future',
    bySlot,
    total: doses.length,
    taken,
  };
}

export function slotTimeOf(med: Medication, slot: MedSlot): string {
  return med.schedule.times?.[slot] ?? DEFAULT_SLOT_TIMES[slot];
}

export function isMedScheduledOnDay(med: Medication, date: Date): boolean {
  if (!med.active || med.schedule.kind !== 'daily') return false;
  if (date < startOfDay(new Date(med.scheduleFrom ?? med.createdAt))) return false;
  if (med.schedule.endDate && dayKey(date) > med.schedule.endDate) return false;
  if (!med.schedule.days || med.schedule.days.length === 0) return true;
  return med.schedule.days.includes(date.getDay());
}

/** Returns the most recent as-needed (PRN) intake across all days (never vanishes at midnight). */
export function lastPrnLog(logs: readonly MedLog[], medId: string): MedLog | undefined {
  let latest: MedLog | undefined;
  for (const log of logs) {
    if (log.medId !== medId || log.slot !== 'prn') continue;
    if (!latest || log.takenAt > latest.takenAt) latest = log;
  }
  return latest;
}

/** Classifies optional stock expiry date relative to `today` (within 30 days = `'soon'`). */
export function stockExpiryStatus(stock: MedStock | undefined, today: Date): 'expired' | 'soon' | 'ok' | null {
  if (!stock?.expiresAt || !YMD_RE.test(stock.expiresAt)) return null;
  const todayKey = dayKey(today);
  if (stock.expiresAt < todayKey) return 'expired';
  const soonKey = dayKey(addDays(startOfDay(today), 30));
  return stock.expiresAt <= soonKey ? 'soon' : 'ok';
}

export interface ScheduledDose {
  med: Medication;
  slot: MedSlot;
  time: string;
  log?: MedLog;
}

/** Keep the first scheduled time as the group order and the original order within each person. */
export function groupDosesByPerson(doses: ScheduledDose[]) {
  const groups = new Map<string | undefined, ScheduledDose[]>();
  for (const dose of doses) {
    const id = dose.med.memberId;
    const group = groups.get(id);
    if (group) group.push(dose);
    else groups.set(id, [dose]);
  }
  return Array.from(groups, ([memberId, items]) => ({ memberId, items }));
}

export function dueDosesForDay(medications: Medication[], logs: MedLog[], date: Date): ScheduledDose[] {
  const ymd = dayKey(date);
  const logMap = new Map<string, MedLog>();
  for (const l of logs) {
    if (l.date === ymd && l.slot !== 'prn') logMap.set(`${l.medId}:${l.slot}`, l);
  }
  const out: ScheduledDose[] = [];
  for (const med of medications) {
    if (!isMedScheduledOnDay(med, date)) continue;
    for (const slot of med.schedule.slots) {
      out.push({
        med,
        slot,
        time: slotTimeOf(med, slot),
        log: logMap.get(`${med.id}:${slot}`),
      });
    }
  }
  const slotIdx = (s: MedSlot) => MED_SLOTS.indexOf(s);
  return out.sort((a, b) => slotIdx(a.slot) - slotIdx(b.slot) || a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

export function lowStockMeds(medications: Medication[]): Medication[] {
  return medications.filter((m) => m.active && m.stock !== undefined && m.stock.remaining <= m.stock.lowThreshold);
}

/** Only score slots that have fallen due under the known plan, or were explicitly recorded early. */
export function medHistory(medications: Medication[], logs: MedLog[], now: Date, days = 14) {
  const base = startOfDay(now);
  const known = new Set(medications.map((m) => m.id));
  const rows = Array.from({ length: days }, (_, i) => {
    const date = addDays(base, -i);
    const key = dayKey(date);
    const recorded = logs.filter((l) => l.date === key && known.has(l.medId));
    const prnCount = recorded.filter((l) => l.slot === 'prn').length;
    // Keep actual logs when a pause or a schedule edit made the old plan unknowable.
    const taken = new Set(recorded.filter((l) => l.slot !== 'prn').map((l) => JSON.stringify([l.medId, l.slot]))).size;
    const missed = dueDosesForDay(medications, recorded, date).filter(({ med, time, log }) => {
      if (log) return false;
      const [hour, minute] = time.split(':').map(Number);
      const due = new Date(date).setHours(hour, minute, 0, 0);
      return due >= (med.scheduleFrom ?? med.createdAt) && due <= now.getTime();
    }).length;
    return { date, total: taken + missed, taken, prnCount };
  });
  const scheduled = rows.reduce((sum, row) => sum + row.total, 0);
  const taken = rows.reduce((sum, row) => sum + row.taken, 0);
  return { rows, summary: { taken, scheduled, pct: scheduled ? Math.round((taken / scheduled) * 100) : null } };
}

export function adherenceSummary(medications: Medication[], logs: MedLog[], now: Date, days = 14) {
  return medHistory(medications, logs, now, days).summary;
}

/**
 * Expands scheduled medications into timed calendar events overlapping `range`.
 * Respects `settings.showInCalendar` and `settings.calendarMode` ('grouped' per person & slot, or 'individual').
 */
export function expandMedEvents(state: MedsState, range: DateRange, participants?: readonly string[]): CalEvent[] {
  if (!state.settings.showInCalendar) return [];
  return medDoseEvents(state, range, participants);
}

/** Doses to announce at intake time, independent of what the calendar shows. */
export function medReminderEvents(state: MedsState, range: DateRange, participants?: readonly string[]): CalEvent[] {
  return state.settings.remind ? medDoseEvents(state, range, participants) : [];
}

function medDoseEvents(state: MedsState, range: DateRange, participants?: readonly string[]): CalEvent[] {
  const active = visibleMedications(state.medications, participants).filter((m) => m.active && m.schedule.kind === 'daily');
  if (active.length === 0) return [];

  const out: CalEvent[] = [];
  const calName = t('nav.meds');
  const firstDay = startOfDay(range.start);
  const lastDay = startOfDay(range.end);

  for (let d = new Date(firstDay); d <= lastDay; d = addDays(d, 1)) {
    const ymd = dayKey(d);
    const doses = dueDosesForDay(active, [], d);
    if (doses.length === 0) continue;

    if (state.settings.calendarMode === 'grouped') {
      // Group by (memberId, slot) so the calendar stays calm and readable
      const groups = new Map<string, ScheduledDose[]>();
      for (const dose of doses) {
        const key = `${dose.med.memberId ?? ''}|${dose.slot}|${dose.time}`;
        const list = groups.get(key);
        if (list) list.push(dose);
        else groups.set(key, [dose]);
      }
      for (const [gKey, list] of groups) {
        const first = list[0];
        const [hh, mm] = first.time.split(':').map(Number);
        const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm);
        const end = new Date(start.getTime() + 20 * 60_000);
        if (end <= range.start || start >= range.end) continue;
        const slotName = t(`meds.slots.${first.slot}`);
        const title =
          list.length === 1
            ? `💊 ${first.med.name}${first.med.dosage ? ` (${first.med.dosage})` : ''}`
            : `💊 ${t('meds.calendarGroupedTitle', { slot: slotName, n: list.length })}`;
        const notes = list.map((x) => `${x.med.name}${x.med.dosage ? ` · ${x.med.dosage}` : ''}`).join('\n');
        out.push({
          key: `med-grp:${ymd}|${gKey}`,
          title,
          start,
          end,
          allDay: false,
          notes,
          calendarName: calName,
          sourceModuleId: 'meds',
          memberIds: first.med.memberId ? [first.med.memberId] : [],
        });
      }
    } else {
      for (const dose of doses) {
        const [hh, mm] = dose.time.split(':').map(Number);
        const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm);
        const end = new Date(start.getTime() + 15 * 60_000);
        if (end <= range.start || start >= range.end) continue;
        out.push({
          key: `med:${ymd}|${dose.med.id}|${dose.slot}`,
          title: `💊 ${dose.med.name}${dose.med.dosage ? ` (${dose.med.dosage})` : ''}`,
          start,
          end,
          allDay: false,
          notes: dose.med.notes,
          calendarName: calName,
          sourceModuleId: 'meds',
          memberIds: dose.med.memberId ? [dose.med.memberId] : [],
        });
      }
    }
  }
  return out;
}

// Register Medications with standardized Calendar & Shopping providers
registerCalendarProvider({
  moduleId: 'meds',
  subscribe: (fn) => medsStore.subscribe(fn),
  getSnapshot: () => medsStore.get(),
  expand: (range) => expandMedEvents(medsStore.get(), range, miniAppsStore.get().builtInMembers?.meds),
});

registerShoppingCatalogProvider({
  moduleId: 'meds',
  subscribe: (fn) => medsStore.subscribe(fn),
  getSnapshot: () => medsStore.get().medications,
  getItems: () =>
    medsStore
      .get()
      .medications.filter((m) => m.active && allowedNow(m))
      .map((m) => ({
        id: medShoppingItemId(m.id),
        name: m.name,
        emoji: '💊',
        cat: 'care' as const,
        sourceModuleId: 'meds' as const,
      })),
});
