import { beforeEach, describe, expect, it } from 'vitest';
import { expensesFromSheet } from '../finance/readExpenseWorkbook';
import { configStore, defaultConfig } from './config';
import {
  allowanceEntries,
  allowanceTimeline,
  centsFromInput,
  completeAdHocChore,
  completeChore,
  currentAllowance,
  daysBetweenYmd,
  defaultFinanceFeature,
  expandAllowanceCalendar,
  expenseBalances,
  expenseGroupKey,
  expenseGroups,
  firstOpenSettlement,
  financeSettingsStore,
  financeStore,
  isBasicFinanceFeature,
  isFinanceFeatureEnabled,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  paidThisMonthCents,
  payAllChoresForMember,
  pruneFinanceMember,
  resolvedExpenseGroups,
  setAllowancePaid,
  setChoreLogPaid,
  suggestedSettlements,
  undoPayChores,
  visibleFinanceFeatures,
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
  financeSettingsStore.restore({});
  configStore.restore({ ...defaultConfig(), members: [{ id: 'a', name: 'Anna', color: '#888888', avatar: { type: 'initials' } }] });
});

describe('family finances', () => {
  it('uses the last day of shorter months, then restores the selected due day', () => {
    const items = allowanceEntries({ plans: [plan], paid: [] }, dates('2026-01-01', '2026-05-01'));
    expect(items.map((item) => item.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(currentAllowance(plan, parseYmd('2026-02-01'), []).date).toBe('2026-02-28');
  });

  it('puts the payout status on the due date and retains it across schedule changes until reopened', () => {
    financeStore.set({ plans: [plan], paid: [], expenses: [], chores: [], choreLogs: [], splidGroups: [] });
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
      chores: [],
      choreLogs: [],
      splidGroups: [],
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

  it('builds an allowance timeline with past, next countdown and upcoming dates', () => {
    const weeklyPlan: AllowancePlan = { memberId: anna.id, cents: 500, firstDate: '2026-11-06', frequency: 'weekly' };
    const today = parseYmd('2026-12-06'); // Sunday
    // Current period's Friday was 2026-12-04 (2 days ago) -> unpaid means it is 'current' and overdue (-2)
    const unpaidTimeline = allowanceTimeline({ plans: [weeklyPlan], paid: [] }, today, { pastPeriods: 2, futurePeriods: 2 });
    expect(unpaidTimeline.map((item) => [item.date, item.phase, item.daysFromToday])).toEqual([
      ['2026-11-20', 'past', -16],
      ['2026-11-27', 'past', -9],
      ['2026-12-04', 'current', -2],
      ['2026-12-11', 'upcoming', 5],
      ['2026-12-18', 'upcoming', 12],
    ]);

    // Once 2026-12-04 is paid, 2026-12-11 (+5 days) becomes the 'current' next target
    const paidDec4 = { memberId: anna.id, cents: 500, date: '2026-12-04', period: 'week:2026-11-30', paidOn: '2026-12-04' };
    const nextInfo = nextAllowanceForPlan(weeklyPlan, today, [paidDec4]);
    expect(nextInfo.next.date).toBe('2026-12-11');
    expect(nextInfo.daysUntilNext).toBe(5);
    expect(daysBetweenYmd('2026-12-06', '2026-12-11')).toBe(5);

    const paidTimeline = allowanceTimeline({ plans: [weeklyPlan], paid: [paidDec4] }, today, { pastPeriods: 1, futurePeriods: 1 });
    expect(paidTimeline.map((item) => [item.date, item.phase, Boolean(item.paidOn)])).toEqual([
      ['2026-12-04', 'past', true],
      ['2026-12-11', 'current', false],
      ['2026-12-18', 'upcoming', false],
    ]);
  });

  it('tracks earnable chores, bonus payouts, undo, monthly totals and member pruning', () => {
    const chore = { id: 'c1', title: 'Müll rausbringen', cents: 150, icon: '🗑️' };
    financeStore.set((cur) => ({ ...cur, chores: [chore] }));
    const log1 = completeChore(chore, anna.id, '2026-12-05');
    const log2 = completeChore(chore, anna.id, '2026-12-06');

    expect(openChoreBonusByMember(financeStore.get().choreLogs).get(anna.id)).toEqual({ cents: 300, count: 2 });

    setChoreLogPaid(log1.id, true);
    expect(openChoreBonusByMember(financeStore.get().choreLogs).get(anna.id)).toEqual({ cents: 150, count: 1 });

    const paidIds = payAllChoresForMember(anna.id);
    expect(paidIds).toEqual([log2.id]);
    expect(openChoreBonusByMember(financeStore.get().choreLogs).get(anna.id)).toBeUndefined();
    expect(paidThisMonthCents(financeStore.get(), new Date())).toBe(300);

    undoPayChores(paidIds);
    expect(openChoreBonusByMember(financeStore.get().choreLogs).get(anna.id)).toEqual({ cents: 150, count: 1 });

    pruneFinanceMember(anna.id);
    expect(financeStore.get().choreLogs).toEqual([]);

    // showInCalendar setting toggles calendar expansion
    financeStore.set((cur) => ({ ...cur, plans: [plan] }));
    const period = dates('2026-02-01', '2026-03-01');
    expect(expandAllowanceCalendar(period)).toHaveLength(1);
    financeSettingsStore.set({ defaultTab: 'expenses', showInCalendar: false });
    expect(expandAllowanceCalendar(period)).toEqual([]);
  });
});

it('separates colliding group names and migrates older settlements only for an unambiguous group', () => {
  const row = { ...expense(anna, [sam], 300), group: 'Trip' };
  const a = { ...row, id: 'splid:a:e1' };
  const b = { ...row, id: 'splid:b:e2' };
  const links = ['a', 'b'].map((groupId) => ({ groupId, groupName: 'Trip', inviteCode: groupId }));
  financeStore.restore({ expenses: [a, b, row], splidGroups: links });
  expect(financeStore.get().expenses.map(expenseGroupKey)).toEqual(['splid:a', 'splid:b', 'local:Trip']);
  expect(expenseGroups(financeStore.get().expenses, links)).toHaveLength(3);
  financeStore.restore({ expenses: [a, row, { ...row, id: 'manual', splidGroupId: null }], splidGroups: links.slice(0, 1) });
  expect(financeStore.get().expenses.map(expenseGroupKey)).toEqual(['splid:a', 'splid:a', 'local:Trip']);
  financeStore.reload();
  expect(financeStore.get().expenses[1].splidGroupId).toBe('a');
});

it('keeps opposite debts in identically named groups visible in the dashboard', () => {
  const a = { ...expense(anna, [sam], 300), id: 'splid:a:e1', group: 'Trip' };
  const b = { ...expense(sam, [anna], 300), id: 'splid:b:e2', group: 'Trip' };
  expect(firstOpenSettlement([a, b], [])).toEqual({ from: sam, to: anna, cents: 300, group: 'Trip · a' });
  const paid = { ...expense(sam, [anna], 300, true), splidGroupId: 'a', group: 'Trip' };
  expect(firstOpenSettlement([a, paid, b], [])).toEqual({ from: anna, to: sam, cents: 300, group: 'Trip · b' });
  expect(firstOpenSettlement([a, paid], [])).toBeUndefined();
});

it('resolves first-class expense groups, logs sporadic chores, and supports modular finance features', () => {
  const grp = { id: 'g-home', name: 'Haushalt', icon: '🏠', memberIds: ['a', 's'] };
  financeStore.restore({
    groups: [grp],
    expenses: [{ ...expense(anna, [anna, sam], 2000), group: 'Haushalt' }],
    splidGroups: [{ inviteCode: 'ABC123DEF', groupId: 'sp1', groupName: 'Urlaub' }],
  });
  const resolved = resolvedExpenseGroups(financeStore.get());
  expect(resolved).toHaveLength(2);
  expect(resolved.find((g) => g.name === 'Haushalt')).toMatchObject({ icon: '🏠', memberIds: ['a', 's'], splidId: null });
  expect(resolved.find((g) => g.splidId === 'sp1')).toMatchObject({ name: 'Urlaub', icon: '✈️', inviteCode: 'ABC123DEF' });

  // Pruning a member removes them from group participants
  pruneFinanceMember('a');
  expect(financeStore.get().groups?.[0].memberIds).toEqual(['s']);

  // Sporadic one-off chore logging
  const adhoc = completeAdHocChore('Auto waschen', 500, '🚗', 's', '2026-12-13');
  expect(adhoc).toMatchObject({ title: 'Auto waschen', cents: 500, icon: '🚗', memberId: 's' });
  expect(openChoreBonusByMember(financeStore.get().choreLogs).get('s')).toEqual({ cents: 500, count: 1 });

  // Modular feature order & legacy defaultTab migration
  financeSettingsStore.restore({ defaultTab: 'allowance', showInCalendar: true });
  expect(isBasicFinanceFeature('expenses')).toBe(true);
  expect(isFinanceFeatureEnabled(financeSettingsStore.get(), 'allowance')).toBe(true);
  expect(visibleFinanceFeatures(financeSettingsStore.get())).toEqual(['allowance', 'expenses']);
  expect(defaultFinanceFeature(financeSettingsStore.get())).toBe('allowance');
});
