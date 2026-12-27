import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange, Member } from '../types';
import { addDays, dayKey, startOfDay, startOfWeek } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureEnabled, normalizeFeatureOrder, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';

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
  /** 0 = Sun .. 6 = Sat */
  weekday: number;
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
  feeling?: WorkoutFeeling;
  memberId?: string;
  notes?: string;
  /** Optional external integration provenance for idempotent deduplication (e.g. 'health_connect') */
  source?: string;
  externalId?: string;
  loggedAt: number;
}

export interface WeightEntry {
  /** YYYY-MM-DD */
  date: string;
  kg: number;
  /** Optional body fat percentage (3..65 %) */
  bodyFatPct?: number;
  memberId?: string;
}

export interface TrainingState {
  plan: WorkoutPlanItem[];
  logs: WorkoutLog[];
  weights: WeightEntry[];
}

export const TRAINING_FEATURES = ['plan', 'weight'] as const;
export type TrainingFeatureId = (typeof TRAINING_FEATURES)[number];

export const BASIC_TRAINING_FEATURES: readonly TrainingFeatureId[] = ['plan'];

export const DEFAULT_TRAINING_ENABLED_FEATURES: Record<TrainingFeatureId, boolean> = {
  plan: true,
  weight: false,
};

export function isBasicTrainingFeature(id: TrainingFeatureId): boolean {
  return id === 'plan';
}

export interface TrainingSettings {
  goals?: Record<string, TrainingGoal>;
  showInCalendar: boolean;
  goalWeightKg?: number;
  /** Optional body fat tracking inside Weight feature (off by default) */
  trackBodyFat: boolean;
  goalBodyFatPct?: number;
  featureOrder?: TrainingFeatureId[];
  enabledFeatures?: Record<TrainingFeatureId, boolean>;
}
export type TrainingGoal = Pick<TrainingSettings, 'goalWeightKg' | 'goalBodyFatPct'>;

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const CAT_SET = new Set<string>(WORKOUT_CATEGORIES);
const FEEL_SET = new Set<string>(WORKOUT_FEELINGS);

function normalizeTrainingFeatureOrder(raw: unknown): TrainingFeatureId[] {
  return normalizeFeatureOrder(raw, TRAINING_FEATURES);
}

function normalizeTrainingEnabledFeatures(raw: unknown): Record<TrainingFeatureId, boolean> {
  return normalizeFeatureEnabled(raw, TRAINING_FEATURES, DEFAULT_TRAINING_ENABLED_FEATURES, isBasicTrainingFeature);
}

export function trainingFeatureOrderOf(settings: TrainingSettings): TrainingFeatureId[] {
  return normalizeTrainingFeatureOrder(settings.featureOrder);
}

export function isTrainingFeatureEnabled(settings: TrainingSettings, id: TrainingFeatureId): boolean {
  if (isBasicTrainingFeature(id)) return true;
  if (!settings.enabledFeatures) return DEFAULT_TRAINING_ENABLED_FEATURES[id];
  return settings.enabledFeatures[id] === true;
}

export function visibleTrainingFeatures(settings: TrainingSettings): TrainingFeatureId[] {
  const list = trainingFeatureOrderOf(settings).filter((id) => isTrainingFeatureEnabled(settings, id));
  return list.length > 0 ? list : ['plan'];
}

export function defaultTrainingFeature(settings: TrainingSettings): TrainingFeatureId {
  return visibleTrainingFeatures(settings)[0];
}

export function defaultTrainingState(): TrainingState {
  return { plan: [], logs: [], weights: [] };
}

export function defaultTrainingSettings(): TrainingSettings {
  return {
    showInCalendar: true,
    trackBodyFat: false,
    featureOrder: [...TRAINING_FEATURES],
    enabledFeatures: { ...DEFAULT_TRAINING_ENABLED_FEATURES },
  };
}

function sanitizePlanItem(v: unknown): WorkoutPlanItem | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string') return null;
  const title = v.title.trim();
  if (!title) return null;
  const category: WorkoutCategory =
    typeof v.category === 'string' && CAT_SET.has(v.category) ? (v.category as WorkoutCategory) : 'strength';
  const weekday = typeof v.weekday === 'number' && Number.isInteger(v.weekday) && v.weekday >= 0 && v.weekday <= 6 ? v.weekday : 1;
  const durationMin =
    typeof v.durationMin === 'number' && Number.isFinite(v.durationMin) ? Math.max(5, Math.min(300, Math.round(v.durationMin))) : 45;
  return {
    id: v.id,
    title,
    category,
    weekday,
    durationMin,
    active: typeof v.active === 'boolean' ? v.active : true,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
  };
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
  const feeling = typeof v.feeling === 'string' && FEEL_SET.has(v.feeling) ? (v.feeling as WorkoutFeeling) : undefined;
  return {
    id: v.id,
    date: v.date,
    planId: typeof v.planId === 'string' && v.planId ? v.planId : undefined,
    title,
    category,
    durationMin,
    feeling,
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
    ...(typeof v.source === 'string' && v.source.trim() ? { source: v.source.trim() } : {}),
    ...(typeof v.externalId === 'string' && v.externalId.trim() ? { externalId: v.externalId.trim() } : {}),
    loggedAt: typeof v.loggedAt === 'number' && Number.isFinite(v.loggedAt) ? v.loggedAt : Date.now(),
  };
}

function sanitizeWeight(v: unknown): WeightEntry | null {
  if (!isRecord(v) || typeof v.date !== 'string' || !YMD_RE.test(v.date) || typeof v.kg !== 'number' || !Number.isFinite(v.kg)) {
    return null;
  }
  const kg = Math.round(Math.max(20, Math.min(300, v.kg)) * 10) / 10;
  const bodyFatPct =
    typeof v.bodyFatPct === 'number' && Number.isFinite(v.bodyFatPct) && v.bodyFatPct >= 3 && v.bodyFatPct <= 65
      ? Math.round(v.bodyFatPct * 10) / 10
      : undefined;
  return {
    date: v.date,
    kg,
    ...(bodyFatPct !== undefined ? { bodyFatPct } : {}),
    memberId: typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined,
  };
}

export function sanitizeTrainingState(raw: unknown): TrainingState {
  if (!isRecord(raw)) return defaultTrainingState();
  const plan = Array.isArray(raw.plan) ? raw.plan.map(sanitizePlanItem).filter((x): x is WorkoutPlanItem => Boolean(x)) : [];
  const logs = Array.isArray(raw.logs) ? raw.logs.map(sanitizeLog).filter((x): x is WorkoutLog => Boolean(x)) : [];
  const weights = Array.isArray(raw.weights)
    ? raw.weights
        .map(sanitizeWeight)
        .filter((x): x is WeightEntry => Boolean(x))
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  return { plan, logs, weights };
}

function parseGoal(raw: Record<string, unknown>): TrainingGoal {
  const goal =
    typeof raw.goalWeightKg === 'number' && Number.isFinite(raw.goalWeightKg) && raw.goalWeightKg >= 20 && raw.goalWeightKg <= 300
      ? Math.round(raw.goalWeightKg * 10) / 10
      : undefined;
  const goalBf =
    typeof raw.goalBodyFatPct === 'number' && Number.isFinite(raw.goalBodyFatPct) && raw.goalBodyFatPct >= 3 && raw.goalBodyFatPct <= 65
      ? Math.round(raw.goalBodyFatPct * 10) / 10
      : undefined;
  return { goalWeightKg: goal, goalBodyFatPct: goalBf };
}

export function sanitizeTrainingSettings(raw: unknown): TrainingSettings {
  const def = defaultTrainingSettings();
  if (!isRecord(raw)) return def;
  const goals = isRecord(raw.goals)
    ? Object.fromEntries(Object.entries(raw.goals).flatMap(([id, value]) => (id && isRecord(value) ? [[id, parseGoal(value)]] : [])))
    : undefined;
  return {
    ...parseGoal(raw),
    goals,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    trackBodyFat: typeof raw.trackBodyFat === 'boolean' ? raw.trackBodyFat : def.trackBodyFat,
    featureOrder: normalizeTrainingFeatureOrder(raw.featureOrder),
    enabledFeatures: normalizeTrainingEnabledFeatures(raw.enabledFeatures),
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

export type StarterTemplateId = 'fullbody' | 'runStrength' | 'mobilityMix';

export function buildStarterPlan(template: StarterTemplateId, memberId?: string): WorkoutPlanItem[] {
  if (template === 'fullbody') {
    return [
      { id: uid(), title: t('training.templates.fullbodyA'), category: 'strength', weekday: 1, durationMin: 45, active: true, memberId },
      { id: uid(), title: t('training.templates.fullbodyB'), category: 'strength', weekday: 3, durationMin: 45, active: true, memberId },
      { id: uid(), title: t('training.templates.fullbodyC'), category: 'strength', weekday: 5, durationMin: 45, active: true, memberId },
    ];
  }
  if (template === 'runStrength') {
    return [
      { id: uid(), title: t('training.templates.easyRun'), category: 'cardio', weekday: 2, durationMin: 35, active: true, memberId },
      { id: uid(), title: t('training.templates.coreStrength'), category: 'strength', weekday: 4, durationMin: 40, active: true, memberId },
      { id: uid(), title: t('training.templates.longRun'), category: 'cardio', weekday: 6, durationMin: 55, active: true, memberId },
      { id: uid(), title: t('training.templates.stretch'), category: 'mobility', weekday: 0, durationMin: 20, active: true, memberId },
    ];
  }
  return [
    { id: uid(), title: t('training.templates.morningMob'), category: 'mobility', weekday: 1, durationMin: 20, active: true, memberId },
    { id: uid(), title: t('training.templates.hiitQuick'), category: 'hiit', weekday: 3, durationMin: 25, active: true, memberId },
    { id: uid(), title: t('training.templates.stretch'), category: 'mobility', weekday: 5, durationMin: 25, active: true, memberId },
  ];
}

/* ----------------------------------------------------- Analytics & Trends */

export function filterTrainingState(state: TrainingState, memberIds?: Set<string>): TrainingState {
  if (!memberIds || memberIds.size === 0) return state;
  return {
    plan: state.plan.filter((p) => p.memberId && memberIds.has(p.memberId)),
    logs: state.logs.filter((l) => l.memberId && memberIds.has(l.memberId)),
    weights: state.weights.filter((w) => w.memberId && memberIds.has(w.memberId)),
  };
}

export function trainingParticipants(members: Member[], allowed?: string[]) {
  return allowed?.length ? members.filter((m) => allowed.includes(m.id)) : members;
}

export function participantTraining(state: TrainingState, allowed?: string[], owner?: string | null) {
  const shared = allowed?.length ? filterTrainingState(state, new Set(allowed)) : state;
  return owner ? filterTrainingState(shared, new Set([owner])) : shared;
}

export function plannedLog(logs: WorkoutLog[], item: WorkoutPlanItem, date: string) {
  return logs.find((l) => l.date === date && l.planId === item.id && l.memberId === item.memberId);
}

export function trainingFocus(state: TrainingState, today: Date) {
  const active = state.plan.filter((p) => p.active);
  const planned = active.filter((p) => p.weekday === today.getDay());
  const open = planned.filter((p) => !plannedLog(state.logs, p, dayKey(today)));
  for (let offset = 1; offset <= 7; offset++) {
    const date = addDays(today, offset);
    const item = active.find((p) => p.weekday === date.getDay());
    if (item) return { planned, open, next: { item, date } };
  }
  return { planned, open };
}

export function trainingWeek(state: TrainingState, today: Date) {
  const start = startOfWeek(today, 1);
  const todayKey = dayKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const ymd = dayKey(date);
    const planned = state.plan.filter((p) => p.active && p.weekday === date.getDay());
    const logs = state.logs.filter((l) => l.date === ymd);
    const adHoc = logs.filter((l) => !planned.some((p) => p.id === l.planId && p.memberId === l.memberId));
    const done = ymd > todayKey ? 0 : planned.filter((p) => plannedLog(logs, p, ymd)).length;
    const progress = planned.length ? `${done}/${planned.length}` : adHoc.length ? '✓' : '–';
    return { date, ymd, isToday: ymd === todayKey, planned, adHoc, done, progress };
  });
}

export interface TrainingRollingDay {
  date: Date;
  ymd: string;
  offset: number;
  isToday: boolean;
  isFuture: boolean;
  planned: WorkoutPlanItem[];
  adHoc: WorkoutLog[];
  done: number;
  totalMinutes: number;
}

/** Builds a centered rolling day window around `today` (default 7 days back .. 7 days ahead) for the floating day carousel. */
export function trainingRollingDays(state: TrainingState, today: Date, pastDays = 7, futureDays = 7): TrainingRollingDay[] {
  const todayStart = startOfDay(today);
  const todayKey = dayKey(todayStart);
  const total = pastDays + 1 + futureDays;
  return Array.from({ length: total }, (_, i) => {
    const offset = i - pastDays;
    const date = addDays(todayStart, offset);
    const ymd = dayKey(date);
    const isFuture = ymd > todayKey;
    const planned = state.plan.filter((p) => p.active && p.weekday === date.getDay());
    const logs = state.logs.filter((l) => l.date === ymd);
    const adHoc = isFuture ? [] : logs.filter((l) => !planned.some((p) => p.id === l.planId && p.memberId === l.memberId));
    const done = isFuture ? 0 : planned.filter((p) => plannedLog(logs, p, ymd)).length;
    const totalMinutes = planned.reduce((sum, p) => sum + p.durationMin, 0) + adHoc.reduce((sum, l) => sum + l.durationMin, 0);
    return {
      date,
      ymd,
      offset,
      isToday: ymd === todayKey,
      isFuture,
      planned,
      adHoc,
      done,
      totalMinutes,
    };
  });
}

export interface WeeklyCategorySummary {
  category: WorkoutCategory;
  doneMinutes: number;
  totalMinutes: number;
  doneCount: number;
  totalCount: number;
}

export interface ConsistencySummary12w {
  sessions: number;
  minutes: number;
  activeDays: number;
  avgDaysPerWeek: number;
}

export interface TrainingStats {
  weekDays: ReturnType<typeof trainingWeek>;
  /** Planned workouts this week (Mon–Sun) */
  weekPlanned: number;
  /** Completed planned workouts this week */
  weekDone: number;
  /** Total workouts logged this week (planned + ad-hoc) */
  weekTotalLogged: number;
  weekMinutes: number;
  /** Total planned + ad-hoc minutes for this calendar week (Mon–Sun) */
  weekPlannedMinutes: number;
  activeDays: number;
  /** Consecutive weeks with at least 1 logged workout (or current streak) */
  weekStreak: number;
  /** Weekly category breakdown (done vs. total planned + ad-hoc for this calendar week) */
  weekByCategory: WeeklyCategorySummary[];
  /** Summary metrics for the 12-week consistency heatmap */
  consistency12w: ConsistencySummary12w;
  /** Total training minutes over the last 28 days */
  minutes28d: number;
  /** Minutes per category over the last 28 days */
  byCategory: { category: WorkoutCategory; minutes: number; count: number }[];
  /** Latest weight & 30-day delta */
  latestWeight: WeightEntry | null;
  weightDelta30d: number | null;
  /** Latest body fat % & 30-day delta */
  latestBodyFat: { date: string; pct: number } | null;
  bodyFatDelta30d: number | null;
}

export function computeTrainingStats(state: TrainingState, today: Date): TrainingStats {
  const todayStart = startOfDay(today);
  const weekStart = startOfWeek(todayStart, 1);
  const todayKey = dayKey(todayStart);

  const weekDays = trainingWeek(state, today);
  const weekPlanned = weekDays.reduce((sum, d) => sum + d.planned.length, 0);
  const weekDone = weekDays.reduce((sum, d) => sum + d.done, 0);
  const weekLogs = state.logs.filter((l) => l.date <= todayKey && l.date >= weekDays[0].ymd);
  const weekTotalLogged = weekLogs.length;
  const start28 = addDays(todayStart, -27);
  const start28Key = dayKey(start28);

  // Week streak (consecutive calendar weeks with >= 1 logged workout)
  let weekStreak = 0;
  for (let w = 0; w < 52; w++) {
    const ws = addDays(weekStart, -w * 7);
    const we = addDays(ws, 7);
    const wsKey = dayKey(ws);
    const weKey = dayKey(we);
    const hasLog = state.logs.some((l) => l.date >= wsKey && l.date < weKey && l.date <= todayKey);
    if (hasLog) weekStreak += 1;
    else if (w > 0) break; // current week may still be in progress
  }

  // Weekly category breakdown (completed vs. planned + ad-hoc within Mon–Sun of this week)
  const weekCatMap = new Map<WorkoutCategory, WeeklyCategorySummary>();
  const ensureWeekCat = (category: WorkoutCategory): WeeklyCategorySummary => {
    let entry = weekCatMap.get(category);
    if (!entry) {
      entry = { category, doneMinutes: 0, totalMinutes: 0, doneCount: 0, totalCount: 0 };
      weekCatMap.set(category, entry);
    }
    return entry;
  };
  let weekPlannedMinutes = 0;
  for (const day of weekDays) {
    for (const item of day.planned) {
      const log = day.ymd <= todayKey ? plannedLog(state.logs, item, day.ymd) : undefined;
      const entry = ensureWeekCat(item.category);
      const plannedDur = log ? Math.max(item.durationMin, log.durationMin) : item.durationMin;
      entry.totalMinutes += plannedDur;
      entry.totalCount += 1;
      weekPlannedMinutes += plannedDur;
      if (log) {
        entry.doneMinutes += log.durationMin;
        entry.doneCount += 1;
      }
    }
    if (day.ymd <= todayKey) {
      for (const log of day.adHoc) {
        const entry = ensureWeekCat(log.category);
        entry.doneMinutes += log.durationMin;
        entry.totalMinutes += log.durationMin;
        entry.doneCount += 1;
        entry.totalCount += 1;
        weekPlannedMinutes += log.durationMin;
      }
    }
  }
  const weekByCategory = [...weekCatMap.values()].sort((a, b) => b.totalMinutes - a.totalMinutes || b.doneMinutes - a.doneMinutes);

  // 12-week consistency summary (matches the 12-week heatmap window)
  const start12wKey = dayKey(addDays(weekStart, -11 * 7));
  const logs12w = state.logs.filter((l) => l.date >= start12wKey && l.date <= todayKey);
  const activeDays12w = new Set(logs12w.map((l) => l.date)).size;
  const consistency12w: ConsistencySummary12w = {
    sessions: logs12w.length,
    minutes: logs12w.reduce((sum, l) => sum + l.durationMin, 0),
    activeDays: activeDays12w,
    avgDaysPerWeek: Math.round((activeDays12w / 12) * 10) / 10,
  };

  // 28-day minutes & category breakdown
  const logs28 = state.logs.filter((l) => l.date >= start28Key && l.date <= todayKey);
  const minutes28d = logs28.reduce((sum, l) => sum + l.durationMin, 0);
  const catMap = new Map<WorkoutCategory, { minutes: number; count: number }>();
  for (const l of logs28) {
    const cur = catMap.get(l.category) ?? { minutes: 0, count: 0 };
    cur.minutes += l.durationMin;
    cur.count += 1;
    catMap.set(l.category, cur);
  }
  const byCategory = [...catMap.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.minutes - a.minutes);

  // Weight & optional body-fat trends
  const sortedWeights = state.weights.every((w) => w.memberId === state.weights[0].memberId)
    ? [...state.weights].sort((a, b) => a.date.localeCompare(b.date))
    : [];
  const latestWeight = sortedWeights[sortedWeights.length - 1] ?? null;
  let weightDelta30d: number | null = null;
  const cutoff30 = dayKey(addDays(todayStart, -30));
  if (latestWeight && sortedWeights.length >= 2) {
    const baseline = sortedWeights.find((w) => w.date >= cutoff30 && w.date < latestWeight.date) ?? sortedWeights[0];
    if (baseline && baseline !== latestWeight) {
      weightDelta30d = Math.round((latestWeight.kg - baseline.kg) * 10) / 10;
    }
  }

  const bfEntries = sortedWeights.filter((w): w is WeightEntry & { bodyFatPct: number } => typeof w.bodyFatPct === 'number');
  const lastBf = bfEntries[bfEntries.length - 1];
  const latestBodyFat = lastBf ? { date: lastBf.date, pct: lastBf.bodyFatPct } : null;
  let bodyFatDelta30d: number | null = null;
  if (lastBf && bfEntries.length >= 2) {
    const baseline = bfEntries.find((w) => w.date >= cutoff30 && w.date < lastBf.date) ?? bfEntries[0];
    if (baseline && baseline !== lastBf) {
      bodyFatDelta30d = Math.round((lastBf.bodyFatPct - baseline.bodyFatPct) * 10) / 10;
    }
  }

  return {
    weekDays,
    weekPlanned,
    weekDone,
    weekTotalLogged,
    weekMinutes: weekLogs.reduce((total, l) => total + l.durationMin, 0),
    weekPlannedMinutes,
    activeDays: new Set(weekLogs.map((l) => l.date)).size,
    weekStreak,
    weekByCategory,
    consistency12w,
    minutes28d,
    byCategory,
    latestWeight,
    weightDelta30d,
    latestBodyFat,
    bodyFatDelta30d,
  };
}

export interface HealthConnectWorkoutInput {
  externalId?: string;
  date: string;
  title: string;
  category: WorkoutCategory;
  durationMin: number;
  loggedAt?: number;
}

export interface HealthConnectWeightInput {
  date: string;
  kg: number;
  bodyFatPct?: number;
}

export interface HealthConnectSyncPayload {
  workouts?: HealthConnectWorkoutInput[];
  weights?: HealthConnectWeightInput[];
}

/**
 * Idempotently merges Android Health Connect workouts and weight/body-fat records into `TrainingState`.
 * Deduplicates by `externalId` (or `date|title|durationMin`) so repeated syncs never create duplicates.
 */
export function mergeHealthConnectData(
  state: TrainingState,
  payload: HealthConnectSyncPayload,
  memberId?: string,
): { next: TrainingState; workoutsAdded: number; weightsUpdated: number } {
  const existingExternalIds = new Set(state.logs.map((l) => l.externalId).filter((x): x is string => Boolean(x)));
  const existingSignatures = new Set(
    state.logs.map((l) => `${l.date}|${l.title.trim().toLowerCase()}|${l.durationMin}|${l.memberId ?? ''}`),
  );

  const addedLogs: WorkoutLog[] = [];
  for (const w of payload.workouts ?? []) {
    if (!YMD_RE.test(w.date) || !w.title.trim()) continue;
    const extId = w.externalId?.trim() || undefined;
    const cat: WorkoutCategory = CAT_SET.has(w.category) ? w.category : 'sport';
    const dur = Math.max(1, Math.min(360, Math.round(w.durationMin || 30)));
    const sig = `${w.date}|${w.title.trim().toLowerCase()}|${dur}|${memberId ?? ''}`;
    if ((extId && existingExternalIds.has(extId)) || existingSignatures.has(sig)) continue;
    if (extId) existingExternalIds.add(extId);
    existingSignatures.add(sig);
    addedLogs.push({
      id: uid(),
      date: w.date,
      title: w.title.trim(),
      category: cat,
      durationMin: dur,
      ...(memberId ? { memberId } : {}),
      source: 'health_connect',
      ...(extId ? { externalId: extId } : {}),
      loggedAt: typeof w.loggedAt === 'number' && Number.isFinite(w.loggedAt) ? w.loggedAt : Date.now(),
    });
  }

  let weights = [...state.weights];
  let weightsUpdated = 0;
  for (const w of payload.weights ?? []) {
    if (!YMD_RE.test(w.date) || typeof w.kg !== 'number' || !Number.isFinite(w.kg)) continue;
    const kg = Math.round(Math.max(20, Math.min(300, w.kg)) * 10) / 10;
    const bodyFatPct =
      typeof w.bodyFatPct === 'number' && Number.isFinite(w.bodyFatPct) && w.bodyFatPct >= 3 && w.bodyFatPct <= 65
        ? Math.round(w.bodyFatPct * 10) / 10
        : undefined;
    const idx = weights.findIndex((e) => e.date === w.date && (e.memberId ?? '') === (memberId ?? ''));
    if (idx >= 0) {
      const cur = weights[idx];
      if (cur.kg === kg && (bodyFatPct === undefined || cur.bodyFatPct === bodyFatPct)) continue;
      weights[idx] = { ...cur, kg, ...(bodyFatPct !== undefined ? { bodyFatPct } : {}) };
      weightsUpdated += 1;
    } else {
      weights.push({ date: w.date, kg, ...(bodyFatPct !== undefined ? { bodyFatPct } : {}), ...(memberId ? { memberId } : {}) });
      weightsUpdated += 1;
    }
  }
  weights = weights.sort((a, b) => a.date.localeCompare(b.date));

  return {
    next: {
      ...state,
      logs: [...state.logs, ...addedLogs],
      weights,
    },
    workoutsAdded: addedLogs.length,
    weightsUpdated,
  };
}

export function pruneTrainingMember(memberId: string): void {
  trainingSettingsStore.set((cur) => {
    if (!cur.goals?.[memberId]) return cur;
    const goals = { ...cur.goals };
    delete goals[memberId];
    return { ...cur, goals };
  });
  trainingStore.set((cur) => {
    const has =
      cur.plan.some((p) => p.memberId === memberId) ||
      cur.logs.some((l) => l.memberId === memberId) ||
      cur.weights.some((w) => w.memberId === memberId);
    if (!has) return cur;
    return {
      plan: cur.plan.map((p) => (p.memberId === memberId ? { ...p, memberId: undefined } : p)),
      logs: cur.logs.map((l) => (l.memberId === memberId ? { ...l, memberId: undefined } : l)),
      weights: cur.weights.filter((w) => w.memberId !== memberId),
    };
  });
}

/* ------------------------------------------------------------------ React hook */

export function completePlannedWorkout(item: WorkoutPlanItem, ymd: string): WorkoutLog | undefined {
  let saved: WorkoutLog | undefined;
  trainingStore.set((cur) => {
    const visible = participantTraining(cur, miniAppsStore.get().builtInMembers?.training);
    const live = visible.plan.find((p) => p.id === item.id);
    if (!live || !live.active || ymd > dayKey(new Date()) || plannedLog(cur.logs, live, ymd)) return cur;
    const log: WorkoutLog = {
      id: uid(),
      date: ymd,
      planId: live.id,
      title: live.title,
      category: live.category,
      durationMin: live.durationMin,
      feeling: 'good',
      memberId: live.memberId,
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

  const togglePlanActive = useCallback((id: string) => {
    trainingStore.set((cur) => ({
      ...cur,
      plan: cur.plan.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    }));
  }, []);

  const applyTemplate = useCallback((template: StarterTemplateId, memberId?: string) => {
    trainingStore.set((cur) => ({
      ...cur,
      plan: [...cur.plan, ...buildStarterPlan(template, memberId)],
    }));
  }, []);

  const completeWorkout = useCallback((item: WorkoutPlanItem, ymd: string) => {
    let saved: WorkoutLog | undefined;
    trainingStore.set((cur) => {
      const visible = participantTraining(cur, miniAppsStore.get().builtInMembers?.training);
      if (!visible.plan.includes(item) || !item.active || ymd > dayKey(new Date()) || plannedLog(cur.logs, item, ymd)) return cur;
      const log: WorkoutLog = {
        id: uid(),
        date: ymd,
        planId: item.id,
        title: item.title,
        category: item.category,
        durationMin: item.durationMin,
        feeling: 'good',
        memberId: item.memberId,
        loggedAt: Date.now(),
      };
      saved = log;
      return { ...cur, logs: [...cur.logs, log] };
    });
    return saved;
  }, []);

  const addQuickLog = useCallback((log: Omit<WorkoutLog, 'id' | 'loggedAt'>) => {
    trainingStore.set((cur) => ({
      ...cur,
      logs: [...cur.logs, { ...log, id: uid(), loggedAt: Date.now() }],
    }));
  }, []);

  const removeLog = useCallback((id: string) => {
    trainingStore.set((cur) => ({ ...cur, logs: cur.logs.filter((l) => l.id !== id) }));
  }, []);

  const upsertWeight = useCallback((entry: WeightEntry) => {
    trainingStore.set((cur) => {
      const clean = sanitizeWeight(entry);
      if (!clean) return cur;
      const rest = cur.weights.filter((w) => !(w.date === clean.date && (w.memberId ?? '') === (clean.memberId ?? '')));
      const previous = cur.weights.find((w) => w.date === clean.date && w.memberId === clean.memberId);
      return { ...cur, weights: [...rest, { ...previous, ...clean }].sort((a, b) => a.date.localeCompare(b.date)) };
    });
  }, []);

  const removeWeight = useCallback((date: string, memberId?: string) => {
    trainingStore.set((cur) => ({
      ...cur,
      weights: cur.weights.filter((w) => !(w.date === date && (w.memberId ?? '') === (memberId ?? ''))),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<TrainingSettings>) => {
    trainingSettingsStore.set((cur) => sanitizeTrainingSettings({ ...cur, ...patch }));
  }, []);

  const setFeatureEnabled = useCallback((id: TrainingFeatureId, enabled: boolean) => {
    if (isBasicTrainingFeature(id)) return;
    trainingSettingsStore.set((cur) =>
      sanitizeTrainingSettings({
        ...cur,
        enabledFeatures: { ...normalizeTrainingEnabledFeatures(cur.enabledFeatures), [id]: enabled },
      }),
    );
  }, []);

  const moveFeatureInOrder = useCallback((id: TrainingFeatureId, by: -1 | 1) => {
    trainingSettingsStore.set((cur) => {
      const next = reorderFeatureBy(trainingFeatureOrderOf(cur), id, by);
      return next ? sanitizeTrainingSettings({ ...cur, featureOrder: next }) : cur;
    });
  }, []);

  const moveFeatureToIndex = useCallback((id: TrainingFeatureId, toIndex: number) => {
    trainingSettingsStore.set((cur) => {
      const next = reorderFeatureToIndex(trainingFeatureOrderOf(cur), id, toIndex);
      return next ? sanitizeTrainingSettings({ ...cur, featureOrder: next }) : cur;
    });
  }, []);

  return {
    state,
    settings,
    upsertPlanItem,
    removePlanItem,
    togglePlanActive,
    applyTemplate,
    completeWorkout,
    addQuickLog,
    removeLog,
    upsertWeight,
    removeWeight,
    updateSettings,
    setFeatureEnabled,
    moveFeatureInOrder,
    moveFeatureToIndex,
  };
}

/* ----------------------------------------------------- Calendar provider */

export function expandTrainingEvents(state: TrainingState, settings: TrainingSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const active = state.plan.filter((p) => p.active);
  if (active.length === 0) return [];
  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const out: CalEvent[] = [];

  for (let d = new Date(start); d < end; d = addDays(d, 1)) {
    const wd = d.getDay();
    const ymd = dayKey(d);
    for (const item of active) {
      if (item.weekday !== wd) continue;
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
