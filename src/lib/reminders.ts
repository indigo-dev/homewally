import { parseReminderSymbol } from './reminderSymbols';
import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, parseYmd, startOfDay } from './dates';
export { parseYmd };
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

const KEY = 'fc.reminders';
const SETTINGS_KEY = 'fc.reminders.settings';
const NUDGES_KEY = 'fc.reminders.nudges';

export const REMINDER_ENTITY_KINDS = [
  'car',
  'caravan',
  'trailer',
  'bike',
  'home',
  'health',
  'documents',
  'contracts',
  'insurance',
  'pet',
  'custom',
] as const;
export type ReminderEntityKind = (typeof REMINDER_ENTITY_KINDS)[number];

/** Entity kinds offered when creating new reminders (health checkups & doctor visits live in the dedicated Health Wapp). */
export const WIZARD_REMINDER_KINDS: readonly ReminderEntityKind[] = REMINDER_ENTITY_KINDS.filter((k) => k !== 'health');

export const REMINDER_KIND_COLORS: Record<ReminderEntityKind, string> = {
  car: '#2563eb',
  caravan: '#0d9488',
  trailer: '#475569',
  bike: '#059669',
  home: '#d97706',
  health: '#e11d48',
  documents: '#7c3aed',
  contracts: '#0284c7',
  insurance: '#4f46e5',
  pet: '#ea580c',
  custom: '#64748b',
};

export const REMINDER_INTERVALS = ['6m', '1y', '2y', '3y', '5y', '10y', '15y', 'once'] as const;
export type ReminderInterval = (typeof REMINDER_INTERVALS)[number];

export const REMINDER_LEAD_OPTIONS = [14, 30, 60, 90] as const;
export type ReminderLeadDays = (typeof REMINDER_LEAD_OPTIONS)[number];

export type ReminderCostCycle = 'monthly' | 'yearly';

/** What has to be done before the deadline. Without one, the title speaks for itself. */
export const REMINDER_TASKS = ['appointment', 'cancel', 'compare', 'renew'] as const;
export type ReminderTask = (typeof REMINDER_TASKS)[number];

/** Notice period of a contract, counted back from the end of its term. */
export const REMINDER_NOTICES = ['none', '2w', '1m', '6w', '2m', '3m'] as const;
export type ReminderNotice = (typeof REMINDER_NOTICES)[number];

export interface ReminderEntity {
  id: string;
  kind: ReminderEntityKind;
  name: string;
  color: string;
  /** Optional default family member for this entity (undefined = whole household) */
  memberId?: string;
  createdAt: number;
}

export interface ReminderItem {
  undoLogId?: string;
  id: string;
  entityId: string;
  title: string;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  interval: ReminderInterval;
  /** Days before `dueDate` when escalating reminders begin */
  leadDays: number;
  /** Optional person assigned to this reminder (falls back to entity.memberId if omitted) */
  memberId?: string;
  /** Optional clinic / workshop / insurer / provider name */
  provider?: string;
  /** Optional cost in integer cents (only displayed when settings.costsEnabled is true) */
  costCents?: number;
  costCycle?: ReminderCostCycle;
  notes?: string;
  task?: ReminderTask;
  /** What happens if nobody acts, in the household's own words */
  otherwise?: string;
  /** Contract, customer or document number. Hidden on shared devices until tapped, never spoken or sent to notifications. */
  contractNo?: string;
  /** Picture chosen by hand (see reminderSymbols.ts); without it the title decides */
  symbol?: string;
  /** Where the papers are kept */
  location?: string;
  /** YYYY-MM-DD end of the current term. If set, `dueDate` is the last day to give notice. */
  termEnd?: string;
  notice?: ReminderNotice;
  /** YYYY-MM-DD of an arranged appointment: the reminder sleeps until then */
  appointment?: string;
  /** HH:MM */
  appointmentTime?: string;
  /** Optional YYYY-MM-DD date until which reminder nudges are deliberately deferred without changing `dueDate` */
  deferUntil?: string;
  active: boolean;
  createdAt: number;
}

export interface ReminderLog {
  id: string;
  itemId: string;
  entityName: string;
  entityKind: ReminderEntityKind;
  title: string;
  color: string;
  /** YYYY-MM-DD when checked off */
  date: string;
  completedAt: number;
  memberId?: string;
  prevDueDate?: string;
  prevActive?: boolean;
  prevTermEnd?: string;
  prevAppointment?: string;
  prevAppointmentTime?: string;
}

export interface RemindersState {
  entities: ReminderEntity[];
  items: ReminderItem[];
  logs: ReminderLog[];
}

export interface RemindersSettings {
  /** Show due dates (not lead notices) in the main calendar */
  showInCalendar: boolean;
  /** Master toggle for escalating reminder banners */
  nudgesEnabled: boolean;
  /** Preferred hour (0..23) for showing daily/periodic reminder banners outside quiet hours */
  nudgeHour: number;
  /** Master toggle for optional contract & insurance cost tracking (default: false) */
  costsEnabled: boolean;
}

/** Per-device map: reminderId -> last YYYY-MM-DD date a banner nudge was shown/dismissed */
export type ReminderNudgeMap = Record<string, string>;

export interface ReminderPreset {
  id: string;
  de: string;
  en: string;
  interval: ReminderInterval;
  leadDays: ReminderLeadDays;
  /** Checked by default in the setup wizard */
  selectedByDefault?: boolean;
  /** Optional fixed month/day hint (e.g. Nov 30 for German KFZ insurance) */
  fixedMonthDay?: [number, number];
  task?: ReminderTask;
}

export const ENTITY_PRESETS: Record<ReminderEntityKind, readonly ReminderPreset[]> = {
  car: [
    {
      id: 'tuv',
      task: 'appointment',
      de: 'TÜV / HU & Abgasuntersuchung',
      en: 'MOT / Technical inspection',
      interval: '2y',
      leadDays: 60,
      selectedByDefault: true,
    },
    {
      id: 'kfz',
      task: 'compare',
      de: 'KFZ-Versicherung prüfen / wechseln',
      en: 'Car insurance check / renewal',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
      fixedMonthDay: [11, 30],
    },
    {
      id: 'service',
      task: 'appointment',
      de: 'Inspektion & Ölwechsel',
      en: 'Service & oil change',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    { id: 'tires', de: 'Reifenwechsel', en: 'Seasonal tire change', interval: '6m', leadDays: 14 },
  ],
  caravan: [
    {
      id: 'tuv',
      task: 'appointment',
      de: 'TÜV / Hauptuntersuchung',
      en: 'Technical inspection (TÜV)',
      interval: '2y',
      leadDays: 60,
      selectedByDefault: true,
    },
    {
      id: 'gas',
      task: 'appointment',
      de: 'Gasprüfung (G 607)',
      en: 'Gas safety inspection',
      interval: '2y',
      leadDays: 60,
      selectedByDefault: true,
    },
    {
      id: 'ins',
      task: 'compare',
      de: 'Wohnwagen-Versicherung',
      en: 'Caravan insurance',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
    },
    { id: 'seal', task: 'appointment', de: 'Dichtigkeitsprüfung', en: 'Watertightness check', interval: '1y', leadDays: 30 },
  ],
  trailer: [
    {
      id: 'tuv',
      task: 'appointment',
      de: 'TÜV / Hauptuntersuchung',
      en: 'Technical inspection (TÜV)',
      interval: '2y',
      leadDays: 60,
      selectedByDefault: true,
    },
    { id: 'ins', task: 'compare', de: 'Anhänger-Versicherung', en: 'Trailer insurance', interval: '1y', leadDays: 60 },
  ],
  bike: [
    {
      id: 'service',
      task: 'appointment',
      de: 'Fahrrad- / E-Bike-Inspektion',
      en: 'Bike / e-bike service',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    { id: 'ins', de: 'Versicherung / Kennzeichen', en: 'Insurance / plate renewal', interval: '1y', leadDays: 30 },
  ],
  home: [
    {
      id: 'heating',
      task: 'appointment',
      de: 'Heizungswartung',
      en: 'Heating system maintenance',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
    },
    {
      id: 'chimney',
      task: 'appointment',
      de: 'Schornsteinfeger',
      en: 'Chimney sweep',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    { id: 'oil', de: 'Heizöl-Füllstand & Lieferung', en: 'Heating oil check & delivery', interval: '1y', leadDays: 60 },
    { id: 'smoke', de: 'Rauchmelder prüfen', en: 'Test smoke detectors', interval: '1y', leadDays: 14 },
    { id: 'filter', de: 'Wasserfilter / Entkalkung', en: 'Water filter / descaling', interval: '6m', leadDays: 14 },
  ],
  health: [
    {
      id: 'dental',
      task: 'appointment',
      de: 'Zahnreinigung & Prophylaxe',
      en: 'Dental cleaning & checkup',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    {
      id: 'skin',
      task: 'appointment',
      de: 'Vorsorge / Hautscreening',
      en: 'Preventive checkup / skin screening',
      interval: '2y',
      leadDays: 60,
    },
    { id: 'eye', task: 'appointment', de: 'Augenarzt-Kontrolle', en: 'Eye exam', interval: '2y', leadDays: 30 },
    { id: 'vaccine', task: 'appointment', de: 'Impfauffrischung prüfen', en: 'Check vaccine boosters', interval: '5y', leadDays: 60 },
  ],
  documents: [
    {
      id: 'idcard',
      task: 'renew',
      de: 'Personalausweis verlängern',
      en: 'Renew national ID card',
      interval: '10y',
      leadDays: 90,
      selectedByDefault: true,
    },
    {
      id: 'passport',
      task: 'renew',
      de: 'Reisepass verlängern',
      en: 'Renew passport',
      interval: '10y',
      leadDays: 90,
      selectedByDefault: true,
    },
    { id: 'license', task: 'renew', de: 'Führerschein prüfen / umtauschen', en: 'Driver’s license renewal', interval: '15y', leadDays: 90 },
  ],
  contracts: [
    {
      id: 'power',
      task: 'compare',
      de: 'Stromvertrag prüfen',
      en: 'Electricity contract review',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
    },
    { id: 'gas', task: 'compare', de: 'Gasvertrag prüfen', en: 'Gas contract review', interval: '1y', leadDays: 60 },
    {
      id: 'mobile',
      task: 'cancel',
      de: 'Handyvertrag / Tarif',
      en: 'Mobile phone plan',
      interval: '2y',
      leadDays: 90,
      selectedByDefault: true,
    },
    {
      id: 'internet',
      task: 'cancel',
      de: 'Internet & Festnetz',
      en: 'Internet & landline',
      interval: '2y',
      leadDays: 90,
      selectedByDefault: true,
    },
    { id: 'tv', task: 'cancel', de: 'Fernsehen / Streaming-Abo', en: 'TV / streaming subscription', interval: '1y', leadDays: 30 },
    { id: 'club', task: 'cancel', de: 'Mitgliedschaft / BahnCard', en: 'Membership / rail card', interval: '1y', leadDays: 60 },
  ],
  insurance: [
    {
      id: 'liability',
      task: 'compare',
      de: 'Privathaftpflicht',
      en: 'Personal liability insurance',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
    },
    {
      id: 'home',
      task: 'compare',
      de: 'Hausratversicherung',
      en: 'Household contents insurance',
      interval: '1y',
      leadDays: 60,
      selectedByDefault: true,
    },
    { id: 'legalTraffic', task: 'compare', de: 'Verkehrsrechtsschutz', en: 'Traffic legal protection', interval: '1y', leadDays: 60 },
    {
      id: 'legalFull',
      task: 'compare',
      de: 'Vollständige Rechtsschutz',
      en: 'Comprehensive legal protection',
      interval: '1y',
      leadDays: 60,
    },
    { id: 'dental', task: 'compare', de: 'Zahnzusatzversicherung', en: 'Supplementary dental insurance', interval: '1y', leadDays: 60 },
    {
      id: 'hospital',
      task: 'compare',
      de: 'Krankenhauszusatzversicherung',
      en: 'Hospital supplemental insurance',
      interval: '1y',
      leadDays: 60,
    },
    {
      id: 'disability',
      task: 'compare',
      de: 'Berufs- / Arbeitsunfähigkeit',
      en: 'Disability / income protection',
      interval: '1y',
      leadDays: 60,
    },
    { id: 'building', task: 'compare', de: 'Wohngebäudeversicherung', en: 'Homeowners building insurance', interval: '1y', leadDays: 60 },
  ],
  pet: [
    {
      id: 'vaccine',
      task: 'appointment',
      de: 'Tierarzt & Impfung',
      en: 'Vet checkup & vaccination',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    { id: 'worm', de: 'Wurmkur / Zeckenschutz', en: 'Deworming / tick protection', interval: '6m', leadDays: 14 },
    { id: 'ins', de: 'Tierhaftpflicht / Krankenversicherung', en: 'Pet insurance', interval: '1y', leadDays: 60 },
  ],
  custom: [],
};

/** Entries that run for a term and have to be cancelled in time. */
export const isContractKind = (kind: ReminderEntityKind) => kind === 'contracts' || kind === 'insurance';

export function defaultReminderTask(kind: ReminderEntityKind): ReminderTask | undefined {
  if (kind === 'contracts') return 'cancel';
  if (kind === 'insurance') return 'compare';
  if (kind === 'documents') return 'renew';
  return kind === 'custom' || kind === 'home' ? undefined : 'appointment';
}

const KIND_SET = new Set<string>(REMINDER_ENTITY_KINDS);
const INTERVAL_SET = new Set<string>(REMINDER_INTERVALS);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const TASK_SET = new Set<string>(REMINDER_TASKS);
const NOTICE_SET = new Set<string>(REMINDER_NOTICES);
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function defaultRemindersState(): RemindersState {
  return { entities: [], items: [], logs: [] };
}

export function defaultRemindersSettings(): RemindersSettings {
  return {
    showInCalendar: true,
    nudgesEnabled: true,
    nudgeHour: 9,
    costsEnabled: false,
  };
}

export function validReminderDate(value: string) {
  return YMD_RE.test(value) && dayKey(parseYmd(value)) === value;
}

export function scopedReminders(state: RemindersState, allowed?: readonly string[]): RemindersState {
  if (!allowed) return state;
  if (!allowed.length) return { entities: [], items: [], logs: [] };
  const visible = (row: { memberId?: string }) => !row.memberId || allowed.includes(row.memberId);
  const entities = state.entities.filter(visible);
  const ids = new Set(entities.map((e) => e.id));
  const items = state.items.filter((i) => ids.has(i.entityId) && visible(i));
  const itemIds = new Set(items.map((i) => i.id));
  return { entities, items, logs: state.logs.filter((l) => visible(l) && itemIds.has(l.itemId)) };
}

export function reminderRows(state: RemindersState, today: Date) {
  const entities = new Map(state.entities.map((e) => [e.id, e]));
  return state.items
    .flatMap((item) => {
      const entity = entities.get(item.entityId);
      if (!entity || !item.active) return [];
      return [
        {
          item,
          entity,
          ownerId: item.memberId ?? entity.memberId,
          days: daysUntilDue(item.dueDate, today),
          urgency: reminderUrgency(item, today),
          wake: reminderWakeDate(item),
          awake: isReminderAwake(item, today),
        },
      ];
    })
    .sort((a, b) => a.days - b.days || a.item.title.localeCompare(b.item.title) || a.entity.name.localeCompare(b.entity.name));
}

export function daysUntilDue(dueDate: string, today = new Date()): number {
  return Math.round((startOfDay(parseYmd(dueDate)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

export function formatReminderCountdown(days: number): string {
  if (days < 0) {
    const abs = Math.abs(days);
    return abs >= 14 ? t('reminders.overdueWeeks', { n: Math.round(abs / 7) }) : t('reminders.overdueDays', { n: abs });
  }
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  if (days <= 30) return t('dashboard.inDays', { n: days });
  if (days <= 59) return t('reminders.inWeeks', { n: Math.round(days / 7) });
  return t('reminders.inMonths', { n: Math.round(days / 30) });
}

/** Adds `months` calendar months safely (clamping day-of-month to end of target month, e.g. Jan 31 + 1m -> Feb 28). */
export function addCalendarMonths(base: Date, months: number): Date {
  const y = base.getFullYear();
  const m = base.getMonth() + months;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(base.getDate(), maxDay));
}

export function intervalMonths(interval: ReminderInterval): number {
  switch (interval) {
    case '6m':
      return 6;
    case '1y':
      return 12;
    case '2y':
      return 24;
    case '3y':
      return 36;
    case '5y':
      return 60;
    case '10y':
      return 120;
    case '15y':
      return 180;
    case 'once':
      return 0;
  }
}

/** Advances a due date by one full cycle from today (or from current dueDate if completed early in the same cycle). */
export function advanceDueDate(dueDate: string, interval: ReminderInterval, today = new Date()): string {
  const months = intervalMonths(interval);
  if (months <= 0) return dueDate;
  const base = startOfDay(today);
  const due = startOfDay(parseYmd(dueDate));
  // If completed ahead of schedule (still in the future), advance from the scheduled due date so annual deadlines stay anchored;
  // if overdue or completed today, advance from today.
  const anchor = due.getTime() > base.getTime() ? due : base;
  return dayKey(addCalendarMonths(anchor, months));
}

/** Last day to give notice so that a contract does not run on. */
export function noticeDeadline(termEnd: string, notice: ReminderNotice = 'none'): string {
  const end = parseYmd(termEnd);
  if (notice === 'none') return termEnd;
  const n = Number(notice[0]);
  return dayKey(notice.endsWith('w') ? addDays(end, -7 * n) : addCalendarMonths(end, -n));
}

/** The next deadline once this one is done. A contract keeps its own rhythm, no matter when somebody took care of it. */
export function nextCycle(item: ReminderItem, today = new Date()): { dueDate: string; termEnd?: string } {
  const months = intervalMonths(item.interval);
  if (!item.termEnd || months <= 0) return { dueDate: advanceDueDate(item.dueDate, item.interval, today) };
  const from = parseYmd(item.termEnd);
  const day = dayKey(today);
  for (let n = 1; ; n++) {
    const termEnd = dayKey(addCalendarMonths(from, months * n));
    const dueDate = noticeDeadline(termEnd, item.notice);
    if (dueDate > day) return { dueDate, termEnd };
  }
}

/* ------------------------------------------------------------------ Sleeping & waking */

type Wakeable = Pick<ReminderItem, 'dueDate' | 'leadDays' | 'appointment' | 'deferUntil'>;

/** YYYY-MM-DD from which a reminder asks for attention. */
export function reminderWakeDate(item: Wakeable): string {
  const wake = item.appointment ?? dayKey(addDays(parseYmd(item.dueDate), -item.leadDays));
  return item.deferUntil && item.deferUntil > wake ? item.deferUntil : wake;
}

/** A deadline that is due or missed always stays in view, even while its banner is paused. */
export function isReminderAwake(item: Wakeable, today = new Date()): boolean {
  const day = dayKey(today);
  return item.dueDate <= day || reminderWakeDate(item) <= day;
}

export interface ReminderForecast {
  dueDate: string;
  wake: string;
  awake: boolean;
}

/**
 * The same reminder on a later day, for looking ahead. Everything before that day counts as done in time.
 * Returns null once a one-time reminder is over.
 */
export function reminderOn(item: ReminderItem, date: Date, today = new Date()): ReminderForecast | null {
  const day = dayKey(date);
  if (day <= dayKey(today)) return { dueDate: item.dueDate, wake: reminderWakeDate(item), awake: isReminderAwake(item, today) };
  const over = (i: ReminderItem) => i.dueDate < day || (!!i.appointment && i.appointment < day);
  let cur = item;
  while (over(cur)) {
    if (cur.interval === 'once') return null;
    const next = nextCycle(cur, parseYmd(cur.appointment && cur.appointment < cur.dueDate ? cur.appointment : cur.dueDate));
    cur = { ...cur, ...next, appointment: undefined, deferUntil: undefined };
  }
  const wake = reminderWakeDate(cur);
  return { dueDate: cur.dueDate, wake, awake: wake <= day };
}

/** Suggests a smart default due date for a wizard preset (honoring fixed month/day like Nov 30 when configured). */
export function suggestPresetDueDate(preset: ReminderPreset, today = new Date()): string {
  const base = startOfDay(today);
  if (preset.fixedMonthDay) {
    const [m, d] = preset.fixedMonthDay;
    let cand = new Date(base.getFullYear(), m - 1, d);
    if (cand.getTime() < base.getTime()) cand = new Date(base.getFullYear() + 1, m - 1, d);
    return dayKey(cand);
  }
  const months = intervalMonths(preset.interval);
  return dayKey(addCalendarMonths(base, months > 0 ? Math.min(months, 12) : 6));
}

/* ------------------------------------------------------------------ Escalating Nudge Engine */

export type ReminderUrgency = 'overdue' | 'urgent' | 'upcoming' | 'ok';

export function reminderUrgency(item: Pick<ReminderItem, 'dueDate' | 'leadDays'>, today = new Date()): ReminderUrgency {
  const days = daysUntilDue(item.dueDate, today);
  if (days < 0) return 'overdue';
  if (days <= 7) return 'urgent';
  if (days <= item.leadDays) return 'upcoming';
  return 'ok';
}

/**
 * Escalating reminder cadence (in days between repeated nudges until checked off):
 * - outside lead window: null (silent)
 * - > 30 days left (within lead): every 14 days
 * - 8..30 days left: every 7 days
 * - 2..7 days left: every 2 days
 * - <= 1 day left or overdue: daily (1 day)
 */
export function escalationCadenceDays(daysLeft: number, leadDays: number): number | null {
  if (daysLeft > leadDays) return null;
  if (daysLeft > 30) return 14;
  if (daysLeft > 7) return 7;
  if (daysLeft > 1) return 2;
  return 1;
}

/** After an appointment the question whether it worked out follows the same steps, even long before the deadline. */
function nudgeCadence(item: ReminderItem, day: Date): number | null {
  const daysLeft = daysUntilDue(item.dueDate, day);
  return escalationCadenceDays(daysLeft, item.appointment ? Math.max(item.leadDays, daysLeft) : item.leadDays);
}

/** Returns all active reminders that should surface a nudge banner right now given per-device last-nudged dates. */
export function dueReminderNudges(
  items: readonly ReminderItem[],
  nudgeMap: Readonly<ReminderNudgeMap>,
  now = new Date(),
  nudgeHour = 9,
): ReminderItem[] {
  if (now.getHours() < nudgeHour) return [];
  const today = startOfDay(now);
  const todayKey = dayKey(today);
  return items
    .filter((item) => {
      if (!item.active) return false;
      const wake = reminderWakeDate(item);
      if (wake > todayKey) return false;
      const cadence = nudgeCadence(item, today);
      if (cadence === null) return false;
      const last = nudgeMap[item.id];
      // Waking up again always counts, no matter when the banner was last seen.
      if (!last || !YMD_RE.test(last) || last < wake) return true;
      const daysSinceLast = Math.round((today.getTime() - startOfDay(parseYmd(last)).getTime()) / 86_400_000);
      return daysSinceLast >= cadence;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Returns the upcoming Saturday (or next Saturday if today is already Saturday/Sunday) as YYYY-MM-DD. */
export function nextWeekendYmd(today = new Date()): string {
  const wd = today.getDay(); // 0=Sun..6=Sat
  const daysToSat = wd === 6 ? 7 : (6 - wd + 7) % 7 || 7;
  return dayKey(addDays(startOfDay(today), daysToSat));
}

/** Defers nudges for a reminder until `untilYmd` (or clears deferral if undefined) without touching its real `dueDate`. */
export function deferReminderUntil(itemId: string, untilYmd: string | undefined): boolean {
  if (untilYmd !== undefined && !validReminderDate(untilYmd)) return false;
  let updated = false;
  remindersStore.set((cur) => {
    const idx = cur.items.findIndex((i) => i.id === itemId);
    if (idx < 0) return cur;
    updated = true;
    const item = cur.items[idx];
    const nextItem: ReminderItem = { ...item };
    if (untilYmd) nextItem.deferUntil = untilYmd;
    else delete nextItem.deferUntil;
    return { ...cur, items: cur.items.map((x, i) => (i === idx ? nextItem : x)) };
  });
  return updated;
}

/** Books an appointment (or removes it): the reminder sleeps until then and asks afterwards how it went. */
export function setReminderAppointment(itemId: string, date?: string, time?: string): boolean {
  if (date !== undefined && !validReminderDate(date)) return false;
  const known = remindersStore.get().items.some((i) => i.id === itemId);
  if (!known) return false;
  remindersStore.set((cur) => ({
    ...cur,
    items: cur.items.map((i) =>
      i.id === itemId
        ? { ...i, appointment: date, appointmentTime: date && time && HM_RE.test(time) ? time : undefined, deferUntil: undefined }
        : i,
    ),
  }));
  return true;
}

/** The cadence can shorten while a reminder is snoozed. */
export function nextReminderNudge(item: ReminderItem, now: Date, hour: number) {
  for (let offset = 1; offset <= 14; offset++) {
    const next = addDays(startOfDay(now), offset);
    next.setHours(hour);
    const cadence = nudgeCadence(item, next);
    if (cadence !== null && offset >= cadence) return next;
  }
  return null;
}

/* ------------------------------------------------------------------ Sanitization & Stores */

function sanitizeEntity(raw: unknown): ReminderEntity | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const kind: ReminderEntityKind = typeof raw.kind === 'string' && KIND_SET.has(raw.kind) ? (raw.kind as ReminderEntityKind) : 'custom';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : REMINDER_KIND_COLORS[kind];
  return {
    id: raw.id,
    kind,
    name,
    color,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

const asText = (raw: unknown) => (typeof raw === 'string' && raw.trim() ? raw.trim() : undefined);
const asDate = (raw: unknown) => (typeof raw === 'string' && validReminderDate(raw) ? raw : undefined);
const asTime = (raw: unknown) => (typeof raw === 'string' && HM_RE.test(raw) ? raw : undefined);

/** Optional fields, only present when set: older devices and backups stay comparable. */
function itemDetails(raw: Partial<Record<keyof ReminderItem, unknown>>): Partial<ReminderItem> {
  const termEnd = asDate(raw.termEnd);
  const appointment = asDate(raw.appointment);
  const all: Partial<ReminderItem> = {
    task: typeof raw.task === 'string' && TASK_SET.has(raw.task) ? (raw.task as ReminderTask) : undefined,
    otherwise: asText(raw.otherwise),
    contractNo: asText(raw.contractNo),
    location: asText(raw.location),
    symbol: parseReminderSymbol(raw.symbol) && (raw.symbol as string),
    termEnd,
    notice: termEnd && typeof raw.notice === 'string' && NOTICE_SET.has(raw.notice) ? (raw.notice as ReminderNotice) : undefined,
    appointment,
    appointmentTime: appointment ? asTime(raw.appointmentTime) : undefined,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined));
}

function sanitizeItem(raw: unknown): ReminderItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const entityId = typeof raw.entityId === 'string' ? raw.entityId : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const dueDate = typeof raw.dueDate === 'string' && YMD_RE.test(raw.dueDate) ? raw.dueDate : '';
  if (!entityId || !title || !dueDate) return null;
  const interval: ReminderInterval =
    typeof raw.interval === 'string' && INTERVAL_SET.has(raw.interval) ? (raw.interval as ReminderInterval) : '1y';
  const leadDays =
    typeof raw.leadDays === 'number' && Number.isFinite(raw.leadDays) ? Math.max(7, Math.min(180, Math.round(raw.leadDays))) : 30;
  const costCents =
    typeof raw.costCents === 'number' && Number.isFinite(raw.costCents) && raw.costCents > 0 ? Math.round(raw.costCents) : undefined;
  const costCycle: ReminderCostCycle | undefined =
    costCents !== undefined ? (raw.costCycle === 'monthly' ? 'monthly' : 'yearly') : undefined;
  return {
    id: raw.id,
    entityId,
    undoLogId: typeof raw.undoLogId === 'string' ? raw.undoLogId : undefined,
    title,
    dueDate,
    interval,
    leadDays,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    provider: typeof raw.provider === 'string' && raw.provider.trim() ? raw.provider.trim() : undefined,
    costCents,
    costCycle,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    ...itemDetails(raw),
    ...(typeof raw.deferUntil === 'string' && validReminderDate(raw.deferUntil) ? { deferUntil: raw.deferUntil } : {}),
    active: raw.active !== false,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function sanitizeLog(raw: unknown): ReminderLog | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const itemId = typeof raw.itemId === 'string' ? raw.itemId : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!itemId || !title || !date) return null;
  const entityKind: ReminderEntityKind =
    typeof raw.entityKind === 'string' && KIND_SET.has(raw.entityKind) ? (raw.entityKind as ReminderEntityKind) : 'custom';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : REMINDER_KIND_COLORS[entityKind];
  return {
    id: raw.id,
    itemId,
    entityName: typeof raw.entityName === 'string' ? raw.entityName.trim() : '',
    entityKind,
    title,
    color,
    date,
    completedAt: typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) ? raw.completedAt : Date.now(),
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    prevDueDate: typeof raw.prevDueDate === 'string' && YMD_RE.test(raw.prevDueDate) ? raw.prevDueDate : undefined,
    prevActive: typeof raw.prevActive === 'boolean' ? raw.prevActive : undefined,
    ...(asDate(raw.prevTermEnd) ? { prevTermEnd: asDate(raw.prevTermEnd) } : {}),
    ...(asDate(raw.prevAppointment) ? { prevAppointment: asDate(raw.prevAppointment) } : {}),
    ...(asTime(raw.prevAppointmentTime) ? { prevAppointmentTime: asTime(raw.prevAppointmentTime) } : {}),
  };
}

export function parseRemindersState(raw: unknown): RemindersState {
  if (!isRecord(raw)) return defaultRemindersState();
  const entities = Array.isArray(raw.entities) ? raw.entities.map(sanitizeEntity).filter((x): x is ReminderEntity => !!x) : [];
  const items = Array.isArray(raw.items) ? raw.items.map(sanitizeItem).filter((x): x is ReminderItem => !!x) : [];
  const logs = Array.isArray(raw.logs) ? raw.logs.map(sanitizeLog).filter((x): x is ReminderLog => !!x) : [];
  return { entities, items, logs };
}

export function parseRemindersSettings(raw: unknown): RemindersSettings {
  const def = defaultRemindersSettings();
  if (!isRecord(raw)) return def;
  const showInCalendar = typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar;
  const nudgesEnabled = typeof raw.nudgesEnabled === 'boolean' ? raw.nudgesEnabled : def.nudgesEnabled;
  const nudgeHour =
    typeof raw.nudgeHour === 'number' && Number.isInteger(raw.nudgeHour) && raw.nudgeHour >= 0 && raw.nudgeHour <= 23
      ? raw.nudgeHour
      : def.nudgeHour;
  const costsEnabled = typeof raw.costsEnabled === 'boolean' ? raw.costsEnabled : def.costsEnabled;
  return { showInCalendar, nudgesEnabled, nudgeHour, costsEnabled };
}

function parseNudgeMap(raw: unknown): ReminderNudgeMap {
  if (!isRecord(raw)) return {};
  const out: ReminderNudgeMap = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k && typeof v === 'string' && YMD_RE.test(v)) out[k] = v;
  }
  return out;
}

export const remindersStore = persisted<RemindersState>(KEY, parseRemindersState);
export const remindersSettingsStore = persisted<RemindersSettings>(SETTINGS_KEY, parseRemindersSettings);
export const reminderNudgesStore = persisted<ReminderNudgeMap>(NUDGES_KEY, parseNudgeMap);

/* ------------------------------------------------------------------ Voice Lookup & Cost Summary */

function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Matches a spoken query like "Gasprüfung", "Wohnwagen TÜV", or "Zahnreinigung" against active reminders & their entities. */
export function findReminderByQuery(state: RemindersState, query: string): { item: ReminderItem; entity?: ReminderEntity } | null {
  const q = normText(query);
  if (!q) return null;
  const entityById = new Map(state.entities.map((e) => [e.id, e]));
  const active = state.items.filter((x) => x.active);
  if (active.length === 0) return null;

  const fullText = (item: ReminderItem) => {
    const ent = entityById.get(item.entityId);
    return normText(ent ? `${ent.name} ${item.title}` : item.title);
  };

  const words = q.split(' ');
  const matches = active.filter((item) => {
    const text = fullText(item);
    return text === q || normText(item.title) === q || words.every((w) => (w.length >= 3 ? text.includes(w) : text.split(' ').includes(w)));
  });
  if (matches.length !== 1) return null;
  return { item: matches[0], entity: entityById.get(matches[0].entityId) };
}

/** Computes total monthly & yearly cents across active reminders with cost info. */
export function summarizeReminderCosts(items: readonly ReminderItem[]): { monthlyCents: number; yearlyCents: number; count: number } {
  let yearlyCents = 0;
  let count = 0;
  for (const item of items) {
    if (!item.active || !item.costCents || item.costCents <= 0) continue;
    count++;
    yearlyCents += item.costCycle === 'monthly' ? item.costCents * 12 : item.costCents;
  }
  return { monthlyCents: Math.round(yearlyCents / 12), yearlyCents, count };
}

/* ------------------------------------------------------------------ Mutations */

export function upsertReminderEntity(
  entity: Omit<ReminderEntity, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): ReminderEntity {
  const clean: ReminderEntity = {
    id: entity.id || uid(),
    kind: KIND_SET.has(entity.kind) ? entity.kind : 'custom',
    name: entity.name.trim(),
    color: HEX_RE.test(entity.color) ? entity.color : (REMINDER_KIND_COLORS[entity.kind] ?? REMINDER_KIND_COLORS.custom),
    memberId: entity.memberId || undefined,
    createdAt: entity.createdAt ?? Date.now(),
  };
  if (!clean.name) return clean;
  remindersStore.set((cur) => ({
    ...cur,
    entities: cur.entities.some((e) => e.id === clean.id)
      ? cur.entities.map((e) => (e.id === clean.id ? clean : e))
      : [...cur.entities, clean],
  }));
  return clean;
}

export function removeReminderEntity(entityId: string): void {
  const removedItemIds = new Set(
    remindersStore
      .get()
      .items.filter((i) => i.entityId === entityId)
      .map((i) => i.id),
  );
  remindersStore.set((cur) => ({
    ...cur,
    entities: cur.entities.filter((e) => e.id !== entityId),
    items: cur.items.filter((i) => i.entityId !== entityId),
  }));
  if (removedItemIds.size > 0) {
    reminderNudgesStore.set((cur) => {
      const next = { ...cur };
      for (const id of removedItemIds) delete next[id];
      return next;
    });
  }
}

export function upsertReminderItem(item: Omit<ReminderItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): ReminderItem {
  const costCents = item.costCents && item.costCents > 0 ? Math.round(item.costCents) : undefined;
  const clean: ReminderItem = {
    id: item.id || uid(),
    entityId: item.entityId,
    title: item.title.trim(),
    dueDate: item.dueDate,
    interval: INTERVAL_SET.has(item.interval) ? item.interval : '1y',
    leadDays: Math.max(7, Math.min(180, Math.round(item.leadDays))),
    memberId: item.memberId || undefined,
    provider: item.provider?.trim() || undefined,
    costCents,
    costCycle: costCents ? (item.costCycle === 'monthly' ? 'monthly' : 'yearly') : undefined,
    notes: item.notes?.trim() || undefined,
    ...itemDetails(item),
    active: item.active !== false,
    createdAt: item.createdAt ?? Date.now(),
  };
  if (!clean.title || !clean.entityId || !validReminderDate(clean.dueDate)) throw new Error('Invalid reminder');
  remindersStore.set((cur) => ({
    ...cur,
    items: cur.items.some((x) => x.id === clean.id) ? cur.items.map((x) => (x.id === clean.id ? clean : x)) : [...cur.items, clean],
  }));
  return clean;
}

export function createEntityWithReminders(
  entityDraft: Omit<ReminderEntity, 'id' | 'createdAt'> & { id?: string },
  itemDrafts: Array<Omit<ReminderItem, 'id' | 'entityId' | 'createdAt'>>,
): ReminderEntity {
  if (!entityDraft.name.trim() || itemDrafts.some((d) => !d.title.trim() || !validReminderDate(d.dueDate)))
    throw new Error('Invalid reminder draft');
  const entity = upsertReminderEntity(entityDraft);
  for (const draft of itemDrafts) {
    upsertReminderItem({ ...draft, entityId: entity.id });
  }
  return entity;
}

export function removeReminderItem(itemId: string): void {
  remindersStore.set((cur) => ({ ...cur, items: cur.items.filter((x) => x.id !== itemId) }));
  reminderNudgesStore.set((cur) => {
    if (!(itemId in cur)) return cur;
    const next = { ...cur };
    delete next[itemId];
    return next;
  });
}

/**
 * Checks off a reminder: logs completion, clears nudge cooldown, and advances dueDate (or archives if `once` or cancelled).
 * For contracts `next.termEnd` sets the new term, otherwise `next.dueDate` the new deadline.
 */
export function completeReminderItem(
  itemId: string,
  today = new Date(),
  expected?: ReminderItem,
  next: { dueDate?: string; termEnd?: string; ended?: boolean } = {},
): ReminderLog | null {
  const cur = remindersStore.get();
  const item = scopedReminders(cur, miniAppsStore.get().builtInMembers?.reminders).items.find((x) => x.id === itemId);
  if (!item?.active || (expected && item !== expected) || !validReminderDate(item.dueDate)) return null;
  const entity = cur.entities.find((e) => e.id === item.entityId);
  const todayStr = dayKey(startOfDay(today));
  if (!entity || cur.logs.some((l) => l.itemId === item.id && l.date === todayStr)) return null;
  const over = item.interval === 'once' || !!next.ended;
  const planned = nextCycle(item, today);
  const termEnd = item.termEnd ? (next.termEnd ?? planned.termEnd) : undefined;
  if (!over && termEnd && !validReminderDate(termEnd)) return null;
  const dueDate = next.dueDate ?? (termEnd ? noticeDeadline(termEnd, item.notice) : planned.dueDate);
  if (!over && (!validReminderDate(dueDate) || dueDate <= todayStr)) return null;
  const entry: ReminderLog = {
    id: uid(),
    itemId: item.id,
    entityName: entity.name,
    entityKind: entity.kind,
    title: item.title,
    color: entity.color,
    date: todayStr,
    completedAt: Date.now(),
    memberId: item.memberId ?? entity.memberId,
    prevDueDate: item.dueDate,
    prevActive: item.active,
    prevTermEnd: item.termEnd,
    prevAppointment: item.appointment,
    prevAppointmentTime: item.appointmentTime,
  };
  const nextItems = cur.items.map((x) => {
    if (x.id !== itemId) return x;
    return {
      ...x,
      undoLogId: entry.id,
      deferUntil: undefined,
      appointment: undefined,
      appointmentTime: undefined,
      active: !over,
      dueDate: over ? x.dueDate : dueDate,
      termEnd: over ? x.termEnd : termEnd,
    };
  });
  remindersStore.set({
    ...cur,
    items: nextItems,
    logs: [entry, ...[...cur.logs].sort((a, b) => b.completedAt - a.completedAt).slice(0, 199)],
  });
  reminderNudgesStore.set((map) => {
    if (!(itemId in map)) return map;
    const next = { ...map };
    delete next[itemId];
    return next;
  });
  return entry;
}

export function canUndoReminder(state: RemindersState, log: ReminderLog) {
  return (
    !!log.prevDueDate &&
    validReminderDate(log.prevDueDate) &&
    state.items.some((i) => i.id === log.itemId && i.undoLogId === log.id) &&
    !state.logs.some((l) => l.itemId === log.itemId && l.id !== log.id && (l.date >= log.date || l.completedAt >= log.completedAt))
  );
}

export function undoReminderLog(logId: string) {
  const cur = remindersStore.get();
  const log = cur.logs.find((l) => l.id === logId);
  if (!log || !canUndoReminder(cur, log) || !scopedReminders(cur, miniAppsStore.get().builtInMembers?.reminders).logs.includes(log))
    return false;
  remindersStore.set({
    ...cur,
    logs: cur.logs.filter((l) => l.id !== logId),
    items: cur.items.map((x) =>
      x.id === log.itemId && log.prevDueDate
        ? {
            ...x,
            undoLogId: undefined,
            dueDate: log.prevDueDate,
            active: log.prevActive ?? true,
            termEnd: log.prevTermEnd ?? x.termEnd,
            appointment: log.prevAppointment,
            appointmentTime: log.prevAppointmentTime,
          }
        : x,
    ),
  });
  return true;
}

export function markReminderNudged(itemId: string, today = new Date()): void {
  const key = dayKey(startOfDay(today));
  reminderNudgesStore.set((cur) => ({ ...cur, [itemId]: key }));
}

export function updateRemindersSettings(patch: Partial<RemindersSettings>): void {
  remindersSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function pruneRemindersMember(memberId: string): void {
  remindersStore.set((cur) => ({
    entities: cur.entities.map((e) => (e.memberId === memberId ? { ...e, memberId: undefined } : e)),
    items: cur.items.map((i) => (i.memberId === memberId ? { ...i, memberId: undefined } : i)),
    logs: cur.logs.map((l) => (l.memberId === memberId ? { ...l, memberId: undefined } : l)),
  }));
}

/** Seeds a friendly starter set (car + IDs & documents + electricity contract) so new users see the entity concept right away. */
export function seedRemindersStarter(memberIds: readonly string[], lang = getLanguage(), today = new Date()): void {
  const isDe = lang === 'de';
  const base = startOfDay(today);
  const firstMember = memberIds[0];

  const car = createEntityWithReminders({ kind: 'car', name: isDe ? 'Familienauto' : 'Family car', color: REMINDER_KIND_COLORS.car }, [
    {
      title: isDe ? 'TÜV / HU & AU' : 'Technical inspection (MOT)',
      dueDate: dayKey(addDays(base, 24)),
      interval: '2y',
      leadDays: 60,
      task: 'appointment',
      active: true,
    },
    {
      title: isDe ? 'KFZ-Versicherung prüfen' : 'Car insurance check',
      dueDate: suggestPresetDueDate(ENTITY_PRESETS.car[1], base),
      interval: '1y',
      leadDays: 60,
      task: 'compare',
      active: true,
    },
  ]);
  void car;

  createEntityWithReminders(
    {
      kind: 'documents',
      name: isDe ? 'Ausweise & Dokumente' : 'IDs & documents',
      color: REMINDER_KIND_COLORS.documents,
      memberId: firstMember,
    },
    [
      {
        title: isDe ? 'Personalausweis verlängern' : 'Renew national ID card',
        dueDate: dayKey(addDays(base, 65)),
        interval: '10y',
        leadDays: 90,
        task: 'renew',
        memberId: firstMember,
        active: true,
      },
    ],
  );

  createEntityWithReminders({ kind: 'contracts', name: isDe ? 'Verträge' : 'Contracts', color: REMINDER_KIND_COLORS.contracts }, [
    {
      title: isDe ? 'Stromvertrag prüfen' : 'Electricity contract review',
      dueDate: dayKey(addDays(base, 95)),
      termEnd: dayKey(addCalendarMonths(addDays(base, 95), 1)),
      notice: '1m',
      task: 'compare',
      interval: '1y',
      leadDays: 60,
      active: true,
    },
  ]);
}

export function useReminders() {
  const state = usePersisted(remindersStore);
  const settings = usePersisted(remindersSettingsStore);
  return {
    state,
    settings,
    upsertEntity: upsertReminderEntity,
    removeEntity: removeReminderEntity,
    upsertItem: upsertReminderItem,
    createEntityWithReminders,
    removeItem: removeReminderItem,
    completeItem: completeReminderItem,
    setAppointment: setReminderAppointment,
    undoLog: undoReminderLog,
    updateSettings: updateRemindersSettings,
  };
}

/* ------------------------------------------------------------------ Calendar Integration (Due Dates Only!) */

export function expandReminderEvents(
  state: RemindersState,
  settings: RemindersSettings,
  range: DateRange,
  allowed = miniAppsStore.get().builtInMembers?.reminders,
): CalEvent[] {
  if (!settings.showInCalendar) return [];
  state = scopedReminders(state, allowed);
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const calName = t('titles.reminders');
  const entityById = new Map(state.entities.map((e) => [e.id, e]));
  const out: CalEvent[] = [];
  for (const item of state.items) {
    if (!item.active) continue;
    const entity = entityById.get(item.entityId);
    if (!entity) continue;
    const memberId = item.memberId ?? entity.memberId;
    const label = `${entity.name}: ${item.title}`;
    if (item.appointment && item.appointment >= startKey && item.appointment < endKey) {
      const at = parseYmd(item.appointment);
      const [h, m] = (item.appointmentTime ?? '').split(':').map(Number);
      if (item.appointmentTime) at.setHours(h, m);
      out.push({
        key: `reminders:${item.id}:at:${item.appointment}`,
        reminderItemId: item.id,
        title: t('reminders.appointmentEvent', { title: label }),
        start: at,
        end: item.appointmentTime ? new Date(at.getTime() + 60 * 60_000) : addDays(at, 1),
        allDay: !item.appointmentTime,
        location: item.provider,
        calendarName: calName,
        sourceModuleId: 'reminders',
        appointment: true,
        memberIds: memberId ? [memberId] : [],
      });
    }
    if (item.dueDate < startKey || item.dueDate >= endKey) continue;
    const start = parseYmd(item.dueDate);
    out.push({
      key: `reminders:${item.id}:${item.dueDate}`,
      reminderItemId: item.id,
      title: `🔔 ${label}`,
      start,
      end: addDays(start, 1),
      allDay: true,
      notes: item.notes ?? item.provider,
      calendarName: calName,
      sourceModuleId: 'reminders',
      memberIds: memberId ? [memberId] : [],
    });
  }
  return out;
}

let cachedCalState: RemindersState | undefined;
let cachedCalSettings: RemindersSettings | undefined;
let cachedCalSnap: { state: RemindersState; settings: RemindersSettings; allowed?: string[] } | undefined;
function getCalendarSnapshot() {
  const state = remindersStore.get();
  const settings = remindersSettingsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.reminders;
  if (!cachedCalSnap || cachedCalState !== state || cachedCalSettings !== settings || cachedCalSnap.allowed !== allowed) {
    cachedCalState = state;
    cachedCalSettings = settings;
    cachedCalSnap = { state, settings, allowed };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'reminders',
  subscribe: (fn) => {
    const u1 = remindersStore.subscribe(fn);
    const u2 = remindersSettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => expandReminderEvents(remindersStore.get(), remindersSettingsStore.get(), range),
});
