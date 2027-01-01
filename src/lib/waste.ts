import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, daysBetweenYmd, parseYmd, startOfDay } from './dates';
export { parseYmd };
import { parseIcs } from './ics';
import { uid } from './id';
import { isRecord, persisted, storage, usePersisted } from './persisted';

export type WasteBinKind = 'residual' | 'paper' | 'plastic' | 'bio' | 'glass' | 'garden' | 'bulky' | 'hazardous';

export const WASTE_KINDS: readonly WasteBinKind[] = ['residual', 'paper', 'plastic', 'bio', 'glass', 'garden', 'bulky', 'hazardous'];

export type WasteBinStyle = 'full' | 'lid-dark' | 'lid-grey' | 'custom';
export const WASTE_BIN_STYLES: readonly WasteBinStyle[] = ['full', 'lid-dark', 'lid-grey', 'custom'];

export type WasteBinEmblem = 'auto' | 'none' | WasteBinKind;
export const WASTE_BIN_EMBLEMS: readonly WasteBinEmblem[] = ['auto', 'none', 'plastic', 'paper', 'bio', 'residual', 'glass', 'garden'];

export const WASTE_DARK_BODY = '#27272a';
export const WASTE_GREY_BODY = '#64748b';

export interface WastePreset {
  kind: WasteBinKind;
  color: string;
  defaultSchedule: WasteSchedule;
}

export type WasteScheduleKind = 'weekly' | 'biweekly' | 'fourweekly' | 'monthly' | 'dates';

export interface WasteSchedule {
  kind: WasteScheduleKind;
  /** 0 = Sun .. 6 = Sat (used for weekly / biweekly / fourweekly) */
  weekday?: number;
  /** YYYY-MM-DD reference collection date (used for biweekly / fourweekly phase) */
  anchorDate?: string;
  /** 1..31 (used for monthly) */
  dayOfMonth?: number;
  /** Explicit collection dates YYYY-MM-DD (used for 'dates' or ICS import) */
  customDates?: string[];
}

export interface WasteBin {
  id: string;
  kind: WasteBinKind;
  name: string;
  /** Primary / lid colour, also used for calendar dots. */
  color: string;
  /** Visual variant: full-coloured bin, coloured lid on black/grey body, or custom two-tone. */
  binStyle?: WasteBinStyle;
  /** Custom body colour when `binStyle === 'custom'`. */
  bodyColor?: string;
  /** Emblem printed on the bin front ('auto' follows `kind`). */
  emblem?: WasteBinEmblem;
  active: boolean;
  schedule: WasteSchedule;
  /** Optional holiday shifts: original YYYY-MM-DD -> moved YYYY-MM-DD (or null if cancelled). */
  overrides?: Record<string, string | null>;
  /** Optional assigned family member responsible for putting the bin out. */
  memberId?: string;
  notes?: string;
}

/** Resolves the rendered body colour of a bin based on its selected designer variant. */
export function wasteBinBodyColor(bin: Pick<WasteBin, 'color' | 'binStyle' | 'bodyColor'>): string {
  if (bin.binStyle === 'lid-dark') return WASTE_DARK_BODY;
  if (bin.binStyle === 'lid-grey') return WASTE_GREY_BODY;
  if (bin.binStyle === 'custom') return bin.bodyColor || WASTE_DARK_BODY;
  return bin.color;
}

export interface WasteState {
  bins: WasteBin[];
  /** Key `${binId}:${YYYY-MM-DD}` -> ISO timestamp when marked as put out */
  putOut: Record<string, string>;
}

export type WasteView = 'upcoming' | 'list' | 'month' | 'bins';
export const WASTE_VIEWS: readonly WasteView[] = ['upcoming', 'list', 'month', 'bins'];

export interface WasteSettings {
  showInCalendar: boolean;
  remindEveningBefore: boolean;
  /** HH:MM local time for the evening-before reminder (default 19:00) */
  remindTime: string;
  /** Legacy preference retained for backup compatibility. */
  defaultView: WasteView;
  /** Optional assignment of bins to individual family members (default false -> neutral "All" in calendar). */
  assignMembers: boolean;
  /** Optional live municipal ICS subscription URL (webcal:// normalized to https://). */
  icsUrl?: string;
  /** Epoch ms timestamp of the last successful live ICS sync. */
  icsLastSyncedAt?: number;
  /** Upcoming dates per bin ID that this subscription listed last time. Only these may be removed again. */
  icsDates?: WasteIcsDates;
}

export interface WasteIcsDates {
  url: string;
  bins: Record<string, string[]>;
}

export const WASTE_ICS_SYNC_INTERVAL_MS = 12 * 60 * 60_000;

/** Normalizes and validates a municipal ICS subscription URL (http/https/webcal). */
export function normalizeWasteIcsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export const WASTE_PRESETS: Record<WasteBinKind, WastePreset> = {
  residual: { kind: 'residual', color: '#475569', defaultSchedule: { kind: 'biweekly', weekday: 2 } },
  paper: { kind: 'paper', color: '#2563eb', defaultSchedule: { kind: 'fourweekly', weekday: 3 } },
  plastic: { kind: 'plastic', color: '#eab308', defaultSchedule: { kind: 'biweekly', weekday: 4 } },
  bio: { kind: 'bio', color: '#16a34a', defaultSchedule: { kind: 'weekly', weekday: 1 } },
  glass: { kind: 'glass', color: '#0d9488', defaultSchedule: { kind: 'fourweekly', weekday: 5 } },
  garden: { kind: 'garden', color: '#84cc16', defaultSchedule: { kind: 'monthly', dayOfMonth: 15 } },
  bulky: { kind: 'bulky', color: '#f97316', defaultSchedule: { kind: 'dates', customDates: [] } },
  hazardous: { kind: 'hazardous', color: '#dc2626', defaultSchedule: { kind: 'dates', customDates: [] } },
};

export const WASTE_COLOR_SWATCHES = [
  '#27272a',
  '#475569',
  '#2563eb',
  '#eab308',
  '#16a34a',
  '#78350f',
  '#0d9488',
  '#84cc16',
  '#f97316',
  '#dc2626',
  '#8b5cf6',
  '#ec4899',
];

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;
const KIND_SET = new Set<string>(WASTE_KINDS);
const STYLE_SET = new Set<string>(WASTE_BIN_STYLES);
const EMBLEM_SET = new Set<string>(['auto', 'none', ...WASTE_KINDS]);
const SCHED_SET = new Set<string>(['weekly', 'biweekly', 'fourweekly', 'monthly', 'dates']);
const VIEW_SET = new Set<string>(WASTE_VIEWS);

const SETTINGS_KEY = 'fc.waste.settings';

export function defaultWasteState(): WasteState {
  return { bins: [], putOut: {} };
}

export function defaultWasteSettings(): WasteSettings {
  return {
    showInCalendar: true,
    remindEveningBefore: true,
    remindTime: '19:00',
    defaultView: 'upcoming',
    assignMembers: false,
  };
}

function sanitizeBin(v: unknown): WasteBin | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  const name = v.name.trim();
  if (!name) return null;
  const kind: WasteBinKind = typeof v.kind === 'string' && KIND_SET.has(v.kind) ? (v.kind as WasteBinKind) : 'residual';
  const color = typeof v.color === 'string' && v.color.trim() ? v.color.trim() : WASTE_PRESETS[kind].color;
  const rawSched = isRecord(v.schedule) ? v.schedule : {};
  const skind: WasteScheduleKind =
    typeof rawSched.kind === 'string' && SCHED_SET.has(rawSched.kind) ? (rawSched.kind as WasteScheduleKind) : 'biweekly';
  const weekday =
    typeof rawSched.weekday === 'number' && Number.isInteger(rawSched.weekday) && rawSched.weekday >= 0 && rawSched.weekday <= 6
      ? rawSched.weekday
      : undefined;
  const anchorDate = typeof rawSched.anchorDate === 'string' && YMD_RE.test(rawSched.anchorDate) ? rawSched.anchorDate : undefined;
  const dayOfMonth =
    typeof rawSched.dayOfMonth === 'number' &&
    Number.isInteger(rawSched.dayOfMonth) &&
    rawSched.dayOfMonth >= 1 &&
    rawSched.dayOfMonth <= 31
      ? rawSched.dayOfMonth
      : undefined;
  const customDates = Array.isArray(rawSched.customDates)
    ? [...new Set(rawSched.customDates.filter((d): d is string => typeof d === 'string' && YMD_RE.test(d)))].sort()
    : undefined;

  let overrides: Record<string, string | null> | undefined;
  if (isRecord(v.overrides)) {
    const clean: Record<string, string | null> = {};
    for (const [k, val] of Object.entries(v.overrides)) {
      if (!YMD_RE.test(k)) continue;
      if (val === null) clean[k] = null;
      else if (typeof val === 'string' && YMD_RE.test(val)) clean[k] = val;
    }
    if (Object.keys(clean).length) overrides = clean;
  }

  const binStyle = typeof v.binStyle === 'string' && STYLE_SET.has(v.binStyle) ? (v.binStyle as WasteBinStyle) : undefined;
  const bodyColor = typeof v.bodyColor === 'string' && v.bodyColor.trim() ? v.bodyColor.trim() : undefined;
  const emblem = typeof v.emblem === 'string' && EMBLEM_SET.has(v.emblem) ? (v.emblem as WasteBinEmblem) : undefined;

  return {
    id: v.id,
    kind,
    name,
    color,
    binStyle,
    bodyColor: binStyle === 'custom' ? bodyColor : undefined,
    emblem: emblem && emblem !== 'auto' ? emblem : undefined,
    active: typeof v.active === 'boolean' ? v.active : true,
    schedule: { kind: skind, weekday, anchorDate, dayOfMonth, customDates },
    overrides,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
  };
}

export function sanitizeWasteState(raw: unknown): WasteState {
  if (!isRecord(raw)) return defaultWasteState();
  const bins = Array.isArray(raw.bins) ? raw.bins.map(sanitizeBin).filter((b): b is WasteBin => Boolean(b)) : [];
  const putOut: Record<string, string> = {};
  if (isRecord(raw.putOut)) {
    for (const [k, v] of Object.entries(raw.putOut)) {
      if (typeof v === 'string' && v.length > 0) putOut[k] = v;
    }
  }
  return { bins, putOut };
}

function sanitizeIcsDates(raw: unknown, url: string | undefined): WasteIcsDates | undefined {
  // A record from another link says nothing about the current one.
  if (!url || !isRecord(raw) || raw.url !== url || !isRecord(raw.bins)) return undefined;
  const bins: Record<string, string[]> = {};
  for (const [id, dates] of Object.entries(raw.bins)) {
    if (Array.isArray(dates)) bins[id] = dates.filter((d): d is string => typeof d === 'string' && isWasteDate(d));
  }
  return { url, bins };
}

export function sanitizeWasteSettings(raw: unknown): WasteSettings {
  const def = defaultWasteSettings();
  if (!isRecord(raw)) return def;
  let defaultView: WasteView = def.defaultView;
  if (typeof raw.defaultView === 'string' && VIEW_SET.has(raw.defaultView)) {
    defaultView = raw.defaultView as WasteView;
  } else if (raw.viewMode === 'list') {
    defaultView = 'list';
  } else if (raw.viewMode === 'horizontal') {
    defaultView = 'upcoming';
  }
  const icsUrl = normalizeWasteIcsUrl(raw.icsUrl);
  const icsLastSyncedAt =
    icsUrl && typeof raw.icsLastSyncedAt === 'number' && Number.isFinite(raw.icsLastSyncedAt) && raw.icsLastSyncedAt > 0
      ? Math.round(raw.icsLastSyncedAt)
      : undefined;
  const icsDates = sanitizeIcsDates(raw.icsDates, icsUrl);
  return {
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : false,
    remindEveningBefore: typeof raw.remindEveningBefore === 'boolean' ? raw.remindEveningBefore : def.remindEveningBefore,
    remindTime: typeof raw.remindTime === 'string' && HM_RE.test(raw.remindTime) ? raw.remindTime : def.remindTime,
    defaultView,
    assignMembers: typeof raw.assignMembers === 'boolean' ? raw.assignMembers : def.assignMembers,
    ...(icsUrl ? { icsUrl } : {}),
    ...(icsLastSyncedAt ? { icsLastSyncedAt } : {}),
    ...(icsDates ? { icsDates } : {}),
  };
}

export const wasteStore = persisted<WasteState>('fc.waste', sanitizeWasteState);

/**
 * Collections are in the calendar by default since 2026-12. A household that already had bins but never
 * touched these settings keeps the former default (off); it is written down once at the first start.
 */
export function settleWasteCalendarDefault(): void {
  if (storage.read(SETTINGS_KEY) !== undefined) return;
  const hadBins = sanitizeWasteState(storage.read('fc.waste')).bins.length > 0;
  storage.write(SETTINGS_KEY, { ...defaultWasteSettings(), showInCalendar: !hadBins });
}
settleWasteCalendarDefault();

export const wasteSettingsStore = persisted<WasteSettings>(SETTINGS_KEY, sanitizeWasteSettings);

export function newWasteBin(kind: WasteBinKind = 'residual', today = new Date(), memberId?: string): WasteBin {
  const preset = WASTE_PRESETS[kind];
  const anchor = dayKey(today);
  return {
    id: uid(),
    kind,
    name: t(`waste.kinds.${kind}`),
    color: preset.color,
    active: true,
    schedule: {
      ...preset.defaultSchedule,
      anchorDate: preset.defaultSchedule.kind === 'biweekly' || preset.defaultSchedule.kind === 'fourweekly' ? anchor : undefined,
      customDates: preset.defaultSchedule.kind === 'dates' ? [] : undefined,
    },
    memberId,
  };
}

export function putOutKey(binId: string, ymd: string): string {
  return `${binId}:${ymd}`;
}

/** Checks whether a bin's base schedule (without overrides) hits `date`. */
function baseMatchesDay(bin: WasteBin, date: Date, ymd: string): boolean {
  const s = bin.schedule;
  if (s.kind === 'dates') {
    return Boolean(s.customDates?.includes(ymd));
  }
  if (s.kind === 'monthly') {
    const target = s.dayOfMonth ?? 1;
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    return date.getDate() === Math.min(target, lastDay);
  }
  const targetWeekday = s.weekday ?? 1;
  if (date.getDay() !== targetWeekday) return false;
  if (s.kind === 'weekly') return true;
  const periodDays = s.kind === 'biweekly' ? 14 : 28;
  const anchor = s.anchorDate ?? '2026-01-05';
  // Align anchor to the target weekday on or before anchor so phase is stable even if user picks any anchor date
  const anchorDate = parseYmd(anchor);
  const diffToTarget = (anchorDate.getDay() - targetWeekday + 7) % 7;
  const alignedAnchor = dayKey(addDays(anchorDate, -diffToTarget));
  const diff = daysBetweenYmd(alignedAnchor, ymd);
  return ((diff % periodDays) + periodDays) % periodDays === 0;
}

export interface WasteCollection {
  bin: WasteBin;
  /** Effective collection date YYYY-MM-DD */
  date: string;
  /** Original date before holiday shift, if shifted */
  shiftedFrom?: string;
  /** True if marked as put out */
  putOut: boolean;
  putOutAt?: string;
}

/** Returns all active bin collections within [range.start, range.end). */
export function collectionsInRange(state: WasteState, range: DateRange, memberIds?: Set<string>): WasteCollection[] {
  const bins = state.bins.filter((b) => {
    if (!b.active) return false;
    if (memberIds && memberIds.size > 0) return Boolean(b.memberId && memberIds.has(b.memberId));
    return true;
  });
  if (bins.length === 0) return [];

  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const startKey = dayKey(start);
  const endKey = dayKey(end);

  const out: WasteCollection[] = [];
  const seen = new Set<string>();

  for (const bin of bins) {
    const overrides = bin.overrides ?? {};
    // Include original dates of moves into the range, even across months.
    const candidates = new Set<string>();
    if (bin.schedule.kind === 'dates') {
      for (const date of bin.schedule.customDates ?? []) if (date >= startKey && date < endKey && isWasteDate(date)) candidates.add(date);
    } else {
      for (let d = start; d < end; d = addDays(d, 1)) {
        const key = dayKey(d);
        if (baseMatchesDay(bin, d, key)) candidates.add(key);
      }
    }
    for (const [source, target] of Object.entries(overrides)) {
      if (target && target >= startKey && target < endKey && baseMatchesDay(bin, parseYmd(source), source)) candidates.add(source);
    }
    for (const ymd of candidates) {
      let effective = ymd;
      let shiftedFrom: string | undefined;
      if (Object.prototype.hasOwnProperty.call(overrides, ymd)) {
        const moved = overrides[ymd];
        if (moved === null) continue; // cancelled
        effective = moved;
        shiftedFrom = ymd;
      }
      if (effective < startKey || effective >= endKey) continue;
      const dedupe = `${bin.id}:${effective}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const po = state.putOut[dedupe];
      out.push({
        bin,
        date: effective,
        shiftedFrom,
        putOut: Boolean(po),
        putOutAt: po,
      });
    }
  }

  out.sort((a, b) => a.date.localeCompare(b.date) || a.bin.name.localeCompare(b.bin.name));
  return out;
}

export function upcomingCollections(state: WasteState, today: Date, horizonDays = 35, memberIds?: Set<string>): WasteCollection[] {
  const start = startOfDay(today);
  return collectionsInRange(state, { start, end: addDays(start, horizonDays) }, memberIds);
}

/**
 * Returns the most recent past collection days (strictly before `today`, oldest-to-newest),
 * capped to `maxGroups` days so the horizontal carousel can preview recently collected bins on the left.
 */
export function recentPastCollectionDays(
  state: WasteState,
  today: Date,
  maxGroups = 3,
  lookbackDays = 60,
  memberIds?: Set<string>,
): [string, WasteCollection[]][] {
  if (maxGroups <= 0) return [];
  const end = startOfDay(today);
  const start = addDays(end, -lookbackDays);
  const past = collectionsInRange(state, { start, end }, memberIds);
  const byDay = new Map<string, WasteCollection[]>();
  for (const col of past) {
    const list = byDay.get(col.date);
    if (list) list.push(col);
    else byDay.set(col.date, [col]);
  }
  const entries = [...byDay.entries()];
  return entries.slice(-maxGroups);
}

export interface WasteDay {
  date: string;
  list: WasteCollection[];
  out: number;
}

export function wasteDaysUntil(today: Date, date: string) {
  return daysBetweenYmd(dayKey(today), date);
}

export function wasteCountdown(today: Date, date: string, full = false) {
  const days = wasteDaysUntil(today, date);
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  return t(full ? 'waste.inDays' : 'dashboard.inDays', { n: days });
}

export function canMarkWaste(today: Date, date: string, putOut: boolean) {
  const days = wasteDaysUntil(today, date);
  return days >= 0 && (days <= 2 || putOut);
}

export function wasteStatus(day: WasteDay) {
  return day.out === day.list.length ? t('waste.putOutDone') : t('waste.progress', { count: day.out, total: day.list.length });
}

// Keep the carousel short. Even a single explicit date beyond the normal window
// must remain reachable. Recurrences repeat within 31 days unless overridden.
export function wasteDays(state: WasteState, today: Date): WasteDay[] {
  const upcoming = upcomingCollections(state, today);
  const seen = new Set(upcoming.map((c) => c.bin.id));
  const extra = new Set<string>();
  const end = dayKey(addDays(today, 35));
  for (const bin of state.bins) {
    if (!bin.active) continue;
    for (const target of Object.values(bin.overrides ?? {})) if (target && target >= end && isWasteDate(target)) extra.add(target);
    if (seen.has(bin.id)) continue;
    const next = nextCollectionForBin(state, bin.id, today);
    if (next) extra.add(next.date);
  }
  for (const date of extra) upcoming.push(...upcomingCollections(state, parseYmd(date), 1));
  const byDay = new Map<string, WasteDay>();
  for (const c of upcoming) {
    const group = byDay.get(c.date) ?? { date: c.date, list: [], out: 0 };
    group.list.push(c);
    if (c.putOut) group.out++;
    byDay.set(c.date, group);
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function nextCollectionForBin(state: WasteState, binId: string, today: Date, horizonDays?: number): WasteCollection | null {
  const bin = state.bins.find((b) => b.active && b.id === binId);
  if (!bin) return null;
  const single = { bins: [bin], putOut: state.putOut };
  const start = startOfDay(today);
  if (horizonDays !== undefined) return upcomingCollections(single, start, horizonDays)[0] ?? null;
  if (bin.schedule.kind === 'dates') {
    const key = dayKey(start);
    const dates = (bin.schedule.customDates ?? [])
      .map((d) => (bin.overrides?.[d] === undefined ? d : bin.overrides[d]))
      .filter((d): d is string => !!d && d >= key && isWasteDate(d))
      .sort();
    return dates.length ? (upcomingCollections(single, parseYmd(dates[0]), 1)[0] ?? null) : null;
  }
  // Each skipped occurrence can delay the next regular date by one period.
  const end = Object.keys(bin.overrides ?? {}).length;
  for (let i = 0; i <= end; i++) {
    const next = upcomingCollections(single, addDays(start, i * 35), 35)[0];
    if (next) return next;
  }
  return null;
}

export type WasteMove = { binId: string; original: string; from: string; to: string };
export function moveWaste(state: WasteState, move: WasteMove): WasteState | null {
  const { binId, original, from, to } = move;
  const bin = state.bins.find((b) => b.id === binId && b.active);
  if (!bin || to === from || !isWasteDate(to) || !isWasteDate(original) || !baseMatchesDay(bin, parseYmd(original), original)) return null;
  const current = bin.overrides?.[original];
  if ((current === undefined ? original : current) !== from) return null;
  const single = { bins: [bin], putOut: state.putOut };
  const target = putOutKey(binId, to);
  if (upcomingCollections(single, parseYmd(to), 1).length || state.putOut[target]) return null;
  const overrides = { ...bin.overrides };
  if (to === original) delete overrides[original];
  else overrides[original] = to;
  const putOut = { ...state.putOut };
  const source = putOutKey(binId, from);
  if (putOut[source]) {
    putOut[target] = putOut[source];
    delete putOut[source];
  }
  return {
    bins: state.bins.map((b) => (b === bin ? { ...b, overrides: Object.keys(overrides).length ? overrides : undefined } : b)),
    putOut,
  };
}

export type WasteSkip = { binId: string; original: string; from: string };

/** Skips a single scheduled collection (`overrides[original] = null`) without affecting later dates. */
export function skipWaste(state: WasteState, skip: WasteSkip): WasteState | null {
  const { binId, original, from } = skip;
  const bin = state.bins.find((b) => b.id === binId && b.active);
  if (!bin || !isWasteDate(original) || !baseMatchesDay(bin, parseYmd(original), original)) return null;
  const current = bin.overrides?.[original];
  if ((current === undefined ? original : current) !== from) return null;
  const overrides = { ...bin.overrides, [original]: null };
  const putOut = { ...state.putOut };
  delete putOut[putOutKey(binId, from)];
  return {
    bins: state.bins.map((b) => (b === bin ? { ...b, overrides } : b)),
    putOut,
  };
}

/** Restores a previously skipped collection back to its original (or previous) date. */
export function restoreSkippedWaste(state: WasteState, skip: WasteSkip): WasteState | null {
  const { binId, original, from } = skip;
  const bin = state.bins.find((b) => b.id === binId);
  if (!bin || bin.overrides?.[original] !== null) return null;
  const overrides = { ...bin.overrides };
  if (from === original) delete overrides[original];
  else overrides[original] = from;
  return {
    bins: state.bins.map((b) => (b === bin ? { ...b, overrides: Object.keys(overrides).length ? overrides : undefined } : b)),
    putOut: state.putOut,
  };
}

export function isWasteDate(value: string) {
  return YMD_RE.test(value) && dayKey(parseYmd(value)) === value;
}

export function pruneWasteMember(memberId: string): void {
  wasteStore.set((cur) => {
    if (!cur.bins.some((b) => b.memberId === memberId)) return cur;
    return {
      ...cur,
      bins: cur.bins.map((b) => (b.memberId === memberId ? { ...b, memberId: undefined } : b)),
    };
  });
}

function pruneOldPutOut(putOut: Record<string, string>, now = new Date()): Record<string, string> {
  const cutoff = dayKey(addDays(startOfDay(now), -60));
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(putOut)) {
    const datePart = k.slice(k.lastIndexOf(':') + 1);
    if (!YMD_RE.test(datePart) || datePart >= cutoff) next[k] = v;
  }
  return next;
}

/* ---------------------------------------------------------------- ICS import */

const KIND_KEYWORDS: [WasteBinKind, RegExp][] = [
  ['paper', /(papier|pappe|altpapier|blaue?\s*tonne|paper|cardboard)/i],
  ['plastic', /(gelbe[rn]?\s*(sack|tonne)|wertstoff|verpackung|leichtverpackung|\blvp\b|\bdsd\b|kunststoff|plastic|packaging|recycling)/i],
  ['bio', /(bio|kompost|braune?\s*tonne|organic|compost)/i],
  ['glass', /(glas|altglas|glass)/i],
  ['garden', /(grün|garten|laub|strauch|weihnachtsbaum|tannenbaum|garden|green\s*waste)/i],
  ['bulky', /(sperrmüll|bulky)/i],
  ['hazardous', /(schadstoff|sondermüll|problemstoff|giftmobil|hazardous)/i],
  ['residual', /(restmüll|restabfall|hausmüll|graue?\s*tonne|schwarze?\s*tonne|residual|general\s*waste|trash)/i],
];

export function detectWasteKind(title: string): WasteBinKind | undefined {
  const matches = KIND_KEYWORDS.filter(([, re]) => re.test(title));
  return matches.length === 1 ? matches[0][0] : undefined;
}

export interface WasteImportRow {
  title: string;
  dates: string[];
  target: string;
  replace: boolean;
}

export function previewWasteImport(icsText: string, bins: WasteBin[], now = new Date()): WasteImportRow[] {
  const events = parseIcs(icsText, addDays(startOfDay(now), -7), addDays(startOfDay(now), 430));
  const grouped = new Map<string, Set<string>>();
  for (const ev of events) {
    const title = ev.title.trim();
    const group = grouped.get(title) ?? new Set<string>();
    group.add(dayKey(ev.start));
    grouped.set(title, group);
  }
  return [...grouped].map(([title, dates]) => {
    const kind = detectWasteKind(title);
    const matches = bins.filter((b) => b.kind === kind);
    const target = !kind || matches.length > 1 ? '' : matches.length ? 'bin:' + matches[0].id : 'new:' + kind;
    return { title, dates: [...dates].sort(), target, replace: false };
  });
}

// Plan and apply through the same function so that counts and conflicts in
// the preview reflect exactly what will be written, even for repeated rows.
export function planWasteImport(state: WasteState, rows: WasteImportRow[]) {
  const targets = new Map<string, Set<string>>();
  let blocked = false;
  for (const row of rows) {
    if (row.target === 'skip') continue;
    const bin = state.bins.find((b) => 'bin:' + b.id === row.target);
    const kind = WASTE_KINDS.find((k) => 'new:' + k === row.target);
    if ((!bin && !kind) || (bin && bin.schedule.kind !== 'dates' && !row.replace)) {
      blocked = true;
      continue;
    }
    const group = targets.get(row.target) ?? new Set<string>();
    for (const date of row.dates) if (isWasteDate(date)) group.add(date);
    targets.set(row.target, group);
  }
  const bins = [...state.bins];
  let datesImported = 0,
    binsUpdated = 0;
  for (const [target, dates] of targets) {
    const index = bins.findIndex((b) => 'bin:' + b.id === target);
    const existing = bins[index];
    const previous = new Set(existing?.schedule.kind === 'dates' ? existing.schedule.customDates : []);
    // A shifted collection already occupies its effective date. Importing the
    // published correction again must not create a second underlying occurrence.
    const shifted = new Set([...previous].map((date) => existing?.overrides?.[date]));
    const added = [...dates].filter((date) => !previous.has(date) && !shifted.has(date));
    if (!added.length) continue;
    const schedule: WasteSchedule = { kind: 'dates', customDates: [...previous, ...added].sort() };
    if (existing) {
      bins[index] = { ...existing, schedule };
    } else {
      const kind = WASTE_KINDS.find((k) => 'new:' + k === target)!;
      bins.push({ id: target, kind, name: t(`waste.kinds.${kind}`), color: WASTE_PRESETS[kind].color, active: true, schedule });
    }
    datesImported += added.length;
    binsUpdated++;
  }
  return { bins, blocked, binsUpdated, datesImported };
}

export function applyWasteImport(state: WasteState, rows: WasteImportRow[]) {
  const plan = planWasteImport(state, rows);
  if (plan.blocked || !plan.binsUpdated || wasteStore.get() !== state) return false;
  wasteStore.set({ ...state, bins: plan.bins.map((b, i) => (i < state.bins.length ? b : { ...b, id: uid() })) });
  return true;
}

export interface WasteIcsSyncResult {
  applied: boolean;
  datesImported: number;
  /** Dates the feed no longer lists, e.g. because of a holiday shift. */
  datesRemoved: number;
  binsUpdated: number;
  needsReview: boolean;
  rows: WasteImportRow[];
}

/** A moved collection stays this close to its old date. */
const ICS_SHIFT_DAYS = 2;

/**
 * Removes upcoming dates that came from the feed and are gone from it now. A feed that merely ends
 * earlier or already starts with the next year does not cancel the dates outside its own period.
 */
function dropWithdrawnDates(bins: WasteBin[], rows: WasteImportRow[], known: Record<string, string[]>, now: Date) {
  const today = dayKey(now);
  const all = rows.flatMap((row) => row.dates).sort();
  const first = all[0];
  const last = all[all.length - 1];
  // A date under an unmatched title (e.g. "Paper + bio") may still be this bin's collection.
  const unclear = new Set(rows.filter((row) => !row.target.startsWith('bin:')).flatMap((row) => row.dates));
  const listed = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.target.startsWith('bin:')) continue;
    const id = row.target.slice(4);
    listed.set(id, new Set([...(listed.get(id) ?? []), ...row.dates]));
  }

  const nextKnown: Record<string, string[]> = {};
  let datesRemoved = 0;
  const next = bins.map((bin) => {
    const feed = listed.get(bin.id);
    if (bin.schedule.kind !== 'dates') return bin;
    const own = bin.schedule.customDates ?? [];
    const before = new Set(known[bin.id]);
    if (!feed) {
      if (before.size) nextKnown[bin.id] = own.filter((d) => d > today && before.has(d));
      return bin;
    }
    const added = [...feed].filter((d) => !own.includes(d));
    const withdrawn = new Set(
      own.filter((d) => {
        if (d <= today || !before.has(d) || feed.has(d) || unclear.has(d)) return false;
        // Keep a collection the household moved itself, unless the feed confirms that new date.
        const moved = bin.overrides?.[d];
        if (moved && !feed.has(moved)) return false;
        return (d >= first && d <= last) || added.some((a) => Math.abs(daysBetweenYmd(d, a)) <= ICS_SHIFT_DAYS);
      }),
    );
    nextKnown[bin.id] = [...new Set([...feed, ...before])].filter((d) => d > today && !withdrawn.has(d)).sort();
    if (!withdrawn.size) return bin;
    datesRemoved += withdrawn.size;
    const overrides = Object.fromEntries(Object.entries(bin.overrides ?? {}).filter(([d]) => !withdrawn.has(d)));
    return {
      ...bin,
      schedule: { ...bin.schedule, customDates: own.filter((d) => !withdrawn.has(d)) },
      overrides: Object.keys(overrides).length ? overrides : undefined,
    };
  });
  return { bins: next, known: nextKnown, datesRemoved };
}

/**
 * Quietly applies new collection dates from a subscribed municipal ICS feed for bins that already
 * use explicit `dates` schedules. Unmatched titles, new bins, or non-`dates` schedules are never
 * overwritten silently and instead set `needsReview: true`. Dates the subscription withdrew are
 * removed; dates it never listed stay untouched.
 */
export function syncWasteFromIcs(
  icsText: string,
  state: WasteState,
  now = new Date(),
  mode: 'background' | 'manual' = 'background',
): WasteIcsSyncResult {
  const rows = previewWasteImport(icsText, state.bins, now);
  const unchanged = { applied: false, datesImported: 0, datesRemoved: 0, binsUpdated: 0, rows };
  if (!rows.length) return { ...unchanged, needsReview: false };

  const safeRows: WasteImportRow[] = [];
  let needsReview = false;
  for (const row of rows) {
    const bin = row.target.startsWith('bin:') ? state.bins.find((b) => 'bin:' + b.id === row.target) : undefined;
    if (bin && bin.schedule.kind === 'dates') {
      safeRows.push(row);
    } else {
      needsReview = true;
    }
  }

  // A manual refresh must let the user cancel the entire mixed import.
  if (!safeRows.length || (mode === 'manual' && needsReview)) return { ...unchanged, needsReview };
  const { icsUrl, icsDates } = wasteSettingsStore.get();
  const cleaned = dropWithdrawnDates(state.bins, rows, icsDates?.bins ?? {}, now);
  const plan = planWasteImport({ ...state, bins: cleaned.bins }, safeRows);
  if (plan.blocked || wasteStore.get() !== state) return { ...unchanged, needsReview };
  const binsUpdated = plan.bins.filter((b, i) => b !== state.bins[i]).length;
  if (binsUpdated) wasteStore.set({ ...state, bins: plan.bins });
  if (icsUrl) wasteSettingsStore.set((cur) => ({ ...cur, icsDates: { url: icsUrl, bins: cleaned.known } }));
  return {
    applied: binsUpdated > 0,
    datesImported: plan.datesImported,
    datesRemoved: cleaned.datesRemoved,
    binsUpdated,
    needsReview,
    rows,
  };
}

/* ------------------------------------------------------------------ React hook */

export function toggleWastePutOut(binId: string, ymd: string): boolean {
  let nowOut = false;
  wasteStore.set((cur) => {
    const key = putOutKey(binId, ymd);
    const next = pruneOldPutOut(cur.putOut);
    if (next[key]) {
      delete next[key];
      nowOut = false;
    } else {
      next[key] = new Date().toISOString();
      nowOut = true;
    }
    return { ...cur, putOut: next };
  });
  return nowOut;
}

export function useWaste() {
  const state = usePersisted(wasteStore);

  const upsertBin = useCallback((bin: WasteBin) => {
    wasteStore.set((cur) => {
      const idx = cur.bins.findIndex((b) => b.id === bin.id);
      const bins = idx >= 0 ? cur.bins.map((b, i) => (i === idx ? bin : b)) : [...cur.bins, bin];
      return { ...cur, bins };
    });
  }, []);

  const removeBin = useCallback((id: string) => {
    wasteStore.set((cur) => {
      const nextPutOut: Record<string, string> = {};
      for (const [k, v] of Object.entries(cur.putOut)) {
        if (!k.startsWith(`${id}:`)) nextPutOut[k] = v;
      }
      return { bins: cur.bins.filter((b) => b.id !== id), putOut: nextPutOut };
    });
  }, []);

  const toggleActive = useCallback((id: string) => {
    wasteStore.set((cur) => ({
      ...cur,
      bins: cur.bins.map((b) => (b.id === id ? { ...b, active: !b.active } : b)),
    }));
  }, []);

  const togglePutOut = useCallback((binId: string, ymd: string): boolean => {
    let nowOut = false;
    wasteStore.set((cur) => {
      const key = putOutKey(binId, ymd);
      const next = pruneOldPutOut(cur.putOut);
      if (next[key]) {
        delete next[key];
        nowOut = false;
      } else {
        next[key] = new Date().toISOString();
        nowOut = true;
      }
      return { ...cur, putOut: next };
    });
    return nowOut;
  }, []);

  const addQuickSet = useCallback((kinds: WasteBinKind[], today = new Date()) => {
    wasteStore.set((cur) => {
      const existingKinds = new Set(cur.bins.map((b) => b.kind));
      const added = kinds.filter((k) => !existingKinds.has(k)).map((k) => newWasteBin(k, today));
      return added.length ? { ...cur, bins: [...cur.bins, ...added] } : cur;
    });
  }, []);

  return {
    state,
    bins: state.bins,
    putOut: state.putOut,
    upsertBin,
    removeBin,
    toggleActive,
    togglePutOut,
    addQuickSet,
  };
}

export function useWasteSettings() {
  const settings = usePersisted(wasteSettingsStore);
  const update = useCallback((patch: Partial<WasteSettings>) => {
    wasteSettingsStore.set((cur) => sanitizeWasteSettings({ ...cur, ...patch }));
  }, []);
  return { settings, update };
}

/* -------------------------------------------------- Calendar provider (standard) */

function parseHm(hm: string): [number, number] {
  const [h, m] = hm.split(':').map(Number);
  return [Number.isFinite(h) ? h : 19, Number.isFinite(m) ? m : 0];
}

export function expandWasteEvents(state: WasteState, settings: WasteSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar || state.bins.length === 0) return [];
  const cols = collectionsInRange(state, { start: range.start, end: addDays(range.end, 1) });
  const out: CalEvent[] = [];

  for (const col of cols) {
    const d = parseYmd(col.date);
    if (d < range.start || d >= range.end) continue;
    out.push({
      key: `waste:${col.bin.id}:${col.date}`,
      title: `🗑️ ${col.bin.name}`,
      start: d,
      end: addDays(d, 1),
      allDay: true,
      memberIds: settings.assignMembers && col.bin.memberId ? [col.bin.memberId] : [],
      calendarName: t('titles.waste'),
      sourceModuleId: 'waste',
      notes: col.bin.notes,
    });
  }

  return [...out, ...wasteReminderEvents(state, settings, range)];
}

/** The evening before a collection, independent of what the calendar shows. */
export function wasteReminderEvents(state: WasteState, settings: WasteSettings, range: DateRange): CalEvent[] {
  if (!settings.remindEveningBefore || state.bins.length === 0) return [];
  // One day past the end: a collection on range.end is announced on the last evening
  const byDate = new Map<string, WasteCollection[]>();
  for (const col of collectionsInRange(state, { start: range.start, end: addDays(range.end, 1) })) {
    const list = byDate.get(col.date);
    if (list) list.push(col);
    else byDate.set(col.date, [col]);
  }
  const [hh, mm] = parseHm(settings.remindTime);
  const out: CalEvent[] = [];
  for (const [ymd, list] of byDate) {
    const evDay = addDays(parseYmd(ymd), -1);
    if (evDay < range.start || evDay >= range.end) continue;
    const start = new Date(evDay.getFullYear(), evDay.getMonth(), evDay.getDate(), hh, mm, 0, 0);
    out.push({
      key: `waste-rem:${ymd}`,
      title: t('waste.eveningReminderTitle', { bins: list.map((c) => c.bin.name).join(', ') }),
      start,
      end: new Date(start.getTime() + 15 * 60_000),
      allDay: false,
      memberIds: settings.assignMembers ? [...new Set(list.map((c) => c.bin.memberId).filter((id): id is string => Boolean(id)))] : [],
      calendarName: t('titles.waste'),
      sourceModuleId: 'waste',
    });
  }
  return out;
}

registerCalendarProvider({
  moduleId: 'waste',
  subscribe: (fn) => {
    const u1 = wasteStore.subscribe(fn);
    const u2 = wasteSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () => {
    const st = wasteStore.get();
    const cfg = wasteSettingsStore.get();
    return JSON.stringify([cfg, st.bins]);
  },
  expand: (range) => expandWasteEvents(wasteStore.get(), wasteSettingsStore.get(), range),
});
