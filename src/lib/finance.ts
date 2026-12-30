import type { CalEvent, DateRange } from '../types';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import { addDays, dayKey, daysBetweenYmd, overlaps, parseYmd as fromYmd, startOfMonth, startOfWeek } from './dates';
export { daysBetweenYmd };
import { configStore } from './config';
import { uid } from './id';
import { isRecord, persisted, storage, usePersisted } from './persisted';
import { normalizeFeatureEnabled, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';
import type { FinanceTab } from './financeNav';

export type AllowanceFrequency = 'weekly' | 'monthly';
export interface AllowancePlan {
  memberId: string;
  cents: number;
  firstDate: string;
  frequency: AllowanceFrequency;
}
export interface AllowanceDue {
  memberId: string;
  cents: number;
  date: string;
  period: string;
  paidOn?: string;
}
export interface FinancePerson {
  id: string;
  name: string;
  memberId?: string;
}
export interface Expense {
  id: string;
  group: string;
  /** Stable ledger ID, null for older name-based groups. */
  groupId?: string | null;
  title: string;
  date: string;
  cents: number;
  payer: FinancePerson;
  participants: FinancePerson[];
  /** Optional custom share in cents per participant key (`memberId ?? id`), summing to `cents`. */
  shares?: Record<string, number>;
  settlement?: boolean;
}
export interface ChoreTask {
  id: string;
  title: string;
  cents: number;
  icon: string;
}
export interface ChoreCompletion {
  id: string;
  choreId: string;
  title: string;
  icon: string;
  memberId: string;
  cents: number;
  date: string;
  paidOn?: string;
}
export interface AllowanceTimelineItem extends AllowanceDue {
  daysFromToday: number;
  phase: 'past' | 'current' | 'upcoming';
}

export const GROUP_ICONS = ['🏠', '✈️', '🍽️', '🛒', '🚗', '🎉', '🏕️', '🏔️', '🎁', '⚽', '🐾', '💶'] as const;

export interface ExpenseGroup {
  id: string;
  name: string;
  icon: string;
  memberIds: string[];
  groupId?: string;
  splid?: { lastSync: string; skipped: number };
}

export type AllowanceTxKind = 'credit' | 'payout';
export interface AllowanceTransaction {
  id: string;
  memberId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Positive cents amount; direction is determined by `kind` */
  cents: number;
  kind: AllowanceTxKind;
  note?: string;
  /** Optional linked allowance period when credited from a periodic payout */
  period?: string;
  createdAt: number;
}

export interface FinanceData {
  plans: AllowancePlan[];
  paid: AllowanceDue[];
  expenses: Expense[];
  groups?: ExpenseGroup[];
  chores: ChoreTask[];
  choreLogs: ChoreCompletion[];
  allowanceTxs?: AllowanceTransaction[];
}

const validCents = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 100_000_000;
const isYmd = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayKey(fromYmd(value)) === value;

function parseList<T>(value: unknown, parse: (row: unknown) => T | null): T[] {
  return Array.isArray(value) ? value.map(parse).filter((row): row is T => row !== null) : [];
}

function parsePerson(raw: unknown): FinancePerson | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  return { id: raw.id, name: raw.name, ...(typeof raw.memberId === 'string' ? { memberId: raw.memberId } : {}) };
}

export function parseFinance(raw: unknown): FinanceData {
  const obj = isRecord(raw) ? raw : {};
  const plans = parseList(obj.plans, (row): AllowancePlan | null => {
    if (!isRecord(row) || typeof row.memberId !== 'string' || !validCents(row.cents) || !isYmd(row.firstDate)) return null;
    if (row.frequency !== 'weekly' && row.frequency !== 'monthly') return null;
    return { memberId: row.memberId, cents: row.cents, firstDate: row.firstDate, frequency: row.frequency };
  });
  const paid = parseList(obj.paid, (row): AllowanceDue | null => {
    if (!isRecord(row) || typeof row.memberId !== 'string' || !validCents(row.cents) || !isYmd(row.date) || !isYmd(row.paidOn)) return null;
    if (row.period !== allowancePeriod(fromYmd(row.date), 'weekly') && row.period !== allowancePeriod(fromYmd(row.date), 'monthly'))
      return null;
    return { memberId: row.memberId, cents: row.cents, date: row.date, period: row.period, paidOn: row.paidOn };
  });
  const expenses = parseList(obj.expenses, (row): Expense | null => {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.group !== 'string' || typeof row.title !== 'string' || !row.title.trim())
      return null;
    if (!isYmd(row.date) || !validCents(row.cents)) return null;
    const payer = parsePerson(row.payer);
    const people = parseList(row.participants, parsePerson);
    const participants = [...new Map(people.map((person) => [person.id, person])).values()];
    if (!payer || !participants.length || (row.settlement === true && (participants.length !== 1 || participants[0].id === payer.id)))
      return null;
    return {
      id: row.id,
      group: row.group,
      groupId:
        typeof row.groupId === 'string'
          ? row.groupId
          : typeof row.splidGroupId === 'string'
            ? row.splidGroupId
            : (/^splid:([^:]+):/.exec(row.id)?.[1] ??
              (row.groupId === null || row.splidGroupId === null || row.id.startsWith('excel:') ? null : undefined)),
      title: row.title,
      date: row.date,
      cents: row.cents,
      payer,
      participants,
      ...(isRecord(row.shares)
        ? (() => {
            const parsed: Record<string, number> = {};
            let sum = 0;
            for (const p of participants) {
              const key = p.memberId ?? p.id;
              const v = row.shares[key];
              if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) return {};
              parsed[key] = v;
              sum += v;
            }
            return sum === row.cents ? { shares: parsed } : {};
          })()
        : {}),
      settlement: row.settlement === true,
    };
  });
  const chores = parseList(obj.chores, (row): ChoreTask | null => {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id || typeof row.title !== 'string' || !row.title.trim()) return null;
    if (!validCents(row.cents)) return null;
    const icon = typeof row.icon === 'string' && row.icon.trim() ? row.icon.trim().slice(0, 8) : '✨';
    return { id: row.id, title: row.title.trim(), cents: row.cents, icon };
  });
  const choreLogs = parseList(obj.choreLogs, (row): ChoreCompletion | null => {
    if (
      !isRecord(row) ||
      typeof row.id !== 'string' ||
      !row.id ||
      typeof row.choreId !== 'string' ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      typeof row.memberId !== 'string' ||
      !row.memberId
    )
      return null;
    if (!validCents(row.cents) || !isYmd(row.date)) return null;
    const icon = typeof row.icon === 'string' && row.icon.trim() ? row.icon.trim().slice(0, 8) : '✨';
    const paidOn = isYmd(row.paidOn) ? row.paidOn : undefined;
    return {
      id: row.id,
      choreId: row.choreId,
      title: row.title.trim(),
      icon,
      memberId: row.memberId,
      cents: row.cents,
      date: row.date,
      ...(paidOn ? { paidOn } : {}),
    };
  });
  const groups = parseList(obj.groups, (row): ExpenseGroup | null => {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id.trim() || typeof row.name !== 'string') return null;
    const icon = typeof row.icon === 'string' && row.icon.trim() ? row.icon.trim().slice(0, 8) : defaultGroupIcon(row.name);
    const memberIds = Array.isArray(row.memberIds)
      ? [...new Set(row.memberIds.filter((id): id is string => typeof id === 'string' && !!id.trim()))]
      : [];
    const groupId =
      typeof row.groupId === 'string' ? row.groupId.trim() : typeof row.splidGroupId === 'string' ? row.splidGroupId.trim() : undefined;
    return {
      id: row.id.trim(),
      name: row.name.trim(),
      icon,
      memberIds,
      ...(groupId ? { groupId } : {}),
      ...(groupId?.startsWith('splid:') &&
      isRecord(row.splid) &&
      typeof row.splid.lastSync === 'string' &&
      Number.isFinite(Date.parse(row.splid.lastSync))
        ? {
            splid: {
              lastSync: row.splid.lastSync,
              skipped:
                typeof row.splid.skipped === 'number' && Number.isSafeInteger(row.splid.skipped) && row.splid.skipped >= 0
                  ? row.splid.skipped
                  : 1,
            },
          }
        : {}),
    };
  });
  // Retain legacy ledgers without copying access codes or sync metadata.
  const legacy = new Map(expenses.filter((e) => e.groupId).map((e) => [e.groupId!, e.group]));
  if (Array.isArray(obj.splidGroups))
    for (const link of obj.splidGroups) {
      if (
        !isRecord(link) ||
        typeof link.groupId !== 'string' ||
        !link.groupId.trim() ||
        typeof link.groupName !== 'string' ||
        !link.groupName.trim()
      )
        continue;
      const groupId = link.groupId.trim(),
        name = link.groupName.trim();
      legacy.set(groupId, name);
      if (!groups.some((g) => g.groupId === groupId))
        groups.push({ id: 'legacy:' + groupId, groupId, name, icon: defaultGroupIcon(name), memberIds: [] });
    }
  for (const item of expenses) {
    if (item.groupId !== undefined) continue;
    const matches = [...legacy].filter(([, name]) => name === item.group);
    item.groupId = matches.length === 1 && !groups.some((g) => !g.groupId && g.name === item.group) ? matches[0][0] : null;
  }
  const allowanceTxs = parseList(obj.allowanceTxs, (row): AllowanceTransaction | null => {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id || typeof row.memberId !== 'string' || !row.memberId) return null;
    if (!validCents(row.cents) || !isYmd(row.date)) return null;
    if (row.kind !== 'credit' && row.kind !== 'payout') return null;
    const note = typeof row.note === 'string' && row.note.trim() ? row.note.trim().slice(0, 120) : undefined;
    const period = typeof row.period === 'string' && row.period.trim() ? row.period.trim() : undefined;
    const createdAt = typeof row.createdAt === 'number' && Number.isFinite(row.createdAt) ? row.createdAt : Date.now();
    return {
      id: row.id,
      memberId: row.memberId,
      date: row.date,
      cents: row.cents,
      kind: row.kind,
      ...(note ? { note } : {}),
      ...(period ? { period } : {}),
      createdAt,
    };
  });
  return {
    plans: [...new Map(plans.map((plan) => [plan.memberId, plan])).values()],
    paid: [...new Map(paid.map((item) => [allowanceKey(item), item])).values()],
    expenses: [...new Map(expenses.map((expense) => [expense.id, expense])).values()],
    groups: [...new Map(groups.map((g) => [g.id, g])).values()],
    chores: [...new Map(chores.map((chore) => [chore.id, chore])).values()],
    choreLogs: [...new Map(choreLogs.map((log) => [log.id, log])).values()],
    allowanceTxs: [...new Map(allowanceTxs.map((tx) => [tx.id, tx])).values()].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    ),
  };
}

export const FINANCE_FEATURES = ['expenses', 'allowance'] as const;
export type FinanceFeatureId = (typeof FINANCE_FEATURES)[number];

export const DEFAULT_FINANCE_ENABLED_FEATURES: Record<FinanceFeatureId, boolean> = {
  expenses: true,
  allowance: true,
};

export function isBasicFinanceFeature(id: FinanceFeatureId): boolean {
  return id === 'expenses';
}

const FINANCE_FEATURE_SET = new Set<string>(FINANCE_FEATURES);

function normalizeFinanceFeatureOrder(raw: unknown, legacyDefault?: unknown): FinanceFeatureId[] {
  const seen = new Set<FinanceFeatureId>();
  const out: FinanceFeatureId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && FINANCE_FEATURE_SET.has(item)) {
        const id = item as FinanceFeatureId;
        if (!seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
    }
  } else if (legacyDefault === 'allowance' || legacyDefault === 'chores') {
    return ['allowance', 'expenses'];
  }
  for (const id of FINANCE_FEATURES) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function normalizeFinanceEnabledFeatures(raw: unknown): Record<FinanceFeatureId, boolean> {
  return normalizeFeatureEnabled(raw, FINANCE_FEATURES, DEFAULT_FINANCE_ENABLED_FEATURES, isBasicFinanceFeature);
}

export interface FinanceSettings {
  /** Legacy field kept for backward compatibility; start tab is derived from `featureOrder`. */
  defaultTab?: FinanceTab;
  showInCalendar: boolean;
  /** Optional earnable chores / bonus payouts inside Allowance (off by default) */
  choresEnabled?: boolean;
  featureOrder?: FinanceFeatureId[];
  enabledFeatures?: Record<FinanceFeatureId, boolean>;
}

export function financeFeatureOrderOf(settings: FinanceSettings): FinanceFeatureId[] {
  return normalizeFinanceFeatureOrder(settings.featureOrder, settings.defaultTab);
}

export function isFinanceFeatureEnabled(settings: FinanceSettings, id: FinanceFeatureId): boolean {
  if (isBasicFinanceFeature(id)) return true;
  if (!settings.enabledFeatures) return DEFAULT_FINANCE_ENABLED_FEATURES[id];
  return settings.enabledFeatures[id] === true;
}

export function visibleFinanceFeatures(settings: FinanceSettings): FinanceFeatureId[] {
  const list = financeFeatureOrderOf(settings).filter((id) => isFinanceFeatureEnabled(settings, id));
  return list.length > 0 ? list : ['expenses'];
}

export function defaultFinanceFeature(settings: FinanceSettings): FinanceFeatureId {
  return visibleFinanceFeatures(settings)[0];
}

function parseFinanceSettings(raw: unknown): FinanceSettings {
  const obj = isRecord(raw) ? raw : {};
  const showInCalendar = typeof obj.showInCalendar === 'boolean' ? obj.showInCalendar : true;
  const choresEnabled = obj.choresEnabled === true;
  const featureOrder = normalizeFinanceFeatureOrder(obj.featureOrder, obj.defaultTab);
  const enabledFeatures = normalizeFinanceEnabledFeatures(obj.enabledFeatures);
  return { showInCalendar, choresEnabled, featureOrder, enabledFeatures };
}

// Remove obsolete credentials in place while preserving even unknown or invalid historical fields.
export function clearLegacyFinanceCodes() {
  const raw = storage.read('fc.finance');
  if (!isRecord(raw)) return;
  let changed = false;
  for (const list of [raw.groups, raw.splidGroups]) {
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      if (!isRecord(row)) continue;
      for (const key of ['inviteCode', 'splidInviteCode'])
        if (key in row) {
          delete row[key];
          changed = true;
        }
    }
  }
  if (changed) storage.write('fc.finance', raw);
}
clearLegacyFinanceCodes();
export const financeStore = persisted<FinanceData>('fc.finance', parseFinance);
export const financeSettingsStore = persisted<FinanceSettings>('fc.financeSettings', parseFinanceSettings);

export function useFinanceSettings() {
  const settings = usePersisted(financeSettingsStore);
  const updateSettings = (patch: Partial<FinanceSettings>) => financeSettingsStore.set((cur) => parseFinanceSettings({ ...cur, ...patch }));
  const setFeatureEnabled = (id: FinanceFeatureId, enabled: boolean) => {
    if (isBasicFinanceFeature(id)) return;
    financeSettingsStore.set((cur) =>
      parseFinanceSettings({
        ...cur,
        enabledFeatures: { ...normalizeFinanceEnabledFeatures(cur.enabledFeatures), [id]: enabled },
      }),
    );
  };
  const moveFeatureInOrder = (id: FinanceFeatureId, by: -1 | 1) => {
    financeSettingsStore.set((cur) => {
      const next = reorderFeatureBy(financeFeatureOrderOf(cur), id, by);
      return next ? parseFinanceSettings({ ...cur, featureOrder: next }) : cur;
    });
  };
  const moveFeatureToIndex = (id: FinanceFeatureId, toIndex: number) => {
    financeSettingsStore.set((cur) => {
      const next = reorderFeatureToIndex(financeFeatureOrderOf(cur), id, toIndex);
      return next ? parseFinanceSettings({ ...cur, featureOrder: next }) : cur;
    });
  };
  return { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex };
}

export function centsFromInput(text: string): number | undefined {
  const value = text.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return;
  const cents = Math.round(Number(value) * 100);
  return validCents(cents) ? cents : undefined;
}

export function allowancePeriod(date: Date, frequency: AllowanceFrequency): string {
  if (frequency === 'weekly') return `week:${dayKey(startOfWeek(date, 1))}`;
  return `month:${dayKey(date).slice(0, 7)}`;
}

const allowanceKey = (due: Pick<AllowanceDue, 'memberId' | 'period'>) => JSON.stringify([due.memberId, due.period]);

function dueInPeriod(plan: AllowancePlan, date: Date): Date {
  const first = fromYmd(plan.firstDate);
  if (plan.frequency === 'weekly') return addDays(startOfWeek(date, 1), (first.getDay() + 6) % 7);
  const year = date.getFullYear();
  const month = date.getMonth();
  return new Date(year, month, Math.min(first.getDate(), new Date(year, month + 1, 0).getDate()));
}

function allowanceDue(plan: AllowancePlan, date: Date): AllowanceDue {
  return { memberId: plan.memberId, cents: plan.cents, date: dayKey(date), period: allowancePeriod(date, plan.frequency) };
}

export function currentAllowance(plan: AllowancePlan, today: Date, paid: readonly AllowanceDue[]): AllowanceDue {
  const due = dueInPeriod(plan, today);
  const current = allowanceDue(plan, dayKey(due) < plan.firstDate ? fromYmd(plan.firstDate) : due);
  return paid.find((item) => allowanceKey(item) === allowanceKey(current)) ?? current;
}

function stepPeriod(periodStart: Date, frequency: AllowanceFrequency, delta: number): Date {
  if (frequency === 'weekly') return addDays(periodStart, delta * 7);
  return new Date(periodStart.getFullYear(), periodStart.getMonth() + delta, 1);
}

function periodStartOf(date: Date, frequency: AllowanceFrequency): Date {
  return frequency === 'weekly' ? startOfWeek(date, 1) : startOfMonth(date);
}

/**
 * Returns the active/next allowance payout for a plan:
 * - If the current period is unpaid, that period is the active target (may be due today, upcoming, or overdue).
 * - If the current period is already paid, advances to the next scheduled period so the countdown stays useful.
 */
export function nextAllowanceForPlan(
  plan: AllowancePlan,
  today: Date,
  paid: readonly AllowanceDue[],
): { current: AllowanceDue; next: AllowanceDue; daysUntilNext: number; progress: number } {
  const todayYmd = dayKey(today);
  const current = currentAllowance(plan, today, paid);
  let next = current;
  if (current.paidOn) {
    const nextPeriod = stepPeriod(periodStartOf(fromYmd(current.date), plan.frequency), plan.frequency, 1);
    const nextDate = dueInPeriod(plan, nextPeriod);
    const candidate = allowanceDue(plan, nextDate);
    next = paid.find((item) => allowanceKey(item) === allowanceKey(candidate)) ?? candidate;
  }
  const daysUntilNext = daysBetweenYmd(todayYmd, next.date);
  const prevPeriod = stepPeriod(periodStartOf(fromYmd(next.date), plan.frequency), plan.frequency, -1);
  const prevDate = dayKey(dueInPeriod(plan, prevPeriod));
  const span = Math.max(1, daysBetweenYmd(prevDate, next.date));
  const elapsed = span - daysUntilNext;
  const progress = Math.max(0, Math.min(1, elapsed / span));
  return { current, next, daysUntilNext, progress };
}

export interface AllowanceStep extends AllowanceDue {
  /** got: handed over or credited · open: due and not received · soon: due later in the current period */
  state: 'got' | 'open' | 'soon';
}

/** "Did they already get it?" – the current period last, before it the ones that came earlier. */
export function allowanceSteps(plan: AllowancePlan, today: Date, paid: readonly AllowanceDue[], count = 4): AllowanceStep[] {
  const todayYmd = dayKey(today);
  const byKey = new Map(paid.map((item) => [allowanceKey(item), item]));
  const current = currentAllowance(plan, today, paid);
  const start = periodStartOf(fromYmd(current.date), plan.frequency);
  const steps: AllowanceStep[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const base = back ? allowanceDue(plan, dueInPeriod(plan, stepPeriod(start, plan.frequency, -back))) : current;
    const recorded = byKey.get(allowanceKey(base));
    if (!recorded && base.date < plan.firstDate) continue;
    const due = recorded ?? base;
    steps.push({ ...due, state: due.paidOn ? 'got' : due.date <= todayYmd ? 'open' : 'soon' });
  }
  return steps;
}

const NOTES = [50000, 20000, 10000, 5000, 2000, 1000] as const;
const COINS = [200, 100, 50, 20, 10, 5, 2, 1] as const;

/**
 * A balance as notes and coins that add up to exactly that amount. The last euros always come as change, so that a
 * child can take some of it. `rest` is what no longer fits into `limit` pieces.
 */
export function moneyPieces(cents: number, limit = 24): { pieces: number[]; rest: number } {
  const pieces: number[] = [];
  let left = Math.max(0, cents);
  const take = (value: number, keep = 0) => {
    while (left - keep >= value && pieces.length < limit) {
      pieces.push(value);
      left -= value;
    }
  };
  for (const note of NOTES) take(note, 1000);
  take(500, 500);
  for (const coin of COINS) take(coin);
  return { pieces, rest: left };
}

/**
 * Builds a chronological timeline of past, current/next, and upcoming allowance payouts
 * so families have context on what was already paid, what is due next (with days countdown), and what comes after.
 */
export function allowanceTimeline(
  data: Pick<FinanceData, 'plans' | 'paid'>,
  today: Date,
  options?: { memberId?: string; pastPeriods?: number; futurePeriods?: number },
): AllowanceTimelineItem[] {
  const pastPeriods = options?.pastPeriods ?? 3;
  const futurePeriods = options?.futurePeriods ?? 3;
  const todayYmd = dayKey(today);
  const paidMap = new Map(data.paid.map((item) => [allowanceKey(item), item]));
  const plans = options?.memberId ? data.plans.filter((p) => p.memberId === options.memberId) : data.plans;
  const result = new Map<string, AllowanceTimelineItem>();

  for (const plan of plans) {
    const { next } = nextAllowanceForPlan(plan, today, data.paid);
    const anchorPeriod = periodStartOf(fromYmd(next.date), plan.frequency);
    const firstYmd = plan.firstDate;

    for (let offset = -pastPeriods; offset <= futurePeriods; offset++) {
      const pStart = stepPeriod(anchorPeriod, plan.frequency, offset);
      const dueDate = dueInPeriod(plan, pStart);
      const dueYmd = dayKey(dueDate);
      if (dueYmd < firstYmd) continue;
      const base = allowanceDue(plan, dueDate);
      const resolved = paidMap.get(allowanceKey(base)) ?? base;
      const daysFromToday = daysBetweenYmd(todayYmd, resolved.date);
      const phase: AllowanceTimelineItem['phase'] = offset < 0 ? 'past' : offset === 0 ? 'current' : 'upcoming';
      result.set(allowanceKey(resolved), { ...resolved, daysFromToday, phase });
    }
  }

  return [...result.values()].sort((a, b) => a.date.localeCompare(b.date) || a.memberId.localeCompare(b.memberId));
}

export function completeChore(chore: ChoreTask, memberId: string, date = dayKey(new Date())): ChoreCompletion {
  const entry: ChoreCompletion = {
    id: uid(),
    choreId: chore.id,
    title: chore.title,
    icon: chore.icon,
    memberId,
    cents: chore.cents,
    date,
  };
  financeStore.set((cur) => ({ ...cur, choreLogs: [entry, ...cur.choreLogs] }));
  return entry;
}

/** Logs a sporadic one-off chore/bonus directly without requiring a recurring chore template. */
export function completeAdHocChore(
  title: string,
  cents: number,
  icon: string,
  memberId: string,
  date = dayKey(new Date()),
): ChoreCompletion {
  const entry: ChoreCompletion = {
    id: uid(),
    choreId: `adhoc:${uid()}`,
    title: title.trim(),
    icon: icon.trim() || '✨',
    memberId,
    cents,
    date,
  };
  financeStore.set((cur) => ({ ...cur, choreLogs: [entry, ...cur.choreLogs] }));
  return entry;
}

export function setChoreLogPaid(logId: string, paid: boolean): void {
  const today = dayKey(new Date());
  financeStore.set((cur) => ({
    ...cur,
    choreLogs: cur.choreLogs.map((log) => {
      if (log.id !== logId) return log;
      if (paid) return { ...log, paidOn: log.paidOn ?? today };
      const { paidOn: _omit, ...rest } = log;
      void _omit;
      return rest;
    }),
  }));
}

export function payAllChoresForMember(memberId: string): string[] {
  const today = dayKey(new Date());
  const paidIds: string[] = [];
  financeStore.set((cur) => ({
    ...cur,
    choreLogs: cur.choreLogs.map((log) => {
      if (log.memberId !== memberId || log.paidOn) return log;
      paidIds.push(log.id);
      return { ...log, paidOn: today };
    }),
  }));
  return paidIds;
}

export function undoPayChores(logIds: readonly string[]): void {
  if (!logIds.length) return;
  const ids = new Set(logIds);
  financeStore.set((cur) => ({
    ...cur,
    choreLogs: cur.choreLogs.map((log) => {
      if (!ids.has(log.id)) return log;
      const { paidOn: _omit, ...rest } = log;
      void _omit;
      return rest;
    }),
  }));
}

export function openChoreBonusByMember(logs: readonly ChoreCompletion[]): Map<string, { cents: number; count: number }> {
  const map = new Map<string, { cents: number; count: number }>();
  for (const log of logs) {
    if (log.paidOn) continue;
    const prev = map.get(log.memberId) ?? { cents: 0, count: 0 };
    map.set(log.memberId, { cents: prev.cents + log.cents, count: prev.count + 1 });
  }
  return map;
}

export function paidThisMonthCents(data: Pick<FinanceData, 'paid' | 'choreLogs'>, today: Date): number {
  const monthPrefix = dayKey(today).slice(0, 7);
  let sum = 0;
  for (const item of data.paid) if (item.paidOn?.startsWith(monthPrefix)) sum += item.cents;
  for (const log of data.choreLogs) if (log.paidOn?.startsWith(monthPrefix)) sum += log.cents;
  return sum;
}

export function allowanceEntries(data: Pick<FinanceData, 'plans' | 'paid'>, range: DateRange): AllowanceDue[] {
  const paid = new Map(data.paid.map((item) => [allowanceKey(item), item]));
  const result = new Map<string, AllowanceDue>();
  const include = (item: AllowanceDue) => {
    const date = fromYmd(item.date);
    if (overlaps(date, addDays(date, 1), range.start, range.end)) result.set(allowanceKey(item), item);
  };
  for (const plan of data.plans) {
    const first = fromYmd(plan.firstDate);
    const start = range.start > first ? range.start : first;
    let period = plan.frequency === 'weekly' ? startOfWeek(start, 1) : startOfMonth(start);
    while (period < range.end) {
      const date = dueInPeriod(plan, period);
      if (date >= first) {
        const due = allowanceDue(plan, date);
        include(paid.get(allowanceKey(due)) ?? due);
      }
      period = plan.frequency === 'weekly' ? addDays(period, 7) : new Date(period.getFullYear(), period.getMonth() + 1, 1);
    }
  }
  for (const item of data.paid) include(item);
  return [...result.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function setAllowancePaid(due: AllowanceDue, paid: boolean): void {
  financeStore.set((cur) => {
    const key = allowanceKey(due);
    const recorded = cur.paid.find((item) => allowanceKey(item) === key);
    if (paid) return recorded ? cur : { ...cur, paid: [...cur.paid, { ...due, paidOn: dayKey(new Date()) }] };
    if (!recorded) return cur;
    // An allowance that went onto the balance leaves it again. A bonus booked with it stays there, it is still paid.
    const allowanceTxs = cur.allowanceTxs?.flatMap((tx) => {
      if (tx.kind !== 'credit' || tx.memberId !== recorded.memberId || tx.period !== recorded.period) return [tx];
      const cents = tx.cents - recorded.cents;
      if (cents <= 0) return [];
      const { period: _omit, ...rest } = tx;
      void _omit;
      return [{ ...rest, cents }];
    });
    return { ...cur, paid: cur.paid.filter((item) => item !== recorded), ...(allowanceTxs ? { allowanceTxs } : {}) };
  });
}

export function recordPayout(expected: FinanceData, due: AllowanceDue | undefined, logs: readonly ChoreCompletion[]) {
  if (financeStore.get() !== expected || (!due && !logs.length)) return;
  const paidOn = dayKey(new Date());
  const { paid, choreLogs } = expected;
  if (due && (due.paidOn || paid.some((p) => allowanceKey(p) === allowanceKey(due)))) return;
  if (logs.some((log) => log.paidOn || !choreLogs.includes(log) || (due && due.memberId !== log.memberId))) return;
  const next = {
    ...expected,
    paid: due ? [...paid, { memberId: due.memberId, period: due.period, date: due.date, cents: due.cents, paidOn }] : paid,
    choreLogs: choreLogs.map((log) => (logs.includes(log) ? { ...log, paidOn } : log)),
  };
  financeStore.set(next);
  return () => {
    const current = financeStore.get();
    if (current.paid !== next.paid || current.choreLogs !== next.choreLogs) return false;
    financeStore.set({ ...current, paid, choreLogs });
    return true;
  };
}

/** Computes the current allowance account balance (in cents) for one child. */
export function allowanceBalanceCents(txs: readonly AllowanceTransaction[] | undefined, memberId: string): number {
  if (!txs?.length) return 0;
  let total = 0;
  for (const tx of txs) {
    if (tx.memberId !== memberId) continue;
    total += tx.kind === 'credit' ? tx.cents : -tx.cents;
  }
  return total;
}

export function addAllowanceTransaction(tx: Omit<AllowanceTransaction, 'id' | 'createdAt'>): AllowanceTransaction | undefined {
  if (!tx.memberId || !validCents(tx.cents) || !isYmd(tx.date)) return undefined;
  const entry: AllowanceTransaction = {
    id: uid(),
    memberId: tx.memberId,
    date: tx.date,
    cents: tx.cents,
    kind: tx.kind,
    ...(tx.note?.trim() ? { note: tx.note.trim().slice(0, 120) } : {}),
    ...(tx.period ? { period: tx.period } : {}),
    createdAt: Date.now(),
  };
  financeStore.set((cur) => ({
    ...cur,
    allowanceTxs: [entry, ...(cur.allowanceTxs ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
  }));
  return entry;
}

export function removeAllowanceTransaction(id: string): AllowanceTransaction | undefined {
  let removed: AllowanceTransaction | undefined;
  financeStore.set((cur) => {
    const list = cur.allowanceTxs ?? [];
    removed = list.find((tx) => tx.id === id);
    if (!removed) return cur;
    return { ...cur, allowanceTxs: list.filter((tx) => tx.id !== id) };
  });
  return removed;
}

export function restoreAllowanceTransaction(tx: AllowanceTransaction): void {
  financeStore.set((cur) => {
    const list = cur.allowanceTxs ?? [];
    if (list.some((item) => item.id === tx.id)) return cur;
    return {
      ...cur,
      allowanceTxs: [tx, ...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    };
  });
}

/** Credits a due periodic allowance (and optional open bonuses) straight onto the child's balance account with atomic Undo. */
export function creditAllowanceToAccount(expected: FinanceData, due: AllowanceDue, logs: readonly ChoreCompletion[], note?: string) {
  if (financeStore.get() !== expected) return;
  const paidOn = dayKey(new Date());
  const { paid, choreLogs } = expected;
  const allowanceTxs = expected.allowanceTxs ?? [];
  if (due.paidOn || paid.some((p) => allowanceKey(p) === allowanceKey(due))) return;
  if (logs.some((log) => log.paidOn || !choreLogs.includes(log) || due.memberId !== log.memberId)) return;
  const totalCents = due.cents + logs.reduce((sum, l) => sum + l.cents, 0);
  const creditTx: AllowanceTransaction = {
    id: uid(),
    memberId: due.memberId,
    date: paidOn,
    cents: totalCents,
    kind: 'credit',
    note: note?.trim() ? note.trim().slice(0, 120) : undefined,
    period: due.period,
    createdAt: Date.now(),
  };
  const next: FinanceData = {
    ...expected,
    paid: [...paid, { memberId: due.memberId, period: due.period, date: due.date, cents: due.cents, paidOn }],
    choreLogs: choreLogs.map((log) => (logs.includes(log) ? { ...log, paidOn } : log)),
    allowanceTxs: [creditTx, ...allowanceTxs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
  };
  financeStore.set(next);
  return () => {
    const current = financeStore.get();
    if (current.paid !== next.paid || current.choreLogs !== next.choreLogs || current.allowanceTxs !== next.allowanceTxs) return false;
    financeStore.set({ ...current, paid, choreLogs, allowanceTxs });
    return true;
  };
}

export function expenseGroupKey(item: Expense): string {
  return item.groupId ? 'group:' + item.groupId : 'local:' + item.group;
}

export function defaultGroupIcon(name: string): string {
  const n = name.toLowerCase();
  if (/urlaub|trip|reise|ferien|holiday|flight/.test(n)) return '✈️';
  if (/haushalt|home|wohn|wg|haus|miete|house/.test(n)) return '🏠';
  if (/essen|dinner|restaurant|küche|food/.test(n)) return '🍽️';
  if (/einkauf|supermarkt|grocer|shop/.test(n)) return '🛒';
  if (/auto|sprit|tank|car|road/.test(n)) return '🚗';
  if (/party|feier|geburtstag|event|fest/.test(n)) return '🎉';
  if (/camp|zelt|outdoor/.test(n)) return '🏕️';
  return '💶';
}

export interface ResolvedExpenseGroup {
  key: string;
  id: string;
  name: string;
  icon: string;
  memberIds: string[];
  groupId: string | null;
  stored?: ExpenseGroup;
}

export function resolvedExpenseGroups(data: Pick<FinanceData, 'groups' | 'expenses'>): ResolvedExpenseGroup[] {
  const map = new Map<string, ResolvedExpenseGroup>();

  // 1. Explicitly saved groups (carry custom icon & participant memberIds)
  for (const g of data.groups ?? []) {
    const key = g.groupId ? 'group:' + g.groupId : 'local:' + g.name;
    map.set(key, {
      key,
      id: g.id,
      name: g.name,
      icon: g.icon || defaultGroupIcon(g.name),
      memberIds: [...g.memberIds],
      groupId: g.groupId ?? null,
      stored: g,
    });
  }

  // Include groups represented only by historical transactions.
  for (const item of data.expenses) {
    const key = expenseGroupKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        id: key,
        name: item.group,
        icon: defaultGroupIcon(item.group),
        memberIds: [],
        groupId: item.groupId ?? null,
      });
    }
  }

  return [...map.values()];
}

export function splitCents(cents: number, count: number, index: number) {
  return Math.floor(cents / count) + Number(index < cents % count);
}

/** What one entry does to the balances: the payer gains, everyone involved owes their share. Sums to zero. */
function expenseEffects(expense: Expense): { person: FinancePerson; cents: number }[] {
  const hasCustomShares =
    expense.shares &&
    expense.participants.every((p) => {
      const v = expense.shares![p.memberId ?? p.id];
      return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    }) &&
    expense.participants.reduce((s, p) => s + expense.shares![p.memberId ?? p.id], 0) === expense.cents;
  return [
    { person: expense.payer, cents: expense.cents },
    ...expense.participants.map((person, i) => ({
      person,
      cents: -(hasCustomShares ? expense.shares![person.memberId ?? person.id] : splitCents(expense.cents, expense.participants.length, i)),
    })),
  ];
}

export const personKey = (person: FinancePerson) => person.memberId ?? person.id;

export function expenseBalances(expenses: readonly Expense[]) {
  const balances = new Map<string, { person: FinancePerson; cents: number }>();
  for (const expense of expenses)
    for (const { person, cents } of expenseEffects(expense)) {
      const id = personKey(person);
      balances.set(id, { person, cents: (balances.get(id)?.cents ?? 0) + cents });
    }
  return [...balances.values()];
}

/** The latest entries, oldest first, each with everyone's balance right after it. The last one is the state of today. */
export function ledgerHistory(entries: readonly Expense[], limit = 60) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const running = new Map<string, number>();
  const steps = sorted.map((entry) => {
    for (const { person, cents } of expenseEffects(entry)) running.set(personKey(person), (running.get(personKey(person)) ?? 0) + cents);
    return { entry, balances: new Map(running) as ReadonlyMap<string, number> };
  });
  return steps.slice(-limit);
}

export function suggestedSettlements(balances: ReturnType<typeof expenseBalances>) {
  const payers = balances
    .filter((item) => item.cents < 0)
    .map((item) => ({ ...item, cents: -item.cents }))
    .sort((a, b) => b.cents - a.cents);
  const recipients = balances
    .filter((item) => item.cents > 0)
    .map((item) => ({ ...item }))
    .sort((a, b) => b.cents - a.cents);
  const transfers: { from: FinancePerson; to: FinancePerson; cents: number }[] = [];
  let payer = 0;
  let recipient = 0;
  while (payer < payers.length && recipient < recipients.length) {
    const from = payers[payer];
    const to = recipients[recipient];
    const cents = Math.min(from.cents, to.cents);
    transfers.push({ from: from.person, to: to.person, cents });
    from.cents -= cents;
    to.cents -= cents;
    if (from.cents === 0) payer++;
    if (to.cents === 0) recipient++;
  }
  return transfers;
}

export type Transfer = ReturnType<typeof suggestedSettlements>[number];

/** Spreads one payment over the open transfers of the same person, in their order. Never more than what is open. */
export function allocatePayment(transfers: readonly Transfer[], cents: number): Transfer[] {
  const out: Transfer[] = [];
  let left = cents;
  for (const transfer of transfers) {
    const part = Math.min(left, transfer.cents);
    if (part <= 0) break;
    out.push({ ...transfer, cents: part });
    left -= part;
  }
  return out;
}

/** Pulling someone towards the zero line: whole euros on the way, the exact amount once they are close to it. */
export function pulledCents(total: number, ratio: number): number {
  if (ratio >= 0.93) return total;
  return Math.max(0, Math.min(total, Math.round((total * ratio) / 100) * 100));
}

export function visibleTransfers(transfers: Transfer[], filter: ReadonlySet<string> | null) {
  return filter?.size ? transfers.filter(({ from, to }) => [from, to].some((p) => p.memberId && filter.has(p.memberId))) : transfers;
}

export function paymentPreview(entries: readonly Expense[], payer: string, recipient: string, cents: number) {
  const balances = expenseBalances(entries);
  const balance = (id: string) => balances.find((b) => (b.person.memberId ?? b.person.id) === id)?.cents ?? 0;
  const from = balance(payer);
  const to = balance(recipient);
  return { from, to, afterFrom: from + cents, afterTo: to - cents, warn: from + cents > 0 || to - cents < 0 };
}

export function groupLedgers(data: Pick<FinanceData, 'groups' | 'expenses'>, language?: string) {
  const groups = resolvedExpenseGroups(data);
  const byGroup = new Map<string, Expense[]>();
  for (const entry of data.expenses) {
    const key = expenseGroupKey(entry);
    const ledger = byGroup.get(key);
    if (ledger) ledger.push(entry);
    else byGroup.set(key, [entry]);
  }
  const ledgers = groups.map((group) => {
    const entries = (byGroup.get(group.key) ?? []).sort((a, b) => b.date.localeCompare(a.date));
    const balances = expenseBalances(entries);
    const transfers = group.stored?.splid?.skipped ? [] : suggestedSettlements(balances);
    const duplicate = groups.some((other) => other.key !== group.key && other.name === group.name);
    const label = duplicate && group.groupId ? `${group.name} · ${group.stored?.splid ? 'Splid' : group.groupId}` : group.name;
    let last: Expense | undefined;
    for (const entry of entries) {
      if (last && entry.date !== last.date) break;
      if (!entry.settlement) last = entry;
    }
    return { group, entries, balances, transfers, label, last };
  });
  if (language)
    ledgers.sort(
      (a, b) =>
        (a.label || t('finance.household')).localeCompare(b.label || t('finance.household'), language) ||
        a.group.key.localeCompare(b.group.key),
    );
  return ledgers;
}

// A stale non-empty selection must not expose every child's payouts.
export function allowanceMembers<T extends { id: string }>(members: readonly T[], allowed: readonly string[] | undefined) {
  return members.filter((m) => !allowed || allowed.includes(m.id));
}

/** The dashboard shows one payment from a single group's ledger. */
export function firstOpenSettlement(expenses: Expense[], groupsData?: ExpenseGroup[]) {
  for (const { transfers, label } of groupLedgers({ expenses, groups: groupsData })) {
    const [payment] = transfers;
    if (!payment) continue;
    return { ...payment, group: label };
  }
}

export function pruneFinanceMember(memberId: string): void {
  const detach = (person: FinancePerson) => (person.memberId === memberId ? { id: person.id, name: person.name } : person);
  financeStore.set((cur) => ({
    plans: cur.plans.filter((plan) => plan.memberId !== memberId),
    paid: cur.paid.filter((item) => item.memberId !== memberId),
    expenses: cur.expenses.map((expense) => ({ ...expense, payer: detach(expense.payer), participants: expense.participants.map(detach) })),
    groups: (cur.groups ?? []).map((g) => ({ ...g, memberIds: g.memberIds.filter((id) => id !== memberId) })),
    chores: cur.chores,
    choreLogs: cur.choreLogs.filter((log) => log.memberId !== memberId),
    allowanceTxs: (cur.allowanceTxs ?? []).filter((tx) => tx.memberId !== memberId),
  }));
}

export function expandAllowanceCalendar(range: DateRange): CalEvent[] {
  const settings = financeSettingsStore.get();
  if (!settings.showInCalendar || !isFinanceFeatureEnabled(settings, 'allowance')) return [];
  const members = new Set(
    allowanceMembers(configStore.get().members, miniAppsStore.get().builtInMembers?.finance).map((member) => member.id),
  );
  return allowanceEntries(financeStore.get(), range)
    .filter((due) => members.has(due.memberId))
    .map((due) => {
      const start = fromYmd(due.date);
      return {
        key: `finance:${allowanceKey(due)}`,
        title: t(due.paidOn ? 'finance.calendarPaid' : 'finance.calendarOpen'),
        start,
        end: addDays(start, 1),
        allDay: true,
        sourceModuleId: 'finance',
        calendarMemberScoped: true,
        memberIds: [due.memberId],
      };
    });
}

let calendarSnapshot: { data: FinanceData; settings: FinanceSettings; allowed?: readonly string[] } | undefined;
registerCalendarProvider({
  moduleId: 'finance',
  subscribe: (fn) => {
    const a = financeStore.subscribe(fn);
    const b = financeSettingsStore.subscribe(fn);
    const c = miniAppsStore.subscribe(fn);
    return () => {
      a();
      b();
      c();
    };
  },
  getSnapshot: () => {
    const data = financeStore.get(),
      settings = financeSettingsStore.get(),
      allowed = miniAppsStore.get().builtInMembers?.finance;
    if (calendarSnapshot?.data !== data || calendarSnapshot.settings !== settings || calendarSnapshot.allowed !== allowed)
      calendarSnapshot = { data, settings, allowed };
    return calendarSnapshot;
  },
  expand: expandAllowanceCalendar,
});
