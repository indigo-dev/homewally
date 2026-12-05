import type { CalEvent, DateRange } from '../types';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { addDays, dayKey, overlaps, startOfMonth, startOfWeek } from './dates';
import { configStore } from './config';
import { parseYmd as fromYmd } from './localEvents';
import { isRecord, persisted } from './persisted';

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
  title: string;
  date: string;
  cents: number;
  payer: FinancePerson;
  participants: FinancePerson[];
  settlement?: boolean;
}

interface FinanceData {
  plans: AllowancePlan[];
  paid: AllowanceDue[];
  expenses: Expense[];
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

function parseFinance(raw: unknown): FinanceData {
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
      title: row.title,
      date: row.date,
      cents: row.cents,
      payer,
      participants,
      settlement: row.settlement === true,
    };
  });
  return {
    plans: [...new Map(plans.map((plan) => [plan.memberId, plan])).values()],
    paid: [...new Map(paid.map((item) => [allowanceKey(item), item])).values()],
    expenses: [...new Map(expenses.map((expense) => [expense.id, expense])).values()],
  };
}

export const financeStore = persisted<FinanceData>('fc.finance', parseFinance);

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
    if (paid && cur.paid.some((item) => allowanceKey(item) === key)) return cur;
    return {
      ...cur,
      paid: paid ? [...cur.paid, { ...due, paidOn: dayKey(new Date()) }] : cur.paid.filter((item) => allowanceKey(item) !== key),
    };
  });
}

export function expenseBalances(expenses: readonly Expense[]) {
  const balances = new Map<string, { person: FinancePerson; cents: number }>();
  const credit = (person: FinancePerson, cents: number) => {
    balances.set(person.id, { person, cents: (balances.get(person.id)?.cents ?? 0) + cents });
  };
  for (const expense of expenses) {
    const share = Math.floor(expense.cents / expense.participants.length);
    const remainder = expense.cents % expense.participants.length;
    credit(expense.payer, expense.cents);
    expense.participants.forEach((person, i) => credit(person, -(share + Number(i < remainder))));
  }
  return [...balances.values()];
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

export function pruneFinanceMember(memberId: string): void {
  const detach = (person: FinancePerson) => (person.memberId === memberId ? { id: person.id, name: person.name } : person);
  financeStore.set((cur) => ({
    plans: cur.plans.filter((plan) => plan.memberId !== memberId),
    paid: cur.paid.filter((item) => item.memberId !== memberId),
    expenses: cur.expenses.map((expense) => ({ ...expense, payer: detach(expense.payer), participants: expense.participants.map(detach) })),
  }));
}

export function expandAllowanceCalendar(range: DateRange): CalEvent[] {
  const members = new Set(configStore.get().members.map((member) => member.id));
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

registerCalendarProvider({
  moduleId: 'finance',
  subscribe: financeStore.subscribe,
  getSnapshot: financeStore.get,
  expand: expandAllowanceCalendar,
});
