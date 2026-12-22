import { beforeEach, describe, expect, it } from 'vitest';
import {
  changeCleaningCycle,
  retainedSteps,
  parseCleaningState,
  validCleaningDate,
  cleaningSettingsStore,
  cleaningStore,
  completeCleaningTask,
  computeCleaningMetrics,
  computeFairness,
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
  type CleaningLog,
} from './cleaning';

describe('cleaning (Familien-Putzplan)', () => {
  beforeEach(() => {
    localStorage.clear();
    cleaningStore.restore(defaultCleaningState());
    cleaningSettingsStore.restore(defaultCleaningSettings());
  });

  it('defaults fairnessEnabled to false for a calm family start', () => {
    expect(defaultCleaningSettings().fairnessEnabled).toBe(false);
    expect(cleaningSettingsStore.get().fairnessEnabled).toBe(false);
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

  it('limits calendar assignments and counts exactly 30 or 90 days including today', () => {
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
    const log = completeCleaningTask(task.id, 'b', ['b'], today)!;
    const logs = ['2026-02-19', '2026-02-20', '2026-04-20', '2026-04-21', '2026-05-20', '2026-05-21'].map((date) => ({ ...log, date }));
    expect(computeFairness(logs, ['b'], 30, today).totalCount).toBe(2);
    expect(computeFairness(logs, ['b'], 90, today).totalCount).toBe(4);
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

  it('supports fixed, rotating (strict or fairness), and open task assignments', () => {
    const today = new Date(2026, 4, 20);
    const logs: CleaningLog[] = [
      {
        id: 'l1',
        taskId: 't1',
        taskTitle: 'Bad',
        icon: 'bath',
        color: '#0ea5e9',
        memberId: 'm1',
        points: 4,
        date: '2026-05-18',
        completedAt: 1,
      },
      {
        id: 'l2',
        taskId: 't2',
        taskTitle: 'Küche',
        icon: 'kitchen',
        color: '#f97316',
        memberId: 'm2',
        points: 5,
        date: '2026-05-18',
        completedAt: 2,
      },
      {
        id: 'l3',
        taskId: 't3',
        taskTitle: 'Müll',
        icon: 'trash',
        color: '#64748b',
        memberId: 'm3',
        points: 1,
        date: '2026-05-19',
        completedAt: 3,
      },
    ];

    // Fixed always stays on the same person
    expect(
      pickNextAssignee(
        { taskAssign: 'fixed', assigneeId: 'm2', rotationOrder: [] },
        ['m1', 'm2', 'm3'],
        defaultCleaningSettings(),
        logs,
        'm2',
        today,
      ),
    ).toBe('m2');

    // Open stays unassigned
    expect(
      pickNextAssignee(
        { taskAssign: 'open', assigneeId: undefined, rotationOrder: [] },
        ['m1', 'm2', 'm3'],
        defaultCleaningSettings(),
        logs,
        'm1',
        today,
      ),
    ).toBeUndefined();

    // Rotation with fairnessEnabled=false uses strict order even if assignMode is fairness
    const rotTask = { taskAssign: 'rotation' as const, assigneeId: 'm1', rotationOrder: ['m1', 'm2', 'm3'] };
    expect(
      pickNextAssignee(
        rotTask,
        ['m1', 'm2', 'm3'],
        { fairnessEnabled: false, assignMode: 'fairness', fairnessWindowDays: 30 },
        logs,
        'm1',
        today,
      ),
    ).toBe('m2');

    // Rotation with fairnessEnabled=true picks lowest-point member (m3)
    expect(
      pickNextAssignee(
        rotTask,
        ['m1', 'm2', 'm3'],
        { fairnessEnabled: true, assignMode: 'fairness', fairnessWindowDays: 30 },
        logs,
        'm1',
        today,
      ),
    ).toBe('m3');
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

  it('computes fairness, metrics, snooze, reassign, calendar events, and prunes removed members', () => {
    const today = new Date(2026, 4, 20);
    seedCleaningStarter(['m1', 'm2'], 'de', today);
    const id = cleaningStore.get().tasks[0].id;
    const prevDue = cleaningStore.get().tasks[0].dueDate;
    snoozeCleaningTask(id, 2);
    expect(cleaningStore.get().tasks[0].dueDate).not.toBe(prevDue);

    reassignCleaningTask(id, undefined);
    expect(cleaningStore.get().tasks[0].taskAssign).toBe('open');
    expect(cleaningStore.get().tasks[0].assigneeId).toBeUndefined();

    const metrics = computeCleaningMetrics(cleaningStore.get().tasks, ['m1', 'm2'], today);
    expect(metrics.total).toBeGreaterThan(0);

    const report = computeFairness([], ['m1', 'm2'], 30, today);
    expect(report.balancePct).toBe(100);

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
