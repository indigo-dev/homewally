import { beforeEach, describe, expect, it } from 'vitest';
import { expensesFromSheet } from '../finance/readExpenseWorkbook';
import { configStore, defaultConfig } from './config';
import {
  allowanceEntries,
  centsFromInput,
  currentAllowance,
  expandAllowanceCalendar,
  expenseBalances,
  financeStore,
  pruneFinanceMember,
  setAllowancePaid,
  suggestedSettlements,
  type AllowancePlan,
  type Expense,
  type FinancePerson,
} from './finance';
import { parseYmd } from './localEvents';

const anna = { id: 'a', name: 'Anna', memberId: 'a' };
const sam = { id: 's', name: 'Sam', memberId: 's' };
const plan: AllowancePlan = { memberId: anna.id, cents: 1000, firstDate: '2026-01-31', frequency: 'monthly' };
const dates = (start: string, end: string) => ({ start: parseYmd(start), end: parseYmd(end) });
const expense = (payer: FinancePerson, participants: FinancePerson[], cents: number, settlement = false): Expense => ({
  id: 'entry',
  title: 'Test',
  date: '2026-02-01',
  group: '',
  payer,
  participants,
  cents,
  settlement,
});

beforeEach(() => {
  financeStore.restore({});
  configStore.restore({ ...defaultConfig(), members: [{ id: 'a', name: 'Anna', color: '#888888', avatar: { type: 'initials' } }] });
});

describe('family finances', () => {
  it('uses the last day of shorter months, then restores the selected due day', () => {
    const items = allowanceEntries({ plans: [plan], paid: [] }, dates('2026-01-01', '2026-05-01'));
    expect(items.map((item) => item.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(currentAllowance(plan, parseYmd('2026-02-01'), []).date).toBe('2026-02-28');
  });

  it('puts the payout status on the due date and retains it across schedule changes until reopened', () => {
    financeStore.set({ plans: [plan], paid: [], expenses: [] });
    const period = dates('2026-02-01', '2026-03-01');
    const [due] = allowanceEntries(financeStore.get(), period);
    const [open] = expandAllowanceCalendar(period);
    expect(open).toMatchObject({ title: expect.stringMatching(/offen|due/i), allDay: true, sourceModuleId: 'finance', memberIds: ['a'] });
    expect(open.start).toEqual(parseYmd('2026-02-28'));
    setAllowancePaid(due, true);
    setAllowancePaid(due, true);
    expect(financeStore.get().paid).toHaveLength(1);
    financeStore.set((cur) => ({ ...cur, plans: [{ ...plan, firstDate: '2026-01-10', cents: 1200 }] }));
    const [paid] = expandAllowanceCalendar(period);
    expect(paid).toMatchObject({ key: open.key, start: open.start, title: expect.stringMatching(/ausgezahlt|paid/i) });
    expect(currentAllowance(financeStore.get().plans[0], parseYmd('2026-02-16'), financeStore.get().paid).cents).toBe(1000);
    setAllowancePaid(due, false);
    expect(expandAllowanceCalendar(period)[0].start).toEqual(parseYmd('2026-02-10'));
  });

  it('puts weekly payouts on the scheduled weekdays and prunes removed children', () => {
    financeStore.set({
      plans: [{ ...plan, firstDate: '2026-12-25', frequency: 'weekly' }],
      paid: [],
      expenses: [expense(anna, [sam], 501)],
    });
    expect(allowanceEntries(financeStore.get(), dates('2026-12-20', '2027-01-02')).map((item) => item.date)).toEqual([
      '2026-12-25',
      '2027-01-01',
    ]);
    pruneFinanceMember('a');
    expect(financeStore.get().plans).toEqual([]);
    expect(financeStore.get().expenses[0].payer).toEqual({ id: 'a', name: 'Anna' });
  });

  it('splits cents exactly and accounts for recorded settlements', () => {
    const split = expense(anna, [anna, sam], 501);
    const balances = expenseBalances([split]);
    expect(balances.map((item) => item.cents)).toEqual([250, -250]);
    expect(suggestedSettlements(balances)).toEqual([{ from: sam, to: anna, cents: 250 }]);
    expect(suggestedSettlements(expenseBalances([split, expense(sam, [anna], 250, true)]))).toEqual([]);
    expect(centsFromInput('12,30')).toBe(1230);
    expect(centsFromInput('0.009')).toBeUndefined();
    expect(centsFromInput('-1')).toBeUndefined();
  });

  it('imports identifiable euro expense rows and drops unsupported currencies or splits', () => {
    const rows = [
      ['Beschreibung', 'Datum', 'Betrag', 'Bezahlt von', 'Teilnehmer', 'Währung'],
      ['Diner', '05.12.2026', '15,50', 'Anna', 'Anna; Sam', 'EUR'],
      ['Rail', '2026-12-05', '40', 'Sam', 'Anna; Sam', 'USD'],
      ['Hotel', '2026-12-05', '120', 'Anna', 'Everyone', 'EUR'],
    ];
    const result = expensesFromSheet(rows, 'Urlaub', configStore.get().members);
    expect(result.skipped).toBe(2);
    expect(result.expenses).toMatchObject([
      { title: 'Diner', date: '2026-12-05', cents: 1550, payer: anna, participants: [anna, { name: 'Sam' }] },
    ]);
    expect(expensesFromSheet(rows, 'Urlaub', []).expenses[0].id).toBe(result.expenses[0].id);
  });
});
