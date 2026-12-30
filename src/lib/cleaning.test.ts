import { beforeEach, describe, expect, it } from 'vitest';
import {
  changeCleaningCycle,
  retainedSteps,
  parseCleaningState,
  validCleaningDate,
  cleaningSettingsStore,
  cleaningStore,
  completeCleaningTask,
  cleaningDust,
  creditCleaningLog,
  isOnPlan,
  noteCleaning,
  noticeCleaningTask,
  toggleCleaningThanks,
  computeNextDueDate,
  defaultCleaningSettings,
  defaultCleaningState,
  expandCleaningEvents,
  findCleaningTaskByQuery,
  newCleaningTask,
  nextDateForWeekday,
  pickNextAssignee,
  pruneCleaningMember,
  reassignCleaningTask,
  removeCleaningTask,
  seedCleaningStarter,
  snoozeCleaningTask,
  toggleCleaningTaskStep,
  undoCleaningLog,
  updateCleaningSettings,
  upsertCleaningTask,
} from './cleaning';

describe('cleaning (Familien-Putzplan)', () => {
  beforeEach(() => {
    localStorage.clear();
    cleaningStore.restore(defaultCleaningState());
    cleaningSettingsStore.restore(defaultCleaningSettings());
  });

  it('credits a substitute once, keeps the regular rotation and restores progress after reload', () => {
    const today = new Date(2026, 4, 20);
    const ids = ['a', 'b', 'c'];
    const task = { ...newCleaningTask('a'), title: 'Bad', rotationOrder: ids, steps: ['Spiegel', 'Boden'], stepsDone: [0] };
    upsertCleaningTask(task);
    const original = cleaningStore.get().tasks[0];
    const revert = changeCleaningCycle(original, { substituteId: 'c' });
    expect(completeCleaningTask(task.id, 'a', ids, today, original)).toBeNull();
    expect(completeCleaningTask(task.id, 'x', ids, today)).toBeNull();
    const log = completeCleaningTask(task.id, 'c', ids, today)!;
    expect(log.memberId).toBe('c');
    expect(cleaningStore.get().tasks[0]).toMatchObject({ assigneeId: 'b', stepsDone: [], substituteId: undefined });
    expect(revert?.()).toBe(false);
    expect(completeCleaningTask(task.id, 'b', ids, today)).toBeNull();
    cleaningStore.restore(parseCleaningState(JSON.parse(JSON.stringify(cleaningStore.get()))));
    expect(undoCleaningLog(log.id)).toBe(true);
    expect(cleaningStore.get().tasks[0]).toMatchObject({ assigneeId: 'a', substituteId: 'c', stepsDone: [0], dueDate: task.dueDate });
  });

  it('protects later completions and subsequent edits against history undo', () => {
    const task = { ...newCleaningTask('a'), title: 'Flur', steps: ['Boden'] };
    upsertCleaningTask(task);
    const first = completeCleaningTask(task.id, 'a', ['a'], new Date(2026, 4, 20))!;
    const second = completeCleaningTask(task.id, 'a', ['a'], new Date(2026, 4, 21))!;
    expect(undoCleaningLog(first.id)).toBe(false);
    toggleCleaningTaskStep(task.id, 0);
    expect(undoCleaningLog(second.id)).toBe(false);
    expect(cleaningStore.get().tasks[0].stepsDone).toEqual([0]);
    expect(cleaningStore.get().logs).toHaveLength(2);
  });

  it('keeps only uniquely matched checks and rejects impossible due dates', () => {
    const task = { ...newCleaningTask(), title: 'Bad', steps: ['Spiegel', 'Boden'], stepsDone: [0] };
    expect(retainedSteps(task, ['Boden', 'Spiegel'])).toEqual([1]);
    expect(retainedSteps(task, ['Spiegel', 'Spiegel'])).toEqual([]);
    expect(validCleaningDate('2024-02-29')).toBe(true);
    for (const dueDate of ['', '2026-02-29']) expect(() => upsertCleaningTask({ ...task, dueDate })).toThrow();
  });

  it('limits calendar assignments to the participants', () => {
    const task = { ...newCleaningTask('a'), title: 'Bad', dueDate: '2026-05-20', substituteId: 'b' };
    upsertCleaningTask(task);
    const today = new Date(2026, 4, 20);
    const events = (allowed: string[]) =>
      expandCleaningEvents(
        cleaningStore.get(),
        { ...defaultCleaningSettings(), showInCalendar: true },
        { start: today, end: new Date(2026, 4, 21) },
        allowed,
      );
    expect(events(['a'])[0]).toMatchObject({ cleaningTaskId: task.id, memberIds: [] });
    expect(events(['b'])[0].memberIds).toEqual(['b']);
  });

  it('computes next due dates for flexible intervals and optional pinned weekdays', () => {
    // 2026-05-20 is a Wednesday (getDay() === 3)
    const wed = new Date(2026, 4, 20);
    expect(computeNextDueDate('daily', undefined, wed)).toBe('2026-05-21');
    expect(computeNextDueDate('every3days', undefined, wed)).toBe('2026-05-23');
    expect(computeNextDueDate('weekly', undefined, wed)).toBe('2026-05-27');
    expect(computeNextDueDate('biweekly', undefined, wed)).toBe('2026-06-03');
    expect(computeNextDueDate('monthly', undefined, wed)).toBe('2026-06-19');

    // Pinned Saturday (6) from Wednesday -> Saturday May 23
    expect(computeNextDueDate('weekly', 6, wed)).toBe('2026-05-23');
    // Pinned Wednesday (3) completed on Wednesday -> next Wednesday May 27
    expect(computeNextDueDate('weekly', 3, wed)).toBe('2026-05-27');
    // Biweekly pinned Saturday from Wednesday -> Saturday May 30 (delta 3 + 7 = 10 days)
    expect(computeNextDueDate('biweekly', 6, wed)).toBe('2026-05-30');
    // nextDateForWeekday with allowToday=true returns same day
    expect(nextDateForWeekday(3, wed, true)).toBe('2026-05-20');
    expect(nextDateForWeekday(6, wed, true)).toBe('2026-05-23');
  });

  it('supports fixed, rotating and open task assignments', () => {
    const ids = ['m1', 'm2', 'm3'];
    expect(pickNextAssignee({ taskAssign: 'fixed', assigneeId: 'm2', rotationOrder: [] }, ids, 'm2')).toBe('m2');
    expect(pickNextAssignee({ taskAssign: 'open', assigneeId: undefined, rotationOrder: [] }, ids, 'm1')).toBeUndefined();
    expect(pickNextAssignee({ taskAssign: 'rotation', assigneeId: 'm1', rotationOrder: ids }, ids, 'm1')).toBe('m2');
    expect(pickNextAssignee({ taskAssign: 'rotation', assigneeId: 'm3', rotationOrder: ids }, ids, 'm1')).toBe('m1');
  });

  it('shows a chore without rhythm only while somebody has noticed it', () => {
    const today = new Date(2026, 4, 20);
    const range = { start: today, end: new Date(2026, 4, 21) };
    upsertCleaningTask({ ...newCleaningTask(undefined, today), title: 'Saugen', frequency: 'demand' }, today);
    const get = () => cleaningStore.get().tasks[0];
    const events = () => expandCleaningEvents(cleaningStore.get(), defaultCleaningSettings(), range);
    expect(isOnPlan(get())).toBe(true);
    expect(events()).toHaveLength(1);
    const log = completeCleaningTask(get().id, 'a', ['a', 'b'], today)!;
    expect(isOnPlan(get())).toBe(false);
    expect(events()).toHaveLength(0);
    // the same day once more, because it is needed again
    expect(completeCleaningTask(get().id, 'b', ['a', 'b'], today)).toBeNull();
    const undoNotice = noticeCleaningTask(get(), today)!;
    expect(isOnPlan(get())).toBe(true);
    expect(undoNotice()).toBe(true);
    expect(undoCleaningLog(log.id)).toBe(true);
    expect(isOnPlan(get())).toBe(true);
    completeCleaningTask(get().id, 'a', ['a', 'b'], today);
    noticeCleaningTask(get(), today);
    expect(completeCleaningTask(get().id, 'b', ['a', 'b'], today)?.memberId).toBe('b');
    expect(cleaningStore.get().logs).toHaveLength(2);
  });

  it('gathers dust until the chore is due and beyond, and is clean right after', () => {
    const today = new Date(2026, 4, 20);
    const task = { ...newCleaningTask(undefined, today), title: 'Betten', frequency: 'biweekly' as const };
    expect(cleaningDust({ ...task, dueDate: '2026-06-03' }, today)).toBe(0);
    expect(cleaningDust({ ...task, dueDate: '2026-05-27' }, today)).toBeCloseTo(0.375);
    expect(cleaningDust(task, today)).toBe(0.75);
    expect(cleaningDust({ ...task, dueDate: '2026-01-01' }, today)).toBe(1);
    expect(cleaningDust({ ...task, frequency: 'demand' }, today)).toBe(0);
  });

  it('corrects the person, says thank you and takes it back without touching the next turn', () => {
    const today = new Date(2026, 4, 20);
    const task = { ...newCleaningTask('a', today), title: 'Bad', rotationOrder: ['a', 'b'] };
    upsertCleaningTask(task);
    const log = completeCleaningTask(task.id, 'a', ['a', 'b'], today)!;
    const after = cleaningStore.get().tasks;
    creditCleaningLog(log.id, 'b');
    toggleCleaningThanks(log.id);
    expect(cleaningStore.get().logs[0]).toMatchObject({ memberId: 'b', thanked: true });
    toggleCleaningThanks(log.id);
    expect(cleaningStore.get().logs[0].thanked).toBeUndefined();
    expect(cleaningStore.get().tasks).toEqual(after);
  });

  it('notes a chore by voice, known or new, and undoes both', () => {
    const task = { ...newCleaningTask(), title: 'Bad', dueDate: '2999-01-01' };
    upsertCleaningTask(task);
    const undoKnown = noteCleaning('Bad', cleaningStore.get().tasks[0], 'b')!;
    expect(cleaningStore.get().tasks[0]).toMatchObject({ substituteId: 'b', noticedAt: expect.any(Number) });
    undoKnown();
    expect(cleaningStore.get().tasks[0].dueDate).toBe('2999-01-01');
    expect(cleaningStore.get().tasks[0].noticedAt).toBeUndefined();
    const undoNew = noteCleaning('Fenster', null)!;
    expect(cleaningStore.get().tasks[1]).toMatchObject({ title: 'Fenster', frequency: 'demand', taskAssign: 'open' });
    undoNew();
    expect(cleaningStore.get().tasks).toHaveLength(1);
  });

  it('completes a task, advances dueDate & assignee, and cleanly undoes it', () => {
    const today = new Date(2026, 4, 20); // Wed
    const task = {
      ...newCleaningTask('m1', today),
      id: 'task-bath',
      title: 'Bad putzen',
      points: 4,
      frequency: 'weekly' as const,
      weekday: 6,
      dueDate: '2026-05-20',
      taskAssign: 'rotation' as const,
      rotationOrder: ['m1', 'm2'],
      steps: ['Spiegel', 'Dusche'],
      stepsDone: [0],
    };
    upsertCleaningTask(task);
    expect(toggleCleaningTaskStep('task-bath', 1)).toBe(true);

    const log = completeCleaningTask('task-bath', 'm1', ['m1', 'm2'], today);
    expect(log).not.toBeNull();
    const after = cleaningStore.get().tasks[0];
    expect(after.dueDate).toBe('2026-05-23'); // next Saturday
    expect(after.assigneeId).toBe('m2');
    expect(after.stepsDone).toEqual([]);

    undoCleaningLog(log!.id);
    expect(cleaningStore.get().logs).toHaveLength(0);
    expect(cleaningStore.get().tasks[0]).toMatchObject({ dueDate: '2026-05-20', assigneeId: 'm1' });
  });

  it('finds chores by fuzzy voice query', () => {
    seedCleaningStarter(['m1', 'm2', 'm3'], 'de', new Date(2026, 4, 20));
    const tasks = cleaningStore.get().tasks;
    expect(findCleaningTaskByQuery(tasks, 'Küche')?.icon).toBe('kitchen');
    expect(findCleaningTaskByQuery(tasks, 'Bad putzen')?.icon).toBe('bath');
    expect(findCleaningTaskByQuery(tasks, 'Staubsaugen')?.icon).toBe('vacuum');
    expect(findCleaningTaskByQuery(tasks, 'unbekanntes ding')).toBeNull();
  });

  it('snoozes, reassigns, expands, calendar events, and prunes removed members', () => {
    const today = new Date(2026, 4, 20);
    seedCleaningStarter(['m1', 'm2'], 'de', today);
    const id = cleaningStore.get().tasks[0].id;
    const prevDue = cleaningStore.get().tasks[0].dueDate;
    snoozeCleaningTask(id, 2);
    expect(cleaningStore.get().tasks[0].dueDate).not.toBe(prevDue);

    reassignCleaningTask(id, undefined);
    expect(cleaningStore.get().tasks[0].taskAssign).toBe('open');
    expect(cleaningStore.get().tasks[0].assigneeId).toBeUndefined();

    const events = expandCleaningEvents(cleaningStore.get(), cleaningSettingsStore.get(), {
      start: new Date(2026, 4, 19),
      end: new Date(2026, 5, 1),
    });
    expect(events.length).toBeGreaterThan(0);

    updateCleaningSettings({ showInCalendar: false });
    expect(
      expandCleaningEvents(cleaningStore.get(), cleaningSettingsStore.get(), { start: new Date(2026, 4, 19), end: new Date(2026, 5, 1) }),
    ).toEqual([]);

    pruneCleaningMember('m1');
    expect(cleaningStore.get().tasks.every((x) => x.assigneeId !== 'm1' && !x.rotationOrder.includes('m1'))).toBe(true);

    removeCleaningTask(id);
    expect(cleaningStore.get().tasks.some((x) => x.id === id)).toBe(false);
  });
});
