import { registerPlugin } from '@capacitor/core';
import { addDays, startOfDay } from '../lib/dates';
import { isRecord, persisted, usePersisted } from '../lib/persisted';
import type { CalEvent, DateRange } from '../types';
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
}

interface CalendarBridgePlugin {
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
  cachedCalendars: NativeCalendarInfo[];
  cachedEvents: NativeCalendarEventItem[];
  lastSyncedAt?: number;
}

function defaultNativeCalendarSettings(): NativeCalendarSettings {
  return {
    enabled: false,
    selectedIds: [],
    cachedCalendars: [],
    cachedEvents: [],
  };
}

function sanitizeNativeCalendarSettings(raw: unknown): NativeCalendarSettings {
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
  return {
    enabled,
    selectedIds,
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

export async function syncAndroidCalendarEvents(now = new Date()): Promise<number> {
  if (!capabilities.nativeCalendar) return 0;
  const cur = nativeCalendarStore.get();
  if (!cur.enabled || cur.selectedIds.length === 0) return 0;
  const start = addDays(startOfDay(now), -30);
  const end = addDays(startOfDay(now), 180);
  const res = await CalendarBridge.listEvents({
    calendarIds: cur.selectedIds,
    startMs: start.getTime(),
    endMs: end.getTime(),
  });
  const events = Array.isArray(res?.events) ? res.events : [];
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

export function expandNativeCalendarEvents(state: NativeCalendarSettings, range: DateRange): CalEvent[] {
  if (!state.enabled || state.selectedIds.length === 0 || state.cachedEvents.length === 0) return [];
  const allowed = new Set(state.selectedIds);
  const calNames = new Map(state.cachedCalendars.map((c) => [c.id, c.name]));
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const out: CalEvent[] = [];
  for (const ev of state.cachedEvents) {
    if (!allowed.has(ev.calendarId)) continue;
    if (ev.endMs <= startMs || ev.startMs >= endMs) continue;
    out.push({
      key: `android-cal:${ev.calendarId}:${ev.id}:${ev.startMs}`,
      title: ev.title,
      start: new Date(ev.startMs),
      end: new Date(Math.max(ev.endMs, ev.startMs + 60_000)),
      allDay: ev.allDay,
      location: ev.location,
      notes: ev.notes,
      calendarName: calNames.get(ev.calendarId) ?? 'Android',
      sourceModuleId: 'calendar',
      memberIds: [],
    });
  }
  return out;
}
