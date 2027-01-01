import { addDays, dayKey, startOfDay } from './dates';
import { isMedScheduledOnDay, medIconOf, type MedLog, type MedStock, type MedUnit, type Medication } from './meds';

/* What a pack looks like today and how far it goes. Pure functions for the "today" view of Medikamente. */

export const STRIP = 10;
/** Further ahead a date says less than the plain number. */
const REACH_DAYS = 60;

export type PackForm = 'blister' | 'bottle' | 'object';

const BLISTER = new Set(['capsule', 'capsule-soft', 'tablet-round', 'tablet-oval', 'tablet-double', 'effervescent']);
const BOTTLE = new Set(['drops', 'eyedrops', 'syrup', 'spray']);

export function packFormOf(med: Pick<Medication, 'icon' | 'name' | 'dosage' | 'schedule' | 'pillDesign' | 'stock'>): PackForm {
  const icon = medIconOf(med);
  if (med.pillDesign || BLISTER.has(icon)) return (med.stock?.perDose ?? 1) > STRIP ? 'object' : 'blister';
  return BOTTLE.has(icon) ? 'bottle' : 'object';
}

export interface Blister {
  /** 1 = whole, 0 = pressed out, in between = a divided tablet; used cells come first */
  cells: number[];
  /** the cells that empty with the next dose */
  next: number[];
  /** untouched strips behind the opened one */
  spare: number;
}

export function blisterOf(remaining: number, perDose: number): Blister {
  if (!(remaining > 0)) return { cells: [], next: [], spare: 0 };
  let open = remaining % STRIP || STRIP;
  let spare = Math.round((remaining - open) / STRIP);
  if (perDose > open && spare > 0) {
    // one dose needs both: the last tablets of a strip and the first ones of the next
    open += STRIP;
    spare -= 1;
  }
  const size = Math.ceil(open / STRIP) * STRIP;
  const fill = (amount: number) =>
    Array.from({ length: size }, (_, i) => Math.round(Math.max(0, Math.min(1, amount - (size - 1 - i))) * 100) / 100);
  const cells = fill(open);
  const after = fill(Math.max(0, open - perDose));
  return { cells, next: cells.flatMap((c, i) => (after[i] < c ? [i] : [])), spare };
}

/** The opened bottle and the full ones behind it. Null when nothing is known about the size of a bottle. */
export function bottlesOf(stock: MedStock | undefined): { full: number; rest: number; level: number; spare: number } | null {
  if (!stock?.packSize) return null;
  const full = Math.floor((stock.remaining + 1e-6) / stock.packSize);
  const rest = Math.round((stock.remaining - full * stock.packSize) * 10) / 10;
  // without an opened bottle the next one in line is a full one
  const next = rest <= 0 && full > 0;
  return { full, rest: Math.max(0, rest), level: next ? 1 : rest / stock.packSize, spare: next ? full - 1 : full };
}

const UNIT_WORDS: Record<MedUnit | 'pieces', RegExp> = {
  ml: /^ml\b|^millilit/i,
  drops: /^(tropfen|trpf|gtt|drops?)\b/i,
  puffs: /^(hub|hübe|sprühst|spr[üu]h|stö?ß|stoß|puffs?|sprays?)/i,
  pieces: /^(tabl|kaps|stück|pille|dragee|zäpfchen|beutel|pflaster|tab|caps|pill|piece|sachet|patch)/i,
};

/** Reads “5 ml” or “½ Tablette”. Anything else, such as “100 mg”, says nothing about what leaves the pack. */
export function doseAmountOf(dosage: string, unit: MedUnit | undefined): number | undefined {
  const match = /^\s*(\d+(?:[.,]\d+)?|½)\s*(.+)$/.exec(dosage);
  if (!match || !UNIT_WORDS[unit ?? 'pieces'].test(match[2])) return undefined;
  const amount = match[1] === '½' ? 0.5 : Number(match[1].replace(',', '.'));
  return amount > 0 ? amount : undefined;
}

export type Reach = { kind: 'until'; date: Date } | { kind: 'course' } | { kind: 'empty' } | { kind: 'short' };

/** The last day that is fully covered by the stock. Null without a plan, or when it lasts for a long time. */
export function stockReach(med: Medication, logs: readonly MedLog[], today: Date): Reach | null {
  if (!med.stock || med.schedule.kind !== 'daily' || !med.active || !med.schedule.slots.length) return null;
  const { remaining, perDose } = med.stock;
  if (remaining <= 0) return { kind: 'empty' };
  if (perDose <= 0) return null;
  const base = startOfDay(today);
  const todayKey = dayKey(base);
  const taken = new Set(logs.filter((l) => l.medId === med.id && l.date === todayKey).map((l) => l.slot));
  let left = remaining;
  let last: Date | null = null;
  for (let i = 0; i <= REACH_DAYS; i++) {
    const date = addDays(base, i);
    if (med.schedule.endDate && dayKey(date) > med.schedule.endDate) return { kind: 'course' };
    if (!isMedScheduledOnDay(med, date)) continue;
    const due = med.schedule.slots.filter((s) => i > 0 || !taken.has(s)).length * perDose;
    if (due > left + 1e-6) return last ? { kind: 'until', date: last } : { kind: 'short' };
    left -= due;
    last = date;
  }
  return null;
}

/** Time since the last dose, without any advice about the next one. */
export function sinceParts(takenAt: number, now: number): { days: number; hours: number; minutes: number } {
  const total = Math.max(0, Math.floor((now - takenAt) / 60_000));
  const hours = Math.floor(total / 60);
  return { days: hours >= 48 ? Math.floor(hours / 24) : 0, hours, minutes: total % 60 };
}
