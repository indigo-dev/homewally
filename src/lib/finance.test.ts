import { beforeEach, describe, expect, it } from 'vitest';
import { configStore, defaultConfig } from './config';
import { miniAppsStore, setBuiltInMiniAppMembers } from '../modules/miniAppsStore';
import {
  addAllowanceTransaction,
  allocatePayment,
  allowanceBalanceCents,
  allowanceEntries,
  allowanceSteps,
  allowanceTimeline,
  centsFromInput,
  completeAdHocChore,
  completeChore,
  creditAllowanceToAccount,
  currentAllowance,
  daysBetweenYmd,
  defaultFinanceFeature,
  expandAllowanceCalendar,
  expenseBalances,
  expenseGroupKey,
  groupLedgers,
  ledgerHistory,
  moneyPieces,
  paymentPreview,
  pulledCents,
  recordPayout,
  removeAllowanceTransaction,
  restoreAllowanceTransaction,
  visibleTransfers,
  firstOpenSettlement,
  financeSettingsStore,
  financeStore,
  clearLegacyFinanceCodes,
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
  it('filters whole-ledger suggestions and checks both sides of a partial payment', () => {
    const lea = { id: 'l', memberId: 'l', name: 'Lea' };
    const entries = [expense(anna, [anna, sam, lea], 9000)];
    const [{ transfers }] = groupLedgers({ expenses: entries });
    expect(visibleTransfers(transfers, new Set(['l']))).toEqual([{ from: lea, to: anna, cents: 3000 }]);
    expect(paymentPreview(entries, 'l', 'a', 2000)).toMatchObject({ afterFrom: -1000, afterTo: 4000, warn: false });
    expect(paymentPreview(entries, 'l', 'a', 4000).warn).toBe(true);
    expect(paymentPreview(entries, 'a', 'l', 1000).warn).toBe(true);
    expect(paymentPreview([expense(anna, [sam], 500), expense(lea, [sam], 500)], 's', 'a', 600).warn).toBe(true);
  });

  it('does not pay unseen bonuses or undo a subsequent change', () => {
    const due = currentAllowance(plan, parseYmd('2026-02-28'), []);
    financeStore.restore({ plans: [plan] });
    const before = financeStore.get();
    const log = completeAdHocChore('Laundry', 250, '✨', 'a');
    expect(recordPayout(before, due, [])).toBeUndefined();
    const restore = recordPayout(financeStore.get(), due, [log]);
    expect(financeStore.get().choreLogs[0].paidOn).toBeTruthy();
    expect(restore?.()).toBe(true);
    expect(financeStore.get().paid).toEqual([]);
    const stale = recordPayout(financeStore.get(), due, [log]);
    setChoreLogPaid(log.id, false);
    expect(stale?.()).toBe(false);
    expect(financeStore.get().paid).toHaveLength(1);
  });

  it('hides excluded and disabled allowances without deleting calendar data', () => {
    const previous = miniAppsStore.get();
    const range = dates('2026-02-01', '2026-03-01');
    try {
      financeStore.restore({ plans: [plan] });
      setBuiltInMiniAppMembers('finance', ['s']);
      expect(expandAllowanceCalendar(range)).toEqual([]);
      setBuiltInMiniAppMembers('finance', []);
      expect(expandAllowanceCalendar(range)).toEqual([]);
      setBuiltInMiniAppMembers('finance', undefined);
      expect(expandAllowanceCalendar(range)).toHaveLength(1);
      financeSettingsStore.restore({ enabledFeatures: { allowance: false }, showInCalendar: true });
      expect(expandAllowanceCalendar(range)).toEqual([]);
      expect(financeStore.get().plans).toEqual([plan]);
    } finally {
      miniAppsStore.set(previous);
    }
  });
  it('uses the last day of shorter months, then restores the selected due day', () => {
    const items = allowanceEntries({ plans: [plan], paid: [] }, dates('2026-01-01', '2026-05-01'));
    expect(items.map((item) => item.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(currentAllowance(plan, parseYmd('2026-02-01'), []).date).toBe('2026-02-28');
  });

  it('puts the payout status on the due date and retains it across schedule changes until reopened', () => {
    financeStore.set({ plans: [plan], paid: [], expenses: [], chores: [], choreLogs: [] });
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
  expect(financeStore.get().expenses.map(expenseGroupKey)).toEqual(['group:a', 'group:b', 'local:Trip']);
  expect(resolvedExpenseGroups(financeStore.get())).toHaveLength(3);
  financeStore.restore({ expenses: [a, row, { ...row, id: 'manual', splidGroupId: null }], splidGroups: links.slice(0, 1) });
  expect(financeStore.get().expenses.map(expenseGroupKey)).toEqual(['group:a', 'group:a', 'local:Trip']);
  financeStore.reload();
  expect(financeStore.get().expenses[1].groupId).toBe('a');
});

it('keeps opposite debts in identically named groups visible in the dashboard', () => {
  const a = { ...expense(anna, [sam], 300), id: 'e1', groupId: 'a', group: 'Trip' };
  const b = { ...expense(sam, [anna], 300), id: 'e2', groupId: 'b', group: 'Trip' };
  expect(firstOpenSettlement([a, b], [])).toEqual({ from: sam, to: anna, cents: 300, group: 'Trip · a' });
  const paid = { ...expense(sam, [anna], 300, true), groupId: 'a', group: 'Trip' };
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
  expect(resolved.find((g) => g.name === 'Haushalt')).toMatchObject({ icon: '🏠', memberIds: ['a', 's'], groupId: null });
  expect(resolved.find((g) => g.groupId === 'sp1')).toMatchObject({ name: 'Urlaub', icon: '✈️' });
  expect(JSON.stringify(financeStore.get())).not.toContain('ABC123DEF');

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

it('removes old access codes on disk without erasing unrecognized data', () => {
  const raw = {
    groups: [{ splidInviteCode: 'PRIVATE', custom: 1 }],
    splidGroups: [{ inviteCode: 'PRIVATE', groupId: 'g' }],
    expenses: [null],
  };
  localStorage.setItem('fc.finance', JSON.stringify(raw));
  try {
    clearLegacyFinanceCodes();
    expect(JSON.parse(localStorage.getItem('fc.finance')!)).toEqual({
      groups: [{ custom: 1 }],
      splidGroups: [{ groupId: 'g' }],
      expenses: [null],
    });
  } finally {
    financeStore.restore({});
  }
});
it('settles a historical participant against the linked family member', () => {
  const debt = expense({ ...anna, id: 'old' }, [sam], 300);
  expect(suggestedSettlements(expenseBalances([debt, expense(sam, [anna], 300, true)]))).toEqual([]);
});

it('manages allowance balance accounts with credits, payouts, atomic undo, pruning and chores default off', () => {
  expect(financeSettingsStore.get().choresEnabled).toBe(false);
  financeStore.restore({ plans: [plan] });

  const due = currentAllowance(plan, parseYmd('2026-02-28'), []);
  const undoCredit = creditAllowanceToAccount(financeStore.get(), due, [], 'Taschengeld');
  expect(undoCredit).toBeDefined();
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(1000);
  expect(financeStore.get().paid).toHaveLength(1);

  const payoutTx = addAllowanceTransaction({ memberId: anna.id, date: '2026-03-01', cents: 400, kind: 'payout', note: 'Buch' });
  expect(payoutTx).toBeDefined();
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(600);

  const removed = removeAllowanceTransaction(payoutTx!.id);
  expect(removed?.id).toBe(payoutTx!.id);
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(1000);

  restoreAllowanceTransaction(removed!);
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(600);

  // Deleting member prunes their allowanceTxs as well
  pruneFinanceMember(anna.id);
  expect(financeStore.get().allowanceTxs).toEqual([]);

  // Atomic undo of creditAllowanceToAccount restores both paid and allowanceTxs
  financeStore.restore({ plans: [plan] });
  const undoFresh = creditAllowanceToAccount(financeStore.get(), due, [], 'Taschengeld');
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(1000);
  expect(undoFresh?.()).toBe(true);
  expect(allowanceBalanceCents(financeStore.get().allowanceTxs, anna.id)).toBe(0);
  expect(financeStore.get().paid).toEqual([]);
});

it('supports custom per-participant expense shares alongside default equal splits', () => {
  const custom = {
    ...expense(anna, [anna, sam], 1000),
    shares: { [anna.id]: 300, [sam.id]: 700 },
  };
  expect(suggestedSettlements(expenseBalances([custom]))).toEqual([{ from: sam, to: anna, cents: 700 }]);
});

describe('zero line', () => {
  const lea = { id: 'l', memberId: 'l', name: 'Lea' };
  const on = (id: string, date: string, item: Expense): Expense => ({ ...item, id, date });

  it('walks through the entries by date and ends at the balances of today', () => {
    const entries = [
      on('2', '2026-02-03', expense(sam, [anna, sam, lea], 1000)),
      on('1', '2026-02-01', expense(anna, [anna, sam], 501)),
      on('3', '2026-02-03', expense(sam, [anna], 100, true)),
    ];
    const steps = ledgerHistory(entries);
    expect(steps.map((s) => s.entry.id)).toEqual(['1', '2', '3']);
    expect(Object.fromEntries(steps[0].balances)).toEqual({ a: 250, s: -250 });
    for (const { balances } of steps) expect([...balances.values()].reduce((a, b) => a + b, 0)).toBe(0);
    expect(Object.fromEntries(steps[2].balances)).toEqual(
      Object.fromEntries(expenseBalances(entries).map((b) => [b.person.memberId, b.cents])),
    );
    const latest = ledgerHistory(entries, 1);
    expect(latest).toHaveLength(1);
    expect(Object.fromEntries(latest[0].balances)).toEqual(Object.fromEntries(steps[2].balances));
  });

  it('spreads a payment over several transfers without ever exceeding them', () => {
    const transfers = [
      { from: lea, to: anna, cents: 1050 },
      { from: lea, to: sam, cents: 333 },
    ];
    expect(allocatePayment(transfers, 1383).map((p) => p.cents)).toEqual([1050, 333]);
    expect(allocatePayment(transfers, 1100).map((p) => p.cents)).toEqual([1050, 50]);
    expect(allocatePayment(transfers, 500).map((p) => p.cents)).toEqual([500]);
    expect(allocatePayment(transfers, 9999).map((p) => p.cents)).toEqual([1050, 333]);
    expect(allocatePayment(transfers, 0)).toEqual([]);
  });

  it('pulls in whole euros and snaps to the exact amount at the line', () => {
    expect(pulledCents(3025, 0.5)).toBe(1500);
    expect(pulledCents(3025, 0.95)).toBe(3025);
    expect(pulledCents(3025, 2)).toBe(3025);
    expect(pulledCents(3025, -1)).toBe(0);
    expect(pulledCents(80, 0.8)).toBe(80);
  });
});

describe('allowance at a glance', () => {
  const weekly: AllowancePlan = { memberId: 'a', cents: 800, firstDate: '2026-12-11', frequency: 'weekly' };

  it('answers for every period whether the allowance was received', () => {
    const paid = [{ memberId: 'a', cents: 800, date: '2026-12-11', period: 'week:2026-12-07', paidOn: '2026-12-12' }];
    const at = (day: string) => allowanceSteps(weekly, parseYmd(day), paid).map((s) => [s.date, s.state]);
    expect(at('2026-12-23')).toEqual([
      ['2026-12-11', 'got'],
      ['2026-12-18', 'open'],
      ['2026-12-25', 'soon'],
    ]);
    expect(at('2026-12-25').at(-1)).toEqual(['2026-12-25', 'open']);
    expect(at('2026-12-01')).toEqual([['2026-12-11', 'got']]);
    expect(allowanceSteps({ ...weekly, firstDate: '2027-01-08' }, parseYmd('2026-12-23'), [])).toMatchObject([
      { date: '2027-01-08', state: 'soon' },
    ]);
  });

  it('shows every balance as pieces that add up exactly and leave change', () => {
    for (const cents of [0, 1, 99, 500, 800, 999, 1000, 1500, 1750, 2000, 10000, 12345, 99999]) {
      const { pieces, rest } = moneyPieces(cents);
      expect(pieces.reduce((a, b) => a + b, 0) + rest).toBe(cents);
      expect(rest).toBe(0);
    }
    expect(moneyPieces(2000).pieces).toEqual([1000, 500, 200, 200, 100]);
    expect(moneyPieces(-300)).toEqual({ pieces: [], rest: 0 });
    const huge = moneyPieces(100_000_000);
    expect(huge.pieces).toHaveLength(24);
    expect(huge.pieces.reduce((a, b) => a + b, 0) + huge.rest).toBe(100_000_000);
  });

  it('takes a credited allowance off the balance again when it is reopened, but keeps the bonus', () => {
    completeAdHocChore('Müll', 150, '🗑️', 'a');
    const [due] = allowanceSteps(weekly, parseYmd('2026-12-11'), []);
    creditAllowanceToAccount(financeStore.get(), due, financeStore.get().choreLogs);
    expect(allowanceBalanceCents(financeStore.get().allowanceTxs, 'a')).toBe(950);
    setAllowancePaid(due, false);
    expect(allowanceBalanceCents(financeStore.get().allowanceTxs, 'a')).toBe(150);
    creditAllowanceToAccount(financeStore.get(), due, []);
    expect(allowanceBalanceCents(financeStore.get().allowanceTxs, 'a')).toBe(950);
    setAllowancePaid(due, false);
    expect(allowanceBalanceCents(financeStore.get().allowanceTxs, 'a')).toBe(150);
  });
});
