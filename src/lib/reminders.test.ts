import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCalendarMonths,
  advanceDueDate,
  completeReminderItem,
  createEntityWithReminders,
  defaultRemindersSettings,
  defaultRemindersState,
  dueReminderNudges,
  escalationCadenceDays,
  expandReminderEvents,
  findReminderByQuery,
  markReminderNudged,
  nextReminderNudge,
  parseRemindersState,
  scopedReminders,
  upsertReminderItem,
  pruneRemindersMember,
  reminderNudgesStore,
  remindersSettingsStore,
  remindersStore,
  removeReminderEntity,
  seedRemindersStarter,
  summarizeReminderCosts,
  undoReminderLog,
  updateRemindersSettings,
} from './reminders';

describe('reminders (Entity-based long-term reminders & escalation)', () => {
  beforeEach(() => {
    localStorage.clear();
    remindersStore.restore(defaultRemindersState());
    remindersSettingsStore.restore(defaultRemindersSettings());
    reminderNudgesStore.restore({});
  });

  const inspection = { title: 'TÜV / Hauptuntersuchung', dueDate: '2026-12-20', interval: '2y' as const, leadDays: 30, active: true };
  const today = new Date(2026, 11, 22, 17);
  const car = { name: 'Familienauto', kind: 'car' as const, color: '#123456', memberId: 'a' };

  it('keeps the confirmed date across reload, prevents repeat completion and reverses only the unchanged cycle', () => {
    createEntityWithReminders(car, [inspection]);
    const item = remindersStore.get().items[0];
    for (const date of ['2026-12-22', '2027-02-29', '']) expect(completeReminderItem(item.id, today, item, date)).toBeNull();
    const first = completeReminderItem(item.id, today, item, '2028-12-01')!;
    remindersStore.restore(parseRemindersState(JSON.parse(JSON.stringify(remindersStore.get()))));
    expect(remindersStore.get().items[0].dueDate).toBe('2028-12-01');
    expect(completeReminderItem(item.id, today)).toBeNull();
    expect(undoReminderLog(first.id)).toBe(true);
    expect(remindersStore.get().items[0].dueDate).toBe(inspection.dueDate);
    const second = completeReminderItem(item.id, today)!;
    expect(completeReminderItem(item.id, new Date(2028, 11, 22), item)).toBeNull();
    const third = completeReminderItem(item.id, new Date(2028, 11, 22))!;
    expect(undoReminderLog(second.id)).toBe(false);
    upsertReminderItem({ ...remindersStore.get().items[0], dueDate: '2030-12-30' });
    expect(undoReminderLog(third.id)).toBe(false);
    expect(remindersStore.get().items[0].dueDate).toBe('2030-12-30');
    expect(remindersStore.get().logs).toHaveLength(2);
  });

  it('rejects incomplete multi-row drafts before creating an object or any items', () => {
    expect(() => createEntityWithReminders(car, [inspection, { ...inspection, dueDate: '' }])).toThrow();
    expect(remindersStore.get()).toEqual(defaultRemindersState());
  });

  it('limits calendar and spoken queries to eligible objects and individually assigned deadlines', () => {
    createEntityWithReminders(car, [inspection, { ...inspection, title: 'Ölwechsel', memberId: 'b' }]);
    createEntityWithReminders({ ...car, name: 'Wohnwagen', memberId: 'b' }, [inspection]);
    const state = remindersStore.get();
    expect(findReminderByQuery(state, 'TÜV')).toBeNull();
    expect(findReminderByQuery(state, 'Wohnwagen TÜV')?.item.id).toBe(state.items[2].id);
    const scoped = scopedReminders(state, ['a']);
    expect(scoped.items).toEqual([state.items[0]]);
    expect(findReminderByQuery(scoped, 'Wohnwagen TÜV')).toBeNull();
    const events = expandReminderEvents(state, defaultRemindersSettings(), { start: new Date(2026, 11, 1), end: today }, ['a']);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ reminderItemId: state.items[0].id, memberIds: ['a'] });
  });

  it('predicts the actual next notification across cadence boundaries and on overdue days', () => {
    createEntityWithReminders(car, [inspection, { ...inspection, dueDate: '2026-12-30' }]);
    const [late, soon] = remindersStore.get().items;
    expect(nextReminderNudge(late, today, 9)).toEqual(new Date(2026, 11, 23, 9));
    const next = nextReminderNudge(soon, today, 9)!;
    expect(next).toEqual(new Date(2026, 11, 24, 9));
    markReminderNudged(soon.id, today);
    expect(dueReminderNudges([soon], reminderNudgesStore.get(), next, 9)).toEqual([soon]);
  });

  it('defaults costsEnabled to false and nudgesEnabled + showInCalendar to true', () => {
    expect(defaultRemindersSettings()).toEqual({
      showInCalendar: true,
      nudgesEnabled: true,
      nudgeHour: 9,
      costsEnabled: false,
    });
  });

  it('advances calendar months safely including end-of-month clamping and early completion anchoring', () => {
    // Jan 31 + 1 month -> Feb 28 (non-leap year 2026)
    const jan31 = new Date(2026, 0, 31);
    const feb = addCalendarMonths(jan31, 1);
    expect(feb.getFullYear()).toBe(2026);
    expect(feb.getMonth()).toBe(1);
    expect(feb.getDate()).toBe(28);

    // Completed early (before dueDate): anchors to scheduled dueDate so annual deadline doesn't drift
    expect(advanceDueDate('2026-11-30', '1y', new Date(2026, 10, 10))).toBe('2027-11-30');
    // Completed overdue: anchors to today
    expect(advanceDueDate('2026-03-01', '2y', new Date(2026, 4, 20))).toBe('2028-05-20');
  });

  it('escalates reminder cadence from 14d -> 7d -> 2d -> 1d until checked off', () => {
    expect(escalationCadenceDays(75, 60)).toBeNull(); // outside lead window
    expect(escalationCadenceDays(45, 60)).toBe(14); // early phase
    expect(escalationCadenceDays(20, 60)).toBe(7); // medium phase
    expect(escalationCadenceDays(5, 60)).toBe(2); // final week
    expect(escalationCadenceDays(1, 60)).toBe(1); // acute
    expect(escalationCadenceDays(-4, 60)).toBe(1); // overdue -> daily

    const caravan = createEntityWithReminders({ kind: 'caravan', name: 'Wohnwagen', color: '#0d9488' }, [
      { title: 'Gasprüfung', dueDate: '2026-06-30', interval: '2y', leadDays: 60, active: true },
    ]);
    const item = remindersStore.get().items[0];
    expect(item.entityId).toBe(caravan.id);

    // Before nudgeHour (08:00 < 09:00) -> silent
    expect(dueReminderNudges([item], {}, new Date(2026, 4, 15, 8, 0), 9)).toEqual([]);
    // At 09:30, 46 days left (within 60d lead) -> due now
    expect(dueReminderNudges([item], {}, new Date(2026, 4, 15, 9, 30), 9)).toHaveLength(1);

    // Dismissed ("Later") on May 15 -> stays silent 10 days later (cadence is 14d when >30d left)
    markReminderNudged(item.id, new Date(2026, 4, 15));
    expect(dueReminderNudges([item], reminderNudgesStore.get(), new Date(2026, 4, 25, 10, 0), 9)).toEqual([]);
    // Reappears 14 days later on May 29
    expect(dueReminderNudges([item], reminderNudgesStore.get(), new Date(2026, 4, 29, 10, 0), 9)).toHaveLength(1);

    // In final week (June 25, 5 days left -> cadence 2d): dismissed June 25, quiet June 26, reappears June 27
    markReminderNudged(item.id, new Date(2026, 5, 25));
    expect(dueReminderNudges([item], reminderNudgesStore.get(), new Date(2026, 5, 26, 10, 0), 9)).toEqual([]);
    expect(dueReminderNudges([item], reminderNudgesStore.get(), new Date(2026, 5, 27, 10, 0), 9)).toHaveLength(1);
  });

  it('completes recurring & one-time reminders with undo, fuzzy voice lookup, costs, calendar & pruning', () => {
    const today = new Date(2026, 4, 20);
    const car = createEntityWithReminders({ kind: 'car', name: 'VW Golf', color: '#2563eb', memberId: 'm1' }, [
      {
        title: 'TÜV / HU & AU',
        dueDate: '2026-06-10',
        interval: '2y',
        leadDays: 60,
        costCents: 15000,
        costCycle: 'yearly',
        active: true,
      },
      {
        title: 'Sonderprüfung',
        dueDate: '2026-05-25',
        interval: 'once',
        leadDays: 30,
        costCents: 2000,
        costCycle: 'monthly',
        active: true,
      },
    ]);
    const [tuv, onceItem] = remindersStore.get().items;

    // Fuzzy lookup matches entity + title
    expect(findReminderByQuery(remindersStore.get(), 'Golf TÜV')?.item.id).toBe(tuv.id);
    expect(findReminderByQuery(remindersStore.get(), 'unbekannt')).toBeNull();

    // Costs summary
    expect(summarizeReminderCosts(remindersStore.get().items)).toEqual({
      yearlyCents: 15000 + 2000 * 12,
      monthlyCents: Math.round((15000 + 24000) / 12),
      count: 2,
    });

    // Calendar exports ONLY actual due dates
    const events = expandReminderEvents(remindersStore.get(), remindersSettingsStore.get(), {
      start: new Date(2026, 4, 1),
      end: new Date(2026, 6, 1),
    });
    expect(events).toHaveLength(2);
    expect(events[0].title).toContain('VW Golf');

    updateRemindersSettings({ showInCalendar: false });
    expect(
      expandReminderEvents(remindersStore.get(), remindersSettingsStore.get(), { start: new Date(2026, 4, 1), end: new Date(2026, 6, 1) }),
    ).toEqual([]);

    // Complete recurring item & undo
    const log1 = completeReminderItem(tuv.id, today);
    expect(log1).not.toBeNull();
    expect(remindersStore.get().items.find((x) => x.id === tuv.id)?.dueDate).toBe('2028-06-10');
    undoReminderLog(log1!.id);
    expect(remindersStore.get().items.find((x) => x.id === tuv.id)?.dueDate).toBe('2026-06-10');

    // Complete one-time item archives it and undo restores active=true
    const log2 = completeReminderItem(onceItem.id, today);
    expect(remindersStore.get().items.find((x) => x.id === onceItem.id)?.active).toBe(false);
    undoReminderLog(log2!.id);
    expect(remindersStore.get().items.find((x) => x.id === onceItem.id)?.active).toBe(true);

    // Prune member clears memberId references
    pruneRemindersMember('m1');
    expect(remindersStore.get().entities[0].memberId).toBeUndefined();

    // Removing entity cascades to its items
    removeReminderEntity(car.id);
    expect(remindersStore.get().entities).toHaveLength(0);
    expect(remindersStore.get().items).toHaveLength(0);

    // Starter kit seeds realistic non-health items (health lives in the Health Wapp)
    seedRemindersStarter(['m1'], 'de', today);
    expect(remindersStore.get().entities.length).toBeGreaterThanOrEqual(3);
    expect(remindersStore.get().entities.some((e) => e.kind === 'health')).toBe(false);
    expect(remindersStore.get().items.length).toBeGreaterThanOrEqual(3);
  });
});
