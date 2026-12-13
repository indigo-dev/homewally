import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { parseIcs } from './ics';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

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
  /** Primary / lid colour (also used for calendar dots and card accents). */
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
  /** Default tab opened when entering the Waste module (configurable in settings or via long-press). */
  defaultView: WasteView;
  /** Optional assignment of bins to individual family members (default false -> neutral "All" in calendar). */
  assignMembers: boolean;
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

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysBetweenYmd(a: string, b: string): number {
  const da = Date.UTC(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 1, Number(a.slice(8, 10)));
  const db = Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1, Number(b.slice(8, 10)));
  return Math.round((db - da) / 86_400_000);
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
  return {
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    remindEveningBefore: typeof raw.remindEveningBefore === 'boolean' ? raw.remindEveningBefore : def.remindEveningBefore,
    remindTime: typeof raw.remindTime === 'string' && HM_RE.test(raw.remindTime) ? raw.remindTime : def.remindTime,
    defaultView,
    assignMembers: typeof raw.assignMembers === 'boolean' ? raw.assignMembers : def.assignMembers,
  };
}

export const wasteStore = persisted<WasteState>('fc.waste', sanitizeWasteState);
export const wasteSettingsStore = persisted<WasteSettings>('fc.waste.settings', sanitizeWasteSettings);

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

  // Scan slightly wider (±7d) so holiday shifts moving into the range are captured
  const scanStart = addDays(start, -7);
  const scanEnd = addDays(end, 7);

  const out: WasteCollection[] = [];
  const seen = new Set<string>();

  for (const bin of bins) {
    const overrides = bin.overrides ?? {};
    for (let d = new Date(scanStart); d < scanEnd; d = addDays(d, 1)) {
      const ymd = dayKey(d);
      if (!baseMatchesDay(bin, d, ymd)) continue;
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

export function nextCollectionForBin(state: WasteState, binId: string, today: Date, horizonDays = 90): WasteCollection | null {
  const bin = state.bins.find((b) => b.id === binId && b.active);
  if (!bin) return null;
  const list = collectionsInRange(
    { bins: [bin], putOut: state.putOut },
    { start: startOfDay(today), end: addDays(startOfDay(today), horizonDays) },
  );
  return list[0] ?? null;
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

export function detectWasteKind(title: string): WasteBinKind {
  for (const [kind, re] of KIND_KEYWORDS) {
    if (re.test(title)) return kind;
  }
  return 'residual';
}

/**
 * Parses a municipal waste `.ics` file over the next 14 months, groups dates by detected bin kind,
 * and merges them into the store (creating missing bins or updating existing 'dates' bins).
 */
export function importWasteFromIcs(icsText: string, now = new Date()): { binsUpdated: number; datesImported: number } {
  const from = addDays(startOfDay(now), -7);
  const to = addDays(startOfDay(now), 430);
  const events = parseIcs(icsText, from, to);
  if (events.length === 0) return { binsUpdated: 0, datesImported: 0 };

  const byKind = new Map<WasteBinKind, { dates: Set<string>; sampleTitle: string }>();
  for (const ev of events) {
    const kind = detectWasteKind(ev.title);
    const ymd = dayKey(ev.start);
    const entry = byKind.get(kind);
    if (entry) entry.dates.add(ymd);
    else byKind.set(kind, { dates: new Set([ymd]), sampleTitle: ev.title.trim() });
  }

  let datesImported = 0;
  let binsUpdated = 0;

  wasteStore.set((cur) => {
    const bins = [...cur.bins];
    for (const [kind, info] of byKind) {
      const sorted = [...info.dates].sort();
      datesImported += sorted.length;
      binsUpdated += 1;
      const existingIdx = bins.findIndex((b) => b.kind === kind);
      if (existingIdx >= 0) {
        const existing = bins[existingIdx];
        const merged = [...new Set([...(existing.schedule.customDates ?? []), ...sorted])].sort();
        bins[existingIdx] = {
          ...existing,
          active: true,
          schedule: { kind: 'dates', customDates: merged },
        };
      } else {
        const preset = WASTE_PRESETS[kind];
        bins.push({
          id: uid(),
          kind,
          name: t(`waste.kinds.${kind}`) || info.sampleTitle,
          color: preset.color,
          active: true,
          schedule: { kind: 'dates', customDates: sorted },
        });
      }
    }
    return { ...cur, bins };
  });

  return { binsUpdated, datesImported };
}

/* ------------------------------------------------------------------ React hook */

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

  const shiftCollection = useCallback((binId: string, originalYmd: string, newYmd: string | null) => {
    wasteStore.set((cur) => ({
      ...cur,
      bins: cur.bins.map((b) => {
        if (b.id !== binId) return b;
        const overrides = { ...(b.overrides ?? {}) };
        if (newYmd === originalYmd) delete overrides[originalYmd];
        else overrides[originalYmd] = newYmd;
        return { ...b, overrides: Object.keys(overrides).length ? overrides : undefined };
      }),
    }));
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
    shiftCollection,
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
  // Fetch +1 day past range end so evening-before reminders for range.end still appear on the last evening
  const cols = collectionsInRange(state, { start: range.start, end: addDays(range.end, 1) });
  const out: CalEvent[] = [];

  // Group by collection date for evening-before reminder
  const byDate = new Map<string, WasteCollection[]>();

  for (const col of cols) {
    const list = byDate.get(col.date);
    if (list) list.push(col);
    else byDate.set(col.date, [col]);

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

  if (settings.remindEveningBefore) {
    const [hh, mm] = parseHm(settings.remindTime);
    for (const [ymd, list] of byDate) {
      const evDay = addDays(parseYmd(ymd), -1);
      if (evDay < range.start || evDay >= range.end) continue;
      const start = new Date(evDay.getFullYear(), evDay.getMonth(), evDay.getDate(), hh, mm, 0, 0);
      const end = new Date(start.getTime() + 15 * 60_000);
      const names = list.map((c) => c.bin.name).join(', ');
      const memberIds = settings.assignMembers
        ? [...new Set(list.map((c) => c.bin.memberId).filter((id): id is string => Boolean(id)))]
        : [];
      out.push({
        key: `waste-rem:${ymd}`,
        title: t('waste.eveningReminderTitle', { bins: names }),
        start,
        end,
        allDay: false,
        memberIds,
        calendarName: t('titles.waste'),
        sourceModuleId: 'waste',
      });
    }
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
    return `${st.bins.length}:${cfg.showInCalendar}:${cfg.remindEveningBefore}:${cfg.remindTime}:${cfg.assignMembers}:${st.bins
      .map((b) => `${b.id}:${b.active}:${b.schedule.kind}:${b.memberId ?? ''}:${Object.keys(b.overrides ?? {}).length}`)
      .join('|')}`;
  },
  expand: (range) => expandWasteEvents(wasteStore.get(), wasteSettingsStore.get(), range),
});
