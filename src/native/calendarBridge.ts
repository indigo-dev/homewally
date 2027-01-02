import { registerPlugin } from '@capacitor/core';
import { dayKey } from '../lib/dates';
import { isRecord, persisted, usePersisted } from '../lib/persisted';
import { NOTES_MAX, shareWindow, type FeedEvent } from '../lib/sharedCalendars';
import type { CalEvent, DateRange } from '../types';
import { t } from '../i18n';
import { capabilities } from './platform';

export interface NativeCalendarInfo {
  id: string;
  name: string;
  accountName: string;
  color: string;
  writable: boolean;
}

export interface NativeCalendarEventItem {
  id: string;
  calendarId: string;
  title: string;
  startMs: number;
  endMs: number;
  allDay: boolean;
  location?: string;
  notes?: string;
  /** id of the appointment that everybody invited has in common. Depends on the calendar app. */
  uid?: string;
  /** original start of one occurrence of a series */
  occurrenceMs?: number;
  isPrivate?: boolean;
  declined?: boolean;
}

/** What the user decides for one calendar of the phone. */
export interface NativeCalendarOptions {
  memberIds: string[];
  busyOnly?: boolean;
}

interface CalendarBridgePlugin {
  checkPermissions(): Promise<{ calendar?: string }>;
  listCalendars(): Promise<{ calendars?: NativeCalendarInfo[] }>;
  listEvents(opts: { calendarIds: string[]; startMs: number; endMs: number }): Promise<{ events?: NativeCalendarEventItem[] }>;
  createEvent(opts: {
    calendarId: string;
    title: string;
    startMs: number;
    endMs: number;
    allDay?: boolean;
    location?: string;
    notes?: string;
  }): Promise<{ id: string }>;
  deleteEvent(opts: { eventId: string }): Promise<{ deleted: boolean }>;
}

const CalendarBridge = registerPlugin<CalendarBridgePlugin>('CalendarBridge');

/** Device-local settings for Android CalendarContract integration (never exported in backups or Family Sync). */
export interface NativeCalendarSettings {
  enabled: boolean;
  selectedIds: string[];
  defaultWriteCalendarId?: string;
  /** by calendar id */
  options: Record<string, NativeCalendarOptions>;
  cachedCalendars: NativeCalendarInfo[];
  cachedEvents: NativeCalendarEventItem[];
  lastSyncedAt?: number;
}

function defaultNativeCalendarSettings(): NativeCalendarSettings {
  return {
    enabled: false,
    selectedIds: [],
    options: {},
    cachedCalendars: [],
    cachedEvents: [],
  };
}

export function sanitizeNativeCalendarSettings(raw: unknown): NativeCalendarSettings {
  if (!isRecord(raw)) return defaultNativeCalendarSettings();
  const enabled = raw.enabled === true;
  const selectedIds = Array.isArray(raw.selectedIds)
    ? [...new Set(raw.selectedIds.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const cachedCalendars = Array.isArray(raw.cachedCalendars)
    ? raw.cachedCalendars.filter(
        (c): c is NativeCalendarInfo =>
          isRecord(c) && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.writable === 'boolean',
      )
    : [];
  const cachedEvents = Array.isArray(raw.cachedEvents)
    ? raw.cachedEvents.filter(
        (e): e is NativeCalendarEventItem =>
          isRecord(e) &&
          typeof e.id === 'string' &&
          typeof e.calendarId === 'string' &&
          typeof e.title === 'string' &&
          typeof e.startMs === 'number' &&
          typeof e.endMs === 'number',
      )
    : [];
  const options: Record<string, NativeCalendarOptions> = {};
  for (const [id, value] of Object.entries(isRecord(raw.options) ? raw.options : {})) {
    if (!isRecord(value)) continue;
    options[id] = {
      memberIds: Array.isArray(value.memberIds) ? value.memberIds.filter((m): m is string => typeof m === 'string') : [],
      ...(value.busyOnly === true ? { busyOnly: true } : {}),
    };
  }
  return {
    enabled,
    selectedIds,
    options,
    ...(typeof raw.defaultWriteCalendarId === 'string' && raw.defaultWriteCalendarId
      ? { defaultWriteCalendarId: raw.defaultWriteCalendarId }
      : {}),
    cachedCalendars,
    cachedEvents,
    ...(typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? { lastSyncedAt: raw.lastSyncedAt } : {}),
  };
}

export const nativeCalendarStore = persisted<NativeCalendarSettings>('fc.nativeCalendars', sanitizeNativeCalendarSettings);

export function useNativeCalendars() {
  const state = usePersisted(nativeCalendarStore);
  return {
    state,
    update: (patch: Partial<NativeCalendarSettings>) =>
      nativeCalendarStore.set((cur) => sanitizeNativeCalendarSettings({ ...cur, ...patch })),
  };
}

export async function listAndroidCalendars(): Promise<NativeCalendarInfo[]> {
  if (!capabilities.nativeCalendar) return [];
  const res = await CalendarBridge.listCalendars();
  const list = Array.isArray(res?.calendars) ? res.calendars : [];
  nativeCalendarStore.set((cur) => ({ ...cur, cachedCalendars: list }));
  return list;
}

/** Asks nobody. A missing permission must not open a dialog while loading in the background. */
export async function mayReadAndroidCalendars(): Promise<boolean> {
  if (!capabilities.nativeCalendar) return false;
  return (await CalendarBridge.checkPermissions()).calendar === 'granted';
}

export async function syncAndroidCalendarEvents(now = new Date()): Promise<number> {
  if (!capabilities.nativeCalendar) return 0;
  const cur = nativeCalendarStore.get();
  if (!cur.enabled || cur.selectedIds.length === 0) return 0;
  const { start, end } = shareWindow(now);
  const res = await CalendarBridge.listEvents({
    calendarIds: cur.selectedIds,
    startMs: start.getTime(),
    endMs: end.getTime(),
  });
  const events = (Array.isArray(res?.events) ? res.events : []).map((e) => (e.notes ? { ...e, notes: e.notes.slice(0, NOTES_MAX) } : e));
  nativeCalendarStore.set((prev) => ({ ...prev, cachedEvents: events, lastSyncedAt: Date.now() }));
  return events.length;
}

export async function createAndroidCalendarEvent(input: {
  calendarId?: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  notes?: string;
}): Promise<string | null> {
  if (!capabilities.nativeCalendar) return null;
  const cur = nativeCalendarStore.get();
  const calId = input.calendarId ?? cur.defaultWriteCalendarId ?? cur.cachedCalendars.find((c) => c.writable)?.id;
  if (!calId) return null;
  const res = await CalendarBridge.createEvent({
    calendarId: calId,
    title: input.title,
    startMs: input.start.getTime(),
    endMs: input.end.getTime(),
    allDay: input.allDay,
    location: input.location,
    notes: input.notes,
  });
  await syncAndroidCalendarEvents().catch(() => {});
  return res?.id || null;
}

export async function deleteAndroidCalendarEvent(eventId: string): Promise<boolean> {
  if (!capabilities.nativeCalendar) return false;
  const res = await CalendarBridge.deleteEvent({ eventId });
  if (res?.deleted) await syncAndroidCalendarEvents().catch(() => {});
  return Boolean(res?.deleted);
}

/** Android stores whole days as midnight UTC. Here they have to be calendar days. */
const utcDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

function toFeedEvent(ev: NativeCalendarEventItem): FeedEvent {
  const at = (ms: number) => (ev.allDay ? utcDay(ms) : new Date(ms));
  const start = at(ev.startMs);
  return {
    uid: ev.uid,
    localId: ev.id,
    title: ev.title,
    start,
    end: ev.allDay && ev.endMs <= ev.startMs ? utcDay(ev.startMs + 86_400_000) : at(Math.max(ev.endMs, ev.startMs + 60_000)),
    allDay: ev.allDay,
    location: ev.location,
    notes: ev.notes,
    isPrivate: ev.isPrivate,
    declined: ev.declined,
    ...(ev.occurrenceMs !== undefined ? { occurrence: dayKey(at(ev.occurrenceMs)) } : {}),
  };
}

/** The loaded events of one calendar, for sharing. */
export const nativeCalendarFeed = (state: NativeCalendarSettings, calendarId: string): FeedEvent[] =>
  state.cachedEvents.filter((e) => e.calendarId === calendarId).map(toFeedEvent);

export function expandNativeCalendarEvents(state: NativeCalendarSettings, range: DateRange): CalEvent[] {
  if (!state.enabled || state.selectedIds.length === 0 || state.cachedEvents.length === 0) return [];
  const allowed = new Set(state.selectedIds);
  const calNames = new Map(state.cachedCalendars.map((c) => [c.id, c.name]));
  const out: CalEvent[] = [];
  for (const item of state.cachedEvents) {
    if (!allowed.has(item.calendarId) || item.declined) continue;
    const ev = toFeedEvent(item);
    if (ev.end <= range.start || ev.start >= range.end) continue;
    const options = state.options[item.calendarId];
    const busy = Boolean(options?.busyOnly || ev.isPrivate);
    const memberIds = options?.memberIds ?? [];
    out.push({
      key: `android-cal:${item.calendarId}:${item.id}:${item.startMs}`,
      origin: { calendar: `android:${item.calendarId}`, uid: ev.uid, occurrence: ev.occurrence, ...(busy ? { busy: true } : {}) },
      title: busy ? t('calendar.busyTitle') : ev.title,
      start: ev.start,
      end: ev.end,
      allDay: ev.allDay,
      location: busy ? undefined : ev.location,
      notes: busy ? undefined : ev.notes,
      calendarName: calNames.get(item.calendarId) ?? 'Android',
      // Without a person it belongs to everybody who looks at this device.
      ...(memberIds.length ? {} : { sourceModuleId: 'calendar' }),
      memberIds: [...memberIds],
    });
  }
  return out;
}
