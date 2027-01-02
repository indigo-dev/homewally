import type { CalEvent, DateRange, EventOrigin } from '../types';
import { addDays, dayKey } from './dates';
import { sha256 } from './sha256';
import { t } from '../i18n';

/**
 * Calendars the family shares (specs/shared-calendars.md). Every device publishes its own calendars and every device
 * merges the copies of one appointment when showing it. This file holds the rules, without storage or network.
 */

export type SharedCalendarKind = 'ics' | 'android';

interface SharedTimed {
  allDay: false;
  startMs: number;
  endMs: number;
}
interface SharedWholeDay {
  allDay: true;
  /** YYYY-MM-DD */
  start: string;
  /** exclusive */
  end: string;
}
export type SharedFeedEvent = {
  id: string;
  occ?: string;
  seq?: number;
  changedAt?: number;
  busy?: true;
  title?: string;
  location?: string;
  notes?: string;
} & (SharedTimed | SharedWholeDay);

export interface SharedCalendarHead {
  kind: 'calendar';
  source: SharedCalendarKind;
  name: string;
  memberIds: string[];
  status: 'ok' | 'error';
  loadedAt: number;
}
export interface SharedCalendarMonth {
  kind: 'month';
  events: SharedFeedEvent[];
}
export type SharedCalendarRecord = SharedCalendarHead | SharedCalendarMonth;
export type SharedRecords = Readonly<Record<string, SharedCalendarRecord>>;

/** One event of a calendar on this device, before it is shared. */
export interface FeedEvent {
  /** missing if the calendar app does not reveal it */
  uid?: string;
  /** stable on this device, replaces a missing uid */
  localId: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location?: string;
  notes?: string;
  occurrence?: string;
  sequence?: number;
  isPrivate?: boolean;
  declined?: boolean;
}

export const NOTES_MAX = 500;
export const MONTH_MAX_BYTES = 200_000;
/** An unchanged calendar only confirms this often that it is still current. */
export const HEARTBEAT_MS = 6 * 3_600_000;
const STALE_MS: Record<SharedCalendarKind, number> = { ics: 24 * 3_600_000, android: 72 * 3_600_000 };

export const headId = (share: string) => `cal:${share}`;
export const monthId = (share: string, month: string) => `mon:${share}:${month}`;
/** The shared calendar a record belongs to. */
export const shareOf = (recordId: string): string => recordId.split(':')[1] ?? '';

/** One month back, the current one and twelve ahead. */
export function shareWindow(now: Date): DateRange {
  return { start: new Date(now.getFullYear(), now.getMonth() - 1, 1), end: new Date(now.getFullYear(), now.getMonth() + 13, 1) };
}

const hashes = new Map<string, string>();
/** The same on every device, without revealing the original id. */
export function eventId(uid: string): string {
  let id = hashes.get(uid);
  if (!id) {
    if (hashes.size > 20_000) hashes.clear();
    id = sha256(`event:${uid}`).slice(0, 32);
    hashes.set(uid, id);
  }
  return id;
}
/** Stable for this device, but nobody else can tell which event it is. */
const privateId = (secret: string, text: string) => sha256(`${secret}:${text}`).slice(0, 32);

const monthOf = (event: SharedFeedEvent) => (event.allDay ? event.start.slice(0, 7) : dayKey(new Date(event.startMs)).slice(0, 7));
const startOf = (event: SharedFeedEvent) => (event.allDay ? event.start : String(event.startMs).padStart(16, '0'));
const sameContent = (a: SharedFeedEvent, b: SharedFeedEvent) =>
  a.title === b.title &&
  a.location === b.location &&
  (a.notes === b.notes || a.notes === undefined || b.notes === undefined) &&
  startOf(a) === startOf(b) &&
  (a.allDay ? a.end : a.endMs) === (b.allDay ? b.end : b.endMs);

const occurrenceKey = (id: string, occ?: string) => `${id}|${occ ?? ''}`;

function toShared(event: FeedEvent, busyOnly: boolean, share: string, secret: string): SharedFeedEvent {
  const end = event.end > event.start ? event.end : new Date(event.start.getTime() + (event.allDay ? 86_400_000 : 15 * 60_000));
  const time: SharedTimed | SharedWholeDay = event.allDay
    ? { allDay: true, start: dayKey(event.start), end: dayKey(end) > dayKey(event.start) ? dayKey(end) : dayKey(addDays(event.start, 1)) }
    : { allDay: false, startMs: event.start.getTime(), endMs: end.getTime() };
  const local = () => privateId(secret, `${share}:${event.localId}:${event.occurrence ?? ''}:${event.start.getTime()}`);
  if (busyOnly || event.isPrivate) return { id: local(), busy: true, ...time };
  const notes = event.notes?.slice(0, NOTES_MAX);
  return {
    id: event.uid ? eventId(event.uid) : local(),
    ...(event.uid && event.occurrence ? { occ: event.occurrence } : {}),
    ...(event.sequence !== undefined ? { seq: event.sequence } : {}),
    title: event.title,
    ...(event.location ? { location: event.location } : {}),
    ...(notes ? { notes } : {}),
    ...time,
  };
}

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/** The records of one calendar. `null` if a month does not fit even without notes: nothing is left out silently. */
export function buildShare(input: {
  share: string;
  source: SharedCalendarKind;
  name: string;
  memberIds: readonly string[];
  busyOnly: boolean;
  events: readonly FeedEvent[];
  /** what this device shared before */
  previous: SharedRecords;
  secret: string;
  now: Date;
}): Record<string, SharedCalendarRecord> | null {
  const { share, previous, now } = input;
  const window = shareWindow(now);
  const known = new Map<string, SharedFeedEvent>();
  for (const [id, record] of Object.entries(previous)) {
    if (shareOf(id) === share && record.kind === 'month') for (const e of record.events) known.set(occurrenceKey(e.id, e.occ), e);
  }
  const months = new Map<string, SharedFeedEvent[]>();
  const first = dayKey(window.start).slice(0, 7);
  const taken = new Set<string>();
  for (const event of input.events) {
    if (event.declined || event.start >= window.end || event.end <= window.start) continue;
    const shared = toShared(event, input.busyOnly, share, input.secret);
    const twin = `${occurrenceKey(shared.id, shared.occ)}|${startOf(shared)}`;
    if (taken.has(twin)) continue;
    taken.add(twin);
    const before = known.get(occurrenceKey(shared.id, shared.occ));
    if (before && !shared.busy) {
      const changedAt = sameContent(before, shared) ? before.changedAt : now.getTime();
      if (changedAt !== undefined) shared.changedAt = changedAt;
    }
    const own = monthOf(shared);
    const month = own < first ? first : own;
    months.set(month, [...(months.get(month) ?? []), shared]);
  }
  const out: Record<string, SharedCalendarRecord> = {};
  const head: SharedCalendarHead = {
    kind: 'calendar',
    source: input.source,
    name: input.name,
    memberIds: [...input.memberIds],
    status: 'ok',
    loadedAt: now.getTime(),
  };
  out[headId(share)] = head;
  for (const [month, list] of [...months].sort(([a], [b]) => a.localeCompare(b))) {
    let events = list.sort((a, b) => startOf(a).localeCompare(startOf(b)) || a.id.localeCompare(b.id));
    if (bytes(events) > MONTH_MAX_BYTES) {
      events = events.map((e) => {
        const short = { ...e };
        delete short.notes;
        return short;
      });
      if (bytes(events) > MONTH_MAX_BYTES) return null;
    }
    out[monthId(share, month)] = { kind: 'month', events };
  }
  const old = previous[headId(share)];
  if (old?.kind === 'calendar' && now.getTime() - old.loadedAt < HEARTBEAT_MS && now.getTime() >= old.loadedAt) {
    const same = { ...out, [headId(share)]: { ...head, loadedAt: old.loadedAt } };
    if (sameRecords(same, recordsOf(previous, share))) return same;
  }
  return out;
}

export const recordsOf = (records: SharedRecords, share: string): Record<string, SharedCalendarRecord> =>
  Object.fromEntries(Object.entries(records).filter(([id]) => shareOf(id) === share));

/** Deep comparison that ignores the order of keys. */
export function sameRecords(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((k) => Object.hasOwn(right, k) && sameRecords(left[k], right[k]));
}

/** Hides everything but the busy time of what is already shared. Needs no network, so it works at once. */
export function maskShare(records: SharedRecords, share: string, secret: string): Record<string, SharedCalendarRecord> {
  return Object.fromEntries(
    Object.entries(recordsOf(records, share)).map(([id, record]) => {
      if (record.kind === 'calendar') return [id, record];
      const events = record.events.map((e): SharedFeedEvent => {
        if (e.busy) return e;
        const time: SharedTimed | SharedWholeDay = e.allDay
          ? { allDay: true, start: e.start, end: e.end }
          : { allDay: false, startMs: e.startMs, endMs: e.endMs };
        return { id: privateId(secret, `${share}:${e.id}:${e.occ ?? ''}:${startOf(e)}`), busy: true, ...time };
      });
      return [id, { kind: 'month', events }];
    }),
  );
}

/* ── Reading what others share (never trusted blindly) ─────────────────────────────── */

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

function parseEvent(raw: unknown): SharedFeedEvent | null {
  const e = object(raw);
  const id = e && text(e.id);
  if (!e || !id) return null;
  let time: SharedTimed | SharedWholeDay;
  if (e.allDay === true) {
    if (typeof e.start !== 'string' || typeof e.end !== 'string' || !DAY.test(e.start) || !DAY.test(e.end) || e.end <= e.start) return null;
    time = { allDay: true, start: e.start, end: e.end };
  } else {
    const startMs = count(e.startMs);
    const endMs = count(e.endMs);
    if (startMs === undefined || endMs === undefined || endMs <= startMs) return null;
    time = { allDay: false, startMs, endMs };
  }
  if (e.busy === true) return { id, busy: true, ...time };
  const title = text(e.title);
  if (!title) return null;
  const occ = typeof e.occ === 'string' && DAY.test(e.occ) ? e.occ : undefined;
  const seq = count(e.seq);
  const changedAt = count(e.changedAt);
  const location = text(e.location);
  const notes = text(e.notes);
  return {
    id,
    ...(occ ? { occ } : {}),
    ...(seq !== undefined ? { seq } : {}),
    ...(changedAt !== undefined ? { changedAt } : {}),
    title,
    ...(location ? { location } : {}),
    ...(notes ? { notes } : {}),
    ...time,
  };
}

export function parseSharedRecord(id: string, raw: unknown): SharedCalendarRecord | null {
  const r = object(raw);
  if (!r) return null;
  if (/^cal:[A-Za-z0-9_-]+$/.test(id) && r.kind === 'calendar') {
    return {
      kind: 'calendar',
      source: r.source === 'android' ? 'android' : 'ics',
      name: text(r.name) ?? '',
      memberIds: Array.isArray(r.memberIds) ? r.memberIds.filter((m): m is string => typeof m === 'string') : [],
      status: r.status === 'error' ? 'error' : 'ok',
      loadedAt: count(r.loadedAt) ?? 0,
    };
  }
  if (/^mon:[A-Za-z0-9_-]+:\d{4}-\d{2}$/.test(id) && r.kind === 'month' && Array.isArray(r.events)) {
    return { kind: 'month', events: r.events.map(parseEvent).filter((e): e is SharedFeedEvent => e !== null) };
  }
  return null;
}

export interface SharedCalendar extends SharedCalendarHead {
  id: string;
}

export const isStale = (calendar: Pick<SharedCalendarHead, 'source' | 'loadedAt'>, now: number) =>
  now - calendar.loadedAt > STALE_MS[calendar.source];

/* ── Showing ─────────────────────────────────────────────────────────────────────── */

export interface SharedIndex {
  calendars: SharedCalendar[];
  /** all shared events, as they would be shown on their own */
  events: CalEvent[];
  byKey: ReadonlyMap<string, CalEvent[]>;
}

const localDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const copyKey = (origin: EventOrigin) => (origin.id ? occurrenceKey(origin.id, origin.occurrence) : '');

/**
 * Calendars in `hidden` are being removed and no longer exist for the user. Months without a calendar stay out, and so do
 * the events of a calendar without a known person.
 */
export function indexShared(records: SharedRecords, hidden: ReadonlySet<string>, people: ReadonlySet<string>): SharedIndex {
  const heads = new Map<string, SharedCalendar>();
  for (const [id, record] of Object.entries(records)) {
    const share = shareOf(id);
    if (record.kind === 'calendar' && !hidden.has(share))
      heads.set(share, { ...record, memberIds: record.memberIds.filter((m) => people.has(m)), id: share });
  }
  const events: CalEvent[] = [];
  const byKey = new Map<string, CalEvent[]>();
  for (const [id, record] of Object.entries(records)) {
    const head = record.kind === 'month' ? heads.get(shareOf(id)) : undefined;
    if (!head?.memberIds.length || record.kind !== 'month') continue;
    for (const e of record.events) {
      const origin: EventOrigin = {
        calendar: head.id,
        id: e.id,
        occurrence: e.occ,
        sequence: e.seq,
        changedAt: e.changedAt,
        loadedAt: head.loadedAt,
        shared: true,
        ...(e.busy ? { busy: true } : {}),
      };
      const start = e.allDay ? localDay(e.start) : new Date(e.startMs);
      const event: CalEvent = {
        key: `shared:${occurrenceKey(e.id, e.occ)}|${start.getTime()}`,
        origin,
        title: e.busy ? t('calendar.busyTitle') : (e.title ?? ''),
        start,
        end: e.allDay ? localDay(e.end) : new Date(e.endMs),
        allDay: e.allDay,
        location: e.location,
        notes: e.notes,
        calendarName: head.name,
        calendarIds: [head.id],
        memberIds: [...head.memberIds],
      };
      events.push(event);
      if (!e.busy) byKey.set(copyKey(origin), [...(byKey.get(copyKey(origin)) ?? []), event]);
    }
  }
  return { calendars: [...heads.values()], events, byKey };
}

const unique = <T>(list: readonly T[]) => [...new Set(list)];

/** Newer wins: the file's own version counter, then the last change noticed, then the last load. */
function newer(a: CalEvent, b: CalEvent): CalEvent {
  const x = a.origin!;
  const y = b.origin!;
  if (x.sequence !== undefined && y.sequence !== undefined && x.sequence !== y.sequence) return x.sequence > y.sequence ? a : b;
  const changed = (x.changedAt ?? 0) - (y.changedAt ?? 0);
  if (changed) return changed > 0 ? a : b;
  // A copy of this device has no load time. It comes straight from the source.
  return (x.loadedAt ?? Infinity) >= (y.loadedAt ?? Infinity) ? a : b;
}

const keysOf = (e: CalEvent) => e.aliasKeys ?? [e.key];

/** One event for several copies. Time and texts come from `main`, people and calendars from all. */
function unite(main: CalEvent, copies: readonly CalEvent[], key = main.key): CalEvent {
  if (copies.length === 1 && key === main.key) return main;
  const memberIds = unique([...main.memberIds, ...copies.flatMap((c) => c.memberIds)]);
  const names = unique(copies.flatMap((c) => (c.calendarName ? c.calendarName.split(', ') : [])));
  const merged: CalEvent = {
    ...main,
    key,
    // An outdated copy at another time does not count, otherwise the new time would be silent.
    aliasKeys: unique([key, ...copies.filter((c) => c.start.getTime() === main.start.getTime()).flatMap(keysOf)]),
    memberIds,
    calendarIds: unique(copies.flatMap((c) => c.calendarIds ?? [c.origin!.calendar])),
    ...(names.length ? { calendarName: names.join(', ') } : {}),
  };
  // With a known person it is an ordinary appointment and follows the person filter.
  if (memberIds.length) delete merged.sourceModuleId;
  return merged;
}

const spanKey = (e: CalEvent) => `${e.start.getTime()}|${e.end.getTime()}|${e.allDay}`;
const plain = (value?: string) => (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/**
 * Shows every appointment once (specs/shared-calendars.md §6). `own` are this device's external events in `range`,
 * `ownShares` the ids under which this device shares its calendars.
 */
export function combineCalendars(
  own: readonly CalEvent[],
  index: SharedIndex,
  range: DateRange,
  ownShares: ReadonlySet<string> = new Set(),
): CalEvent[] {
  const inRange = (e: CalEvent) => e.start < range.end && e.end > range.start;
  const mine = (e: CalEvent) => ownShares.has(e.origin!.calendar);
  const foreign = index.events.filter((e) => !mine(e) && inRange(e));
  const busy = [...own.filter((e) => e.origin?.busy), ...foreign.filter((e) => e.origin?.busy)];

  // 1. Copies with the same id
  const groups = new Map<string, CalEvent[]>();
  const keyOf = (e: CalEvent) => {
    const origin = e.origin!;
    if (origin.id) return copyKey(origin);
    // Hashing is only needed to recognize copies of other devices.
    if (origin.uid) return occurrenceKey(index.byKey.size ? eventId(origin.uid) : origin.uid, origin.occurrence);
    return `only:${e.key}`;
  };
  for (const e of [...own, ...foreign]) {
    if (e.origin?.busy) continue;
    let key = keyOf(e);
    // The same calendar names it twice at different times: two appointments, e.g. an extra date on the same day.
    if (groups.get(key)?.some((c) => c.origin!.calendar === e.origin!.calendar && c.start.getTime() !== e.start.getTime()))
      key += `|${e.start.getTime()}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const shown: CalEvent[] = [];
  for (const [key, visible] of groups) {
    const others = (index.byKey.get(key) ?? []).filter((c) => !visible.includes(c));
    const published = others.filter(mine);
    const local = visible.filter((c) => !c.origin!.shared);
    const copies = [
      ...visible.map((c) => {
        if (c.origin!.shared || !published.length) return c;
        // What this device knows about its own copy. A difference means it changed after the last upload.
        const same = published.find((p) => spanKey(p) === spanKey(c) && p.title === c.title);
        const changedAt = same ? same.origin!.changedAt : Number.MAX_SAFE_INTEGER;
        return { ...c, origin: { ...c.origin!, changedAt } };
      }),
      ...others.filter((c) => !mine(c)),
      // An own copy counts here only while it lies outside the visible days. Inside them it would be in `own`.
      ...(local.length ? [] : published.filter((c) => !inRange(c))),
    ];
    const main = copies.reduce(newer);
    // Moved to other days: this is an outdated copy.
    if (!inRange(main)) continue;
    const sharedKey = copies.some((c) => c.origin!.shared) ? `shared:${key}|${main.start.getTime()}` : main.key;
    shown.push(unite(main, copies, sharedKey));
  }

  // 2. Without a common id: exactly the same title and time, places that do not contradict, different calendars
  const result: CalEvent[] = [];
  const buckets = new Map<string, number[]>();
  for (const e of shown) {
    const bucket = `${plain(e.title)}|${spanKey(e)}`;
    const slots = buckets.get(bucket) ?? [];
    const calendars = new Set(e.calendarIds ?? [e.origin!.calendar]);
    const at = slots.find((i) => {
      const other = result[i];
      const place = plain(other.location);
      return (
        (!place || !plain(e.location) || place === plain(e.location)) &&
        !(other.calendarIds ?? [other.origin!.calendar]).some((c) => calendars.has(c))
      );
    });
    if (at === undefined) {
      buckets.set(bucket, [...slots, result.length]);
      result.push(e);
    } else {
      const other = result[at];
      result[at] = unite(!other.location && e.location ? e : other, [other, e]);
    }
  }

  // 3. Busy times never join readable events, that would reveal where somebody is.
  const readable = new Map<string, CalEvent[]>();
  for (const e of own) if (!e.origin?.busy) readable.set(spanKey(e), [...(readable.get(spanKey(e)) ?? []), e]);
  const blocks = new Set<string>();
  for (const e of busy) {
    const block = `${spanKey(e)}|${[...e.memberIds].sort().join()}`;
    // The same person at the same time: this device already shows the appointment itself.
    const known =
      e.origin?.shared &&
      e.memberIds.length > 0 &&
      readable.get(spanKey(e))?.some((o) => e.memberIds.every((m) => o.memberIds.includes(m)));
    if (known || (e.memberIds.length > 0 && blocks.has(block))) continue;
    blocks.add(block);
    result.push(e);
  }
  return result;
}
