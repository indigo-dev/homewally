import {
  PRESENCE_EMOJI,
  placeOf,
  presenceSentence,
  type PresenceEntries,
  type PresenceEntry,
  type PresenceStatus,
} from '../modules/presence';
import { increasedQuantity } from '../lib/shoppingActions';
import {
  BUILTIN,
  CATEGORIES,
  currentShopping,
  visibleShoppingEntries,
  shoppingActions,
  norm,
  type CategoryId,
  type ListEntry,
  type ShopItem,
} from '../lib/shopping';
import { newPinboardNote, type PinboardNote as Todo } from '../lib/pinboard';
import { newLocalEvent, type LocalEvent } from '../lib/localEvents';
import { newBirthday, type Birthday } from '../lib/birthdays';
import { cleaningAssignee, findCleaningTaskByQuery, type CleaningLog, type CleaningTask } from '../lib/cleaning';
import { findReminderByQuery, type ReminderLog, type RemindersState } from '../lib/reminders';
import { findPetCareTaskByQuery, type PetCareLog, type PetsState } from '../lib/pets';
import type { Member } from '../types';
import { EVERYONE, type CheckTodoRequest, type Command, type DeleteBirthdayRequest, type DeleteEventRequest } from './command';
import type { HomeworkPlan } from './homework';
import type { ActiveTimer } from '../timer/types';
import type { StartTimerInput } from '../timer/store';
import { t, locale } from '../i18n';
import { fmt } from '../lib/dates';

/* Carries out the changing parts of a command (shopping list, to-dos) and returns how to undo them. */

export interface ApplyDeps {
  /** every known item, also hidden ones */
  items: ShopItem[];
  list: ListEntry[];
  setQty: (itemId: string, qty: number, expected?: number) => void;
  add: (itemId: string, qty: number) => boolean | void;
  createAndAdd: (name: string, emoji: string, cat: CategoryId, qty: number) => ShopItem | undefined;
  removeItem: (item: ShopItem) => void;
  /** bought: off the list */
  check: (itemId: string) => boolean | void;
  /** undo of check */
  restore: (entry: ListEntry) => void;
  unavailableShopping?: number;
  /** Remove only the entries available to this command. */
  clearShopping?: () => boolean | void;
  /** undo of clearShopping */
  restoreShopping?: (entries: ListEntry[]) => void;
  members: Member[];
  todos: Todo[];
  upsertTodo: (t: Todo) => void;
  removeTodo: (id: string) => void;
  /** homework of this command, already matched to child, subject and lesson */
  homework?: readonly HomeworkPlan[];
  addHomework?: (entry: HomeworkPlan['entry']) => { id: string };
  removeHomework?: (id: string) => void;
  localCalendarEnabled?: boolean;
  localEvents?: LocalEvent[];
  upsertLocalEvent?: (e: LocalEvent) => void;
  removeLocalEvent?: (id: string) => void;
  birthdaysCalendarEnabled?: boolean;
  birthdays?: Birthday[];
  upsertBirthday?: (b: Birthday) => void;
  removeBirthday?: (id: string) => void;
  /** `null` while another timer still counts */
  startTimer?: (input: StartTimerInput) => ActiveTimer | null;
  cancelTimer?: (id: string) => void;
  cleaningEnabled?: boolean;
  cleaningTasks?: CleaningTask[];
  cleaningMembers?: Member[];
  cleaningScoped?: boolean;
  completeCleaning?: (taskId: string, byMemberId: string) => CleaningLog | null;
  undoCleaning?: (logId: string) => void;
  /** puts a chore on the list and returns the way back */
  noteCleaning?: (title: string, task: CleaningTask | null, memberId?: string) => (() => void) | undefined;
  presence?: PresenceEntries;
  setPresence?: (memberId: string, status: PresenceStatus | null) => void;
  remindersEnabled?: boolean;
  remindersState?: RemindersState;
  completeReminder?: (itemId: string) => ReminderLog | null;
  undoReminder?: (logId: string) => void;
  petsEnabled?: boolean;
  petsState?: PetsState;
  completePetTask?: (taskId: string) => PetCareLog | null;
  undoPetTask?: (logId: string) => void;
  deviceMemberId?: string | null;
}

export function shoppingForCommand() {
  const { custom, list } = currentShopping();
  const visible = visibleShoppingEntries();
  const { add, setQty, createAndAdd, removeItem, check, restore, clearList, restoreList } = shoppingActions;
  return {
    items: [...BUILTIN, ...custom],
    list: visible,
    unavailableShopping: list.length - visible.length,
    add: (id: string, qty: number) => add(id, qty, 'voice'),
    setQty,
    createAndAdd,
    removeItem,
    check,
    restore,
    clearShopping: () => clearList(visible),
    restoreShopping: restoreList,
  };
}

export interface Line {
  icon: string;
  text: string;
}

export interface Applied {
  lines: Line[];
  /** spoken summary */
  speech: string[];
  undo?: () => void;
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);
/** 1–10 as a word for speaking ("drei Äpfel", "three apples") */
export const numberWord = (n: number) => t('voice.numbers').split(',')[n - 1] ?? String(n);

const normApp = (s: string) =>
  norm(s)
    .replace(/\+/g, ' plus ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const normAppCompact = (s: string) => normApp(s).replace(/\s+/g, '');

/**
 * Matches a spoken app name ("Netflix", "Disney Plus", "Prime") against the installed Android apps.
 * Tries exact label, compact label, prefix, substring, and finally package-name segments.
 */
export function findInstalledApp<T extends { label: string; packageName: string }>(apps: T[], query: string): T | undefined {
  const q = normApp(query);
  const qc = normAppCompact(query);
  if (qc.length < 2) return undefined;
  const exact = apps.find((a) => normApp(a.label) === q || normAppCompact(a.label) === qc);
  if (exact) return exact;
  const prefix = apps.find((a) => {
    const l = normApp(a.label);
    const lc = normAppCompact(a.label);
    return l.startsWith(q) || q.startsWith(l) || lc.startsWith(qc);
  });
  if (prefix) return prefix;
  const contains = apps.find((a) => normApp(a.label).includes(q) || normAppCompact(a.label).includes(qc));
  if (contains) return contains;
  return apps.find((a) =>
    a.packageName
      .toLowerCase()
      .split('.')
      .some((seg) => seg === qc || (qc.length >= 4 && seg.includes(qc))),
  );
}

/** finds a pantry item by name: exact (ignoring case and umlauts), else the only one that starts with it */
export function findItem(items: ShopItem[], name: string): ShopItem | undefined {
  const n = norm(name);
  if (!n) return undefined;
  const exact = items.find((i) => norm(i.name) === n);
  if (exact) return exact;
  const prefix = items.filter((i) => norm(i.name).startsWith(n) || n.startsWith(norm(i.name)));
  return prefix.length === 1 ? prefix[0] : undefined;
}

/** A spoken name may narrow the open record, never select or switch it. */
export function healthVoiceMember(members: Member[], profile: string | null | undefined, names: string[], allowed?: string[]) {
  const selected = members.find((m) => m.id === profile);
  if (!selected || (allowed && !allowed.includes(selected.id))) return undefined;
  for (const name of names) {
    const matches = members.filter((m) => norm(m.name) === norm(name));
    if (matches.length !== 1 || matches[0] !== selected) return undefined;
  }
  return selected;
}

/** family members by spoken name (first name is enough) */
export function findMembers(members: Member[], names: string[]): Member[] {
  const out: Member[] = [];
  for (const name of names) {
    const n = norm(name);
    if (!n) continue;
    const m = members.find((x) => norm(x.name) === n) ?? members.find((x) => norm(x.name).startsWith(n) || n.startsWith(norm(x.name)));
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** names as the model gave them → members; EVERYONE = the whole family */
export function whoOf(members: Member[], names: string[]): Member[] {
  return names.includes(EVERYONE) ? members : findMembers(members, names);
}

/**
 * Resolves the target family members for a `show` command. Uses `cmd.show.members` first, and if the
 * model forgot to populate `show.members` for a person-filtered view (timetable, calendar, todos),
 * falls back to matching whole-word family member names (incl. German genitive `-s`) in `transcript`.
 */
export function resolveShowMembers(members: Member[], cmd: Pick<Command, 'show' | 'transcript'>): Member[] {
  if (!cmd.show) return [];
  const explicit = whoOf(members, cmd.show.members);
  if (explicit.length) return explicit;
  if (cmd.show.module !== 'timetable' && cmd.show.module !== 'calendar' && cmd.show.module !== 'pinboard' && cmd.show.module !== 'games') {
    return [];
  }
  const tokens = cmd.transcript
    .split(/[^a-zA-Z0-9äöüÄÖÜß]+/)
    .map((w) => norm(w))
    .filter((w) => w.length >= 2);
  if (!tokens.length) return [];
  const tokenSet = new Set(tokens);
  return members.filter((m) => {
    const mn = norm(m.name);
    if (mn.length < 2) return false;
    return tokenSet.has(mn) || tokenSet.has(`${mn}s`);
  });
}

const WHO_PARTS = ['addTodos', 'addEvents', 'askTodos', 'askTimetable'] as const;

/** true if a request about people names nobody of the family – then the app asks "für wen?" */
export function missingWho(cmd: Command, members: Member[]): boolean {
  return members.length > 0 && WHO_PARTS.some((p) => cmd[p].some((r) => whoOf(members, r.members).length === 0));
}

/** the answer to "für wen?": these names for every request that had nobody */
export function fillWho(cmd: Command, members: Member[], names: string[]): Command {
  const fill = <T extends { members: string[] }>(rs: T[]) =>
    rs.map((r) => (whoOf(members, r.members).length ? r : { ...r, members: names }));
  return {
    ...cmd,
    addTodos: fill(cmd.addTodos),
    addEvents: fill(cmd.addEvents),
    askTodos: fill(cmd.askTodos),
    askTimetable: fill(cmd.askTimetable),
  };
}

const words = (s: string) =>
  s
    .split(/[^\p{L}\p{N}]+/u)
    .map(norm)
    .filter((w) => w.length > 2);

/** the open to-do meant by a spoken text: same text, else the one sharing most words (only if it is the clear best) */
export function findTodo(todos: Todo[], req: CheckTodoRequest, members: Member[]): Todo | undefined {
  const who = whoOf(members, req.members);
  const open = todos.filter((x) => !x.done && (!who.length || x.memberIds.some((id) => who.some((m) => m.id === id))));
  const n = norm(req.text);
  const exact = open.find((x) => norm(x.text) === n);
  if (exact) return exact;
  const want = words(req.text);
  const scored = open
    .map((x) => {
      const have = words(x.text);
      return { x, hits: want.filter((w) => have.some((h) => h.startsWith(w) || w.startsWith(h))).length };
    })
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  if (!scored.length || (scored[1] && scored[1].hits === scored[0].hits)) return undefined;
  return scored[0].x;
}

/** finds the local family calendar event meant by a spoken deletion request */
export function findLocalEvent(events: LocalEvent[], req: DeleteEventRequest, members: Member[]): LocalEvent | undefined {
  const who = whoOf(members, req.members);
  const candidates = events.filter(
    (x) => (!req.date || x.date === req.date) && (!who.length || x.memberIds.some((id) => who.some((m) => m.id === id))),
  );
  const n = norm(req.title);
  const exact = candidates.filter((x) => norm(x.title) === n);
  if (exact.length === 1) return exact[0];
  const want = words(req.title);
  const scored = candidates
    .map((x) => {
      const have = words(x.title);
      return { x, hits: want.filter((w) => have.some((h) => h.startsWith(w) || w.startsWith(h))).length };
    })
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  if (!scored.length || (scored[1] && scored[1].hits === scored[0].hits)) return undefined;
  return scored[0].x;
}

type Changes = Pick<Command, 'addShopping' | 'checkShopping' | 'addTodos' | 'checkTodos'> &
  Partial<
    Pick<
      Command,
      | 'clearShopping'
      | 'checkCleaning'
      | 'noteCleaning'
      | 'checkReminders'
      | 'checkPets'
      | 'setPresence'
      | 'askPresence'
      | 'addEvents'
      | 'deleteEvents'
      | 'addBirthdays'
      | 'deleteBirthdays'
      | 'startTimers'
    >
  >;

function findBirthday(list: Birthday[], req: DeleteBirthdayRequest): Birthday | undefined {
  const n = norm(req.name);
  const exact = list.filter((b) => norm(b.name) === n);
  if (exact.length === 1) return exact[0];
  const want = words(req.name);
  const scored = list
    .map((b) => {
      const have = words(b.name);
      return { b, hits: want.filter((w) => have.some((h) => h.startsWith(w) || w.startsWith(h))).length };
    })
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  if (!scored.length || (scored[1] && scored[1].hits === scored[0].hits)) return undefined;
  return scored[0].b;
}

export function applyCommand(cmd: Changes, deps: ApplyDeps): Applied {
  const lines: Line[] = [];
  const speech: string[] = [];
  const undos: (() => void)[] = [];

  const rejected = () => {
    const text = t('voice.shoppingRejected');
    if (!speech.includes(text)) {
      speech.push(text);
      lines.push({ icon: '⚠️', text });
    }
  };
  /* clear shopping list (runs before addShopping so "clear the list and add milk" works) */
  if (cmd.clearShopping && deps.clearShopping) {
    if (deps.list.length === 0 && deps.unavailableShopping) {
      rejected();
    } else if (deps.list.length === 0) {
      lines.push({ icon: '🛒', text: t('voice.shoppingAlreadyEmpty') });
      speech.push(t('voice.shoppingAlreadyEmpty'));
    } else if (deps.clearShopping() === false) {
      rejected();
    } else {
      const prevList = [...deps.list];
      deps.list = [];
      if (deps.restoreShopping) {
        const restoreAll = deps.restoreShopping;
        undos.push(() => restoreAll(prevList));
      }
      lines.push({ icon: '🧹', text: t('voice.shoppingClearedLine', { n: prevList.length }) });
      speech.push(deps.unavailableShopping ? t('shopping.removed', { n: prevList.length }) : t('voice.shoppingClearedSpeech'));
    }
  }

  /* shopping list */
  const shopped: string[] = [];
  for (const req of cmd.addShopping) {
    let item = findItem(deps.items, req.name);
    let created = false;
    if (!item) {
      const cat = req.category ?? 'other';
      const emoji = CATEGORIES.find((c) => c.id === cat)?.icon ?? '🛒';
      item = deps.createAndAdd(capitalize(req.name), emoji, cat, req.qty);
      if (!item) {
        rejected();
        continue;
      }
      deps.items = [...deps.items, item];
      created = true;
    }
    const prev = deps.list.find((e) => e.itemId === item.id)?.qty ?? 0;
    if (!created && deps.add(item.id, req.qty) === false) {
      rejected();
      continue;
    }
    const qty = increasedQuantity(prev, req.qty, 'voice');
    deps.list =
      prev === 0
        ? [...deps.list, { itemId: item.id, qty, addedAt: Date.now() }]
        : deps.list.map((e) => (e.itemId === item.id ? { ...e, qty } : e));
    const it = item;
    undos.push(created ? () => deps.removeItem(it) : () => deps.setQty(it.id, prev, qty));
    const label = `${req.qty > 1 ? `${req.qty} × ` : ''}${item.name}`;
    lines.push({ icon: item.emoji, text: prev ? t('voice.nowQty', { text: label, n: qty }) : label });
    shopped.push(req.qty > 1 ? `${numberWord(req.qty)} ${item.name}` : item.name);
  }
  if (shopped.length)
    speech.push(t('voice.onList', { items: joinAnd(shopped), n: shopped.length > 1 || cmd.addShopping[0].qty > 1 ? 2 : 1 }));

  /* bought */
  const bought: string[] = [];
  for (const name of cmd.checkShopping) {
    const onList = deps.items.filter((i) => deps.list.some((e) => e.itemId === i.id));
    const item = findItem(onList, name);
    const entry = item && deps.list.find((e) => e.itemId === item.id);
    if (!item || !entry) {
      lines.push({ icon: '🤷', text: t('voice.notOnList', { name: capitalize(name) }) });
      continue;
    }
    if (deps.check(item.id) === false) {
      rejected();
      continue;
    }
    deps.list = deps.list.filter((e) => e !== entry);
    undos.push(() => deps.restore(entry));
    lines.push({ icon: '✅', text: t('voice.checkedItem', { name: item.name }) });
    bought.push(item.name);
  }
  if (bought.length) speech.push(t('voice.boughtSpeech', { items: joinAnd(bought), n: bought.length }));

  /* to-dos */
  for (const req of cmd.addTodos) {
    if (deps.members.length === 0) {
      lines.push({ icon: '⚠️', text: t('voice.noFamily', { text: req.text }) });
      continue;
    }
    const who = whoOf(deps.members, req.members);
    const todo: Todo = { ...newPinboardNote((who.length ? who : deps.members).map((m) => m.id)), text: req.text, due: req.due };
    deps.upsertTodo(todo);
    undos.push(() => deps.removeTodo(todo.id));
    const due = req.due
      ? t('voice.until', { date: fmt(new Date(`${req.due}T00:00`), { weekday: 'short', day: 'numeric', month: 'numeric' }) })
      : '';
    const forWho = who.length && who.length < deps.members.length ? t('voice.forWhom', { names: joinAnd(who.map((m) => m.name)) }) : '';
    lines.push({ icon: '📌', text: t('voice.todoLine', { text: req.text, who: forWho, due }) });
    speech.push(t('voice.todoNoted', { text: req.text }));
  }

  /* homework */
  for (const { entry, text } of deps.addHomework ? (deps.homework ?? []) : []) {
    const { id } = deps.addHomework!(entry);
    undos.push(() => deps.removeHomework?.(id));
    lines.push({ icon: '📓', text });
    speech.push(text);
  }

  /* done to-dos */
  for (const req of cmd.checkTodos) {
    const todo = findTodo(deps.todos, req, deps.members);
    if (!todo) {
      lines.push({ icon: '🤷', text: t('voice.todoNotFound', { text: req.text }) });
      continue;
    }
    deps.upsertTodo({ ...todo, done: true, doneAt: Date.now() });
    deps.todos = deps.todos.filter((x) => x.id !== todo.id);
    undos.push(() => deps.upsertTodo(todo));
    lines.push({ icon: '✅', text: t('voice.todoChecked', { text: todo.text }) });
    speech.push(t('voice.todoDone', { text: todo.text }));
  }

  /* done cleaning chores */
  for (const req of cmd.checkCleaning ?? []) {
    if (deps.cleaningEnabled === false) {
      const msg = t('voice.moduleOff', { module: t('titles.cleaning') });
      lines.push({ icon: '🧽', text: msg });
      speech.push(msg);
      continue;
    }
    const found = findCleaningTaskByQuery(deps.cleaningTasks ?? [], req.task);
    if (!found || !deps.completeCleaning) {
      const msg = t('voice.cleaningNotFound', { task: req.task });
      lines.push({ icon: '🤷', text: msg });
      speech.push(msg);
      continue;
    }
    const participants = deps.cleaningMembers ?? deps.members;
    const named = whoOf(deps.members, req.members);
    const byId = req.members.length
      ? req.members.length === 1 && named.length === 1
        ? named[0].id
        : undefined
      : (cleaningAssignee(found) ?? deps.deviceMemberId ?? (participants.length === 1 ? participants[0].id : undefined));
    const actor =
      participants.find((m) => m.id === byId)?.id ??
      (!deps.cleaningScoped && !deps.members.length && !req.members.length ? 'household' : undefined);
    const log = actor ? deps.completeCleaning(found.id, actor) : null;
    if (!log) {
      const msg = t('cleaning.checkPlan');
      lines.push({ icon: '🧽', text: msg });
      speech.push(msg);
      continue;
    }
    if (deps.undoCleaning) {
      const undo = deps.undoCleaning;
      undos.push(() => undo(log.id));
    }
    const whoName = deps.members.find((m) => m.id === byId)?.name;
    lines.push({ icon: '🧽', text: t('voice.cleaningCheckedLine', { task: found.title }) });
    speech.push(
      whoName
        ? t('voice.cleaningCheckedSpeechBy', { task: found.title, name: whoName })
        : t('voice.cleaningCheckedSpeech', { task: found.title }),
    );
  }

  /* chores somebody noticed */
  for (const req of cmd.noteCleaning ?? []) {
    const participants = deps.cleaningMembers ?? deps.members;
    const named = whoOf(participants, req.members);
    const who = named.length === 1 ? named[0] : undefined;
    const found = findCleaningTaskByQuery(deps.cleaningTasks ?? [], req.task);
    const undo = deps.cleaningEnabled === false ? undefined : deps.noteCleaning?.(req.task, found, who?.id);
    if (!undo) {
      const msg = deps.cleaningEnabled === false ? t('voice.moduleOff', { module: t('titles.cleaning') }) : t('cleaning.changed');
      lines.push({ icon: '🧽', text: msg });
      speech.push(msg);
      continue;
    }
    undos.push(undo);
    const task = found?.title ?? req.task;
    const msg = who ? t('voice.cleaningNotedFor', { task, name: who.name }) : t('voice.cleaningNoted', { task });
    lines.push({ icon: '🧽', text: msg });
    speech.push(msg);
  }

  /* who is at home. Without a name it is the person of this device; nobody is guessed. */
  const entries: Record<string, PresenceEntry> = { ...deps.presence };
  for (const req of cmd.setPresence ?? []) {
    const who = req.members.length ? whoOf(deps.members, req.members) : deps.members.filter((m) => m.id === deps.deviceMemberId);
    if (!who.length || !deps.setPresence) {
      lines.push({ icon: '🏠', text: t('voice.presenceWho') });
      speech.push(t('voice.presenceWho'));
      continue;
    }
    for (const m of who) {
      const before = entries[m.id]?.status ?? null;
      deps.setPresence(m.id, req.status);
      entries[m.id] = { status: req.status };
      const set = deps.setPresence;
      undos.push(() => set(m.id, before));
      const msg = `${m.name}: ${t(`presence.status.${req.status}`)}`;
      lines.push({ icon: PRESENCE_EMOJI[req.status], text: msg });
      speech.push(msg);
    }
  }
  if (cmd.askPresence) {
    const out = deps.members.filter((m) => placeOf(entries[m.id]?.status) === 'out');
    const said = [presenceSentence(deps.members, entries), ...out.map((m) => `${m.name}: ${t(`presence.status.${entries[m.id].status}`)}`)];
    lines.push(...said.map((text, i) => ({ icon: i ? PRESENCE_EMOJI[entries[out[i - 1].id].status] : '🏠', text })));
    speech.push(said.join('. '));
  }

  /* done long-term reminders */
  const checkedReminders = new Set<string>();
  for (const req of cmd.checkReminders ?? []) {
    if (deps.remindersEnabled === false) {
      const msg = t('voice.moduleOff', { module: t('titles.reminders') });
      lines.push({ icon: '🔔', text: msg });
      speech.push(msg);
      continue;
    }
    const found = deps.remindersState ? findReminderByQuery(deps.remindersState, req.query) : null;
    if (!found || !deps.completeReminder) {
      const msg = t('voice.reminderNotFound', { query: req.query });
      lines.push({ icon: '🤷', text: msg });
      speech.push(msg);
      continue;
    }
    if (checkedReminders.has(found.item.id)) continue;
    checkedReminders.add(found.item.id);
    const log = deps.completeReminder(found.item.id);
    if (!log) {
      const msg = t('reminders.changed');
      lines.push({ icon: '🔔', text: msg });
      speech.push(msg);
      continue;
    }
    if (deps.undoReminder) {
      const undo = deps.undoReminder;
      undos.push(() => undo(log.id));
    }
    const label = found.entity ? `${found.entity.name}: ${found.item.title}` : found.item.title;
    lines.push({ icon: '🔔', text: t('voice.reminderCheckedLine', { label }) });
    speech.push(t(found.item.interval === 'once' ? 'voice.reminderCheckedLine' : 'voice.reminderCheckedSpeech', { label }));
  }

  /* done pet care tasks */
  const checkedPets = new Set<string>();
  for (const req of cmd.checkPets ?? []) {
    if (deps.petsEnabled === false) {
      const msg = t('voice.moduleOff', { module: t('titles.pets') });
      lines.push({ icon: '🐾', text: msg });
      speech.push(msg);
      continue;
    }
    const found = deps.petsState ? findPetCareTaskByQuery(deps.petsState, req.query) : null;
    if (!found || !deps.completePetTask) {
      const msg = t('voice.petNotFound', { query: req.query });
      lines.push({ icon: '🤷', text: msg });
      speech.push(msg);
      continue;
    }
    if (checkedPets.has(found.task.id)) continue;
    checkedPets.add(found.task.id);
    const log = deps.completePetTask(found.task.id);
    if (!log) {
      const msg = t('pets.changed');
      lines.push({ icon: '⚠️', text: msg });
      speech.push(msg);
      continue;
    }
    if (deps.undoPetTask) {
      const undo = deps.undoPetTask;
      undos.push(() => undo(log.id));
    }
    const label = `${found.pet.name}: ${found.task.title}`;
    lines.push({ icon: '🐾', text: t('voice.petCheckedLine', { label }) });
    speech.push(t('voice.petCheckedSpeech', { label }));
  }

  /* local family calendar: add events */
  const localEnabled = deps.localCalendarEnabled !== false;
  let localList = deps.localEvents ?? [];
  for (const req of cmd.addEvents ?? []) {
    if (!localEnabled || !deps.upsertLocalEvent || !deps.removeLocalEvent) {
      lines.push({ icon: '⚠️', text: t('voice.localCalOff') });
      speech.push(t('voice.localCalOff'));
      continue;
    }
    if (deps.members.length === 0) {
      lines.push({ icon: '⚠️', text: t('voice.noFamily', { text: req.title }) });
      continue;
    }
    const who = whoOf(deps.members, req.members);
    const ev: LocalEvent = {
      ...newLocalEvent(
        (who.length ? who : deps.members).map((m) => m.id),
        req.date,
      ),
      title: req.title,
      endDate: req.endDate,
      allDay: req.allDay,
      startTime: req.startTime,
      endTime: req.endTime,
      repeat: req.repeat,
      schoolFree: req.allDay && req.schoolFree ? true : undefined,
      location: req.location,
    };
    deps.upsertLocalEvent(ev);
    localList = [...localList, ev];
    const remove = deps.removeLocalEvent;
    undos.push(() => remove(ev.id));
    const dayStr = fmt(new Date(`${ev.date}T00:00`), { weekday: 'short', day: 'numeric', month: 'numeric' });
    const timeStr = ev.allDay ? '' : ` ${ev.startTime}`;
    const forWho = who.length && who.length < deps.members.length ? t('voice.forWhom', { names: joinAnd(who.map((m) => m.name)) }) : '';
    lines.push({
      icon: ev.schoolFree ? '🎒' : '📅',
      text: ev.schoolFree
        ? t('voice.schoolFreeAddedLine', { title: ev.title, when: dayStr, who: forWho })
        : t('voice.eventAddedLine', { title: ev.title, when: `${dayStr}${timeStr}`, who: forWho }),
    });
    speech.push(ev.schoolFree ? t('voice.schoolFreeAddedSpeech', { title: ev.title }) : t('voice.eventAddedSpeech', { title: ev.title }));
  }

  /* local family calendar: delete events */
  for (const req of cmd.deleteEvents ?? []) {
    if (!localEnabled || !deps.upsertLocalEvent || !deps.removeLocalEvent) {
      lines.push({ icon: '⚠️', text: t('voice.localCalOff') });
      speech.push(t('voice.localCalOff'));
      continue;
    }
    const ev = findLocalEvent(localList, req, deps.members);
    if (!ev) {
      lines.push({ icon: '🤷', text: t('voice.eventNotFound', { title: req.title }) });
      speech.push(t('voice.eventNotFound', { title: req.title }));
      continue;
    }
    if (ev.repeat !== 'none') {
      const text = t('calendar.local.voiceSeries', { title: ev.title });
      lines.push({ icon: '⚠️', text });
      speech.push(text);
      continue;
    }
    deps.removeLocalEvent(ev.id);
    localList = localList.filter((x) => x.id !== ev.id);
    const upsert = deps.upsertLocalEvent;
    undos.push(() => upsert(ev));
    lines.push({ icon: '🗑️', text: t('voice.eventDeletedLine', { title: ev.title }) });
    speech.push(t('voice.eventDeletedSpeech', { title: ev.title }));
  }

  /* birthdays calendar: add birthdays (all-day, yearly, unassigned) */
  const bdaysEnabled = deps.birthdaysCalendarEnabled !== false;
  let bdayList = deps.birthdays ?? [];
  for (const req of cmd.addBirthdays ?? []) {
    if (!bdaysEnabled || !deps.upsertBirthday || !deps.removeBirthday) {
      lines.push({ icon: '⚠️', text: t('voice.birthdaysOff') });
      speech.push(t('voice.birthdaysOff'));
      continue;
    }
    const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][req.month - 1] ?? 31;
    const b: Birthday = {
      ...newBirthday(),
      name: req.name,
      month: req.month,
      day: Math.min(req.day, maxDay),
      year: req.year,
    };
    deps.upsertBirthday(b);
    bdayList = [...bdayList, b];
    const remove = deps.removeBirthday;
    undos.push(() => remove(b.id));
    const dateLabel = fmt(
      new Date(b.year ?? 2024, b.month - 1, b.day),
      b.year ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' },
    );
    lines.push({ icon: '🎂', text: t('voice.birthdayAddedLine', { name: b.name, date: dateLabel }) });
    speech.push(t('voice.birthdayAddedSpeech', { name: b.name, date: dateLabel }));
  }

  /* birthdays calendar: delete birthdays */
  for (const req of cmd.deleteBirthdays ?? []) {
    if (!bdaysEnabled || !deps.upsertBirthday || !deps.removeBirthday) {
      lines.push({ icon: '⚠️', text: t('voice.birthdaysOff') });
      speech.push(t('voice.birthdaysOff'));
      continue;
    }
    const found = findBirthday(bdayList, req);
    if (!found) {
      lines.push({ icon: '🤷', text: t('voice.birthdayNotFound', { name: req.name }) });
      speech.push(t('voice.birthdayNotFound', { name: req.name }));
      continue;
    }
    deps.removeBirthday(found.id);
    bdayList = bdayList.filter((x) => x.id !== found.id);
    const upsert = deps.upsertBirthday;
    undos.push(() => upsert(found));
    lines.push({ icon: '🗑️', text: t('voice.birthdayDeletedLine', { name: found.name }) });
    speech.push(t('voice.birthdayDeletedSpeech', { name: found.name }));
  }

  /* start timers */
  for (const req of cmd.startTimers ?? []) {
    if (!deps.startTimer) continue;
    const who = whoOf(deps.members, req.members);
    const member = who.length === 1 ? who[0] : undefined;
    const category = req.category ?? 'kitchen';
    const icon = category === 'focus' ? '🎯' : category === 'family' ? '🏠' : '⏱️';
    const label = req.label?.trim() || t('timer.defaultLabel');
    const created = deps.startTimer({
      label,
      icon,
      category,
      memberId: member?.id ?? '',
      minutes: req.minutes,
      pomodoro: category === 'focus',
    });
    if (!created) {
      lines.push({ icon: '⚠️', text: t('timer.busy') });
      speech.push(t('timer.busy'));
      continue;
    }
    if (deps.cancelTimer) {
      const cancel = deps.cancelTimer;
      undos.push(() => cancel(created.id));
    }
    const forWho = member ? t('voice.forWhom', { names: member.name }) : '';
    lines.push({ icon: '⏱️', text: t('voice.timerStartedLine', { label: created.label, minutes: req.minutes, who: forWho }) });
    speech.push(t('voice.timerStartedSpeech', { label: created.label, minutes: req.minutes, who: forWho }));
  }

  return {
    lines,
    speech,
    undo: undos.length ? () => undos.reverse().forEach((u) => u()) : undefined,
  };
}

export function joinAnd(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${t('voice.and')} ${xs[xs.length - 1]}`;
}
