import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { arrayOf, isRecord, isString, oneOf, persisted, usePersisted } from './persisted';
import { t } from '../i18n';

const KEY = 'fc.localEvents';

export type Recurrence = 'none' | 'weekly' | 'monthly' | 'yearly';
export const RECURRENCES: readonly Recurrence[] = ['none', 'weekly', 'monthly', 'yearly'];

/** Per-occurrence exception override for a single instance of a repeating event. */
export interface LocalEventOverride {
  title?: string;
  /** moved target date (YYYY-MM-DD) */
  date?: string;
  /** HH:MM */
  startTime?: string;
  /** HH:MM */
  endTime?: string;
  location?: string;
  notes?: string;
  memberIds?: string[];
}

/**
 * An event created directly inside HomeWally ("local family calendar").
 * Stored locally (included in JSON export/import) and optionally synced to the family backend.
 */
export interface LocalEvent {
  id: string;
  title: string;
  /** YYYY-MM-DD (inclusive start date) */
  date: string;
  /** YYYY-MM-DD (inclusive end date for multi-day all-day events) */
  endDate?: string;
  allDay: boolean;
  /** HH:MM when allDay is false */
  startTime?: string;
  /** HH:MM when allDay is false */
  endTime?: string;
  /** optional IANA timezone identifier for timed events (e.g. 'Europe/Berlin'); omitted = device local time */
  timeZone?: string;
  repeat: Recurrence;
  /** optional inclusive YYYY-MM-DD end date for repeating series */
  until?: string;
  /** optional sorted unique YYYY-MM-DD dates skipped from a repeating series */
  exdates?: string[];
  /** optional per-occurrence overrides keyed by original occurrence YYYY-MM-DD */
  overrides?: Record<string, LocalEventOverride>;
  /** family members this event belongs to */
  memberIds: string[];
  /** when true on an all-day event, suspends school timetables for the selected children on those days */
  schoolFree?: boolean;
  location?: string;
  notes?: string;
  /** epoch ms */
  createdAt: number;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;
const TZ_RE = /^[A-Za-z_][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/;

const tzFormatters = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length < 2 || tz.length > 64 || !TZ_RE.test(tz)) return false;
  if (tzFormatters.has(tz)) return true;
  try {
    tzFormatters.set(
      tz,
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function localTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(tz) ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Converts wall-clock date/time in an IANA timezone to the exact UTC Date instant (handles DST boundaries). */
export function zonedInstant(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  if (!isValidTimeZone(timeZone)) return new Date(year, month - 1, day, hour, minute);
  const formatter = tzFormatters.get(timeZone)!;
  const partsUtc = (ms: number): number => {
    const parts = formatter.formatToParts(new Date(ms));
    let y = year,
      m = month,
      d = day,
      h = hour,
      min = minute,
      s = 0;
    for (const p of parts) {
      if (p.type === 'year') y = Number(p.value);
      else if (p.type === 'month') m = Number(p.value);
      else if (p.type === 'day') d = Number(p.value);
      else if (p.type === 'hour') h = Number(p.value) % 24;
      else if (p.type === 'minute') min = Number(p.value);
      else if (p.type === 'second') s = Number(p.value);
    }
    return Date.UTC(y, m - 1, d, h, min, s);
  };
  const target = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const t1 = target - (partsUtc(target) - target);
  const t2 = target - (partsUtc(t1) - t1);
  return new Date(t2);
}

const isYmd = (v: unknown): v is string => typeof v === 'string' && YMD.test(v) && !Number.isNaN(parseYmd(v).getTime());
const isHm = (v: unknown): v is string => {
  if (typeof v !== 'string' || !HM.test(v)) return false;
  const [h, m] = v.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
};

/** Parses YYYY-MM-DD into local midnight. */
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Formats a local Date as YYYY-MM-DD. */
export function toYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function parseOverride(raw: unknown): LocalEventOverride | null {
  if (!isRecord(raw)) return null;
  const out: LocalEventOverride = {};
  if (typeof raw.title === 'string' && raw.title.trim()) out.title = raw.title.trim();
  if (isYmd(raw.date)) out.date = raw.date;
  if (isHm(raw.startTime)) out.startTime = raw.startTime;
  if (isHm(raw.endTime)) out.endTime = raw.endTime;
  if (typeof raw.location === 'string') out.location = raw.location.trim();
  if (typeof raw.notes === 'string') out.notes = raw.notes.trim();
  if (Array.isArray(raw.memberIds)) out.memberIds = arrayOf(raw.memberIds, isString);
  return Object.keys(out).length ? out : null;
}

export function parseLocalEvent(raw: unknown): LocalEvent | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title || !isYmd(raw.date)) return null;
  const allDay = raw.allDay !== false;
  const endDate = allDay && isYmd(raw.endDate) && raw.endDate > raw.date ? raw.endDate : undefined;
  const startTime = !allDay && isHm(raw.startTime) ? raw.startTime : !allDay ? '09:00' : undefined;
  const endTime = !allDay && isHm(raw.endTime) ? raw.endTime : undefined;
  const timeZone = !allDay && isValidTimeZone(raw.timeZone) ? raw.timeZone : undefined;
  const repeat = oneOf(raw.repeat, RECURRENCES, 'none');
  const until = repeat !== 'none' && isYmd(raw.until) && raw.until >= raw.date ? raw.until : undefined;
  const exdatesRaw = repeat !== 'none' && Array.isArray(raw.exdates) ? [...new Set(raw.exdates.filter(isYmd))].sort() : [];
  const exdates = exdatesRaw.length ? exdatesRaw : undefined;
  let overrides: Record<string, LocalEventOverride> | undefined;
  if (repeat !== 'none' && isRecord(raw.overrides)) {
    const parsed: Record<string, LocalEventOverride> = {};
    for (const [k, v] of Object.entries(raw.overrides)) {
      if (!isYmd(k)) continue;
      const ov = parseOverride(v);
      if (ov) parsed[k] = ov;
    }
    if (Object.keys(parsed).length) overrides = parsed;
  }
  return {
    id: raw.id,
    title,
    date: raw.date,
    endDate,
    allDay,
    startTime,
    endTime,
    ...(timeZone ? { timeZone } : {}),
    repeat,
    ...(until ? { until } : {}),
    ...(exdates ? { exdates } : {}),
    ...(overrides ? { overrides } : {}),
    memberIds: arrayOf(raw.memberIds, isString),
    schoolFree: allDay && raw.schoolFree === true ? true : undefined,
    location: typeof raw.location === 'string' && raw.location.trim() ? raw.location.trim() : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseList(raw: unknown): LocalEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseLocalEvent).filter((e): e is LocalEvent => !!e);
}

export const localEvents = persisted<LocalEvent[]>(KEY, parseList);

export function occurrenceDraft(series: LocalEvent, original: string): LocalEvent {
  const override = series.overrides?.[original];
  const date = override?.date ?? original;
  const span = series.endDate ? daysBetween(parseYmd(series.date), parseYmd(series.endDate)) : 0;
  return {
    ...series,
    ...override,
    date,
    repeat: 'none',
    endDate: span ? toYmd(addDays(parseYmd(date), span)) : undefined,
    until: undefined,
    exdates: undefined,
    overrides: undefined,
  };
}

export function saveOccurrence(series: LocalEvent, original: string, draft: LocalEvent) {
  const override: LocalEventOverride = {};
  if (draft.date !== original) override.date = draft.date;
  if (draft.title !== series.title) override.title = draft.title;
  if (draft.startTime !== series.startTime) override.startTime = draft.startTime;
  if (draft.endTime !== series.endTime) override.endTime = draft.endTime;
  if (draft.location !== series.location) override.location = draft.location ?? '';
  if (draft.notes !== series.notes) override.notes = draft.notes ?? '';
  if (draft.memberIds.join('\n') !== series.memberIds.join('\n')) override.memberIds = draft.memberIds;
  if (Object.keys(override).length) upsertLocalEventOverride(series.id, original, override);
  else {
    const overrides = { ...series.overrides };
    delete overrides[original];
    upsertLocalEvent({ ...series, overrides: Object.keys(overrides).length ? overrides : undefined });
  }
}

export function newLocalEvent(memberIds: string[], date = toYmd(new Date())): LocalEvent {
  return {
    id: uid(),
    title: '',
    date,
    allDay: true,
    repeat: 'none',
    memberIds,
    createdAt: Date.now(),
  };
}

export function upsertLocalEvent(ev: LocalEvent): void {
  localEvents.set((cur) => (cur.some((x) => x.id === ev.id) ? cur.map((x) => (x.id === ev.id ? ev : x)) : [...cur, ev]));
}

export function removeLocalEvent(id: string): void {
  localEvents.set((cur) => cur.filter((x) => x.id !== id));
}

/** Skips a single occurrence (YYYY-MM-DD) of a repeating event without deleting the series. */
export function addLocalEventException(id: string, occurrenceYmd: string): void {
  if (!isYmd(occurrenceYmd)) return;
  localEvents.set((cur) =>
    cur.map((e) => {
      if (e.id !== id || e.repeat === 'none') return e;
      const exdates = [...new Set([...(e.exdates ?? []), occurrenceYmd])].sort();
      const overrides = e.overrides ? { ...e.overrides } : undefined;
      if (overrides) delete overrides[occurrenceYmd];
      return {
        ...e,
        exdates,
        overrides: overrides && Object.keys(overrides).length ? overrides : undefined,
      };
    }),
  );
}

/** Overrides fields of a single occurrence (YYYY-MM-DD) of a repeating event. */
export function upsertLocalEventOverride(id: string, occurrenceYmd: string, override: LocalEventOverride): void {
  if (!isYmd(occurrenceYmd)) return;
  const clean = parseOverride(override);
  if (!clean) return;
  localEvents.set((cur) =>
    cur.map((e) => {
      if (e.id !== id || e.repeat === 'none') return e;
      const exdates = (e.exdates ?? []).filter((d) => d !== occurrenceYmd);
      return {
        ...e,
        exdates: exdates.length ? exdates : undefined,
        overrides: { ...(e.overrides ?? {}), [occurrenceYmd]: clean },
      };
    }),
  );
}

export function clearLocalEvents(): void {
  localEvents.set([]);
}

/** Removes a deleted family member from local events; drops events that belonged solely to them. */
export function pruneLocalEventsMember(memberId: string): void {
  localEvents.set((cur) =>
    cur.map((e) => ({ ...e, memberIds: e.memberIds.filter((id) => id !== memberId) })).filter((e) => e.memberIds.length > 0),
  );
}

export function useLocalEvents() {
  return {
    events: usePersisted(localEvents),
    upsert: upsertLocalEvent,
    remove: removeLocalEvent,
    clear: clearLocalEvents,
  };
}

/* ------------------------------------------------------------------ expansion into CalEvent[] */

const DAY_MS = 86_400_000;

export function daysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / DAY_MS);
}

/** Builds start/end Dates for one occurrence starting on `day` (respecting optional IANA timezone for timed events). */
function boundsFor(ev: LocalEvent, day: Date, spanDays: number, override?: LocalEventOverride): { start: Date; end: Date } {
  const effectiveDay = override?.date && isYmd(override.date) ? parseYmd(override.date) : day;
  if (ev.allDay) {
    const start = startOfDay(effectiveDay);
    return { start, end: addDays(start, Math.max(1, spanDays)) };
  }
  const st = override?.startTime && isHm(override.startTime) ? override.startTime : (ev.startTime ?? '09:00');
  const et = override?.endTime && isHm(override.endTime) ? override.endTime : ev.endTime;
  const [sh, sm] = st.split(':').map(Number);
  const y = effectiveDay.getFullYear(),
    m = effectiveDay.getMonth() + 1,
    d = effectiveDay.getDate();
  const start = ev.timeZone ? zonedInstant(y, m, d, sh, sm, ev.timeZone) : new Date(y, m - 1, d, sh, sm);
  let end: Date;
  if (et && isHm(et)) {
    const [eh, em] = et.split(':').map(Number);
    end = ev.timeZone ? zonedInstant(y, m, d, eh, em, ev.timeZone) : new Date(y, m - 1, d, eh, em);
    if (end <= start) end = new Date(start.getTime() + 60 * 60_000);
  } else {
    end = new Date(start.getTime() + 60 * 60_000);
  }
  return { start, end };
}

/** Clamps a day-of-month to the target month's length (e.g. Jan 31 → Feb 28/29). */
function clampedDate(year: number, monthIndex: number, dayOfMonth: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(dayOfMonth, lastDay));
}

/** Expands local events (including weekly/monthly/yearly repeats, series until, exceptions, overrides, and timezones) into CalEvents overlapping `range`. */
export function expandLocalEvents(items: LocalEvent[], range: DateRange, validMemberIds?: Set<string>): CalEvent[] {
  const out: CalEvent[] = [];
  const calName = t('calendar.local.sourceName');

  for (const ev of items) {
    const baseMemberIds = validMemberIds ? ev.memberIds.filter((id) => validMemberIds.has(id)) : [...ev.memberIds];
    if (baseMemberIds.length === 0 && !ev.overrides) continue;

    const base = parseYmd(ev.date);
    const spanDays = ev.allDay && ev.endDate && ev.endDate > ev.date ? daysBetween(base, parseYmd(ev.endDate)) + 1 : 1;
    const exdateSet = ev.exdates?.length ? new Set(ev.exdates) : null;
    const emittedOccurrences = new Set<string>();

    const push = (day: Date) => {
      const occYmd = toYmd(day);
      if (emittedOccurrences.has(occYmd)) return;
      if (ev.repeat !== 'none' && ev.until && occYmd > ev.until) return;
      if (exdateSet?.has(occYmd)) return;
      const override = ev.repeat !== 'none' ? ev.overrides?.[occYmd] : undefined;
      const rawMembers = override?.memberIds ?? ev.memberIds;
      const memberIds = validMemberIds ? rawMembers.filter((id) => validMemberIds.has(id)) : [...rawMembers];
      if (memberIds.length === 0) return;
      const { start, end } = boundsFor(ev, day, spanDays, override);
      if (end <= range.start || start >= range.end) return;
      emittedOccurrences.add(occYmd);
      out.push({
        key: `local:${ev.id}|${occYmd}|${start.getTime()}`,
        localId: ev.id,
        ...(ev.repeat !== 'none' ? { occurrenceDate: occYmd } : {}),
        ...(ev.timeZone ? { timeZone: ev.timeZone } : {}),
        ...(ev.allDay && ev.schoolFree ? { schoolFree: true } : {}),
        title: override?.title ?? ev.title,
        start,
        end,
        allDay: ev.allDay,
        location: override?.location ?? ev.location,
        notes: override?.notes ?? ev.notes,
        calendarName: calName,
        memberIds: [...memberIds],
      });
    };

    if (ev.repeat === 'none') {
      push(base);
      continue;
    }

    // Pad range by 1 day on both sides so timezone shifts across midnight never miss an occurrence.
    const rangeStartPad = addDays(range.start, -1);
    const rangeEndPad = addDays(range.end, 1);

    if (ev.repeat === 'weekly') {
      const diff = daysBetween(base, rangeStartPad) - spanDays;
      let k = diff > 0 ? Math.floor(diff / 7) : 0;
      for (let guard = 0; guard < 1000; guard++, k++) {
        const day = addDays(base, k * 7);
        if (day >= rangeEndPad) break;
        push(day);
      }
    } else if (ev.repeat === 'monthly') {
      const baseMonths = base.getFullYear() * 12 + base.getMonth();
      const startMonths = rangeStartPad.getFullYear() * 12 + rangeStartPad.getMonth() - 1;
      let m = Math.max(0, startMonths - baseMonths);
      for (let guard = 0; guard < 1000; guard++, m++) {
        const total = baseMonths + m;
        const day = clampedDate(Math.floor(total / 12), total % 12, base.getDate());
        if (day >= rangeEndPad) break;
        push(day);
      }
    } else if (ev.repeat === 'yearly') {
      let y = Math.max(base.getFullYear(), rangeStartPad.getFullYear() - 1);
      for (let guard = 0; guard < 200; guard++, y++) {
        const day = clampedDate(y, base.getMonth(), base.getDate());
        if (day >= rangeEndPad) break;
        push(day);
      }
    }

    // Also evaluate any override whose original occurrence was outside `range` but moved into `range`.
    if (ev.overrides) {
      for (const occYmd of Object.keys(ev.overrides)) {
        if (isYmd(occYmd)) push(parseYmd(occYmd));
      }
    }
  }

  return out;
}

/**
 * Builds a lookup `dayKey → memberId → title` of all school-free local events overlapping `range`.
 * Returns an empty map when the local calendar is disabled.
 */
export function schoolFreeMap(items: LocalEvent[], range: DateRange, localEnabled = true): Map<string, Map<string, string>> {
  const byDay = new Map<string, Map<string, string>>();
  if (!localEnabled) return byDay;
  const freeItems = items.filter((e) => e.allDay && e.schoolFree);
  if (!freeItems.length) return byDay;
  const expanded = expandLocalEvents(freeItems, range);
  for (const ev of expanded) {
    const start = startOfDay(ev.start < range.start ? range.start : ev.start);
    const end = ev.end > range.end ? range.end : ev.end;
    for (let d = start; d < end; d = addDays(d, 1)) {
      const k = dayKey(d);
      let byMember = byDay.get(k);
      if (!byMember) {
        byMember = new Map<string, string>();
        byDay.set(k, byMember);
      }
      for (const id of ev.memberIds) {
        if (!byMember.has(id)) byMember.set(id, ev.title);
      }
    }
  }
  return byDay;
}

/** Returns the title of a school-free local event for `memberId` on `date`, or undefined. */
export function schoolFreeReason(items: LocalEvent[], memberId: string, date: Date, localEnabled = true): string | undefined {
  const start = startOfDay(date);
  const map = schoolFreeMap(items, { start, end: addDays(start, 1) }, localEnabled);
  return map.get(dayKey(start))?.get(memberId);
}
