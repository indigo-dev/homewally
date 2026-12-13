import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { registerShoppingCatalogProvider } from '../modules/shoppingProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

const KEY = 'fc.flatshare';
const SETTINGS_KEY = 'fc.flatshare.settings';

export const FLATSHARE_ICONS = [
  'bath',
  'kitchen',
  'vacuum',
  'trash',
  'dishes',
  'hallway',
  'shopping',
  'plants',
  'laundry',
  'living',
] as const;
export type FlatshareIconId = (typeof FLATSHARE_ICONS)[number];

export const FLATSHARE_ICON_COLORS: Record<FlatshareIconId, string> = {
  bath: '#0ea5e9',
  kitchen: '#f97316',
  vacuum: '#8b5cf6',
  trash: '#64748b',
  dishes: '#06b6d4',
  hallway: '#f59e0b',
  shopping: '#10b981',
  plants: '#22c55e',
  laundry: '#6366f1',
  living: '#ec4899',
};

export const FLATSHARE_FREQUENCIES = ['daily', 'every3days', 'weekly', 'biweekly', 'monthly'] as const;
export type FlatshareFrequency = (typeof FLATSHARE_FREQUENCIES)[number];

export type FlatshareAssignMode = 'rotation' | 'fairness';

export type FlatsharePresence = 'home' | 'uni' | 'focus' | 'away' | 'guests';
export const FLATSHARE_PRESENCES: readonly FlatsharePresence[] = ['home', 'uni', 'focus', 'away', 'guests'];

export const FLATSHARE_NOTE_COLORS = ['amber', 'rose', 'sky', 'emerald', 'violet'] as const;
export type FlatshareNoteColor = (typeof FLATSHARE_NOTE_COLORS)[number];

export type FlatshareFeatureId = 'board' | 'cleaning';
export const FLATSHARE_FEATURE_ORDER: readonly FlatshareFeatureId[] = ['board', 'cleaning'];

export interface FlatshareFeatures {
  cleaning: boolean;
}

export interface FlatshareNote {
  id: string;
  text: string;
  color: FlatshareNoteColor;
  authorId?: string;
  pinned?: boolean;
  createdAt: number;
}

export interface FlatshareTask {
  id: string;
  title: string;
  icon: FlatshareIconId;
  color: string;
  /** Effort weight 1..5 used for transparent fairness scoring */
  points: number;
  frequency: FlatshareFrequency;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  /** Currently responsible resident memberId */
  assigneeId?: string;
  /** Ordered rotation queue of memberIds (falls back to all active WG members when empty) */
  rotationOrder: string[];
  /** Optional sub-checklist items (e.g. sink, mirror, shower, floor) */
  steps: string[];
  /** Indices of steps ticked off for the current cycle */
  stepsDone: number[];
  notes?: string;
  active: boolean;
  createdAt: number;
}

export interface FlatshareLog {
  id: string;
  taskId: string;
  taskTitle: string;
  icon: FlatshareIconId;
  color: string;
  memberId: string;
  points: number;
  /** YYYY-MM-DD */
  date: string;
  completedAt: number;
  /** Previous dueDate & assigneeId stored so an accidental check-off can be cleanly undone */
  prevDueDate?: string;
  prevAssigneeId?: string;
}

export interface FlatshareSupply {
  id: string;
  name: string;
  emoji: string;
  status: 'ok' | 'low';
  /** Optional resident who last bought it */
  lastBuyerId?: string;
}

export interface FlatshareRule {
  id: string;
  title: string;
  body: string;
  emoji: string;
}

export interface FlatshareState {
  tasks: FlatshareTask[];
  logs: FlatshareLog[];
  supplies: FlatshareSupply[];
  rules: FlatshareRule[];
  /** Post-it notes pinned on the central WG board */
  notes: FlatshareNote[];
  /** memberId -> current flat presence status */
  presence: Record<string, FlatsharePresence>;
}

export interface FlatshareSettings {
  assignMode: FlatshareAssignMode;
  showInCalendar: boolean;
  /** Window in days used to calculate fairness leaderboard (30 or 90, 0 = all time) */
  fairnessWindowDays: 30 | 90 | 0;
  /** Modular Wapp features (`board` is Basic and always on) */
  features: FlatshareFeatures;
  /** Order of enabled views; first enabled entry is the start view */
  featureOrder: FlatshareFeatureId[];
}

const ICON_SET = new Set<string>(FLATSHARE_ICONS);
const FREQ_SET = new Set<string>(FLATSHARE_FREQUENCIES);
const PRESENCE_SET = new Set<string>(FLATSHARE_PRESENCES);
const NOTE_COLOR_SET = new Set<string>(FLATSHARE_NOTE_COLORS);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function defaultFlatshareState(): FlatshareState {
  return {
    tasks: [],
    logs: [],
    supplies: [],
    rules: [],
    notes: [],
    presence: {},
  };
}

export function defaultFlatshareSettings(): FlatshareSettings {
  return {
    assignMode: 'fairness',
    showInCalendar: true,
    fairnessWindowDays: 30,
    features: { cleaning: true },
    featureOrder: [...FLATSHARE_FEATURE_ORDER],
  };
}

export function isFlatshareFeatureEnabled(settings: FlatshareSettings, id: FlatshareFeatureId): boolean {
  if (id === 'board') return true;
  return settings.features[id];
}

export function enabledFlatshareFeatures(settings: FlatshareSettings): FlatshareFeatureId[] {
  return settings.featureOrder.filter((id) => isFlatshareFeatureEnabled(settings, id));
}

export function defaultFlatshareFeature(settings: FlatshareSettings): FlatshareFeatureId {
  return enabledFlatshareFeatures(settings)[0] ?? 'board';
}

export function frequencyDays(freq: FlatshareFrequency): number {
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

export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function sanitizeTask(raw: unknown): FlatshareTask | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const icon: FlatshareIconId = typeof raw.icon === 'string' && ICON_SET.has(raw.icon) ? (raw.icon as FlatshareIconId) : 'kitchen';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : FLATSHARE_ICON_COLORS[icon];
  const points = typeof raw.points === 'number' && Number.isFinite(raw.points) ? Math.max(1, Math.min(5, Math.round(raw.points))) : 2;
  const frequency: FlatshareFrequency =
    typeof raw.frequency === 'string' && FREQ_SET.has(raw.frequency) ? (raw.frequency as FlatshareFrequency) : 'weekly';
  const dueDate = typeof raw.dueDate === 'string' && YMD_RE.test(raw.dueDate) ? raw.dueDate : dayKey(new Date());
  const rotationOrder = Array.isArray(raw.rotationOrder)
    ? [...new Set(raw.rotationOrder.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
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
    dueDate,
    assigneeId: typeof raw.assigneeId === 'string' && raw.assigneeId ? raw.assigneeId : undefined,
    rotationOrder,
    steps,
    stepsDone,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    active: raw.active !== false,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function sanitizeLog(raw: unknown): FlatshareLog | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const taskId = typeof raw.taskId === 'string' ? raw.taskId : '';
  const taskTitle = typeof raw.taskTitle === 'string' ? raw.taskTitle.trim() : '';
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!taskId || !taskTitle || !memberId || !date) return null;
  const icon: FlatshareIconId = typeof raw.icon === 'string' && ICON_SET.has(raw.icon) ? (raw.icon as FlatshareIconId) : 'kitchen';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color : FLATSHARE_ICON_COLORS[icon];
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
  };
}

function sanitizeSupply(raw: unknown): FlatshareSupply | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  return {
    id: raw.id,
    name,
    emoji: typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim() : '🧴',
    status: raw.status === 'low' ? 'low' : 'ok',
    lastBuyerId: typeof raw.lastBuyerId === 'string' && raw.lastBuyerId ? raw.lastBuyerId : undefined,
  };
}

function sanitizeRule(raw: unknown): FlatshareRule | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  return {
    id: raw.id,
    title,
    body: typeof raw.body === 'string' ? raw.body.trim() : '',
    emoji: typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim() : '📌',
  };
}

function sanitizeNote(raw: unknown): FlatshareNote | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;
  const color: FlatshareNoteColor =
    typeof raw.color === 'string' && NOTE_COLOR_SET.has(raw.color) ? (raw.color as FlatshareNoteColor) : 'amber';
  return {
    id: raw.id,
    text,
    color,
    authorId: typeof raw.authorId === 'string' && raw.authorId ? raw.authorId : undefined,
    pinned: raw.pinned === true,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseState(raw: unknown): FlatshareState {
  if (!isRecord(raw)) return defaultFlatshareState();
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(sanitizeTask).filter((x): x is FlatshareTask => !!x) : [];
  const logs = Array.isArray(raw.logs) ? raw.logs.map(sanitizeLog).filter((x): x is FlatshareLog => !!x) : [];
  const supplies = Array.isArray(raw.supplies) ? raw.supplies.map(sanitizeSupply).filter((x): x is FlatshareSupply => !!x) : [];
  const rules = Array.isArray(raw.rules) ? raw.rules.map(sanitizeRule).filter((x): x is FlatshareRule => !!x) : [];
  const notes = Array.isArray(raw.notes) ? raw.notes.map(sanitizeNote).filter((x): x is FlatshareNote => !!x) : [];
  const presence: Record<string, FlatsharePresence> = {};
  if (isRecord(raw.presence)) {
    for (const [k, v] of Object.entries(raw.presence)) {
      if (k && typeof v === 'string' && PRESENCE_SET.has(v)) presence[k] = v as FlatsharePresence;
    }
  }
  return { tasks, logs, supplies, rules, notes, presence };
}

function parseSettings(raw: unknown): FlatshareSettings {
  const def = defaultFlatshareSettings();
  if (!isRecord(raw)) return def;
  const assignMode: FlatshareAssignMode = raw.assignMode === 'rotation' ? 'rotation' : 'fairness';
  const showInCalendar = typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar;
  const fairnessWindowDays: 30 | 90 | 0 = raw.fairnessWindowDays === 90 ? 90 : raw.fairnessWindowDays === 0 ? 0 : 30;
  const rawFeatures = isRecord(raw.features) ? raw.features : {};
  const features: FlatshareFeatures = {
    cleaning: typeof rawFeatures.cleaning === 'boolean' ? rawFeatures.cleaning : def.features.cleaning,
  };
  const validOrder = new Set<string>(FLATSHARE_FEATURE_ORDER);
  const seen = new Set<FlatshareFeatureId>();
  const featureOrder: FlatshareFeatureId[] = [];
  if (Array.isArray(raw.featureOrder)) {
    for (const id of raw.featureOrder) {
      if (typeof id === 'string' && validOrder.has(id) && !seen.has(id as FlatshareFeatureId)) {
        seen.add(id as FlatshareFeatureId);
        featureOrder.push(id as FlatshareFeatureId);
      }
    }
  }
  for (const id of FLATSHARE_FEATURE_ORDER) {
    if (!seen.has(id)) featureOrder.push(id);
  }
  return { assignMode, showInCalendar, fairnessWindowDays, features, featureOrder };
}

export const flatshareStore = persisted<FlatshareState>(KEY, parseState);
export const flatshareSettingsStore = persisted<FlatshareSettings>(SETTINGS_KEY, parseSettings);

/* ------------------------------------------------------------------ Fairness & Rotation Engine */

export interface MemberFairnessRow {
  memberId: string;
  points: number;
  count: number;
  /** Delta vs WG average points (+ means above avg, - means below avg) */
  deltaFromAvg: number;
  /** 0..100 visual bar width relative to max points in WG */
  barPct: number;
  status: 'leader' | 'balanced' | 'next';
}

export interface FairnessReport {
  /** 0..100 how evenly effort is distributed across residents (100 = perfectly balanced) */
  balancePct: number;
  avgPoints: number;
  totalPoints: number;
  totalCount: number;
  rows: MemberFairnessRow[];
  /** Resident with the fewest points in the window (recommended next assignee) */
  nextRecommendedId?: string;
}

export function logsInWindow(logs: readonly FlatshareLog[], windowDays: 30 | 90 | 0, today = new Date()): FlatshareLog[] {
  if (windowDays === 0) return [...logs];
  const cutoff = dayKey(addDays(startOfDay(today), -windowDays));
  return logs.filter((l) => l.date >= cutoff);
}

/**
 * Computes transparent fairness metrics for all active WG residents.
 * Uses points (effort-weighted) within the configured rolling window (30d / 90d / all).
 */
export function computeFairness(
  logs: readonly FlatshareLog[],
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

  // Balance score: 100 when everyone is equal (or no logs yet); drops smoothly with spread relative to mean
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

/** Picks the next resident after `currentId` completes a task, respecting either strict rotation or fairness score. */
export function pickNextAssignee(
  task: Pick<FlatshareTask, 'rotationOrder' | 'assigneeId'>,
  activeMemberIds: readonly string[],
  mode: FlatshareAssignMode,
  logs: readonly FlatshareLog[],
  windowDays: 30 | 90 | 0,
  completedByMemberId: string,
  today = new Date(),
): string | undefined {
  const pool = task.rotationOrder.length > 0 ? task.rotationOrder.filter((id) => activeMemberIds.includes(id)) : [...activeMemberIds];
  if (pool.length === 0) return undefined;
  if (pool.length === 1) return pool[0];

  if (mode === 'rotation') {
    const idx = pool.indexOf(completedByMemberId);
    return pool[(idx + 1) % pool.length];
  }

  // Fairness mode: pick the resident in `pool` with the lowest points (avoiding assigning the same person twice in a row when possible)
  const report = computeFairness(logs, pool, windowDays, today);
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
  dueSoonCount: number;
  onTrackCount: number;
  openCount: number;
  /** 0..100 share of active chores that are currently on schedule (not overdue) */
  fulfillmentPct: number;
}

/** Computes KPI metrics for the cleaning rota dashboard (fulfillment rate, overdue, due soon, unassigned). */
export function computeCleaningMetrics(
  tasks: readonly FlatshareTask[],
  residentIds: readonly string[],
  today = new Date(),
): CleaningMetrics {
  const active = tasks.filter((t) => t.active);
  const resSet = new Set(residentIds);
  let overdueCount = 0;
  let dueSoonCount = 0;
  let openCount = 0;
  for (const task of active) {
    const days = daysUntilDue(task.dueDate, today);
    if (days < 0) overdueCount++;
    else if (days <= 1) dueSoonCount++;
    if (!task.assigneeId || !resSet.has(task.assigneeId)) openCount++;
  }
  const onTrackCount = active.length - overdueCount;
  const fulfillmentPct = active.length === 0 ? 100 : Math.round((onTrackCount / active.length) * 100);
  return { total: active.length, overdueCount, dueSoonCount, onTrackCount, openCount, fulfillmentPct };
}

/* ------------------------------------------------------------------ Starter Kit & Mutations */

export function newFlatshareTask(assigneeId?: string, today = new Date()): FlatshareTask {
  return {
    id: uid(),
    title: '',
    icon: 'kitchen',
    color: FLATSHARE_ICON_COLORS.kitchen,
    points: 2,
    frequency: 'weekly',
    dueDate: dayKey(addDays(startOfDay(today), 1)),
    assigneeId,
    rotationOrder: [],
    steps: [],
    stepsDone: [],
    active: true,
    createdAt: Date.now(),
  };
}

/** Seeds a ready-to-use WG cleaning plan, shared basics list & house rules distributed fairly across residents. */
export function seedFlatshareStarter(memberIds: readonly string[], lang = getLanguage(), today = new Date()): void {
  const isDe = lang === 'de';
  const base = startOfDay(today);
  const pick = (i: number) => (memberIds.length > 0 ? memberIds[i % memberIds.length] : undefined);
  const order = [...memberIds];

  const starterTasks: FlatshareTask[] = [
    {
      id: uid(),
      title: isDe ? 'Küche & Herd reinigen' : 'Clean kitchen & stove',
      icon: 'kitchen',
      color: FLATSHARE_ICON_COLORS.kitchen,
      points: 3,
      frequency: 'weekly',
      dueDate: dayKey(base),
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
      title: isDe ? 'Bad & WC putzen' : 'Clean bathroom & WC',
      icon: 'bath',
      color: FLATSHARE_ICON_COLORS.bath,
      points: 4,
      frequency: 'weekly',
      dueDate: dayKey(addDays(base, 2)),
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
      title: isDe ? 'Staubsaugen & Flur wischen' : 'Vacuum & mop hallway',
      icon: 'vacuum',
      color: FLATSHARE_ICON_COLORS.vacuum,
      points: 2,
      frequency: 'weekly',
      dueDate: dayKey(addDays(base, 3)),
      assigneeId: pick(2),
      rotationOrder: order,
      steps: isDe ? ['Flur & Wohnbereich saugen', 'Boden feucht wischen'] : ['Vacuum hallway & common room', 'Damp-mop floor'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 2,
    },
    {
      id: uid(),
      title: isDe ? 'Müll & Pfand wegbringen' : 'Take out trash & bottles',
      icon: 'trash',
      color: FLATSHARE_ICON_COLORS.trash,
      points: 1,
      frequency: 'every3days',
      dueDate: dayKey(addDays(base, 1)),
      assigneeId: pick(3),
      rotationOrder: order,
      steps: isDe ? ['Restmüll, Gelber Sack & Papier', 'Neue Beutel einlegen'] : ['Trash, recycling & paper', 'Insert fresh liners'],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 3,
    },
    {
      id: uid(),
      title: isDe ? 'Spülmaschine & Abwasch-Check' : 'Dishwasher & sink reset',
      icon: 'dishes',
      color: FLATSHARE_ICON_COLORS.dishes,
      points: 1,
      frequency: 'every3days',
      dueDate: dayKey(addDays(base, 1)),
      assigneeId: pick(0),
      rotationOrder: order,
      steps: [],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 4,
    },
    {
      id: uid(),
      title: isDe ? 'WG-Pflanzen & Balkon' : 'Water plants & tidy balcony',
      icon: 'plants',
      color: FLATSHARE_ICON_COLORS.plants,
      points: 1,
      frequency: 'weekly',
      dueDate: dayKey(addDays(base, 4)),
      assigneeId: pick(1),
      rotationOrder: order,
      steps: [],
      stepsDone: [],
      active: true,
      createdAt: Date.now() + 5,
    },
  ];

  const starterSupplies: FlatshareSupply[] = [
    { id: uid(), name: isDe ? 'Toilettenpapier' : 'Toilet paper', emoji: '🧻', status: 'ok' },
    { id: uid(), name: isDe ? 'Spülmittel' : 'Dish soap', emoji: '🫧', status: 'low' },
    { id: uid(), name: isDe ? 'Spülmaschinentabs' : 'Dishwasher tabs', emoji: '🧼', status: 'ok' },
    { id: uid(), name: isDe ? 'Müllbeutel' : 'Trash bags', emoji: '🗑️', status: 'ok' },
    { id: uid(), name: isDe ? 'Küchenrolle' : 'Paper towels', emoji: '🧻', status: 'ok' },
    { id: uid(), name: isDe ? 'Allzweckreiniger' : 'All-purpose cleaner', emoji: '✨', status: 'ok' },
  ];

  const starterRules: FlatshareRule[] = [
    {
      id: uid(),
      emoji: '🌙',
      title: isDe ? 'Ruhezeiten unter der Woche' : 'Weeknight quiet hours',
      body: isDe
        ? 'Ab 22:30 Uhr Zimmerlautstärke – vor Klausuren kurz Bescheid sagen.'
        : 'Keep volume low after 10:30 pm — give a heads-up before exams.',
    },
    {
      id: uid(),
      emoji: '🧽',
      title: isDe ? 'Küche sauber hinterlassen' : 'Leave the kitchen tidy',
      body: isDe ? 'Töpfe & Pfannen nach dem Kochen direkt abspülen oder einräumen.' : 'Wash or load pans and dishes right after cooking.',
    },
    {
      id: uid(),
      emoji: '🔄',
      title: isDe ? 'Dienst tauschen ist immer ok' : 'Swapping chores is always fine',
      body: isDe
        ? 'Wenn du weg bist, einfach im WG-Plan mit jemandem tauschen.'
        : 'Away for the weekend? Just swap directly in the Flatshare tab.',
    },
  ];

  const starterNotes: FlatshareNote[] = [
    {
      id: uid(),
      text: isDe ? 'Paket für Zimmer 2 liegt im Flur beim Schuhregal 📦' : 'Package for Room 2 is in the hallway by the shoe rack 📦',
      color: 'amber',
      authorId: pick(0),
      pinned: true,
      createdAt: Date.now(),
    },
    {
      id: uid(),
      text: isDe ? 'Am Freitag kochen wir zusammen Pasta – wer ist dabei? 🍝' : 'Cooking pasta together on Friday — who is in? 🍝',
      color: 'sky',
      authorId: pick(1),
      pinned: false,
      createdAt: Date.now() - 3600_000,
    },
  ];

  flatshareStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.length > 0 ? cur.tasks : starterTasks,
    supplies: cur.supplies.length > 0 ? cur.supplies : starterSupplies,
    rules: cur.rules.length > 0 ? cur.rules : starterRules,
    notes: cur.notes.length > 0 ? cur.notes : starterNotes,
  }));
}

export function upsertFlatshareTask(task: FlatshareTask): void {
  const clean: FlatshareTask = {
    ...task,
    title: task.title.trim(),
    notes: task.notes?.trim() || undefined,
    steps: task.steps.map((s) => s.trim()).filter(Boolean),
    points: Math.max(1, Math.min(5, Math.round(task.points))),
  };
  if (!clean.title) return;
  flatshareStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.some((x) => x.id === clean.id) ? cur.tasks.map((x) => (x.id === clean.id ? clean : x)) : [...cur.tasks, clean],
  }));
}

export function removeFlatshareTask(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, tasks: cur.tasks.filter((x) => x.id !== id) }));
}

export function toggleFlatshareTaskStep(taskId: string, stepIndex: number): boolean {
  let nextDone = false;
  flatshareStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((task) => {
      if (task.id !== taskId) return task;
      const has = task.stepsDone.includes(stepIndex);
      nextDone = !has;
      return {
        ...task,
        stepsDone: has ? task.stepsDone.filter((i) => i !== stepIndex) : [...task.stepsDone, stepIndex].sort((a, b) => a - b),
      };
    }),
  }));
  return nextDone;
}

/**
 * Completes a WG chore, credits effort points to the completing resident, advances dueDate,
 * resets sub-steps, and rotates responsibility fairly to the next resident.
 */
export function completeFlatshareTask(
  taskId: string,
  completedByMemberId: string,
  activeMemberIds: readonly string[],
  today = new Date(),
): FlatshareLog | null {
  const cur = flatshareStore.get();
  const settings = flatshareSettingsStore.get();
  const task = cur.tasks.find((x) => x.id === taskId);
  if (!task) return null;

  const todayStr = dayKey(startOfDay(today));
  const entry: FlatshareLog = {
    id: uid(),
    taskId: task.id,
    taskTitle: task.title,
    icon: task.icon,
    color: task.color,
    memberId: completedByMemberId,
    points: task.points,
    date: todayStr,
    completedAt: Date.now(),
    prevDueDate: task.dueDate,
    prevAssigneeId: task.assigneeId,
  };

  const nextLogs = [entry, ...cur.logs].slice(0, 250);
  const nextAssignee = pickNextAssignee(
    task,
    activeMemberIds,
    settings.assignMode,
    nextLogs,
    settings.fairnessWindowDays,
    completedByMemberId,
    today,
  );
  const nextDue = dayKey(addDays(startOfDay(today), frequencyDays(task.frequency)));

  flatshareStore.set({
    ...cur,
    logs: nextLogs,
    tasks: cur.tasks.map((x) => (x.id === taskId ? { ...x, dueDate: nextDue, assigneeId: nextAssignee, stepsDone: [] } : x)),
  });
  return entry;
}

/** Undoes a logged completion, restoring the task's previous due date & assignee if still present. */
export function undoFlatshareLog(logId: string): void {
  flatshareStore.set((cur) => {
    const log = cur.logs.find((l) => l.id === logId);
    if (!log) return cur;
    return {
      ...cur,
      logs: cur.logs.filter((l) => l.id !== logId),
      tasks: cur.tasks.map((task) =>
        task.id === log.taskId && log.prevDueDate
          ? { ...task, dueDate: log.prevDueDate, assigneeId: log.prevAssigneeId ?? task.assigneeId }
          : task,
      ),
    };
  });
}

/** Swaps or reassigns the current resident responsible for a task (or `undefined` for "Open" lane) without affecting fairness history. */
export function reassignFlatshareTask(taskId: string, nextMemberId?: string): void {
  flatshareStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((t) => (t.id === taskId ? { ...t, assigneeId: nextMemberId || undefined } : t)),
  }));
}

export function snoozeFlatshareTask(taskId: string, days = 1): void {
  flatshareStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.map((t) => (t.id === taskId ? { ...t, dueDate: dayKey(addDays(parseYmd(t.dueDate), days)) } : t)),
  }));
}

export function setMemberPresence(memberId: string, status: FlatsharePresence): void {
  flatshareStore.set((cur) => ({
    ...cur,
    presence: { ...cur.presence, [memberId]: status },
  }));
}

export function toggleFlatshareSupply(id: string, buyerId?: string): 'ok' | 'low' {
  let nextStatus: 'ok' | 'low' = 'ok';
  flatshareStore.set((cur) => ({
    ...cur,
    supplies: cur.supplies.map((s) => {
      if (s.id !== id) return s;
      nextStatus = s.status === 'ok' ? 'low' : 'ok';
      return { ...s, status: nextStatus, lastBuyerId: nextStatus === 'ok' && buyerId ? buyerId : s.lastBuyerId };
    }),
  }));
  return nextStatus;
}

export function addFlatshareSupply(name: string, emoji = '🧴'): void {
  const clean = name.trim();
  if (!clean) return;
  flatshareStore.set((cur) => ({
    ...cur,
    supplies: [...cur.supplies, { id: uid(), name: clean, emoji, status: 'low' }],
  }));
}

export function removeFlatshareSupply(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, supplies: cur.supplies.filter((s) => s.id !== id) }));
}

export function upsertFlatshareRule(rule: Omit<FlatshareRule, 'id'> & { id?: string }): void {
  const cleanTitle = rule.title.trim();
  if (!cleanTitle) return;
  const entry: FlatshareRule = {
    id: rule.id || uid(),
    title: cleanTitle,
    body: rule.body.trim(),
    emoji: rule.emoji.trim() || '📌',
  };
  flatshareStore.set((cur) => ({
    ...cur,
    rules: cur.rules.some((r) => r.id === entry.id) ? cur.rules.map((r) => (r.id === entry.id ? entry : r)) : [...cur.rules, entry],
  }));
}

export function removeFlatshareRule(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, rules: cur.rules.filter((r) => r.id !== id) }));
}

export function upsertFlatshareNote(note: Omit<FlatshareNote, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): void {
  const cleanText = note.text.trim();
  if (!cleanText) return;
  const entry: FlatshareNote = {
    id: note.id || uid(),
    text: cleanText,
    color: NOTE_COLOR_SET.has(note.color) ? note.color : 'amber',
    authorId: note.authorId || undefined,
    pinned: note.pinned === true,
    createdAt: note.createdAt ?? Date.now(),
  };
  flatshareStore.set((cur) => ({
    ...cur,
    notes: cur.notes.some((n) => n.id === entry.id) ? cur.notes.map((n) => (n.id === entry.id ? entry : n)) : [entry, ...cur.notes],
  }));
}

export function toggleFlatshareNotePin(id: string): void {
  flatshareStore.set((cur) => ({
    ...cur,
    notes: cur.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }));
}

export function removeFlatshareNote(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, notes: cur.notes.filter((n) => n.id !== id) }));
}

export function updateFlatshareSettings(patch: Partial<FlatshareSettings>): void {
  flatshareSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function pruneFlatshareMember(memberId: string): void {
  flatshareStore.set((cur) => {
    const presence = { ...cur.presence };
    delete presence[memberId];
    return {
      ...cur,
      presence,
      tasks: cur.tasks.map((task) => ({
        ...task,
        assigneeId: task.assigneeId === memberId ? undefined : task.assigneeId,
        rotationOrder: task.rotationOrder.filter((id) => id !== memberId),
      })),
      logs: cur.logs.filter((l) => l.memberId !== memberId),
      supplies: cur.supplies.map((s) => (s.lastBuyerId === memberId ? { ...s, lastBuyerId: undefined } : s)),
      notes: cur.notes.map((n) => (n.authorId === memberId ? { ...n, authorId: undefined } : n)),
    };
  });
}

export function useFlatshare() {
  const state = usePersisted(flatshareStore);
  const settings = usePersisted(flatshareSettingsStore);
  return {
    state,
    settings,
    upsertTask: upsertFlatshareTask,
    removeTask: removeFlatshareTask,
    toggleStep: toggleFlatshareTaskStep,
    completeTask: completeFlatshareTask,
    undoLog: undoFlatshareLog,
    reassignTask: reassignFlatshareTask,
    snoozeTask: snoozeFlatshareTask,
    setPresence: setMemberPresence,
    toggleSupply: toggleFlatshareSupply,
    addSupply: addFlatshareSupply,
    removeSupply: removeFlatshareSupply,
    upsertRule: upsertFlatshareRule,
    removeRule: removeFlatshareRule,
    upsertNote: upsertFlatshareNote,
    toggleNotePin: toggleFlatshareNotePin,
    removeNote: removeFlatshareNote,
    updateSettings: updateFlatshareSettings,
  };
}

/* ------------------------------------------------------------------ Calendar & Shopping Integration */

export const flatshareShoppingItemId = (supplyId: string) => `ext:flatshare:${supplyId}`;

export function expandFlatshareEvents(state: FlatshareState, settings: FlatshareSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const calName = t('titles.flatshare');
  const out: CalEvent[] = [];
  for (const task of state.tasks) {
    if (!task.active || task.dueDate < startKey || task.dueDate >= endKey) continue;
    const start = parseYmd(task.dueDate);
    out.push({
      key: `flatshare:${task.id}:${task.dueDate}`,
      title: `🧽 ${task.title}`,
      start,
      end: addDays(start, 1),
      allDay: true,
      notes: task.notes,
      calendarName: calName,
      sourceModuleId: 'flatshare',
      memberIds: task.assigneeId ? [task.assigneeId] : [],
    });
  }
  return out;
}

let cachedCalState: FlatshareState | undefined;
let cachedCalSettings: FlatshareSettings | undefined;
let cachedCalSnap: { state: FlatshareState; settings: FlatshareSettings } | undefined;
function getCalendarSnapshot() {
  const state = flatshareStore.get();
  const settings = flatshareSettingsStore.get();
  if (!cachedCalSnap || cachedCalState !== state || cachedCalSettings !== settings) {
    cachedCalState = state;
    cachedCalSettings = settings;
    cachedCalSnap = { state, settings };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'flatshare',
  subscribe: (fn) => {
    const u1 = flatshareStore.subscribe(fn);
    const u2 = flatshareSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => expandFlatshareEvents(flatshareStore.get(), flatshareSettingsStore.get(), range),
});

registerShoppingCatalogProvider({
  moduleId: 'flatshare',
  subscribe: (fn) => flatshareStore.subscribe(fn),
  getSnapshot: () => flatshareStore.get().supplies,
  getItems: () =>
    flatshareStore.get().supplies.map((s) => ({
      id: flatshareShoppingItemId(s.id),
      name: s.name,
      emoji: s.emoji,
      cat: 'household' as const,
      sourceModuleId: 'flatshare' as const,
    })),
});
