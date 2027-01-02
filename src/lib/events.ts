import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { CalEvent, CalendarSource, DateRange, Member } from '../types';
import { addDays, dayKey, overlaps } from './dates';
import { parseIcs, icsCalendarName } from './ics';
import { demoEvents, isDemoSchool } from './demo';
import { useHolidayMarks } from './holidays';
import { configStore } from './config';
import { expandLocalEvents, localEvents } from './localEvents';
import '../modules/registerCalendarProviders';
import { useMiniAppCalendarEvents } from '../modules/calendarProviders';
import { combineCalendars, isStale } from './sharedCalendars';
import { ownShareIds, sharedIndex, subscribeShared } from './sharedCalendarStore';
import { arrayOf, isString, storage, usePersisted } from './persisted';
import { fetchIcs, TEXT_TTL_MS, type Proxy } from './icsFetch';
import { onMinute } from './clock';
import { t, useLanguage } from '../i18n';

export type CalStatus = { state: 'ok' } | { state: 'error'; message: string };

const CACHE_PREFIX = 'fc.events.';
const CACHE_INDEX = 'fc.events.index';
const CACHE_MAX = 12;

type Serialized = Omit<CalEvent, 'start' | 'end'> & { start: string; end: string };

function sigHash(calendars: CalendarSource[]): string {
  const sig = calendars.map((c) => c.id + (c.busyOnly ? ':b' : '') + ':' + c.memberIds.join(',')).join('|');
  return hash(sig);
}

function cacheKey(range: DateRange, calendars: CalendarSource[]): string {
  return `${range.start.getTime()}-${range.end.getTime()}-${sigHash(calendars)}`;
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function readCache(key: string): CalEvent[] | null {
  const raw = storage.read(CACHE_PREFIX + key);
  if (!Array.isArray(raw)) return null;
  return (raw as Serialized[]).map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }));
}

/**
 * Falls back to overlapping cached ranges (e.g. Week / Month / Agenda) when the exact range has no cache entry yet.
 * Keeps views like 1–6 days populated while loading, offline, or when a proxy request fails.
 */
export function readOverlappingCache(range: DateRange, calendars: CalendarSource[]): CalEvent[] | null {
  const suffix = `-${sigHash(calendars)}`;
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const lists: CalEvent[][] = [];
  for (const k of arrayOf(storage.read(CACHE_INDEX), isString)) {
    if (!k.endsWith(suffix)) continue;
    const m = /^(-?\d+)-(-?\d+)$/.exec(k.slice(0, -suffix.length));
    if (!m) continue;
    const cStart = Number(m[1]);
    const cEnd = Number(m[2]);
    if (!Number.isFinite(cStart) || !Number.isFinite(cEnd)) continue;
    if (cStart >= endMs || cEnd <= startMs) continue;
    const items = readCache(k);
    if (!items) continue;
    lists.push(items.filter((e) => e.start.getTime() < endMs && e.end.getTime() > startMs));
  }
  return lists.length > 0 ? merge(lists) : null;
}

/** keeps the last CACHE_MAX ranges; caching is best effort (a full storage just skips it) */
export function writeCache(key: string, events: CalEvent[]): void {
  const next = [key, ...arrayOf(storage.read(CACHE_INDEX), isString).filter((k) => k !== key)];
  for (const old of next.slice(CACHE_MAX)) storage.remove(CACHE_PREFIX + old);
  storage.write(CACHE_INDEX, next.slice(0, CACHE_MAX));
  storage.write(CACHE_PREFIX + key, events);
}

/* ------------------------------------------------------------------ fetching */

/** For the settings: checks a link and returns the calendar name and number of upcoming events. */
export async function testCalendarLink(proxy: Proxy, url: string): Promise<{ name?: string; upcoming: number }> {
  const text = await fetchIcs(proxy, url, true);
  const from = new Date();
  const to = new Date(from.getTime() + 60 * 86400000);
  return { name: icsCalendarName(text), upcoming: parseIcs(text, from, to).length };
}

function calendarEvents(text: string, cal: CalendarSource, range: DateRange): CalEvent[] {
  const shown = parseIcs(text, range.start, range.end).filter((e) => !e.declined);
  return shown.map((e) => {
    const hideDetails = Boolean(cal.busyOnly || e.isPrivate);
    return {
      // A hidden event never joins the readable copy of somebody else. That would reveal what it is about.
      key: `${hideDetails ? `busy:${cal.id}|` : ''}${e.uid}|${e.start.getTime()}`,
      origin: {
        calendar: `ics:${cal.id}`,
        uid: e.uid,
        occurrence: e.occurrence,
        sequence: e.sequence,
        ...(hideDetails ? { busy: true } : {}),
      },
      title: hideDetails ? t('calendar.busyTitle') : e.title,
      start: e.start,
      end: e.end.getTime() > e.start.getTime() ? e.end : new Date(e.start.getTime() + (e.allDay ? 86400000 : 15 * 60000)),
      allDay: e.allDay,
      location: hideDetails ? undefined : e.location,
      notes: hideDetails ? undefined : e.notes,
      calendarName: cal.name,
      calendarIds: [cal.id],
      memberIds: [...cal.memberIds],
    };
  });
}

/** Merges the same meeting appearing in several family members' calendars into one event. */
/** Entries that concern the whole household even when one person is named (the cook of a meal, a birthday). */
export const isHouseholdEvent = (e: CalEvent) => Boolean(e.birthdayId) || e.sourceModuleId === 'meals';

/**
 * Applies the calendar's person filter. With a selection, entries that only concern other people are hidden;
 * unassigned Wapp entries belong to everyone and stay visible. Without a selection, all Wapp entries are shown.
 */
export function filterCalendarEvents(
  events: readonly CalEvent[],
  selectedIds: ReadonlySet<string>,
  memberById: ReadonlyMap<string, unknown>,
): CalEvent[] {
  return events
    .filter((e) => {
      if (isHouseholdEvent(e)) return true;
      if (selectedIds.size > 0 && e.memberIds.length > 0) return e.memberIds.some((id) => memberById.has(id) && selectedIds.has(id));
      if (e.sourceModuleId && !e.calendarMemberScoped) return true;
      return selectedIds.size === 0 && e.memberIds.some((id) => memberById.has(id));
    })
    .map((e) => ({ ...e, memberIds: e.memberIds.filter((id) => memberById.has(id)) }));
}

export function merge(lists: CalEvent[][]): CalEvent[] {
  const map = new Map<string, CalEvent>();
  for (const list of lists) {
    for (const e of list) {
      const existing = map.get(e.key);
      if (existing) {
        for (const id of e.memberIds) if (!existing.memberIds.includes(id)) existing.memberIds.push(id);
        if (e.calendarIds) existing.calendarIds = [...new Set([...(existing.calendarIds ?? []), ...e.calendarIds])];
      } else {
        map.set(e.key, { ...e, memberIds: [...e.memberIds], calendarIds: e.calendarIds && [...e.calendarIds] });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());
}

/**
 * The cached events of one calendar (used when loading it fails). Matched by calendar id, so a
 * renamed calendar or two calendars with the same name keep their own events; caches written
 * before ids were stored fall back to the name.
 */
export function cachedEventsOf(cached: CalEvent[], cal: CalendarSource): CalEvent[] {
  return cached
    .filter((ev) => (ev.calendarIds ? ev.calendarIds.includes(cal.id) : ev.calendarName === cal.name))
    .map((ev) => ({ ...ev, calendarIds: [cal.id], memberIds: ev.memberIds.filter((m) => cal.memberIds.includes(m)) }))
    .filter((ev) => ev.memberIds.length > 0);
}

export interface EventsState {
  events: CalEvent[];
  loading: boolean;
  /** per calendar id */
  status: Record<string, CalStatus>;
  lastUpdated?: Date;
  /** names of family calendars that nobody has loaded for a long time */
  outdated?: string[];
}

const SLAB_PAD_BEFORE_DAYS = 35;
const SLAB_PAD_AFTER_DAYS = 65;

interface SlabEntry {
  sig: string;
  nonce: number;
  startMs: number;
  endMs: number;
  events: CalEvent[];
  status: Record<string, CalStatus>;
  lastUpdated: Date;
  at: number;
}

/** Prefer the last loaded data. Disk snapshots can fill dates outside that snapshot's coverage. */
export function calendarRefreshFallback(range: DateRange, cached: CalEvent[], previous?: Pick<SlabEntry, 'startMs' | 'endMs' | 'events'>) {
  const inRange = (event: CalEvent) => overlaps(event.start, event.end, range.start, range.end);
  if (!previous) return cached.filter(inRange);
  const outsidePrevious = cached.filter(
    (event) => inRange(event) && (event.end.getTime() <= previous.startMs || event.start.getTime() >= previous.endMs),
  );
  return merge([previous.events.filter(inRange), outsidePrevious]);
}

const slabCache = new Map<string, SlabEntry>();

function subscribeOutdated(listener: () => void) {
  const offs = [subscribeShared(listener), onMinute(listener)];
  return () => offs.forEach((off) => off());
}
/** As one text, so nothing renders again until it really changes. */
function outdatedNames(): string {
  const now = Date.now();
  return sharedIndex()
    .calendars.filter((c) => !ownShareIds().has(c.id) && isStale(c, now))
    .map((c) => c.name)
    .join('\n');
}

export function useEvents(
  range: DateRange,
  members: Member[],
  calendars: CalendarSource[],
  proxy: Proxy,
  refreshNonce: number,
): EventsState {
  const [state, setState] = useState<EventsState>({ events: [], loading: false, status: {} });
  const local = usePersisted(localEvents);
  const miniAppEvents = useMiniAppCalendarEvents(range);
  const cfgSettings = usePersisted(configStore).settings;
  const localEnabled = cfgSettings.localCalendarEnabled;
  const active = calendars.filter((c) => c.enabled && c.url && c.memberIds.length > 0);
  const key = cacheKey(range, active);
  const sig = JSON.stringify([
    proxy.url,
    proxy.key,
    active.map((c) => [c.id, c.url, c.name, c.memberIds, Boolean(c.busyOnly)]),
    members.map((m) => [m.id, m.demo]),
  ]);

  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const memSlab = slabCache.get(sig);
  const slabHit = memSlab && memSlab.startMs <= startMs && memSlab.endMs >= endMs ? memSlab : null;

  useEffect(() => {
    let cancelled = false;
    const prev = slabCache.get(sig);
    const force = prev !== undefined && prev.nonce !== refreshNonce;
    if (prev && !force && prev.startMs <= startMs && prev.endMs >= endMs && Date.now() - prev.at < TEXT_TTL_MS) {
      return;
    }

    const demo = demoEvents(members, range);
    if (active.length === 0) {
      const empty = merge([demo]);
      slabCache.set(sig, {
        sig,
        nonce: refreshNonce,
        startMs: addDays(range.start, -SLAB_PAD_BEFORE_DAYS).getTime(),
        endMs: addDays(range.end, SLAB_PAD_AFTER_DAYS).getTime(),
        events: empty,
        status: {},
        lastUpdated: new Date(),
        at: Date.now(),
      });
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ events: empty, loading: false, status: {}, lastUpdated: new Date() });
      return;
    }

    const spanDays = Math.round((endMs - startMs) / 86_400_000);
    const fetchRange: DateRange =
      spanDays <= 100
        ? { start: addDays(range.start, -SLAB_PAD_BEFORE_DAYS), end: addDays(range.end, SLAB_PAD_AFTER_DAYS) }
        : { start: addDays(range.start, -14), end: addDays(range.end, 14) };
    const cached = readCache(key) ?? readOverlappingCache(range, active) ?? [];
    const fallback = calendarRefreshFallback(fetchRange, cached, prev);
    // Keep previously loaded events in view while the new request runs.
    setState((s) => ({
      ...s,
      events: merge([demo, fallback.filter((e) => overlaps(e.start, e.end, range.start, range.end))]),
      loading: true,
    }));
    let writeTimer: number | undefined;

    (async () => {
      const status: Record<string, CalStatus> = {};
      const results = await Promise.all(
        active.map(async (cal) => {
          try {
            const text = await fetchIcs(proxy, cal.url, force);
            if (cancelled) return [];
            const evs = calendarEvents(text, cal, fetchRange);
            status[cal.id] = { state: 'ok' };
            return evs;
          } catch (e) {
            if (cancelled) return [];
            status[cal.id] = { state: 'error', message: e instanceof Error ? e.message : String(e) };
            const latest = slabCache.get(sig);
            const retained = latest === prev ? fallback : calendarRefreshFallback(fetchRange, fallback, latest);
            return cachedEventsOf(retained, cal);
          }
        }),
      );
      if (cancelled) return;
      const real = merge(results);
      const updatedAt = new Date();
      slabCache.set(sig, {
        sig,
        nonce: refreshNonce,
        startMs: fetchRange.start.getTime(),
        endMs: fetchRange.end.getTime(),
        events: real,
        status,
        lastUpdated: updatedAt,
        at: Date.now(),
      });
      const visibleReal = real.filter((e) => e.start.getTime() < endMs && e.end.getTime() > startMs);
      if (Object.values(status).some((s) => s.state === 'ok')) {
        writeTimer = window.setTimeout(() => writeCache(key, visibleReal), 60);
      }
      setState({ events: merge([demo, visibleReal]), loading: false, status, lastUpdated: updatedAt });
    })();
    return () => {
      cancelled = true;
      if (writeTimer !== undefined) window.clearTimeout(writeTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sig, refreshNonce]);

  const baseState = useMemo(() => {
    if (!slabHit) return state;
    const demo = demoEvents(members, range);
    const slice = slabHit.events.filter((e) => e.start.getTime() < endMs && e.end.getTime() > startMs);
    return {
      events: demo.length ? merge([demo, slice]) : slice,
      loading: state.loading && slabHit.nonce !== refreshNonce,
      status: slabHit.status,
      lastUpdated: slabHit.lastUpdated,
    };
  }, [slabHit, state, members, range, startMs, endMs, refreshNonce]);

  // The demo family stays at home on holidays, like everybody else. Without demo people nothing is loaded.
  const demoRegion = members.some((m) => m.demo) ? cfgSettings.holidays.region : '';
  const { marks: demoFree } = useHolidayMarks(
    range,
    useMemo(() => ({ region: demoRegion, showPublic: true, showSchool: true }), [demoRegion]),
  );

  const shared = useSyncExternalStore(subscribeShared, sharedIndex, sharedIndex);
  const ownShares = useSyncExternalStore(subscribeShared, ownShareIds, ownShareIds);
  useLanguage();
  const events = useMemo(() => {
    const base = demoFree.size ? baseState.events.filter((e) => !isDemoSchool(e) || !demoFree.has(dayKey(e.start))) : baseState.events;
    const extras: CalEvent[][] = [];
    if (localEnabled && local.length > 0) {
      const validIds = new Set(members.map((m) => m.id));
      const expanded = expandLocalEvents(local, range, validIds);
      if (expanded.length) extras.push(expanded);
    }
    if (miniAppEvents.length > 0) {
      extras.push(miniAppEvents);
    }
    const all = extras.length ? merge([base, ...extras]) : base;
    const external = all.filter((e) => e.origin);
    if (!external.length && !shared.events.length) return all;
    return merge([all.filter((e) => !e.origin), combineCalendars(external, shared, range, ownShares)]);
  }, [baseState.events, demoFree, localEnabled, local, miniAppEvents, members, range, shared, ownShares]);

  const names = useSyncExternalStore(subscribeOutdated, outdatedNames, outdatedNames);
  const outdated = useMemo(() => (names ? names.split('\n') : []), [names]);

  return { ...baseState, events, outdated };
}
