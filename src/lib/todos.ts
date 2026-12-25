import type { CalEvent, DateRange } from '../types';
import { addDays } from './dates';
import { uid } from './id';
import { arrayOf, isRecord, persisted, usePersisted } from './persisted';
import { playSound } from './sounds';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { t } from '../i18n';

const KEY = 'fc.todos';
const FACTS_KEY = 'fc.pinboard.facts';
const SETTINGS_KEY = 'fc.todos.settings';
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

export interface TodoSettings {
  showInCalendar: boolean;
  remindMorning: boolean;
  /** HH:MM */
  remindTime: string;
}

const DEFAULT_TODO_SETTINGS: TodoSettings = {
  showInCalendar: true,
  remindMorning: false,
  remindTime: '09:00',
};

export const todoSettingsStore = persisted<TodoSettings>(SETTINGS_KEY, (raw) => {
  const r = isRecord(raw) ? raw : {};
  return {
    showInCalendar: typeof r.showInCalendar === 'boolean' ? r.showInCalendar : DEFAULT_TODO_SETTINGS.showInCalendar,
    remindMorning: typeof r.remindMorning === 'boolean' ? r.remindMorning : DEFAULT_TODO_SETTINGS.remindMorning,
    remindTime: typeof r.remindTime === 'string' && HM_RE.test(r.remindTime) ? r.remindTime : DEFAULT_TODO_SETTINGS.remindTime,
  };
});

export function updateTodoSettings(patch: Partial<TodoSettings>): void {
  todoSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function useTodoSettings() {
  return { settings: usePersisted(todoSettingsStore), updateSettings: updateTodoSettings };
}

export interface NotePosition {
  x: number;
  y: number;
  size: number;
  z?: number;
  /** Check occupancy once when a note returns, without disturbing intentional stacks. */
  returning?: boolean;
}

export interface Todo {
  /** Device-local layouts. x/y/size/z below are the legacy family board. */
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

const isTodo = (t: unknown): t is Todo =>
  isRecord(t) && typeof t.id === 'string' && typeof t.text === 'string' && Array.isArray(t.memberIds);

/** the stored to-dos (demo data and resets use it directly; components use `useTodos`) */
export const todos = persisted<Todo[]>(KEY, (raw) => arrayOf(raw, isTodo));

export function pruneTodosMember(memberId: string): void {
  todos.set((items) =>
    items.map((item) => {
      if (!item.memberIds.includes(memberId)) return item;
      return withMembers(
        item,
        item.memberIds.filter((id) => id !== memberId),
      );
    }),
  );
}

export function withMembers(item: Todo, memberIds: string[]): Todo {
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
export function returningTodo(item: Todo): Todo {
  // A completed note from an older backup may still have only the original x/y pair.
  const boards = { ...item.boards };
  if (item.x != null && item.y != null && !Object.keys(boards).some((k) => !k.includes(':'))) {
    boards.wide = { x: item.x, y: item.y, size: item.size ?? 1, z: item.z };
  }
  return { ...item, boards: Object.fromEntries(Object.entries(boards).map(([k, p]) => [k, { ...p, returning: true }])) };
}

export function newTodo(memberIds: string[]): Todo {
  return { id: uid(), text: '', memberIds, done: false, createdAt: Date.now() };
}

/* actions – module functions, so they are stable for React */

function upsert(t: Todo) {
  todos.set((cur) =>
    cur.some((x) => x.id === t.id)
      ? cur.map((x) => {
          if (x.id !== t.id) return x;
          const updated = withMembers({ ...t, boards: x.boards }, t.memberIds);
          return x.done && !t.done ? returningTodo(updated) : updated;
        })
      : [...cur, t],
  );
}
function remove(id: string) {
  todos.set((cur) => cur.filter((x) => x.id !== id));
}

export function setTodoDone(id: string, done: boolean) {
  const item = todos.get().find((x) => x.id === id);
  if (!item || item.done === done) return false;
  const next = { ...item, done, doneAt: done ? Date.now() : undefined };
  todos.set((cur) => cur.map((x) => (x.id === id ? (done ? next : returningTodo(next)) : x)));
  if (done) playSound('todoDone');
  return true;
}

export function moveTodoDue(id: string, due: string | undefined): boolean {
  if (due !== undefined && !YMD_RE.test(due)) return false;
  const item = todos.get().find((x) => x.id === id);
  if (!item) return false;
  todos.set((cur) => cur.map((x) => (x.id === id ? { ...x, due } : x)));
  return true;
}

export function savePositions(key: string, positions: Record<string, NotePosition>) {
  const member = key.includes(':') ? key.slice(key.indexOf(':') + 1) : null;
  todos.set((cur) =>
    cur.map((item) => {
      if (!Object.hasOwn(positions, item.id) || item.done || (member && !item.memberIds.includes(member))) return item;
      return { ...item, boards: { ...item.boards, [key]: positions[item.id] } };
    }),
  );
}

export function clearDone(ids: ReadonlySet<string>) {
  todos.set((cur) => cur.filter((x) => !x.done || !ids.has(x.id)));
}

/** The family's to-dos (per device; other tabs stay in sync). */
export function useTodos() {
  return { todos: usePersisted(todos), upsert, remove, setDone: setTodoDone, clearDone };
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

/**
 * Expands open to-dos with a due date into all-day calendar events (and an optional grouped morning
 * timed reminder event so HomeWally's EventReminders announces due tasks at the chosen time).
 */
export function expandTodoEvents(items: Todo[], settings: TodoSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const dueOpen = items.filter((x) => !x.done && x.text.trim() && x.due && YMD_RE.test(x.due));
  if (dueOpen.length === 0) return [];

  const calName = t('nav.todos');
  const out: CalEvent[] = [];
  const byDayAndWho = new Map<string, Todo[]>();

  for (const todo of dueOpen) {
    const [y, m, d] = todo.due!.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `todo:${todo.id}`,
      title: `📌 ${todo.text.trim()}`,
      start,
      end,
      allDay: true,
      calendarName: calName,
      sourceModuleId: 'todos',
      memberIds: todo.memberIds,
    });
    if (settings.remindMorning) {
      const whoKey = [...todo.memberIds].sort().join(',');
      const gKey = `${todo.due}|${whoKey}`;
      const list = byDayAndWho.get(gKey);
      if (list) list.push(todo);
      else byDayAndWho.set(gKey, [todo]);
    }
  }

  if (settings.remindMorning) {
    const [hh, mm] = settings.remindTime.split(':').map(Number);
    for (const [gKey, list] of byDayAndWho) {
      const [y, m, d] = list[0].due!.split('-').map(Number);
      const start = new Date(y, m - 1, d, hh, mm);
      const end = new Date(start.getTime() + 15 * 60_000);
      if (end <= range.start || start >= range.end) continue;
      out.push({
        key: `todo-rem:${gKey}`,
        title: list.length === 1 ? `📌 ${list[0].text.trim()}` : `📌 ${t('todos.reminderGrouped', { n: list.length })}`,
        start,
        end,
        allDay: false,
        notes: list.map((x) => `• ${x.text.trim()}`).join('\n'),
        calendarName: calName,
        sourceModuleId: 'todos',
        memberIds: list[0].memberIds,
      });
    }
  }

  return out;
}

registerCalendarProvider({
  moduleId: 'todos',
  subscribe: (fn) => {
    const u1 = todos.subscribe(fn);
    const u2 = todoSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () =>
    `${todos.get().length}:${todoSettingsStore.get().showInCalendar}:${todoSettingsStore.get().remindMorning}:${todoSettingsStore.get().remindTime}:${todos
      .get()
      .map((x) => `${x.id}:${x.due ?? ''}:${x.done}:${x.text}:${x.memberIds.join(',')}`)
      .join('|')}`,
  expand: (range) => expandTodoEvents(todos.get(), todoSettingsStore.get(), range),
});
