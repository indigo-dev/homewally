import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, parseYmd, startOfDay } from './dates';
export { parseYmd };
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

const KEY = 'fc.cleaning';
const SETTINGS_KEY = 'fc.cleaning.settings';

export const CLEANING_ICONS = [
  'bath',
  'kitchen',
  'vacuum',
  'trash',
  'dishes',
  'hallway',
  'kidsroom',
  'plants',
  'laundry',
  'living',
] as const;
export type CleaningIconId = (typeof CLEANING_ICONS)[number];

export const CLEANING_ICON_COLORS: Record<CleaningIconId, string> = {
  bath: '#0ea5e9',
  kitchen: '#f97316',
  vacuum: '#8b5cf6',
  trash: '#64748b',
  dishes: '#06b6d4',
  hallway: '#f59e0b',
  kidsroom: '#10b981',
  plants: '#22c55e',
  laundry: '#6366f1',
  living: '#ec4899',
};

export const CLEANING_FREQUENCIES = ['daily', 'every3days', 'weekly', 'biweekly', 'monthly'] as const;
export type CleaningFrequency = (typeof CLEANING_FREQUENCIES)[number];

/** Per-task responsibility mode: fixed person, rotating pool, or open/unassigned. */
export const CLEANING_TASK_ASSIGN_MODES = ['fixed', 'rotation', 'open'] as const;
export type CleaningTaskAssignMode = (typeof CLEANING_TASK_ASSIGN_MODES)[number];

/** Global rotation tie-breaker when `fairnessEnabled` is active. */
export type CleaningAssignMode = 'rotation' | 'fairness';

export interface CleaningTask {
  id: string;
  title: string;
  icon: CleaningIconId;
  color: string;
  /** Effort weight 1..5 used when fairness & points mode is enabled */
  points: number;
  frequency: CleaningFrequency;
  /** Optional preferred weekday (0 = Sun .. 6 = Sat) for weekly / biweekly chores */
  weekday?: number;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  /** Whether this task stays with one person, rotates across a group, or stays open */
  taskAssign: CleaningTaskAssignMode;
  /** Currently responsible household memberId (undefined for open tasks) */
  assigneeId?: string;
  /** One cycle only. null explicitly opens this cycle to everyone. */
  substituteId?: string | null;
  undoLogId?: string;
  /** Ordered rotation queue of memberIds (falls back to all active scoped members when empty) */
  rotationOrder: string[];
  /** Optional sub-checklist items (e.g. sink, mirror, shower, floor) */
  steps: string[];
  /** Indices of steps ticked off for the current cycle */
  stepsDone: number[];
  notes?: string;
  active: boolean;
  createdAt: number;
}

export interface CleaningLog {
  id: string;
  taskId: string;
  taskTitle: string;
  icon: CleaningIconId;
  color: string;
  memberId: string;
  points: number;
  /** YYYY-MM-DD */
  date: string;
  completedAt: number;
  /** Previous dueDate & assigneeId stored so an accidental check-off can be cleanly undone */
  prevDueDate?: string;
  prevAssigneeId?: string;
  prevSubstituteId?: string | null;
  prevStepsDone?: number[];
}

export interface CleaningState {
  tasks: CleaningTask[];
  logs: CleaningLog[];
}

export interface CleaningSettings {
  /** Optional points & fairness scoring mode (off by default for a calm family start) */
  fairnessEnabled: boolean;
  /** Rotation strategy used when `fairnessEnabled` is on */
  assignMode: CleaningAssignMode;
  /** Window in days used to calculate fairness leaderboard (30 or 90, 0 = all time) */
  fairnessWindowDays: 30 | 90 | 0;
  /** Show due cleaning chores in the main calendar */
  showInCalendar: boolean;
}

const ICON_SET = new Set<string>(CLEANING_ICONS);
const FREQ_SET = new Set<string>(CLEANING_FREQUENCIES);
const TASK_ASSIGN_SET = new Set<string>(CLEANING_TASK_ASSIGN_MODES);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function defaultCleaningState(): CleaningState {
  return { tasks: [], logs: [] };
}

export function defaultCleaningSettings(): CleaningSettings {
  return {
    fairnessEnabled: false,
    assignMode: 'fairness',
    fairnessWindowDays: 30,
    showInCalendar: true,
  };
}

export function frequencyDays(freq: CleaningFrequency): number {
  switch (freq) {
    case 'daily':
      return 1;
    case 'every3days':
      return 3;
    case 'weekly':
      return 7;
    case 'biweekly':
      return 14;
    case 'monthly':
      return 30;
  }
}

export function supportsWeekday(freq: CleaningFrequency): boolean {
  return freq === 'weekly' || freq === 'biweekly';
}

export function validCleaningDate(value: string) {
  return YMD_RE.test(value) && dayKey(parseYmd(value)) === value;
}

export function cleaningMembers<T extends { id: string }>(members: readonly T[], allowed?: readonly string[]) {
  return members.filter((m) => !allowed || allowed.includes(m.id));
}

export function cleaningAssignee(task: CleaningTask) {
  return task.substituteId === undefined ? task.assigneeId : (task.substituteId ?? undefined);
}

export function orderedCleaningTasks(tasks: readonly CleaningTask[], today: Date) {
  return tasks
    .filter((task) => task.active)
    .map((task) => ({ task, days: daysUntilDue(task.dueDate, today) }))
    .sort((a, b) => a.days - b.days || a.task.title.localeCompare(b.task.title));
}

export function retainedSteps(task: CleaningTask, steps: string[]) {
  if (steps.length === task.steps.length && steps.every((s, i) => s === task.steps[i])) return task.stepsDone;
  return steps.flatMap((s, i) => {
    const old = task.steps.indexOf(s);
    return old >= 0 && old === task.steps.lastIndexOf(s) && steps.indexOf(s) === steps.lastIndexOf(s) && task.stepsDone.includes(old)
      ? [i]
      : [];
  });
}

function substitute(value: unknown) {
  return value === null || (typeof value === 'string' && value) ? value : undefined;
}

/** Returns the next YYYY-MM-DD date matching `weekday` (0=Sun..6=Sat), including today when `allowToday` is true. */
export function nextDateForWeekday(weekday: number, today = new Date(), allowToday = true): string {
  const base = startOfDay(today);
  const w = ((Math.round(weekday) % 7) + 7) % 7;
  let delta = (w - base.getDay() + 7) % 7;
  if (!allowToday && delta === 0) delta = 7;
  return dayKey(addDays(base, delta));
}

/** Computes the next due date after completing a task today, honoring optional pinned weekdays for weekly/biweekly chores. */
export function computeNextDueDate(frequency: CleaningFrequency, weekday: number | undefined, today = new Date()): string {
  const base = startOfDay(today);
  if (supportsWeekday(frequency) && typeof weekday === 'number' && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6) {
    const delta = (weekday - base.getDay() + 7) % 7 || 7;
    const extra = frequency === 'biweekly' ? 7 : 0;
    return dayKey(addDays(base, delta + extra));
  }
  return dayKey(addDays(base, frequencyDays(frequency)));
}

function normalizeIcon(raw: unknown): CleaningIconId {
  if (typeof raw === 'string' && ICON_SET.has(raw)) return raw as CleaningIconId;
  if (raw === 'shopping') return 'hallway';
  return 'kitchen';
}

export function sanitizeCleaningTask(raw: unknown): CleaningTask | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const icon = normalizeIcon(raw.icon);
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : CLEANING_ICON_COLORS[icon];
  const points = typeof raw.points === 'number' && Number.isFinite(raw.points) ? Math.max(1, Math.min(5, Math.round(raw.points))) : 2;
  const frequency: CleaningFrequency =
    typeof raw.frequency === 'string' && FREQ_SET.has(raw.frequency) ? (raw.frequency as CleaningFrequency) : 'weekly';
  const weekday =
    supportsWeekday(frequency) && typeof raw.weekday === 'number' && Number.isInteger(raw.weekday) && raw.weekday >= 0 && raw.weekday <= 6
      ? raw.weekday
      : undefined;
  const dueDate = typeof raw.dueDate === 'string' && validCleaningDate(raw.dueDate) ? raw.dueDate : dayKey(new Date());
  const rotationOrder = Array.isArray(raw.rotationOrder)
    ? [...new Set(raw.rotationOrder.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const assigneeId = typeof raw.assigneeId === 'string' && raw.assigneeId ? raw.assigneeId : undefined;
  const taskAssign: CleaningTaskAssignMode =
    typeof raw.taskAssign === 'string' && TASK_ASSIGN_SET.has(raw.taskAssign)
      ? (raw.taskAssign as CleaningTaskAssignMode)
      : assigneeId
        ? 'rotation'
        : 'open';
  const steps = Array.isArray(raw.steps) ? raw.steps.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean) : [];
  const stepsDone = Array.isArray(raw.stepsDone)
    ? [...new Set(raw.stepsDone.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < steps.length))]
    : [];
  return {
    id: raw.id,
    title,
    icon,
    color,
    points,
    frequency,
    weekday,
    dueDate,
    taskAssign,
    assigneeId: taskAssign === 'open' ? undefined : assigneeId,
    substituteId: substitute(raw.substituteId),
    undoLogId: typeof raw.undoLogId === 'string' ? raw.undoLogId : undefined,
    rotationOrder,
    steps,
    stepsDone,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    active: raw.active !== false,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export function sanitizeCleaningLog(raw: unknown): CleaningLog | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const taskId = typeof raw.taskId === 'string' ? raw.taskId : '';
  const taskTitle = typeof raw.taskTitle === 'string' ? raw.taskTitle.trim() : '';
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!taskId || !taskTitle || !memberId || !date) return null;
  const icon = normalizeIcon(raw.icon);
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : CLEANING_ICON_COLORS[icon];
  const points = typeof raw.points === 'number' && Number.isFinite(raw.points) ? Math.max(1, Math.min(5, Math.round(raw.points))) : 1;
  return {
    id: raw.id,
    taskId,
    taskTitle,
    icon,
    color,
    memberId,
    points,
    date,
    completedAt: typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) ? raw.completedAt : Date.now(),
    prevDueDate: typeof raw.prevDueDate === 'string' && YMD_RE.test(raw.prevDueDate) ? raw.prevDueDate : undefined,
    prevAssigneeId: typeof raw.prevAssigneeId === 'string' && raw.prevAssigneeId ? raw.prevAssigneeId : undefined,
    prevSubstituteId: substitute(raw.prevSubstituteId),
    prevStepsDone: Array.isArray(raw.prevStepsDone)
      ? raw.prevStepsDone.filter((n): n is number => Number.isInteger(n) && n >= 0)
      : undefined,
  };
}

export function parseCleaningState(raw: unknown): CleaningState {
  if (!isRecord(raw)) return defaultCleaningState();
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(sanitizeCleaningTask).filter((x): x is CleaningTask => !!x) : [];
  const logs = Array.isArray(raw.logs) ? raw.logs.map(sanitizeCleaningLog).filter((x): x is CleaningLog => !!x) : [];
  return { tasks, logs };
}

export function parseCleaningSettings(raw: unknown): CleaningSettings {
  const def = defaultCleaningSettings();
  if (!isRecord(raw)) return def;
  const fairnessEnabled = typeof raw.fairnessEnabled === 'boolean' ? raw.fairnessEnabled : def.fairnessEnabled;
  const assignMode: CleaningAssignMode = raw.assignMode === 'rotation' ? 'rotation' : 'fairness';
  const fairnessWindowDays: 30 | 90 | 0 = raw.fairnessWindowDays === 90 ? 90 : raw.fairnessWindowDays === 0 ? 0 : 30;
  const showInCalendar = typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar;
  return { fairnessEnabled, assignMode, fairnessWindowDays, showInCalendar };
}

export const cleaningStore = persisted<CleaningState>(KEY, parseCleaningState);
export const cleaningSettingsStore = persisted<CleaningSettings>(SETTINGS_KEY, parseCleaningSettings);

/* ------------------------------------------------------------------ Fairness & Rotation Engine */

export interface MemberFairnessRow {
  memberId: string;
  points: number;
  count: number;
  /** Delta vs household average points (+ means above avg, - means below avg) */
  deltaFromAvg: number;
  /** 0..100 visual bar width relative to max points in household */
  barPct: number;
  status: 'leader' | 'balanced' | 'next';
}

export interface FairnessReport {
  /** 0..100 how evenly effort is distributed across members (100 = perfectly balanced) */
  balancePct: number;
  avgPoints: number;
  totalPoints: number;
  totalCount: number;
  rows: MemberFairnessRow[];
  /** Member with the fewest points in the window (recommended next assignee) */
  nextRecommendedId?: string;
}

export function logsInWindow(logs: readonly CleaningLog[], windowDays: 30 | 90 | 0, today = new Date()): CleaningLog[] {
  const cutoff = windowDays ? dayKey(addDays(startOfDay(today), 1 - windowDays)) : '';
  const end = dayKey(today);
  return logs.filter((l) => l.date >= cutoff && l.date <= end);
}

/**
 * Computes transparent fairness metrics for all active household members.
 * Uses points (effort-weighted) within the configured rolling window (30d / 90d / all).
 */
export function computeFairness(
  logs: readonly CleaningLog[],
  memberIds: readonly string[],
  windowDays: 30 | 90 | 0 = 30,
  today = new Date(),
): FairnessReport {
  if (memberIds.length === 0) {
    return { balancePct: 100, avgPoints: 0, totalPoints: 0, totalCount: 0, rows: [] };
  }
  const relevant = logsInWindow(logs, windowDays, today);
  const ptsMap = new Map<string, number>();
  const cntMap = new Map<string, number>();
  for (const id of memberIds) {
    ptsMap.set(id, 0);
    cntMap.set(id, 0);
  }
  for (const log of relevant) {
    if (!ptsMap.has(log.memberId)) continue;
    ptsMap.set(log.memberId, (ptsMap.get(log.memberId) ?? 0) + log.points);
    cntMap.set(log.memberId, (cntMap.get(log.memberId) ?? 0) + 1);
  }

  const totalPoints = [...ptsMap.values()].reduce((a, b) => a + b, 0);
  const totalCount = [...cntMap.values()].reduce((a, b) => a + b, 0);
  const avgPoints = Math.round((totalPoints / memberIds.length) * 10) / 10;
  const maxPts = Math.max(1, ...ptsMap.values());
  const minPts = Math.min(...ptsMap.values());

  let balancePct = 100;
  if (totalPoints > 0 && memberIds.length > 1) {
    const meanAbsDev = memberIds.reduce((sum, id) => sum + Math.abs((ptsMap.get(id) ?? 0) - avgPoints), 0) / memberIds.length;
    balancePct = Math.max(0, Math.min(100, Math.round((1 - meanAbsDev / Math.max(1, avgPoints)) * 100)));
  }

  const rows: MemberFairnessRow[] = memberIds
    .map((memberId) => {
      const points = ptsMap.get(memberId) ?? 0;
      const count = cntMap.get(memberId) ?? 0;
      const deltaFromAvg = Math.round((points - avgPoints) * 10) / 10;
      const barPct = totalPoints === 0 ? 0 : Math.round((points / maxPts) * 100);
      const status: MemberFairnessRow['status'] =
        totalPoints === 0
          ? 'balanced'
          : points === maxPts && points > minPts
            ? 'leader'
            : points === minPts && maxPts - minPts >= 2
              ? 'next'
              : 'balanced';
      return { memberId, points, count, deltaFromAvg, barPct, status };
    })
    .sort((a, b) => b.points - a.points || b.count - a.count);

  const lowest = [...rows].sort((a, b) => a.points - b.points || a.count - b.count)[0];
  return {
    balancePct,
    avgPoints,
    totalPoints,
    totalCount,
    rows,
    nextRecommendedId: lowest?.memberId,
  };
}

/** Picks the next household member after `completedByMemberId` finishes a task. */
export function pickNextAssignee(
  task: Pick<CleaningTask, 'taskAssign' | 'rotationOrder' | 'assigneeId'>,
  activeMemberIds: readonly string[],
  settings: Pick<CleaningSettings, 'fairnessEnabled' | 'assignMode' | 'fairnessWindowDays'>,
  logs: readonly CleaningLog[],
  completedByMemberId: string,
  today = new Date(),
): string | undefined {
  if (task.taskAssign === 'open') return undefined;
  if (task.taskAssign === 'fixed') return task.assigneeId;

  const pool = task.rotationOrder.length > 0 ? task.rotationOrder.filter((id) => activeMemberIds.includes(id)) : [...activeMemberIds];
  if (pool.length === 0) return undefined;
  if (pool.length === 1) return pool[0];

  const useFairness = settings.fairnessEnabled && settings.assignMode === 'fairness';
  if (!useFairness) {
    const idx = pool.indexOf(task.assigneeId ?? completedByMemberId);
    return pool[(idx + 1) % pool.length];
  }

  const report = computeFairness(logs, pool, settings.fairnessWindowDays, today);
  const candidates = [...report.rows].sort((a, b) => a.points - b.points || a.count - b.count);
  const different = candidates.find((c) => c.memberId !== completedByMemberId);
  return (different ?? candidates[0])?.memberId;
}

export function daysUntilDue(dueDate: string, today = new Date()): number {
  return Math.round((startOfDay(parseYmd(dueDate)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

export interface CleaningMetrics {
  total: number;
  overdueCount: number;
  dueTodayCount: number;
  dueSoonCount: number;
  onTrackCount: number;
  openCount: number;
  fulfillmentPct: number;
}

export function computeCleaningMetrics(tasks: readonly CleaningTask[], memberIds: readonly string[], today = new Date()): CleaningMetrics {
  const active = tasks.filter((x) => x.active);
  const resSet = new Set(memberIds);
  let overdueCount = 0;
  let dueTodayCount = 0;
  let dueSoonCount = 0;
  let openCount = 0;
  for (const task of active) {
    const days = daysUntilDue(task.dueDate, today);
    if (days < 0) overdueCount++;
    else if (days === 0) {
      dueTodayCount++;
      dueSoonCount++;
    } else if (days <= 1) dueSoonCount++;
    const id = cleaningAssignee(task);
    if (!id || !resSet.has(id)) openCount++;
  }
  const onTrackCount = active.length - overdueCount;
  const fulfillmentPct = active.length === 0 ? 100 : Math.round((onTrackCount / active.length) * 100);
  return { total: active.length, overdueCount, dueTodayCount, dueSoonCount, onTrackCount, openCount, fulfillmentPct };
}

/* ------------------------------------------------------------------ Voice Lookup */

function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Finds the best matching active cleaning task for a voice query (e.g. "Küche", "Bad putzen", "vacuum"). */
export function findCleaningTaskByQuery(tasks: readonly CleaningTask[], query: string): CleaningTask | null {
  const q = normText(query);
  if (!q) return null;
  const active = tasks.filter((x) => x.active);
  if (active.length === 0) return null;

  const exact = active.find((x) => normText(x.title) === q);
  if (exact) return exact;

  const contains = active.find((x) => {
    const n = normText(x.title);
    return n.includes(q) || q.includes(n);
  });
  if (contains) return contains;

  const qTokens = q.split(' ').filter((w) => w.length >= 3);
  if (qTokens.length === 0) return null;
  let best: { task: CleaningTask; score: number } | null = null;
  for (const task of active) {
    const tNorm = normText(task.title);
    const tTokens = tNorm.split(' ');
    let score = 0;
    for (const qt of qTokens) {
      if (tTokens.some((tt) => tt === qt)) score += 3;
      else if (tTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))) score += 2;
      else if (tNorm.includes(qt)) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { task, score };
  }
  return best?.task ?? null;
}

/* ------------------------------------------------------------------ Starter Kit & Mutations */

export function newCleaningTask(assigneeId?: string, today = new Date()): CleaningTask {
  return {
    id: uid(),
    title: '',
    icon: 'kitchen',
    color: CLEANING_ICON_COLORS.kitchen,
    points: 2,
    frequency: 'weekly',
    dueDate: dayKey(addDays(startOfDay(today), 1)),
    taskAssign: assigneeId ? 'rotation' : 'open',
    assigneeId,
    rotationOrder: [],
    steps: [],
    stepsDone: [],
    active: true,
    createdAt: Date.now(),
  };
}

/** Seeds a family-friendly cleaning plan distributed cleanly across household members. */
export function seedCleaningStarter(memberIds: readonly string[], lang = getLanguage(), today = new Date()): void {
  const isDe = lang === 'de';
  const base = startOfDay(today);
  const pick = (i: number) => (memberIds.length > 0 ? memberIds[i % memberIds.length] : undefined);
  const order = [...memberIds];

  const starterTasks: CleaningTask[] = [
    {
      id: uid(),
      title: isDe ? 'Küche & Arbeitsflächen' : 'Kitchen & counters',
      icon: 'kitchen',
      color: CLEANING_ICON_COLORS.kitchen,
      points: 3,
      frequency: 'weekly',
      weekday: 6, // Saturday
      dueDate: dayKey(base),
      taskAssign: memberIds.length > 1 ? 'rotation' : memberIds.length === 1 ? 'fixed' : 'open',
      assigneeId: pick(0),
      rotationOrder: order,
      steps: isDe
        ? ['Arbeitsflächen & Herd abwischen', 'Spüle & Wasserhahn polieren', 'Kühlschrank kurz prüfen']
        : ['Wipe counters & stovetop', 'Clean sink & faucet', 'Quick fridge check'],
      stepsDone: [],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: uid(),
      title: isDe ? 'Bad & WC putzen' : 'Bathroom & WC',
      icon: 'bath',
      color: CLEANING_ICON_COLORS.bath,
      points: 4,
      frequency: 'weekly',
      weekday: 6,
      dueDate: dayKey(addDays(base, 2)),
      taskAssign: memberIds.length > 1 ? 'rotation' : memberIds.length === 1 ? 'fixed' : 'open',
      assigneeId: pick(1),
      rotationOrder: order,
      steps: isDe
        ? ['Waschbecken & Spiegel', 'Dusche / Wanne & WC', 'Boden wischen & Handtücher wechseln']
        : ['Sink & mirror', 'Shower / tub & toilet', 'Mop floor & swap towels'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 1,
    },
    {
      id: uid(),
      title: isDe ? 'Staubsaugen & Flur' : 'Vacuum & hallway',
      icon: 'vacuum',
      color: CLEANING_ICON_COLORS.vacuum,
      points: 2,
      frequency: 'weekly',
      weekday: 3, // Wednesday
      dueDate: dayKey(addDays(base, 3)),
      taskAssign: memberIds.length > 1 ? 'rotation' : memberIds.length === 1 ? 'fixed' : 'open',
      assigneeId: pick(2),
      rotationOrder: order,
      steps: isDe ? ['Wohnbereich & Flur saugen', 'Boden feucht wischen'] : ['Vacuum living area & hallway', 'Damp-mop floor'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 2,
    },
    {
      id: uid(),
      title: isDe ? 'Müll & Pfand wegbringen' : 'Take out trash & recycling',
      icon: 'trash',
      color: CLEANING_ICON_COLORS.trash,
      points: 1,
      frequency: 'every3days',
      dueDate: dayKey(addDays(base, 1)),
      taskAssign: memberIds.length > 1 ? 'rotation' : memberIds.length === 1 ? 'fixed' : 'open',
      assigneeId: pick(3),
      rotationOrder: order,
      steps: isDe ? ['Restmüll, Gelber Sack & Papier', 'Neue Beutel einlegen'] : ['Trash, recycling & paper', 'Insert fresh liners'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 3,
    },
    {
      id: uid(),
      title: isDe ? 'Spülmaschine ausräumen' : 'Empty dishwasher',
      icon: 'dishes',
      color: CLEANING_ICON_COLORS.dishes,
      points: 1,
      frequency: 'daily',
      dueDate: dayKey(base),
      taskAssign: 'open',
      assigneeId: undefined,
      rotationOrder: [],
      steps: [],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 4,
    },
    {
      id: uid(),
      title: isDe ? 'Zimmer aufräumen' : 'Tidy rooms',
      icon: 'kidsroom',
      color: CLEANING_ICON_COLORS.kidsroom,
      points: 2,
      frequency: 'weekly',
      weekday: 0, // Sunday
      dueDate: dayKey(addDays(base, 4)),
      taskAssign: memberIds.length > 0 ? 'fixed' : 'open',
      assigneeId: pick(2),
      rotationOrder: [],
      steps: isDe ? ['Schreibtisch & Boden freiräumen', 'Wäsche in den Korb'] : ['Clear desk & floor', 'Put laundry in basket'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 5,
    },
  ];

  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.length > 0 ? cur.tasks : starterTasks,
  }));
}

export function upsertCleaningTask(task: CleaningTask): void {
  const weekday =
    supportsWeekday(task.frequency) &&
    typeof task.weekday === 'number' &&
    Number.isInteger(task.weekday) &&
    task.weekday >= 0 &&
    task.weekday <= 6
      ? task.weekday
      : undefined;
  const clean: CleaningTask = {
    ...task,
    undoLogId: undefined,
    title: task.title.trim(),
    weekday,
    assigneeId: task.taskAssign === 'open' ? undefined : task.assigneeId || undefined,
    rotationOrder: task.taskAssign === 'rotation' ? [...new Set(task.rotationOrder.filter(Boolean))] : [],
    notes: task.notes?.trim() || undefined,
    steps: task.steps.map((s) => s.trim()).filter(Boolean),
    points: Math.max(1, Math.min(5, Math.round(task.points))),
  };
  if (!clean.title || !validCleaningDate(clean.dueDate)) throw new Error('Invalid cleaning task');
  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.some((x) => x.id === clean.id) ? cur.tasks.map((x) => (x.id === clean.id ? clean : x)) : [...cur.tasks, clean],
  }));
}

export function removeCleaningTask(id: string): void {
  cleaningStore.set((cur) => ({ ...cur, tasks: cur.tasks.filter((x) => x.id !== id) }));
}

export function toggleCleaningTaskStep(taskId: string, stepIndex: number): boolean {
  let nextDone = false;
  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((task) => {
      if (task.id !== taskId) return task;
      const has = task.stepsDone.includes(stepIndex);
      nextDone = !has;
      return {
        ...task,
        undoLogId: undefined,
        stepsDone: has ? task.stepsDone.filter((i) => i !== stepIndex) : [...task.stepsDone, stepIndex].sort((a, b) => a - b),
      };
    }),
  }));
  return nextDone;
}

/**
 * Completes a cleaning chore, logs the completion (for history & optional fairness),
 * advances dueDate (honoring pinned weekday if set), resets sub-steps, and advances assignee.
 */
export function cleaningCycle(
  task: CleaningTask,
  completedByMemberId: string,
  activeMemberIds: readonly string[],
  today: Date,
  settings: CleaningSettings,
  logs: CleaningLog[],
) {
  const entry: CleaningLog = {
    id: '',
    taskId: task.id,
    taskTitle: task.title,
    icon: task.icon,
    color: task.color,
    memberId: completedByMemberId,
    points: task.points,
    date: dayKey(today),
    completedAt: today.getTime(),
    prevDueDate: task.dueDate,
    prevAssigneeId: task.assigneeId,
    prevSubstituteId: task.substituteId,
    prevStepsDone: task.stepsDone,
  };
  const nextLogs = [entry, ...[...logs].sort((a, b) => b.completedAt - a.completedAt).slice(0, 249)];
  const assigneeId = pickNextAssignee(task, activeMemberIds, settings, nextLogs, completedByMemberId, today);
  const dueDate = computeNextDueDate(task.frequency, task.weekday, today);
  return { entry, nextLogs, assigneeId, dueDate };
}

export function completeCleaningTask(
  taskId: string,
  completedByMemberId: string,
  activeMemberIds: readonly string[],
  today = new Date(),
  expected?: CleaningTask,
): CleaningLog | null {
  const cur = cleaningStore.get();
  const settings = cleaningSettingsStore.get();
  const task = cur.tasks.find((x) => x.id === taskId);
  if (!task?.active || (expected && expected !== task) || !validCleaningDate(task.dueDate)) return null;
  if (activeMemberIds.length ? !activeMemberIds.includes(completedByMemberId) : completedByMemberId !== 'household') return null;
  if (cur.logs.some((l) => l.taskId === taskId && l.date === dayKey(today))) return null;
  const { entry, nextLogs, assigneeId, dueDate } = cleaningCycle(task, completedByMemberId, activeMemberIds, today, settings, cur.logs);
  entry.id = uid();
  entry.completedAt = Date.now();

  cleaningStore.set({
    ...cur,
    logs: nextLogs,
    tasks: cur.tasks.map((x) =>
      x.id === taskId ? { ...x, dueDate, assigneeId, substituteId: undefined, undoLogId: entry.id, stepsDone: [] } : x,
    ),
  });
  return entry;
}

export function canUndoCleaning(state: CleaningState, log: CleaningLog) {
  return (
    !!log.prevDueDate &&
    validCleaningDate(log.prevDueDate) &&
    !!log.prevStepsDone &&
    state.tasks.some((task) => task.id === log.taskId && task.undoLogId === log.id) &&
    !state.logs.some((l) => l.taskId === log.taskId && l.id !== log.id && l.completedAt >= log.completedAt)
  );
}

export function undoCleaningLog(logId: string) {
  const cur = cleaningStore.get();
  const log = cur.logs.find((l) => l.id === logId);
  if (!log || !canUndoCleaning(cur, log) || !log.prevDueDate || !log.prevStepsDone) return false;
  const { prevDueDate: dueDate, prevStepsDone: stepsDone } = log;
  cleaningStore.set({
    ...cur,
    logs: cur.logs.filter((l) => l.id !== logId),
    tasks: cur.tasks.map((task) =>
      task.id === log.taskId
        ? { ...task, dueDate, stepsDone, assigneeId: log.prevAssigneeId, substituteId: log.prevSubstituteId, undoLogId: undefined }
        : task,
    ),
  });
  return true;
}

export function changeCleaningCycle(
  expected: CleaningTask,
  patch: Pick<CleaningTask, 'substituteId'> | Pick<CleaningTask, 'dueDate'> | Pick<CleaningTask, 'active'>,
) {
  const state = cleaningStore.get();
  if (!state.tasks.includes(expected) || ('dueDate' in patch && !validCleaningDate(patch.dueDate))) return;
  const next = { ...expected, ...patch, undoLogId: undefined };
  cleaningStore.set({ ...state, tasks: state.tasks.map((t) => (t === expected ? next : t)) });
  return () => {
    const current = cleaningStore.get();
    if (!current.tasks.includes(next)) return false;
    cleaningStore.set({ ...current, tasks: current.tasks.map((t) => (t === next ? expected : t)) });
    return true;
  };
}

/** Reassigns a task to another member (or `undefined` for open) without affecting fairness history. */
export function reassignCleaningTask(taskId: string, nextMemberId?: string): void {
  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((task) => {
      if (task.id !== taskId) return task;
      if (!nextMemberId) return { ...task, taskAssign: 'open', assigneeId: undefined, substituteId: undefined, undoLogId: undefined };
      return {
        ...task,
        taskAssign: task.taskAssign === 'open' ? 'fixed' : task.taskAssign,
        assigneeId: nextMemberId,
        undoLogId: undefined,
        substituteId: undefined,
      };
    }),
  }));
}

export function snoozeCleaningTask(taskId: string, days = 1): void {
  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((t) =>
      t.id === taskId ? { ...t, undoLogId: undefined, dueDate: dayKey(addDays(parseYmd(t.dueDate), days)) } : t,
    ),
  }));
}

export function updateCleaningSettings(patch: Partial<CleaningSettings>): void {
  cleaningSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function pruneCleaningMember(memberId: string): void {
  cleaningStore.set((cur) => {
    const removedLogIds = new Set(cur.logs.filter((l) => l.memberId === memberId).map((l) => l.id));
    return {
      ...cur,
      tasks: cur.tasks.map((task) => ({
        ...task,
        assigneeId: task.assigneeId === memberId ? undefined : task.assigneeId,
        substituteId: task.substituteId === memberId ? undefined : task.substituteId,
        undoLogId: task.undoLogId && removedLogIds.has(task.undoLogId) ? undefined : task.undoLogId,
        rotationOrder: task.rotationOrder.filter((id) => id !== memberId),
      })),
      logs: cur.logs.filter((l) => l.memberId !== memberId),
    };
  });
}

export function useCleaning() {
  const state = usePersisted(cleaningStore);
  const settings = usePersisted(cleaningSettingsStore);
  return {
    state,
    settings,
    upsertTask: upsertCleaningTask,
    removeTask: removeCleaningTask,
    toggleStep: toggleCleaningTaskStep,
    completeTask: completeCleaningTask,
    undoLog: undoCleaningLog,
    reassignTask: reassignCleaningTask,
    snoozeTask: snoozeCleaningTask,
    updateSettings: updateCleaningSettings,
  };
}

/* ------------------------------------------------------------------ Calendar Integration */

export function expandCleaningEvents(
  state: CleaningState,
  settings: CleaningSettings,
  range: DateRange,
  allowed = miniAppsStore.get().builtInMembers?.cleaning,
): CalEvent[] {
  if (!settings.showInCalendar || allowed?.length === 0) return [];
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const calName = t('titles.cleaning');
  const out: CalEvent[] = [];
  for (const task of state.tasks) {
    if (!task.active || task.dueDate < startKey || task.dueDate >= endKey) continue;
    const start = parseYmd(task.dueDate);
    const id = cleaningAssignee(task);
    out.push({
      key: `cleaning:${task.id}:${task.dueDate}`,
      cleaningTaskId: task.id,
      title: `🧽 ${task.title}`,
      start,
      end: addDays(start, 1),
      allDay: true,
      notes: task.notes,
      calendarName: calName,
      sourceModuleId: 'cleaning',
      memberIds: id && (!allowed || allowed.includes(id)) ? [id] : [],
    });
  }
  return out;
}

let cachedCalState: CleaningState | undefined;
let cachedCalSettings: CleaningSettings | undefined;
let cachedCalSnap: { state: CleaningState; settings: CleaningSettings; allowed?: string[] } | undefined;
function getCalendarSnapshot() {
  const state = cleaningStore.get();
  const settings = cleaningSettingsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.cleaning;
  if (!cachedCalSnap || cachedCalState !== state || cachedCalSettings !== settings || cachedCalSnap.allowed !== allowed) {
    cachedCalState = state;
    cachedCalSettings = settings;
    cachedCalSnap = { state, settings, allowed };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'cleaning',
  subscribe: (fn) => {
    const u1 = cleaningStore.subscribe(fn);
    const u2 = cleaningSettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => expandCleaningEvents(cleaningStore.get(), cleaningSettingsStore.get(), range),
});
