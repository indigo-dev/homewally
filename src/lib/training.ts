import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange, Member } from '../types';
import { addDays, dayKey, minutes, parseYmd, startOfDay, startOfWeek } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

export type WorkoutCategory = 'strength' | 'cardio' | 'mobility' | 'sport' | 'hiit';
export type WorkoutFeeling = 'great' | 'good' | 'tough';

export const WORKOUT_CATEGORIES: readonly WorkoutCategory[] = ['strength', 'cardio', 'mobility', 'sport', 'hiit'];
export const WORKOUT_FEELINGS: readonly WorkoutFeeling[] = ['great', 'good', 'tough'];

export const CATEGORY_META: Record<WorkoutCategory, { icon: string; color: string }> = {
  strength: { icon: '🏋️', color: '#ef4444' },
  cardio: { icon: '🏃', color: '#0ea5e9' },
  mobility: { icon: '🧘', color: '#10b981' },
  sport: { icon: '⚽', color: '#f59e0b' },
  hiit: { icon: '⚡', color: '#8b5cf6' },
};

export interface WorkoutPlanItem {
  id: string;
  title: string;
  category: WorkoutCategory;
  /** 0 = Sun .. 6 = Sat. The first day when there are several, so older versions still find one. */
  weekday: number;
  /** All fixed days when there is more than one, Monday first */
  weekdays?: number[];
  /** "Twice a week, any day": replaces the fixed days */
  perWeek?: number;
  /** HH:MM, a nudge on the day (Android notification) */
  remindAt?: string;
  durationMin: number;
  active: boolean;
  memberId?: string;
  notes?: string;
}

export interface WorkoutLog {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Linked plan item ID, or undefined for ad-hoc workouts */
  planId?: string;
  title: string;
  category: WorkoutCategory;
  durationMin: number;
  /** Optional distance in kilometres (0.1..500) */
  distanceKm?: number;
  feeling?: WorkoutFeeling;
  memberId?: string;
  notes?: string;
  /** Optional external integration provenance for idempotent deduplication (e.g. 'health_connect') */
  source?: string;
  externalId?: string;
  loggedAt: number;
}

export interface TrainingState {
  plan: WorkoutPlanItem[];
  logs: WorkoutLog[];
}

export interface TrainingSettings {
  showInCalendar: boolean;
  /** Per-member (or `'all'` for general plans) pause flags for illness / vacation without deleting the plan */
  pausedMembers?: Record<string, boolean>;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const CAT_SET = new Set<string>(WORKOUT_CATEGORIES);
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const mondayFirst = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7);
const FEEL_SET = new Set<string>(WORKOUT_FEELINGS);

export function defaultTrainingState(): TrainingState {
  return { plan: [], logs: [] };
}

export function defaultTrainingSettings(): TrainingSettings {
  return {
    showInCalendar: true,
    pausedMembers: {},
  };
}

export function isTrainingPlanPaused(settings: TrainingSettings, memberId?: string): boolean {
  const key = memberId || 'all';
  return settings.pausedMembers?.[key] === true;
}

export function isPlanItemPaused(item: WorkoutPlanItem, settings?: TrainingSettings): boolean {
  if (!item.active) return true;
  if (!settings?.pausedMembers) return false;
  return settings.pausedMembers[item.memberId || 'all'] === true;
}

function sanitizePlanItem(v: unknown): WorkoutPlanItem | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string') return null;
  const title = v.title.trim();
  if (!title) return null;
  const category: WorkoutCategory =
    typeof v.category === 'string' && CAT_SET.has(v.category) ? (v.category as WorkoutCategory) : 'strength';
  const isDay = (d: unknown): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6;
  const weekdays = Array.isArray(v.weekdays) ? [...new Set(v.weekdays.filter(isDay))].sort(mondayFirst) : [];
  const weekday = weekdays[0] ?? (isDay(v.weekday) ? v.weekday : 1);
  const perWeek = typeof v.perWeek === 'number' && Number.isInteger(v.perWeek) && v.perWeek >= 1 && v.perWeek <= 7 ? v.perWeek : undefined;
  const durationMin =
    typeof v.durationMin === 'number' && Number.isFinite(v.durationMin) ? Math.max(5, Math.min(300, Math.round(v.durationMin))) : 45;
  return {
    id: v.id,
    title,
    category,
    weekday,
    ...(weekdays.length > 1 ? { weekdays } : {}),
    ...(perWeek ? { perWeek } : {}),
    ...(typeof v.remindAt === 'string' && HM_RE.test(v.remindAt) ? { remindAt: v.remindAt } : {}),
    durationMin,
    active: typeof v.active === 'boolean' ? v.active : true,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
  };
}

function sanitizeDistanceKm(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0.1 || v > 500) return undefined;
  return Math.round(v * 10) / 10;
}

function sanitizeLog(v: unknown): WorkoutLog | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.date !== 'string' || !YMD_RE.test(v.date) || typeof v.title !== 'string') {
    return null;
  }
  const title = v.title.trim();
  if (!title) return null;
  const category: WorkoutCategory =
    typeof v.category === 'string' && CAT_SET.has(v.category) ? (v.category as WorkoutCategory) : 'strength';
  const durationMin =
    typeof v.durationMin === 'number' && Number.isFinite(v.durationMin) ? Math.max(5, Math.min(360, Math.round(v.durationMin))) : 30;
  const distanceKm = sanitizeDistanceKm(v.distanceKm);
  const feeling = typeof v.feeling === 'string' && FEEL_SET.has(v.feeling) ? (v.feeling as WorkoutFeeling) : undefined;
  return {
    id: v.id,
    date: v.date,
    planId: typeof v.planId === 'string' && v.planId ? v.planId : undefined,
    title,
    category,
    durationMin,
    ...(distanceKm !== undefined ? { distanceKm } : {}),
    feeling,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim().slice(0, 240) : undefined,
    ...(typeof v.source === 'string' && v.source.trim() ? { source: v.source.trim() } : {}),
    ...(typeof v.externalId === 'string' && v.externalId.trim() ? { externalId: v.externalId.trim() } : {}),
    loggedAt: typeof v.loggedAt === 'number' && Number.isFinite(v.loggedAt) ? v.loggedAt : Date.now(),
  };
}

export function sanitizeTrainingState(raw: unknown): TrainingState {
  if (!isRecord(raw)) return defaultTrainingState();
  const plan = Array.isArray(raw.plan) ? raw.plan.map(sanitizePlanItem).filter((x): x is WorkoutPlanItem => Boolean(x)) : [];
  const logs = Array.isArray(raw.logs) ? raw.logs.map(sanitizeLog).filter((x): x is WorkoutLog => Boolean(x)) : [];
  return { plan, logs };
}

export function sanitizeTrainingSettings(raw: unknown): TrainingSettings {
  const def = defaultTrainingSettings();
  if (!isRecord(raw)) return def;
  const pausedMembers: Record<string, boolean> = {};
  if (isRecord(raw.pausedMembers)) {
    for (const [id, flag] of Object.entries(raw.pausedMembers)) {
      if (id && flag === true) pausedMembers[id] = true;
    }
  }
  return {
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    pausedMembers,
  };
}

export const trainingStore = persisted<TrainingState>('fc.training', sanitizeTrainingState);
export const trainingSettingsStore = persisted<TrainingSettings>('fc.training.settings', sanitizeTrainingSettings);

export function newPlanItem(weekday = 1, memberId?: string): WorkoutPlanItem {
  return {
    id: uid(),
    title: '',
    category: 'strength',
    weekday,
    durationMin: 45,
    active: true,
    memberId,
  };
}

/** One tap to begin: small, realistic amounts, any day of the week. */
export const STARTERS = {
  back: { category: 'mobility', perWeek: 3, durationMin: 10 },
  physio: { category: 'mobility', perWeek: 5, durationMin: 10 },
  walk: { category: 'cardio', perWeek: 3, durationMin: 30 },
  gymnastics: { category: 'mobility', perWeek: 2, durationMin: 20 },
  run: { category: 'cardio', perWeek: 2, durationMin: 30 },
  strength: { category: 'strength', perWeek: 2, durationMin: 30 },
} as const satisfies Record<string, { category: WorkoutCategory; perWeek: number; durationMin: number }>;
export type StarterId = keyof typeof STARTERS;
export const STARTER_IDS = Object.keys(STARTERS) as StarterId[];

export function buildStarter(id: StarterId, memberId?: string): WorkoutPlanItem {
  return { ...newPlanItem(1, memberId), title: t(`training.starters.${id}`), ...STARTERS[id] };
}

/* ----------------------------------------------------- When is it due? */

export function filterTrainingState(state: TrainingState, memberIds?: Set<string>): TrainingState {
  if (!memberIds || memberIds.size === 0) return state;
  return {
    plan: state.plan.filter((p) => p.memberId && memberIds.has(p.memberId)),
    logs: state.logs.filter((l) => l.memberId && memberIds.has(l.memberId)),
  };
}

export function trainingParticipants(members: Member[], allowed?: string[]) {
  return allowed ? members.filter((m) => allowed.includes(m.id)) : members;
}

export function participantTraining(state: TrainingState, allowed?: string[], owner?: string | null) {
  if (allowed?.length === 0) return { plan: [], logs: [] };
  const shared = allowed ? filterTrainingState(state, new Set(allowed)) : state;
  return owner ? filterTrainingState(shared, new Set([owner])) : shared;
}

export function plannedLog(logs: WorkoutLog[], item: WorkoutPlanItem, date: string) {
  return logs.find((l) => l.date === date && l.planId === item.id && l.memberId === item.memberId);
}

/** Finds the most recent previous log matching a planned workout (for "Last time" reference). */
export function lastMatchingWorkoutLog(logs: WorkoutLog[], item: WorkoutPlanItem, beforeDate?: string): WorkoutLog | undefined {
  const titleKey = item.title.trim().toLowerCase();
  let best: WorkoutLog | undefined;
  for (const l of logs) {
    if (l.memberId !== item.memberId) continue;
    if (beforeDate && l.date >= beforeDate) continue;
    const matchesPlan = l.planId === item.id;
    const matchesTitle = !l.planId && l.category === item.category && l.title.trim().toLowerCase() === titleKey;
    if (!matchesPlan && !matchesTitle) continue;
    if (!best || l.date > best.date || (l.date === best.date && l.loggedAt > best.loggedAt)) {
      best = l;
    }
  }
  return best;
}

export const planDays = (item: WorkoutPlanItem): number[] => item.weekdays ?? [item.weekday];
/** Planned for exactly this day. "Any day" items never are. */
export const isFixedOn = (item: WorkoutPlanItem, date: Date) => !item.perWeek && planDays(item).includes(date.getDay());

/**
 * The next day this item is due, today at the earliest. A missed fixed day is not caught up on. "Any day" items keep a
 * steady distance to the last time and then simply wait: they are due today until they are done.
 */
export function nextDueDate(item: WorkoutPlanItem, logs: WorkoutLog[], today: Date): Date {
  const start = startOfDay(today);
  const todayKey = dayKey(start);
  const doneToday = Boolean(plannedLog(logs, item, todayKey));
  if (!item.perWeek) {
    for (let offset = doneToday ? 1 : 0; offset <= 7; offset++) {
      const date = addDays(start, offset);
      if (isFixedOn(item, date)) return date;
    }
    return addDays(start, 7);
  }
  const days = new Set(logs.filter((l) => l.planId === item.id && l.memberId === item.memberId && l.date <= todayKey).map((l) => l.date));
  if (!days.size) return start;
  const monday = startOfWeek(start, 1);
  const mondayKey = dayKey(monday);
  const thisWeek = [...days].filter((d) => d >= mondayKey).length;
  const last = [...days].reduce((a, b) => (a > b ? a : b));
  let due = addDays(parseYmd(last), Math.floor(7 / item.perWeek));
  const nextMonday = addDays(monday, 7);
  if (thisWeek >= item.perWeek && due < nextMonday) due = nextMonday;
  if (due > start) return due;
  return doneToday ? addDays(start, 1) : start;
}

export function trainingFocus(state: TrainingState, today: Date, settings?: TrainingSettings) {
  const start = startOfDay(today);
  const todayKey = dayKey(start);
  const active = state.plan.filter((p) => !isPlanItemPaused(p, settings));
  const due = new Map(active.map((p) => [p.id, nextDueDate(p, state.logs, start)]));
  const open = active.filter((p) => dayKey(due.get(p.id)!) === todayKey);
  const planned = active.filter((p) => open.includes(p) || plannedLog(state.logs, p, todayKey));
  let next: { item: WorkoutPlanItem; date: Date } | undefined;
  for (const item of active) {
    const date = due.get(item.id)!;
    if (date > start && (!next || date < next.date)) next = { item, date };
  }
  return { planned, open, next };
}

/** plan item → day on which the nudge was answered with "not today" (this device only) */
export const trainingNudgesStore = persisted<Record<string, string>>('fc.training.nudges', (raw) =>
  isRecord(raw)
    ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string' && YMD_RE.test(e[1])))
    : {},
);

/** A nudge stays for three hours. After that the evening is over and the ball simply waits. */
const NUDGE_MINUTES = 180;

export function dueTrainingNudges(
  state: TrainingState,
  settings: TrainingSettings,
  answered: Record<string, string>,
  now: Date,
): WorkoutPlanItem[] {
  if (!state.plan.some((p) => p.remindAt)) return [];
  const clock = now.getHours() * 60 + now.getMinutes();
  const todayKey = dayKey(now);
  return trainingFocus(state, now, settings).open.filter((p) => {
    if (!p.remindAt || answered[p.id] === todayKey) return false;
    const since = clock - minutes(p.remindAt);
    return since >= 0 && since < NUDGE_MINUTES;
  });
}

export interface HealthConnectWorkoutInput {
  externalId?: string;
  date: string;
  title: string;
  category: WorkoutCategory;
  durationMin: number;
  distanceKm?: number;
  loggedAt?: number;
}

export interface HealthConnectSyncPayload {
  workouts?: HealthConnectWorkoutInput[];
}

/**
 * Idempotently merges Android Health Connect workouts into `TrainingState`.
 * Deduplicates by `externalId` (or `date|title|durationMin`) so repeated syncs never create duplicates.
 * A workout that fits a planned item (person, day, kind) counts for it.
 */
export function mergeHealthConnectData(
  state: TrainingState,
  payload: HealthConnectSyncPayload,
  memberId?: string,
): { next: TrainingState; workoutsAdded: number } {
  const existingExternalIds = new Set(state.logs.map((l) => l.externalId).filter((x): x is string => Boolean(x)));
  const existingSignatures = new Set(
    state.logs.map((l) => `${l.date}|${l.title.trim().toLowerCase()}|${l.durationMin}|${l.memberId ?? ''}`),
  );

  const addedLogs: WorkoutLog[] = [];
  let logs = state.logs;
  for (const w of payload.workouts ?? []) {
    if (!YMD_RE.test(w.date) || !w.title.trim()) continue;
    const extId = w.externalId?.trim() || undefined;
    const cat: WorkoutCategory = CAT_SET.has(w.category) ? w.category : 'sport';
    const dur = Math.max(1, Math.min(360, Math.round(w.durationMin || 30)));
    const distanceKm = sanitizeDistanceKm(w.distanceKm);
    const sig = `${w.date}|${w.title.trim().toLowerCase()}|${dur}|${memberId ?? ''}`;
    if ((extId && existingExternalIds.has(extId)) || existingSignatures.has(sig)) continue;
    if (extId) existingExternalIds.add(extId);
    existingSignatures.add(sig);
    // Already ticked off by hand: the measured values join that entry instead of counting the same workout twice.
    const byHand = logs.find((l) => l.date === w.date && l.memberId === memberId && l.category === cat && !l.source && !l.externalId);
    if (byHand && extId) {
      const joined: WorkoutLog = {
        ...byHand,
        durationMin: dur,
        ...(byHand.distanceKm === undefined && distanceKm !== undefined ? { distanceKm } : {}),
        source: 'health_connect',
        externalId: extId,
      };
      logs = logs.map((l) => (l === byHand ? joined : l));
      continue;
    }
    const day = parseYmd(w.date);
    const known = [...logs, ...addedLogs];
    const fits = state.plan.filter((p) => p.active && p.memberId === memberId && p.category === cat && !plannedLog(known, p, w.date));
    const planId = (fits.find((p) => isFixedOn(p, day)) ?? fits.find((p) => p.perWeek))?.id;
    addedLogs.push({
      id: uid(),
      date: w.date,
      ...(planId ? { planId } : {}),
      title: w.title.trim(),
      category: cat,
      durationMin: dur,
      ...(distanceKm !== undefined ? { distanceKm } : {}),
      ...(memberId ? { memberId } : {}),
      source: 'health_connect',
      ...(extId ? { externalId: extId } : {}),
      loggedAt: typeof w.loggedAt === 'number' && Number.isFinite(w.loggedAt) ? w.loggedAt : Date.now(),
    });
  }

  return {
    next: addedLogs.length || logs !== state.logs ? { ...state, logs: [...logs, ...addedLogs] } : state,
    workoutsAdded: addedLogs.length,
  };
}

export function pruneTrainingMember(memberId: string): void {
  trainingSettingsStore.set((cur) => {
    if (!cur.pausedMembers?.[memberId]) return cur;
    const pausedMembers = { ...cur.pausedMembers };
    delete pausedMembers[memberId];
    return { ...cur, pausedMembers };
  });
  trainingStore.set((cur) => {
    const has = cur.plan.some((p) => p.memberId === memberId) || cur.logs.some((l) => l.memberId === memberId);
    if (!has) return cur;
    return {
      plan: cur.plan.map((p) => (p.memberId === memberId ? { ...p, memberId: undefined } : p)),
      logs: cur.logs.map((l) => (l.memberId === memberId ? { ...l, memberId: undefined } : l)),
    };
  });
}

/* ------------------------------------------------------------------ React hook */

export interface WorkoutLogDetails {
  durationMin?: number;
  distanceKm?: number;
  feeling?: WorkoutFeeling;
  notes?: string;
}

export function completePlannedWorkout(item: WorkoutPlanItem, ymd: string, extra?: WorkoutLogDetails): WorkoutLog | undefined {
  let saved: WorkoutLog | undefined;
  trainingStore.set((cur) => {
    const visible = participantTraining(cur, miniAppsStore.get().builtInMembers?.training);
    const live = visible.plan.find((p) => p.id === item.id);
    if (!live || !live.active || ymd > dayKey(new Date()) || plannedLog(cur.logs, live, ymd)) return cur;
    const distanceKm = sanitizeDistanceKm(extra?.distanceKm);
    const notes = extra?.notes?.trim() ? extra.notes.trim().slice(0, 240) : undefined;
    const durationMin =
      typeof extra?.durationMin === 'number' && Number.isFinite(extra.durationMin)
        ? Math.max(5, Math.min(360, Math.round(extra.durationMin)))
        : live.durationMin;
    const log: WorkoutLog = {
      id: uid(),
      date: ymd,
      planId: live.id,
      title: live.title,
      category: live.category,
      durationMin,
      ...(distanceKm !== undefined ? { distanceKm } : {}),
      feeling: extra?.feeling && FEEL_SET.has(extra.feeling) ? extra.feeling : undefined,
      memberId: live.memberId,
      ...(notes ? { notes } : {}),
      loggedAt: Date.now(),
    };
    saved = log;
    return { ...cur, logs: [...cur.logs, log] };
  });
  return saved;
}

export function removeWorkoutLog(id: string): void {
  trainingStore.set((cur) => ({ ...cur, logs: cur.logs.filter((l) => l.id !== id) }));
}

export function useTraining() {
  const state = usePersisted(trainingStore);
  const settings = usePersisted(trainingSettingsStore);

  const upsertPlanItem = useCallback((item: WorkoutPlanItem) => {
    trainingStore.set((cur) => {
      const clean = sanitizePlanItem(item);
      if (!clean) return cur;
      const idx = cur.plan.findIndex((p) => p.id === clean.id);
      const plan = idx >= 0 ? cur.plan.map((p, i) => (i === idx ? clean : p)) : [...cur.plan, clean];
      return { ...cur, plan };
    });
  }, []);

  const removePlanItem = useCallback((id: string) => {
    trainingStore.set((cur) => ({ ...cur, plan: cur.plan.filter((p) => p.id !== id) }));
  }, []);

  const addQuickLog = useCallback((log: Omit<WorkoutLog, 'id' | 'loggedAt'>): WorkoutLog | undefined => {
    const clean = sanitizeLog({ ...log, id: uid(), loggedAt: Date.now() });
    if (!clean) return undefined;
    trainingStore.set((cur) => ({
      ...cur,
      logs: [...cur.logs, clean],
    }));
    return clean;
  }, []);

  const updateLog = useCallback((log: WorkoutLog) => {
    const clean = sanitizeLog(log);
    if (clean) trainingStore.set((cur) => ({ ...cur, logs: cur.logs.map((l) => (l.id === clean.id ? clean : l)) }));
  }, []);

  const updateSettings = useCallback((patch: Partial<TrainingSettings>) => {
    trainingSettingsStore.set((cur) => sanitizeTrainingSettings({ ...cur, ...patch }));
  }, []);

  const setPlanPaused = useCallback((memberId: string | undefined, paused: boolean) => {
    const key = memberId || 'all';
    trainingSettingsStore.set((cur) => {
      const next = { ...cur.pausedMembers };
      if (paused) next[key] = true;
      else delete next[key];
      return sanitizeTrainingSettings({ ...cur, pausedMembers: next });
    });
  }, []);

  return {
    state,
    settings,
    upsertPlanItem,
    removePlanItem,
    addQuickLog,
    updateLog,
    updateSettings,
    setPlanPaused,
  };
}

/* ----------------------------------------------------- Calendar provider */

export function expandTrainingEvents(state: TrainingState, settings: TrainingSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const active = state.plan.filter((p) => !isPlanItemPaused(p, settings));
  if (active.length === 0) return [];
  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const out: CalEvent[] = [];

  for (let d = new Date(start); d < end; d = addDays(d, 1)) {
    const ymd = dayKey(d);
    for (const item of active) {
      if (!isFixedOn(item, d)) continue;
      out.push({
        key: `training:${item.id}:${ymd}`,
        title: `${CATEGORY_META[item.category].icon} ${item.title} (${item.durationMin}m)`,
        start: new Date(d),
        end: addDays(d, 1),
        allDay: true,
        memberIds: item.memberId ? [item.memberId] : [],
        calendarName: t('titles.training'),
        sourceModuleId: 'training',
        notes: item.notes,
      });
    }
  }
  return out;
}

let calendarData: { plan: WorkoutPlanItem[]; allowed?: string[] } | undefined;
function trainingCalendarSnapshot() {
  if (!trainingSettingsStore.get().showInCalendar) return null;
  const { plan } = trainingStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.training;
  if (calendarData?.plan !== plan || calendarData.allowed !== allowed) calendarData = { plan, allowed };
  return calendarData;
}

registerCalendarProvider({
  moduleId: 'training',
  subscribe: (fn) => {
    const u1 = trainingStore.subscribe(fn);
    const u2 = trainingSettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
    };
  },
  getSnapshot: trainingCalendarSnapshot,
  expand: (range) =>
    expandTrainingEvents(
      participantTraining(trainingStore.get(), miniAppsStore.get().builtInMembers?.training),
      trainingSettingsStore.get(),
      range,
    ),
});
