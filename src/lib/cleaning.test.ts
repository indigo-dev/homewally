import { beforeEach, describe, expect, it } from 'vitest';
import {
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
