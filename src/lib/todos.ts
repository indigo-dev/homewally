import type { CalEvent, DateRange } from '../types';
import { addDays } from './dates';
import { uid } from './id';
import { arrayOf, isRecord, persisted, usePersisted } from './persisted';
import { playSound } from './sounds';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { t } from '../i18n';

const KEY = 'fc.todos';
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

export interface Todo {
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
    items.some((item) => item.memberIds.includes(memberId))
      ? items.map((item) =>
          item.memberIds.includes(memberId) ? { ...item, memberIds: item.memberIds.filter((id) => id !== memberId) } : item,
        )
      : items,
  );
}

export function newTodo(memberIds: string[]): Todo {
  return { id: uid(), text: '', memberIds, done: false, createdAt: Date.now() };
}

/* actions – module functions, so they are stable for React */

function upsert(t: Todo) {
  todos.set((cur) => (cur.some((x) => x.id === t.id) ? cur.map((x) => (x.id === t.id ? t : x)) : [...cur, t]));
}
function remove(id: string) {
  todos.set((cur) => cur.filter((x) => x.id !== id));
}
function toggleDone(id: string) {
  let becameDone = false;
  todos.set((cur) =>
    cur.map((x) => {
      if (x.id !== id) return x;
      if (!x.done) becameDone = true;
      return { ...x, done: !x.done, doneAt: x.done ? undefined : Date.now() };
    }),
  );
  if (becameDone) playSound('todoDone');
}
function patchMany(patches: Record<string, Partial<Todo>>) {
  todos.set((cur) => cur.map((x) => (patches[x.id] ? { ...x, ...patches[x.id] } : x)));
}
function clearDone() {
  todos.set((cur) => cur.filter((x) => !x.done));
}

/** The family's to-dos (per device; other tabs stay in sync). */
export function useTodos() {
  return { todos: usePersisted(todos), upsert, remove, toggleDone, clearDone, patchMany };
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
