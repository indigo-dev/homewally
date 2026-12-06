import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { registerShoppingCatalogProvider } from '../modules/shoppingProviders';
import { t } from '../i18n';

const KEY = 'fc.meds';
const MAX_LOG_DAYS = 60;

export const MED_SLOTS = ['morning', 'noon', 'evening', 'night'] as const;
export type MedSlot = (typeof MED_SLOTS)[number];

export const DEFAULT_SLOT_TIMES: Record<MedSlot, string> = {
  morning: '08:00',
  noon: '12:30',
  evening: '18:30',
  night: '21:30',
};

export interface MedStock {
  remaining: number;
  perDose: number;
  lowThreshold: number;
}

export interface MedSchedule {
  kind: 'daily' | 'prn';
  slots: MedSlot[];
  /** optional JS weekday filter (0=Sun..6=Sat); omitted/empty = every day */
  days?: number[];
  /** optional HH:MM override per slot */
  times?: Partial<Record<MedSlot, string>>;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  memberId?: string;
  notes?: string;
  active: boolean;
  schedule: MedSchedule;
  stock?: MedStock;
  createdAt: number;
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

export interface MedSettings {
  showInCalendar: boolean;
  calendarMode: 'grouped' | 'individual';
}

export interface MedsState {
  medications: Medication[];
  logs: MedLog[];
  settings: MedSettings;
}

const DEFAULT_MED_SETTINGS: MedSettings = {
  showInCalendar: true,
  calendarMode: 'grouped',
};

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
  return { remaining, perDose, lowThreshold };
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
  return {
    kind,
    slots: kind === 'daily' ? (slots.length ? slots : ['morning']) : [],
    days: days && days.length > 0 && days.length < 7 ? days : undefined,
    times,
  };
}

function parseMedication(raw: unknown): Medication | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const dosage = typeof raw.dosage === 'string' ? raw.dosage.trim() : '';
  return {
    id: raw.id,
    name,
    dosage,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    active: raw.active !== false,
    schedule: parseSchedule(raw.schedule),
    stock: parseStock(raw.stock),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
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
  const settings: MedSettings = {
    showInCalendar: typeof rawSet.showInCalendar === 'boolean' ? rawSet.showInCalendar : DEFAULT_MED_SETTINGS.showInCalendar,
    calendarMode: rawSet.calendarMode === 'individual' ? 'individual' : 'grouped',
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
    memberId,
    active: true,
    schedule: { kind: 'daily', slots: ['morning'] },
    createdAt: Date.now(),
  };
}

export function upsertMedication(med: Medication): void {
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.some((x) => x.id === med.id)
      ? s.medications.map((x) => (x.id === med.id ? med : x))
      : [...s.medications, med],
  }));
}

export function removeMedication(id: string): void {
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.filter((x) => x.id !== id),
    logs: s.logs.filter((l) => l.medId !== id),
  }));
}

export function toggleMedicationActive(id: string): void {
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
  }));
}

/** Toggles a scheduled dose for `(medId, date, slot)` and adjusts remaining stock automatically. */
export function toggleDoseTaken(medId: string, date: string, slot: MedSlot, now = Date.now()): boolean {
  let takenNow = false;
  medsStore.set((s) => {
    const existing = s.logs.find((l) => l.medId === medId && l.date === date && l.slot === slot);
    const med = s.medications.find((m) => m.id === medId);
    if (!med) return s;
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

/** Logs an as-needed (PRN) dose with current timestamp and decrements stock if tracked. */
export function logPrnDose(medId: string, date: string, now = Date.now()): void {
  medsStore.set((s) => {
    const med = s.medications.find((m) => m.id === medId);
    if (!med) return s;
    const delta = med.stock ? med.stock.perDose : 0;
    const entry: MedLog = { id: uid(), medId, date, slot: 'prn', takenAt: now };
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
}

export function refillMedication(medId: string, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  medsStore.set((s) => ({
    ...s,
    medications: s.medications.map((m) =>
      m.id === medId && m.stock ? { ...m, stock: { ...m.stock, remaining: Math.round((m.stock.remaining + amount) * 10) / 10 } } : m,
    ),
  }));
}

export function updateMedSettings(patch: Partial<MedSettings>): void {
  medsStore.set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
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
    refill: refillMedication,
    updateSettings: updateMedSettings,
  };
}

/* ------------------------------------------------------------------ pure helpers */

export const medShoppingItemId = (medId: string) => `ext:meds:${medId}`;

export function slotTimeOf(med: Medication, slot: MedSlot): string {
  return med.schedule.times?.[slot] ?? DEFAULT_SLOT_TIMES[slot];
}

export function isMedScheduledOnDay(med: Medication, date: Date): boolean {
  if (!med.active || med.schedule.kind !== 'daily') return false;
  if (!med.schedule.days || med.schedule.days.length === 0) return true;
  return med.schedule.days.includes(date.getDay());
}

export interface ScheduledDose {
  med: Medication;
  slot: MedSlot;
  time: string;
  log?: MedLog;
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

export function adherenceSummary(
  medications: Medication[],
  logs: MedLog[],
  today: Date,
  days = 14,
): { taken: number; scheduled: number; pct: number } {
  const base = startOfDay(today);
  let scheduled = 0;
  let taken = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(base, -i);
    const doses = dueDosesForDay(medications, logs, d);
    scheduled += doses.length;
    taken += doses.filter((x) => Boolean(x.log)).length;
  }
  const pct = scheduled > 0 ? Math.round((taken / scheduled) * 100) : 100;
  return { taken, scheduled, pct };
}

/**
 * Expands scheduled medications into timed calendar events overlapping `range`.
 * Respects `settings.showInCalendar` and `settings.calendarMode` ('grouped' per person & slot, or 'individual').
 */
export function expandMedEvents(state: MedsState, range: DateRange): CalEvent[] {
  if (!state.settings.showInCalendar) return [];
  const active = state.medications.filter((m) => m.active && m.schedule.kind === 'daily');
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
  expand: (range) => expandMedEvents(medsStore.get(), range),
});

registerShoppingCatalogProvider({
  moduleId: 'meds',
  subscribe: (fn) => medsStore.subscribe(fn),
  getSnapshot: () => medsStore.get().medications,
  getItems: () =>
    medsStore
      .get()
      .medications.filter((m) => m.active)
      .map((m) => ({
        id: medShoppingItemId(m.id),
        name: m.name,
        emoji: '💊',
        cat: 'care' as const,
        sourceModuleId: 'meds' as const,
      })),
});
