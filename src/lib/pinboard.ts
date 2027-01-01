import type { CalEvent, DateRange } from '../types';
import { addDays } from './dates';
import { uid } from './id';
import { arrayOf, isRecord, persisted, usePersisted } from './persisted';
import { playSound } from './sounds';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { t } from '../i18n';

const KEY = 'fc.pinboard';
const FACTS_KEY = 'fc.pinboard.facts';
const SETTINGS_KEY = 'fc.pinboard.settings';
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

export interface PinboardSettings {
  showInCalendar: boolean;
  remindMorning: boolean;
  /** HH:MM */
  remindTime: string;
}

const DEFAULT_PINBOARD_SETTINGS: PinboardSettings = {
  showInCalendar: true,
  remindMorning: false,
  remindTime: '09:00',
};

export const pinboardSettingsStore = persisted<PinboardSettings>(SETTINGS_KEY, (raw) => {
  const r = isRecord(raw) ? raw : {};
  return {
    showInCalendar: typeof r.showInCalendar === 'boolean' ? r.showInCalendar : DEFAULT_PINBOARD_SETTINGS.showInCalendar,
    remindMorning: typeof r.remindMorning === 'boolean' ? r.remindMorning : DEFAULT_PINBOARD_SETTINGS.remindMorning,
    remindTime: typeof r.remindTime === 'string' && HM_RE.test(r.remindTime) ? r.remindTime : DEFAULT_PINBOARD_SETTINGS.remindTime,
  };
});

export function updatePinboardSettings(patch: Partial<PinboardSettings>): void {
  pinboardSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function usePinboardSettings() {
  return { settings: usePersisted(pinboardSettingsStore), updateSettings: updatePinboardSettings };
}

export interface NotePosition {
  x: number;
  y: number;
  size: number;
  z?: number;
  /** Check occupancy once when a note returns, without disturbing intentional stacks. */
  returning?: boolean;
}

export interface PinboardNote {
  /** Device-local layouts. x/y/size/z below are the family board defaults. */
  boards?: Record<string, NotePosition>;
  id: string;
  text: string;
  /** May be unassigned after a member was removed. */
  memberIds: string[];
  /** optional due day as YYYY-MM-DD */
  due?: string;
  done: boolean;
  /** epoch ms */
  createdAt: number;
  doneAt?: number;
  /** position on the board in px (per device, like everything in localStorage); unset = auto place */
  x?: number;
  y?: number;
  /** note scale, 1 = normal */
  size?: number;
  /** stacking order, higher = on top */
  z?: number;
}

const isPinboardNote = (t: unknown): t is PinboardNote =>
  isRecord(t) && typeof t.id === 'string' && typeof t.text === 'string' && Array.isArray(t.memberIds);

/** Stored pinboard sticky notes (demo data and resets use it directly; components use `usePinboardNotes`). */
export const pinboardNotes = persisted<PinboardNote[]>(KEY, (raw) => arrayOf(raw, isPinboardNote));

export function prunePinboardNotesMember(memberId: string): void {
  pinboardNotes.set((items) =>
    items.map((item) => {
      if (!item.memberIds.includes(memberId)) return item;
      return withPinboardMembers(
        item,
        item.memberIds.filter((id) => id !== memberId),
      );
    }),
  );
}

export function withPinboardMembers(item: PinboardNote, memberIds: string[]): PinboardNote {
  if (!item.boards) return { ...item, memberIds };
  return {
    ...item,
    memberIds,
    boards: Object.fromEntries(
      Object.entries(item.boards).filter(([key]) => {
        const i = key.indexOf(':');
        return i < 0 || memberIds.includes(key.slice(i + 1));
      }),
    ),
  };
}

/** Keep all old placements as candidates, including on devices receiving a sync update. */
export function returningPinboardNote(item: PinboardNote): PinboardNote {
  const boards = { ...item.boards };
  if (item.x != null && item.y != null && !Object.keys(boards).some((k) => !k.includes(':'))) {
    boards.wide = { x: item.x, y: item.y, size: item.size ?? 1, z: item.z };
  }
  return { ...item, boards: Object.fromEntries(Object.entries(boards).map(([k, p]) => [k, { ...p, returning: true }])) };
}

export function newPinboardNote(memberIds: string[]): PinboardNote {
  return { id: uid(), text: '', memberIds, done: false, createdAt: Date.now() };
}

/* actions – module functions, so they are stable for React */

function upsert(t: PinboardNote) {
  pinboardNotes.set((cur) =>
    cur.some((x) => x.id === t.id)
      ? cur.map((x) => {
          if (x.id !== t.id) return x;
          const updated = withPinboardMembers({ ...t, boards: x.boards }, t.memberIds);
          return x.done && !t.done ? returningPinboardNote(updated) : updated;
        })
      : [...cur, t],
  );
}
function remove(id: string) {
  pinboardNotes.set((cur) => cur.filter((x) => x.id !== id));
}

export function setPinboardNoteDone(id: string, done: boolean) {
  const item = pinboardNotes.get().find((x) => x.id === id);
  if (!item || item.done === done) return false;
  const next = { ...item, done, doneAt: done ? Date.now() : undefined };
  pinboardNotes.set((cur) => cur.map((x) => (x.id === id ? (done ? next : returningPinboardNote(next)) : x)));
  playSound(done ? 'todoDone' : 'shopPop');
  return true;
}

export function movePinboardNoteDue(id: string, due: string | undefined): boolean {
  if (due !== undefined && !YMD_RE.test(due)) return false;
  const item = pinboardNotes.get().find((x) => x.id === id);
  if (!item) return false;
  pinboardNotes.set((cur) => cur.map((x) => (x.id === id ? { ...x, due } : x)));
  return true;
}

export function savePinboardPositions(key: string, positions: Record<string, NotePosition>) {
  const member = key.includes(':') ? key.slice(key.indexOf(':') + 1) : null;
  pinboardNotes.set((cur) =>
    cur.map((item) => {
      if (!Object.hasOwn(positions, item.id) || item.done || (member && item.memberIds.length > 0 && !item.memberIds.includes(member)))
        return item;
      return { ...item, boards: { ...item.boards, [key]: positions[item.id] } };
    }),
  );
}

export function clearDonePinboardNotes(ids: ReadonlySet<string>) {
  pinboardNotes.set((cur) => cur.filter((x) => !x.done || !ids.has(x.id)));
}

/** The family's pinboard sticky notes (per device; other tabs stay in sync). */
export function usePinboardNotes() {
  return { notes: usePersisted(pinboardNotes), upsert, remove, setDone: setPinboardNoteDone, clearDone: clearDonePinboardNotes };
}

/* ---------------------------------------------------------------- Permanent Pinboard Facts */

export type PinboardCategory = 'sizes' | 'codes' | 'home' | 'misc';
export const PINBOARD_CATEGORIES: readonly PinboardCategory[] = ['sizes', 'codes', 'home', 'misc'];

export function isPinboardCategory(v: unknown): v is PinboardCategory {
  return typeof v === 'string' && (PINBOARD_CATEGORIES as readonly string[]).includes(v);
}

export interface PinboardFact {
  id: string;
  category: PinboardCategory;
  title: string;
  value: string;
  note?: string;
  /** Assigned family members; empty = whole household / general */
  memberIds: string[];
  /** When true, value is masked (••••) until tapped to reveal */
  masked?: boolean;
  createdAt: number;
  updatedAt?: number;
}

function parsePinboardFact(raw: unknown): PinboardFact | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  if (typeof raw.title !== 'string' || typeof raw.value !== 'string') return null;
  return {
    id: raw.id,
    category: isPinboardCategory(raw.category) ? raw.category : 'misc',
    title: raw.title,
    value: raw.value,
    ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note } : {}),
    memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.filter((x): x is string => typeof x === 'string') : [],
    ...(raw.masked === true ? { masked: true } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    ...(typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
}

/** Permanent reference entries pinned to the board (sizes, codes, house specs, etc.). */
export const pinboardFacts = persisted<PinboardFact[]>(FACTS_KEY, (raw) =>
  Array.isArray(raw) ? raw.map(parsePinboardFact).filter((x): x is PinboardFact => x !== null) : [],
);

export function newPinboardFact(category: PinboardCategory, memberIds: string[] = []): PinboardFact {
  return {
    id: uid(),
    category,
    title: '',
    value: '',
    memberIds,
    ...(category === 'codes' ? { masked: true } : {}),
    createdAt: Date.now(),
  };
}

export function upsertPinboardFact(fact: PinboardFact): void {
  const clean: PinboardFact = {
    ...fact,
    title: fact.title.trim(),
    value: fact.value.trim(),
    note: fact.note?.trim() || undefined,
    masked: fact.masked ? true : undefined,
    updatedAt: Date.now(),
  };
  pinboardFacts.set((cur) => (cur.some((x) => x.id === clean.id) ? cur.map((x) => (x.id === clean.id ? clean : x)) : [...cur, clean]));
}

export function removePinboardFact(id: string): void {
  pinboardFacts.set((cur) => cur.filter((x) => x.id !== id));
}

export function prunePinboardFactsMember(memberId: string): void {
  pinboardFacts.set((items) =>
    items.map((item) =>
      item.memberIds.includes(memberId) ? { ...item, memberIds: item.memberIds.filter((id) => id !== memberId) } : item,
    ),
  );
}

export function usePinboardFacts() {
  return { facts: usePersisted(pinboardFacts), upsert: upsertPinboardFact, remove: removePinboardFact };
}

/** YYYY-MM-DD of a local date */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const isDueOpen = (x: PinboardNote) => !x.done && Boolean(x.text.trim()) && Boolean(x.due && YMD_RE.test(x.due));

/**
 * Expands open pinboard notes with a due date into all-day calendar events (and an optional grouped morning
 * timed reminder event so HomeWally's EventReminders announces due notes at the chosen time).
 */
export function expandPinboardEvents(items: PinboardNote[], settings: PinboardSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const dueOpen = items.filter(isDueOpen);
  if (dueOpen.length === 0) return [];

  const calName = t('nav.pinboard');
  const out: CalEvent[] = [];

  for (const note of dueOpen) {
    const [y, m, d] = note.due!.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `pinboard:${note.id}`,
      title: `📌 ${note.text.trim()}`,
      start,
      end,
      allDay: true,
      calendarName: calName,
      sourceModuleId: 'pinboard',
      memberIds: note.memberIds,
    });
  }

  return [...out, ...pinboardReminderEvents(items, settings, range)];
}

/** One reminder per day and people at the chosen time, independent of what the calendar shows. */
export function pinboardReminderEvents(items: PinboardNote[], settings: PinboardSettings, range: DateRange): CalEvent[] {
  if (!settings.remindMorning) return [];
  const byDayAndWho = new Map<string, PinboardNote[]>();
  for (const note of items) {
    if (!isDueOpen(note)) continue;
    const gKey = `${note.due}|${[...note.memberIds].sort().join(',')}`;
    const list = byDayAndWho.get(gKey);
    if (list) list.push(note);
    else byDayAndWho.set(gKey, [note]);
  }
  const [hh, mm] = settings.remindTime.split(':').map(Number);
  const out: CalEvent[] = [];
  for (const [gKey, list] of byDayAndWho) {
    const [y, m, d] = list[0].due!.split('-').map(Number);
    const start = new Date(y, m - 1, d, hh, mm);
    const end = new Date(start.getTime() + 15 * 60_000);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `pinboard-rem:${gKey}`,
      title: list.length === 1 ? `📌 ${list[0].text.trim()}` : `📌 ${t('pinboard.reminderGrouped', { n: list.length })}`,
      start,
      end,
      allDay: false,
      notes: list.map((x) => `• ${x.text.trim()}`).join('\n'),
      calendarName: t('nav.pinboard'),
      sourceModuleId: 'pinboard',
      memberIds: list[0].memberIds,
    });
  }
  return out;
}

registerCalendarProvider({
  moduleId: 'pinboard',
  subscribe: (fn) => {
    const u1 = pinboardNotes.subscribe(fn);
    const u2 = pinboardSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () =>
    `${pinboardNotes.get().length}:${pinboardSettingsStore.get().showInCalendar}:${pinboardSettingsStore.get().remindMorning}:${pinboardSettingsStore.get().remindTime}:${pinboardNotes
      .get()
      .map((x) => `${x.id}:${x.due ?? ''}:${x.done}:${x.text}:${x.memberIds.join(',')}`)
      .join('|')}`,
  expand: (range) => expandPinboardEvents(pinboardNotes.get(), pinboardSettingsStore.get(), range),
});
