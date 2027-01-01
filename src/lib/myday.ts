import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';
import { playSound } from './sounds';
import { registerCalendarProvider } from '../modules/calendarProviders';
import {
  EXTERNAL_DAY_SOURCE_IDS,
  isDayTimeBucket,
  registerDayTaskProvider,
  type DaySourceId,
  type DayTaskItem,
  type DayTimeBucket,
  type ExternalDaySourceId,
} from '../modules/dayProviders';
import { t } from '../i18n';

const DATA_KEY = 'fc.myday';
const SETTINGS_KEY = 'fc.myday.settings';
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

export const MYDAY_FEATURES = ['today', 'tasks'] as const;
export type MyDayFeatureId = (typeof MYDAY_FEATURES)[number];
export type MyDayGroupMode = 'time' | 'source';
export const MYDAY_RECURRENCES = ['none', 'daily', 'weekdays', 'weekends'] as const;
export type MyDayRecurrence = (typeof MYDAY_RECURRENCES)[number];

export function isBasicMyDayFeature(id: MyDayFeatureId): boolean {
  return id === 'today';
}

export interface MyDayTask {
  id: string;
  text: string;
  note?: string;
  /** Assigned family members; empty = whole household */
  memberIds: string[];
  /** Optional due day as YYYY-MM-DD (ignored when recurrence is set) */
  due?: string;
  /** Optional repeating routine cadence (daily / weekdays / weekends) */
  recurrence?: Exclude<MyDayRecurrence, 'none'>;
  /** YYYY-MM-DD dates completed for recurring routines (pruned to last 30 days) */
  completedDates?: string[];
  /** Preferred time-of-day bucket */
  bucket: DayTimeBucket;
  done: boolean;
  createdAt: number;
  doneAt?: number;
}

export interface MyDayCheckinRecord {
  morningAt?: number;
  eveningAt?: number;
}

export interface MyDayState {
  tasks: MyDayTask[];
  /** Snoozed external item IDs per `${scope}|${ymd}` (pruned after 14 days) */
  snoozed: Record<string, string[]>;
  /** Recorded briefing / evening wrap-up per `${scope}|${ymd}` (pruned after 14 days) */
  checkins: Record<string, MyDayCheckinRecord>;
}

export interface MyDayMemberPrefs {
  sources: Partial<Record<ExternalDaySourceId, boolean>>;
  groupMeds?: boolean;
}

export interface MyDaySettings {
  featureOrder: MyDayFeatureId[];
  enabledFeatures: Partial<Record<MyDayFeatureId, boolean>>;
  defaultGroupMode: MyDayGroupMode;
  showInCalendar: boolean;
  morningBriefingEnabled: boolean;
  /** HH:MM until which Morning Briefing is suggested */
  morningUntil: string;
  eveningCheckEnabled: boolean;
  /** HH:MM from which Evening Check is suggested */
  eveningFrom: string;
  showContextEvents: boolean;
  showContextWeather: boolean;
  showContextMeals: boolean;
  showContextBirthdays: boolean;
  memberPrefs: Record<string, MyDayMemberPrefs>;
  /** People who have swiped once (`all` for the shared view): the gesture is no longer demonstrated to them */
  swipeKnown: string[];
}

export function defaultMyDayState(): MyDayState {
  return { tasks: [], snoozed: {}, checkins: {} };
}

export function defaultMyDaySettings(): MyDaySettings {
  return {
    featureOrder: ['today', 'tasks'],
    enabledFeatures: { today: true, tasks: true },
    defaultGroupMode: 'time',
    showInCalendar: true,
    morningBriefingEnabled: true,
    morningUntil: '11:30',
    eveningCheckEnabled: true,
    eveningFrom: '18:00',
    showContextEvents: true,
    showContextWeather: true,
    showContextMeals: true,
    showContextBirthdays: true,
    memberPrefs: {},
    swipeKnown: [],
  };
}

/** Smart default per source: all daily sources on except confidential health (strict opt-in). */
export function defaultSourceEnabled(source: DaySourceId): boolean {
  return source !== 'health';
}

function parseTask(raw: unknown): MyDayTask | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.text !== 'string') return null;
  const due = typeof raw.due === 'string' && YMD_RE.test(raw.due) ? raw.due : undefined;
  const recurrence: MyDayTask['recurrence'] =
    raw.recurrence === 'daily' || raw.recurrence === 'weekdays' || raw.recurrence === 'weekends' ? raw.recurrence : undefined;
  const completedDates =
    recurrence && Array.isArray(raw.completedDates)
      ? [...new Set(raw.completedDates.filter((x): x is string => typeof x === 'string' && YMD_RE.test(x)))].sort().slice(-30)
      : undefined;
  return {
    id: raw.id,
    text: raw.text,
    ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note.trim() } : {}),
    memberIds: Array.isArray(raw.memberIds)
      ? [...new Set(raw.memberIds.filter((x): x is string => typeof x === 'string' && x.length > 0))]
      : [],
    ...(!recurrence && due ? { due } : {}),
    ...(recurrence ? { recurrence } : {}),
    ...(completedDates && completedDates.length > 0 ? { completedDates } : {}),
    bucket: isDayTimeBucket(raw.bucket) ? raw.bucket : 'anytime',
    done: recurrence ? false : raw.done === true,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    ...(typeof raw.doneAt === 'number' && Number.isFinite(raw.doneAt) ? { doneAt: raw.doneAt } : {}),
  };
}

export function parseMyDayState(raw: unknown): MyDayState {
  if (!isRecord(raw)) return defaultMyDayState();
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(parseTask).filter((x): x is MyDayTask => x !== null) : [];
  const snoozed: Record<string, string[]> = {};
  if (isRecord(raw.snoozed)) {
    for (const [k, v] of Object.entries(raw.snoozed)) {
      if (Array.isArray(v)) {
        const clean = [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0))];
        if (clean.length > 0) snoozed[k] = clean;
      }
    }
  }
  const checkins: Record<string, MyDayCheckinRecord> = {};
  if (isRecord(raw.checkins)) {
    for (const [k, v] of Object.entries(raw.checkins)) {
      if (!isRecord(v)) continue;
      const rec: MyDayCheckinRecord = {};
      if (typeof v.morningAt === 'number' && Number.isFinite(v.morningAt)) rec.morningAt = v.morningAt;
      if (typeof v.eveningAt === 'number' && Number.isFinite(v.eveningAt)) rec.eveningAt = v.eveningAt;
      if (rec.morningAt || rec.eveningAt) checkins[k] = rec;
    }
  }
  return { tasks, snoozed, checkins };
}

export function parseMyDaySettings(raw: unknown): MyDaySettings {
  const def = defaultMyDaySettings();
  if (!isRecord(raw)) return def;

  const orderRaw = Array.isArray(raw.featureOrder)
    ? raw.featureOrder.filter((x): x is MyDayFeatureId => typeof x === 'string' && (MYDAY_FEATURES as readonly string[]).includes(x))
    : [];
  const featureOrder: MyDayFeatureId[] = [...new Set([...orderRaw, ...MYDAY_FEATURES])];

  const enabledFeatures: Partial<Record<MyDayFeatureId, boolean>> = { today: true };
  if (isRecord(raw.enabledFeatures)) {
    for (const id of MYDAY_FEATURES) {
      if (id === 'today') continue;
      if (typeof raw.enabledFeatures[id] === 'boolean') enabledFeatures[id] = raw.enabledFeatures[id] as boolean;
    }
  }
  if (enabledFeatures.tasks === undefined) enabledFeatures.tasks = true;

  const memberPrefs: Record<string, MyDayMemberPrefs> = {};
  if (isRecord(raw.memberPrefs)) {
    for (const [memberId, prefRaw] of Object.entries(raw.memberPrefs)) {
      if (!memberId || !isRecord(prefRaw)) continue;
      const sources: Partial<Record<ExternalDaySourceId, boolean>> = {};
      if (isRecord(prefRaw.sources)) {
        for (const sid of EXTERNAL_DAY_SOURCE_IDS) {
          if (typeof prefRaw.sources[sid] === 'boolean') sources[sid] = prefRaw.sources[sid] as boolean;
        }
      }
      memberPrefs[memberId] = {
        sources,
        ...(typeof prefRaw.groupMeds === 'boolean' ? { groupMeds: prefRaw.groupMeds } : {}),
      };
    }
  }

  return {
    featureOrder,
    enabledFeatures,
    defaultGroupMode: raw.defaultGroupMode === 'source' ? 'source' : 'time',
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    morningBriefingEnabled: typeof raw.morningBriefingEnabled === 'boolean' ? raw.morningBriefingEnabled : def.morningBriefingEnabled,
    morningUntil: typeof raw.morningUntil === 'string' && HM_RE.test(raw.morningUntil) ? raw.morningUntil : def.morningUntil,
    eveningCheckEnabled: typeof raw.eveningCheckEnabled === 'boolean' ? raw.eveningCheckEnabled : def.eveningCheckEnabled,
    eveningFrom: typeof raw.eveningFrom === 'string' && HM_RE.test(raw.eveningFrom) ? raw.eveningFrom : def.eveningFrom,
    showContextEvents: typeof raw.showContextEvents === 'boolean' ? raw.showContextEvents : def.showContextEvents,
    showContextWeather: typeof raw.showContextWeather === 'boolean' ? raw.showContextWeather : def.showContextWeather,
    showContextMeals: typeof raw.showContextMeals === 'boolean' ? raw.showContextMeals : def.showContextMeals,
    showContextBirthdays: typeof raw.showContextBirthdays === 'boolean' ? raw.showContextBirthdays : def.showContextBirthdays,
    memberPrefs,
    swipeKnown: Array.isArray(raw.swipeKnown)
      ? [...new Set(raw.swipeKnown.filter((x): x is string => typeof x === 'string' && x.length > 0))]
      : [],
  };
}

export const myDayStore = persisted<MyDayState>(DATA_KEY, parseMyDayState);
export const myDaySettingsStore = persisted<MyDaySettings>(SETTINGS_KEY, parseMyDaySettings);

/* ----------------------------------------------------- Feature order helpers */

export function myDayFeatureOrderOf(settings: MyDaySettings): MyDayFeatureId[] {
  return [...new Set([...settings.featureOrder, ...MYDAY_FEATURES])];
}

export function isMyDayFeatureEnabled(settings: MyDaySettings, id: MyDayFeatureId): boolean {
  if (isBasicMyDayFeature(id)) return true;
  return settings.enabledFeatures[id] !== false;
}

export function visibleMyDayFeatures(settings: MyDaySettings): MyDayFeatureId[] {
  return myDayFeatureOrderOf(settings).filter((id) => isMyDayFeatureEnabled(settings, id));
}

export function defaultMyDayFeature(settings: MyDaySettings): MyDayFeatureId {
  return visibleMyDayFeatures(settings)[0] ?? 'today';
}

export function setMyDayFeatureEnabled(id: MyDayFeatureId, enabled: boolean): void {
  if (isBasicMyDayFeature(id)) return;
  myDaySettingsStore.set((cur) => ({
    ...cur,
    enabledFeatures: { ...cur.enabledFeatures, [id]: enabled },
  }));
}

export function moveMyDayFeatureInOrder(id: MyDayFeatureId, dir: -1 | 1): void {
  myDaySettingsStore.set((cur) => {
    const next = reorderFeatureBy(myDayFeatureOrderOf(cur), id, dir);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

export function moveMyDayFeatureToIndex(id: MyDayFeatureId, toIndex: number): void {
  myDaySettingsStore.set((cur) => {
    const next = reorderFeatureToIndex(myDayFeatureOrderOf(cur), id, toIndex);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

export function updateMyDaySettings(patch: Partial<MyDaySettings>): void {
  myDaySettingsStore.set((cur) => parseMyDaySettings({ ...cur, ...patch }));
}

export function isSourceEnabledForMember(settings: MyDaySettings, memberId: string | undefined, source: DaySourceId): boolean {
  if (source === 'myday') return true;
  if (!memberId) return defaultSourceEnabled(source);
  const override = settings.memberPrefs[memberId]?.sources[source];
  return typeof override === 'boolean' ? override : defaultSourceEnabled(source);
}

export function isSourceEnabledForSelection(settings: MyDaySettings, selectedIds: ReadonlySet<string>, source: DaySourceId): boolean {
  if (source === 'myday') return true;
  // Confidential health data is strictly scoped to explicit single-person selection.
  if (source === 'health') {
    if (selectedIds.size !== 1) return false;
    const [only] = selectedIds;
    return isSourceEnabledForMember(settings, only, source);
  }
  if (selectedIds.size === 0) return defaultSourceEnabled(source);
  if (selectedIds.size === 1) {
    const [only] = selectedIds;
    return isSourceEnabledForMember(settings, only, source);
  }
  // When multiple people are selected, include a source if at least one selected person enabled it
  for (const id of selectedIds) {
    if (isSourceEnabledForMember(settings, id, source)) return true;
  }
  return false;
}

export function shouldGroupMedsForSelection(settings: MyDaySettings, selectedIds: ReadonlySet<string>): boolean {
  if (selectedIds.size === 1) {
    const [only] = selectedIds;
    const v = settings.memberPrefs[only]?.groupMeds;
    if (typeof v === 'boolean') return v;
  }
  return true;
}

export function setMemberSourcePref(memberId: string, source: ExternalDaySourceId, enabled: boolean): void {
  myDaySettingsStore.set((cur) => {
    const prev = cur.memberPrefs[memberId] ?? { sources: {} };
    return {
      ...cur,
      memberPrefs: {
        ...cur.memberPrefs,
        [memberId]: {
          ...prev,
          sources: { ...prev.sources, [source]: enabled },
        },
      },
    };
  });
}

export function setMemberGroupMeds(memberId: string, groupMeds: boolean): void {
  myDaySettingsStore.set((cur) => {
    const prev = cur.memberPrefs[memberId] ?? { sources: {} };
    return {
      ...cur,
      memberPrefs: {
        ...cur.memberPrefs,
        [memberId]: { ...prev, groupMeds },
      },
    };
  });
}

/* ----------------------------------------------------- Scope & Check-in / Snooze helpers */

export function myDayScopeKey(selectedIds: ReadonlySet<string>, ymd: string): string {
  const scope = selectedIds.size === 0 ? 'all' : [...selectedIds].sort().join(',');
  return `${scope}|${ymd}`;
}

function pruneOldRecords<T>(map: Record<string, T>, today = new Date(), keepDays = 14): Record<string, T> {
  const cutoff = dayKey(addDays(today, -keepDays));
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(map)) {
    const sep = k.lastIndexOf('|');
    const ymd = sep >= 0 ? k.slice(sep + 1) : '';
    if (!YMD_RE.test(ymd) || ymd >= cutoff) out[k] = v;
  }
  return out;
}

export function snoozeDayItem(scopeKey: string, itemId: string, today = new Date()): void {
  myDayStore.set((cur) => {
    const next = pruneOldRecords(cur.snoozed, today);
    const list = next[scopeKey] ?? [];
    if (list.includes(itemId)) return cur;
    return { ...cur, snoozed: { ...next, [scopeKey]: [...list, itemId] } };
  });
}

export function unsnoozeDayItem(scopeKey: string, itemId: string): void {
  myDayStore.set((cur) => {
    const list = cur.snoozed[scopeKey];
    if (!list || !list.includes(itemId)) return cur;
    const filtered = list.filter((x) => x !== itemId);
    const next = { ...cur.snoozed };
    if (filtered.length > 0) next[scopeKey] = filtered;
    else delete next[scopeKey];
    return { ...cur, snoozed: next };
  });
}

export function clearSnoozedForScope(scopeKey: string): void {
  myDayStore.set((cur) => {
    if (!cur.snoozed[scopeKey]) return cur;
    const next = { ...cur.snoozed };
    delete next[scopeKey];
    return { ...cur, snoozed: next };
  });
}

export function recordDayCheckin(scopeKey: string, kind: 'morning' | 'evening', today = new Date()): void {
  myDayStore.set((cur) => {
    const next = pruneOldRecords(cur.checkins, today);
    const prev = next[scopeKey] ?? {};
    next[scopeKey] = kind === 'morning' ? { ...prev, morningAt: Date.now() } : { ...prev, eveningAt: Date.now() };
    return { ...cur, checkins: next };
  });
}

/**
 * "Later" by day lives next to the items hidden for the day, under a key of its own. It ends by itself:
 * from the evening on nobody reads it any more, so everything is back on the stack.
 */
export const laterScopeKey = (scopeKey: string) => `later:${scopeKey}`;

/** This person has swiped. Never show them how again. */
export function markSwipeKnown(who: string): void {
  myDaySettingsStore.set((cur) => (cur.swipeKnown.includes(who) ? cur : { ...cur, swipeKnown: [...cur.swipeKnown, who] }));
}

export type DayPart = 'morning' | 'day' | 'evening';

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Which part of the day it is, by the times this household chose. */
export function dayPartOf(settings: MyDaySettings, now = new Date()): DayPart {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins >= hmToMinutes(settings.eveningFrom)) return 'evening';
  return mins < hmToMinutes(settings.morningUntil) ? 'morning' : 'day';
}

/** The card that opens or closes the day, if it is time for it and it has not been put away yet. */
export function dayCardOf(
  settings: MyDaySettings,
  record: MyDayCheckinRecord | undefined,
  tasksLeft: number,
  now = new Date(),
): 'morning' | 'evening' | null {
  const part = dayPartOf(settings, now);
  if (part === 'morning' && settings.morningBriefingEnabled && !record?.morningAt) return 'morning';
  if (part === 'evening' && settings.eveningCheckEnabled && !record?.eveningAt && tasksLeft === 0) return 'evening';
  return null;
}

/* ----------------------------------------------------- Internal Task CRUD */

export function newMyDayTask(memberIds: string[], due?: string, bucket: DayTimeBucket = 'anytime'): MyDayTask {
  return {
    id: uid(),
    text: '',
    memberIds: [...memberIds],
    ...(due && YMD_RE.test(due) ? { due } : {}),
    bucket,
    done: false,
    createdAt: Date.now(),
  };
}

export function upsertMyDayTask(task: MyDayTask): void {
  const cleanText = task.text.trim();
  if (!cleanText) return;
  const recurrence =
    task.recurrence === 'daily' || task.recurrence === 'weekdays' || task.recurrence === 'weekends' ? task.recurrence : undefined;
  const clean: MyDayTask = {
    ...task,
    text: cleanText,
    note: task.note?.trim() || undefined,
    recurrence,
    completedDates: recurrence ? (task.completedDates?.filter((d) => YMD_RE.test(d)).slice(-30) ?? undefined) : undefined,
    due: !recurrence && task.due && YMD_RE.test(task.due) ? task.due : undefined,
    done: recurrence ? false : task.done,
    bucket: isDayTimeBucket(task.bucket) ? task.bucket : 'anytime',
    memberIds: [...new Set(task.memberIds)],
  };
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.some((x) => x.id === clean.id) ? cur.tasks.map((x) => (x.id === clean.id ? clean : x)) : [...cur.tasks, clean],
  }));
}

export function setMyDayRoutineDone(id: string, ymd: string, done: boolean): boolean {
  if (!YMD_RE.test(ymd)) return false;
  const cur = myDayStore.get();
  const existing = cur.tasks.find((x) => x.id === id && x.recurrence);
  if (!existing) return false;
  const has = Boolean(existing.completedDates?.includes(ymd));
  if (has === done) return false;
  myDayStore.set((s) => ({
    ...s,
    tasks: s.tasks.map((x) => {
      if (x.id !== id) return x;
      const list = x.completedDates ?? [];
      const next = done ? [...new Set([...list, ymd])].sort().slice(-30) : list.filter((d) => d !== ymd);
      return { ...x, completedDates: next.length ? next : undefined, doneAt: done ? Date.now() : x.doneAt };
    }),
  }));
  playSound(done ? 'todoDone' : 'shopPop');
  return true;
}

export function routineOccursOnDay(recurrence: MyDayTask['recurrence'], ymd: string): boolean {
  if (!recurrence || !YMD_RE.test(ymd)) return false;
  if (recurrence === 'daily') return true;
  const [y, m, d] = ymd.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return recurrence === 'weekdays' ? wd >= 1 && wd <= 5 : wd === 0 || wd === 6;
}

export function addQuickMyDayTask(
  text: string,
  opts: { memberIds?: string[]; due?: string; bucket?: DayTimeBucket; note?: string } = {},
): MyDayTask | null {
  const clean = text.trim();
  if (!clean) return null;
  const task: MyDayTask = {
    id: uid(),
    text: clean,
    ...(opts.note?.trim() ? { note: opts.note.trim() } : {}),
    memberIds: [...new Set(opts.memberIds ?? [])],
    ...(opts.due && YMD_RE.test(opts.due) ? { due: opts.due } : {}),
    bucket: opts.bucket ?? 'anytime',
    done: false,
    createdAt: Date.now(),
  };
  myDayStore.set((cur) => ({ ...cur, tasks: [...cur.tasks, task] }));
  return task;
}

export function removeMyDayTask(id: string): void {
  myDayStore.set((cur) => ({ ...cur, tasks: cur.tasks.filter((x) => x.id !== id) }));
}

export function setMyDayTaskDone(id: string, done: boolean): boolean {
  const cur = myDayStore.get();
  const existing = cur.tasks.find((x) => x.id === id);
  if (!existing || existing.done === done) return false;
  myDayStore.set((s) => ({
    ...s,
    tasks: s.tasks.map((x) => (x.id === id ? { ...x, done, doneAt: done ? Date.now() : undefined } : x)),
  }));
  playSound(done ? 'todoDone' : 'shopPop');
  return true;
}

export function moveMyDayTaskDate(id: string, nextYmd: string | undefined): void {
  if (nextYmd && !YMD_RE.test(nextYmd)) return;
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((x) => (x.id === id ? { ...x, due: nextYmd } : x)),
  }));
}

export function shiftMyDayTaskBucket(id: string, bucket: DayTimeBucket): void {
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((x) => (x.id === id ? { ...x, bucket } : x)),
  }));
}

export function clearDoneMyDayTasks(ids?: ReadonlySet<string>): void {
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.filter((x) => !x.done || (ids ? !ids.has(x.id) : false)),
  }));
}

export function pruneMyDayMember(memberId: string): void {
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((task) =>
      task.memberIds.includes(memberId) ? { ...task, memberIds: task.memberIds.filter((id) => id !== memberId) } : task,
    ),
  }));
  myDaySettingsStore.set((cur) => {
    if (!cur.memberPrefs[memberId] && !cur.swipeKnown.includes(memberId)) return cur;
    const memberPrefs = { ...cur.memberPrefs };
    delete memberPrefs[memberId];
    return { ...cur, memberPrefs, swipeKnown: cur.swipeKnown.filter((id) => id !== memberId) };
  });
}

/* ----------------------------------------------------- React hooks */

export function useMyDay() {
  const state = usePersisted(myDayStore);
  const settings = usePersisted(myDaySettingsStore);
  return {
    state,
    settings,
    upsertTask: upsertMyDayTask,
    addQuickTask: addQuickMyDayTask,
    removeTask: removeMyDayTask,
    setTaskDone: setMyDayTaskDone,
    moveTaskDate: moveMyDayTaskDate,
    shiftTaskBucket: shiftMyDayTaskBucket,
    clearDone: clearDoneMyDayTasks,
    snoozeItem: snoozeDayItem,
    unsnoozeItem: unsnoozeDayItem,
    clearSnoozed: clearSnoozedForScope,
    recordCheckin: recordDayCheckin,
    updateSettings: updateMyDaySettings,
    setFeatureEnabled: setMyDayFeatureEnabled,
    moveFeatureInOrder: moveMyDayFeatureInOrder,
    moveFeatureToIndex: moveMyDayFeatureToIndex,
    setMemberSourcePref,
    setMemberGroupMeds,
  };
}

export function useMyDaySettings() {
  return {
    settings: usePersisted(myDaySettingsStore),
    updateSettings: updateMyDaySettings,
    setFeatureEnabled: setMyDayFeatureEnabled,
    moveFeatureInOrder: moveMyDayFeatureInOrder,
    moveFeatureToIndex: moveMyDayFeatureToIndex,
    setMemberSourcePref,
    setMemberGroupMeds,
  };
}

/* ----------------------------------------------------- Day Task Provider (own tasks) */

export function collectOwnMyDayItems(state: MyDayState, ymd: string, todayYmd: string): DayTaskItem[] {
  const out: DayTaskItem[] = [];
  for (const task of state.tasks) {
    if (!task.text.trim()) continue;
    if (task.recurrence) {
      if (!routineOccursOnDay(task.recurrence, ymd)) continue;
      const doneForDay = Boolean(task.completedDates?.includes(ymd));
      out.push({
        id: `myday:routine:${task.id}:${ymd}`,
        source: 'myday',
        moduleId: 'myday',
        title: task.text,
        subtitle: task.note ?? t(`myday.recurrences.${task.recurrence}`),
        iconName: 'myday',
        emoji: '🔁',
        dueDate: ymd,
        bucket: task.bucket,
        overdue: false,
        done: doneForDay,
        doneAt: doneForDay ? task.doneAt : undefined,
        memberIds: task.memberIds,
        canMoveDate: false,
        canShiftBucket: true,
        internalTaskId: task.id,
        complete: () => {
          if (!setMyDayRoutineDone(task.id, ymd, true)) return false;
          return () => {
            setMyDayRoutineDone(task.id, ymd, false);
          };
        },
        undo: () => {
          setMyDayRoutineDone(task.id, ymd, false);
        },
        shiftBucket: (bucket) => {
          shiftMyDayTaskBucket(task.id, bucket);
        },
      });
      continue;
    }
    const doneDay = task.doneAt ? dayKey(new Date(task.doneAt)) : undefined;

    if (task.done) {
      // Show completed internal tasks on the day they were completed (or their due date if same day)
      const relevantDone = doneDay === ymd || (!doneDay && task.due === ymd);
      if (!relevantDone) continue;
    } else {
      // Open internal tasks:
      // - If due date is set: show if due <= ymd (overdue only when viewing today or past; on tomorrow show due === tomorrow)
      // - If no due date: show on today only if user hasn't scheduled it elsewhere? Actually timeless tasks live in "Tasks" tab
      //   so "Today" stays focused! Wait: if a task has due === ymd or (ymd === todayYmd && due < todayYmd), include it.
      if (!task.due) continue;
      if (ymd > todayYmd) {
        // Looking at tomorrow/future: only show tasks scheduled for that exact day
        if (task.due !== ymd) continue;
      } else if (ymd < todayYmd) {
        // Looking at yesterday: show tasks due on that exact day
        if (task.due !== ymd) continue;
      } else {
        // Viewing today: show today's + overdue
        if (task.due > ymd) continue;
      }
    }

    const overdue = !task.done && Boolean(task.due && task.due < ymd);
    out.push({
      id: `myday:${task.id}`,
      source: 'myday',
      moduleId: 'myday',
      title: task.text,
      subtitle: task.note,
      iconName: 'myday',
      emoji: '⭕',
      dueDate: task.due,
      bucket: task.bucket,
      overdue,
      done: task.done,
      doneAt: task.doneAt,
      memberIds: task.memberIds,
      canMoveDate: true,
      canShiftBucket: true,
      internalTaskId: task.id,
      complete: () => {
        if (!setMyDayTaskDone(task.id, true)) return false;
        return () => {
          setMyDayTaskDone(task.id, false);
        };
      },
      undo: () => {
        setMyDayTaskDone(task.id, false);
      },
      moveToDate: (nextYmd) => {
        moveMyDayTaskDate(task.id, nextYmd);
      },
      shiftBucket: (bucket) => {
        shiftMyDayTaskBucket(task.id, bucket);
      },
    });
  }
  return out;
}

registerDayTaskProvider({
  source: 'myday',
  moduleId: 'myday',
  subscribe: (fn) => myDayStore.subscribe(fn),
  getSnapshot: () => myDayStore.get(),
  collect: ({ ymd, todayYmd }) => collectOwnMyDayItems(myDayStore.get(), ymd, todayYmd),
});

/* ----------------------------------------------------- Calendar Provider (due internal tasks) */

export function expandMyDayEvents(state: MyDayState, settings: MyDaySettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const calName = t('nav.myday');
  const out: CalEvent[] = [];
  for (const task of state.tasks) {
    if (task.done || !task.text.trim() || !task.due || !YMD_RE.test(task.due)) continue;
    const [y, m, d] = task.due.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `myday:${task.id}`,
      title: `⭕ ${task.text.trim()}`,
      start,
      end,
      allDay: true,
      notes: task.note,
      calendarName: calName,
      sourceModuleId: 'myday',
      memberIds: task.memberIds,
    });
  }
  return out;
}

registerCalendarProvider({
  moduleId: 'myday',
  subscribe: (fn) => {
    const u1 = myDayStore.subscribe(fn);
    const u2 = myDaySettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () =>
    `${myDayStore.get().tasks.length}:${myDaySettingsStore.get().showInCalendar}:${myDayStore
      .get()
      .tasks.map((x) => `${x.id}:${x.due ?? ''}:${x.done}:${x.text}`)
      .join('|')}`,
  expand: (range) => expandMyDayEvents(myDayStore.get(), myDaySettingsStore.get(), range),
});
