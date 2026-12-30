import { useMemo, useSyncExternalStore } from 'react';
import type { BuiltInModuleId } from '../lib/moduleIds';
import type { IconName } from '../components/Icon';
import { configStore } from '../lib/config';
import { dayKey } from '../lib/dates';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, miniAppsStore, useMiniApps, type MiniAppsState } from './miniAppsStore';
import { useLanguage } from '../i18n';

export type DayTimeBucket = 'morning' | 'day' | 'evening' | 'anytime';

export const DAY_TIME_BUCKETS: readonly DayTimeBucket[] = ['morning', 'day', 'evening', 'anytime'];

export const DAY_SOURCE_IDS = [
  'myday',
  'pinboard',
  'meds',
  'training',
  'cleaning',
  'pets',
  'reminders',
  'waste',
  'timetable',
  'study',
  'health',
] as const;

export type DaySourceId = (typeof DAY_SOURCE_IDS)[number];
export type ExternalDaySourceId = Exclude<DaySourceId, 'myday'>;

export const EXTERNAL_DAY_SOURCE_IDS: readonly ExternalDaySourceId[] = DAY_SOURCE_IDS.filter(
  (id): id is ExternalDaySourceId => id !== 'myday',
);

export function isDaySourceId(v: unknown): v is DaySourceId {
  return typeof v === 'string' && (DAY_SOURCE_IDS as readonly string[]).includes(v);
}

export function isDayTimeBucket(v: unknown): v is DayTimeBucket {
  return typeof v === 'string' && (DAY_TIME_BUCKETS as readonly string[]).includes(v);
}

export interface DayTaskItem {
  /** Deterministic unique ID across all providers (e.g. `cleaning:task1:2026-12-25`) */
  id: string;
  source: DaySourceId;
  /** Built-in module that owns this item (for deep-link navigation) */
  moduleId: BuiltInModuleId;
  title: string;
  subtitle?: string;
  iconName: IconName;
  emoji: string;
  /** Optional YYYY-MM-DD due date */
  dueDate?: string;
  /** Optional HH:MM display/sort time */
  time?: string;
  bucket: DayTimeBucket;
  overdue: boolean;
  done: boolean;
  doneAt?: number;
  /** Member IDs assigned to this item; empty = whole household / shared */
  memberIds: string[];
  /** Strictly confidential items (e.g. health): never shown under "All" */
  confidential?: boolean;
  /** True if dueDate can genuinely be moved to another day (internal tasks & due pinboard notes) */
  canMoveDate?: boolean;
  /** True if time-of-day bucket can be shifted within the day */
  canShiftBucket?: boolean;
  /** Optional real-world object color (e.g. waste bin color) */
  objectColor?: string;
  /** Completes the item. Returns an undo callback, or `false` if completion was rejected. */
  complete: (actorMemberId?: string) => (() => void) | false;
  /** Reverts a completed item directly (used in the "Done today" section) */
  undo?: () => void;
  /** Moves the item's dueDate to `nextYmd` (YYYY-MM-DD) */
  moveToDate?: (nextYmd: string) => void;
  /** Changes the item's time-of-day bucket */
  shiftBucket?: (bucket: DayTimeBucket) => void;
  /** Internal My Day task ID (for inline edit) */
  internalTaskId?: string;
  /** Needs a look in its own Wapp instead of a tick: prepares that Wapp, then open `moduleId` */
  review?: () => void;
}

export interface DayCollectContext {
  /** Start of the viewed day */
  date: Date;
  /** YYYY-MM-DD of the viewed day */
  ymd: string;
  /** YYYY-MM-DD of actual today */
  todayYmd: string;
  /** All household member IDs */
  memberIds: readonly string[];
  /** Whether medication doses should be grouped by slot (morning/noon/evening) */
  groupMeds?: boolean;
  /** True when explicitly filtered to a single person (allows showing medication names) */
  singlePersonSelected?: boolean;
}

export interface DayTaskProvider {
  source: DaySourceId;
  moduleId: BuiltInModuleId;
  confidential?: boolean;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => unknown;
  collect: (ctx: DayCollectContext) => DayTaskItem[];
}

const providers = new Map<DaySourceId, DayTaskProvider>();
const registryListeners = new Set<() => void>();

export function registerDayTaskProvider(provider: DayTaskProvider): void {
  providers.set(provider.source, provider);
  registryListeners.forEach((fn) => fn());
}

export function getDayTaskProviders(): DayTaskProvider[] {
  return [...providers.values()];
}

function subscribeAll(listener: () => void): () => void {
  registryListeners.add(listener);
  const unsubs = [...providers.values()].map((p) => p.subscribe(listener));
  return () => {
    registryListeners.delete(listener);
    unsubs.forEach((u) => u());
  };
}

let cachedTick = 0;
const lastSnaps = new Map<string, unknown>();

function getSnapshotTick(): number {
  let changed = false;
  for (const p of providers.values()) {
    const snap = p.getSnapshot();
    if (lastSnaps.get(p.source) !== snap) {
      lastSnaps.set(p.source, snap);
      changed = true;
    }
  }
  if (changed) cachedTick += 1;
  return cachedTick;
}

const BUCKET_RANK: Record<DayTimeBucket, number> = {
  morning: 0,
  day: 1,
  evening: 2,
  anytime: 3,
};

export function sortDayTaskItems(items: DayTaskItem[]): DayTaskItem[] {
  return [...items].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    const br = BUCKET_RANK[a.bucket] - BUCKET_RANK[b.bucket];
    if (br !== 0) return br;
    const ta = a.time ?? '99:99';
    const tb = b.time ?? '99:99';
    if (ta !== tb) return ta.localeCompare(tb);
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  });
}

/**
 * Pure collector used by both the React hook, dashboard widgets, and voice commands
 * so every entry point applies identical domain & privacy rules.
 */
export function collectDayTaskItems(opts: {
  date: Date;
  today: Date;
  allMemberIds: readonly string[];
  selectedMemberIds: ReadonlySet<string>;
  miniApps?: MiniAppsState;
  schoolEnabled?: boolean;
  isSourceEnabled?: (source: DaySourceId) => boolean;
  groupMeds?: boolean;
}): DayTaskItem[] {
  const miniApps = opts.miniApps ?? miniAppsStore.get();
  const schoolEnabled = opts.schoolEnabled ?? configStore.get().settings.schoolEnabled;
  const ymd = dayKey(opts.date);
  const todayYmd = dayKey(opts.today);
  const ctx: DayCollectContext = {
    date: opts.date,
    ymd,
    todayYmd,
    memberIds: opts.allMemberIds,
    groupMeds: opts.groupMeds ?? true,
    singlePersonSelected: opts.selectedMemberIds.size === 1,
  };
  const hasPersonFilter = opts.selectedMemberIds.size > 0;
  const hasSinglePerson = opts.selectedMemberIds.size === 1;
  const out: DayTaskItem[] = [];

  for (const p of providers.values()) {
    if (p.moduleId !== 'myday' && !isBuiltInMiniAppEnabled(p.moduleId, miniApps, schoolEnabled, true)) continue;
    if (opts.isSourceEnabled && !opts.isSourceEnabled(p.source)) continue;
    // Confidential providers (e.g. health) require an explicit single-person filter so unconsented
    // household members are never exposed under "All" or multi-person selections.
    if (p.confidential && !hasSinglePerson) continue;

    const items = p.collect(ctx);
    for (const item of items) {
      if (item.confidential && !hasSinglePerson) continue;
      if (hasPersonFilter) {
        // Household-wide items (memberIds.length === 0) stay visible for every person;
        // person-assigned items must match the selected member filter.
        if (item.memberIds.length > 0 && !item.memberIds.some((id) => opts.selectedMemberIds.has(id))) {
          continue;
        }
      }
      out.push(item);
    }
  }

  return sortDayTaskItems(out);
}

/**
 * React hook used by My Day and its Dashboard widget to reactively collect actionable items
 * from all enabled built-in Wapp providers.
 */
export function useDayTaskItems(opts: {
  date: Date;
  today: Date;
  allMemberIds: readonly string[];
  selectedMemberIds: ReadonlySet<string>;
  isSourceEnabled?: (source: DaySourceId) => boolean;
  groupMeds?: boolean;
}): DayTaskItem[] {
  const language = useLanguage();
  const miniApps = useMiniApps();
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const tick = useSyncExternalStore(subscribeAll, getSnapshotTick, getSnapshotTick);

  return useMemo(() => {
    void tick;
    void language;
    return collectDayTaskItems({
      date: opts.date,
      today: opts.today,
      allMemberIds: opts.allMemberIds,
      selectedMemberIds: opts.selectedMemberIds,
      miniApps,
      schoolEnabled,
      isSourceEnabled: opts.isSourceEnabled,
      groupMeds: opts.groupMeds,
    });
  }, [
    opts.date,
    opts.today,
    opts.allMemberIds,
    opts.selectedMemberIds,
    opts.isSourceEnabled,
    opts.groupMeds,
    miniApps,
    schoolEnabled,
    tick,
    language,
  ]);
}
