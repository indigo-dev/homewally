import { beforeEach, describe, expect, it } from 'vitest';
import {
  addFlatshareSupply,
  completeFlatshareTask,
  computeFairness,
  defaultFlatshareSettings,
  defaultFlatshareState,
  flatshareSettingsStore,
  flatshareStore,
  newFlatshareTask,
  pickNextAssignee,
  pruneFlatshareMember,
  reassignFlatshareTask,
  removeFlatshareRule,
  removeFlatshareSupply,
  removeFlatshareTask,
  seedFlatshareStarter,
  setMemberPresence,
  snoozeFlatshareTask,
  toggleFlatshareSupply,
  toggleFlatshareTaskStep,
  undoFlatshareLog,
  upsertFlatshareRule,
  upsertFlatshareTask,
  type FlatshareLog,
} from './flatshare';

describe('flatshare (WG-Plan)', () => {
  beforeEach(() => {
    localStorage.clear();
    flatshareStore.restore(defaultFlatshareState());
    flatshareSettingsStore.restore(defaultFlatshareSettings());
  });

  it('computes fairness balance, averages, and leader/next statuses', () => {
    const today = new Date(2026, 4, 20);
    const logs: FlatshareLog[] = [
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
        memberId: 'm1',
        points: 3,
        date: '2026-05-19',
        completedAt: 2,
      },
      {
        id: 'l3',
        taskId: 't3',
        taskTitle: 'Müll',
        icon: 'trash',
        color: '#64748b',
        memberId: 'm2',
        points: 2,
        date: '2026-05-19',
        completedAt: 3,
      },
      // Old log outside 30-day window should be ignored for 30d window
      {
        id: 'l4',
        taskId: 't1',
        taskTitle: 'Bad',
        icon: 'bath',
        color: '#0ea5e9',
        memberId: 'm3',
        points: 5,
        date: '2026-03-01',
        completedAt: 0,
      },
    ];

    const report30 = computeFairness(logs, ['m1', 'm2', 'm3'], 30, today);
    expect(report30.totalPoints).toBe(9);
    expect(report30.totalCount).toBe(3);
    expect(report30.avgPoints).toBe(3);
    expect(report30.nextRecommendedId).toBe('m3');
    expect(report30.rows[0]).toMatchObject({ memberId: 'm1', points: 7, status: 'leader' });
    expect(report30.rows.find((r) => r.memberId === 'm3')).toMatchObject({ points: 0, status: 'next' });
    expect(report30.balancePct).toBeLessThan(100);

    const reportAll = computeFairness(logs, ['m1', 'm2', 'm3'], 0, today);
    expect(reportAll.totalPoints).toBe(14);
    expect(reportAll.nextRecommendedId).toBe('m2');
  });

  it('picks next assignee via smart fairness or strict rotation', () => {
    const today = new Date(2026, 4, 20);
    const task = { rotationOrder: ['m1', 'm2', 'm3'], assigneeId: 'm1' };
    const logs: FlatshareLog[] = [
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

    expect(pickNextAssignee(task, ['m1', 'm2', 'm3'], 'fairness', logs, 30, 'm1', today)).toBe('m3');
    expect(pickNextAssignee(task, ['m1', 'm2', 'm3'], 'rotation', logs, 30, 'm1', today)).toBe('m2');
    expect(pickNextAssignee(task, ['m1', 'm2', 'm3'], 'rotation', logs, 30, 'm3', today)).toBe('m1');
  });

  it('completes a task, advances dueDate & assignee, and cleanly undoes it', () => {
    const today = new Date(2026, 4, 20);
    const task = {
      ...newFlatshareTask('m1', today),
      id: 'task-bath',
      title: 'Bad putzen',
      points: 4,
      frequency: 'weekly' as const,
      dueDate: '2026-05-20',
      rotationOrder: ['m1', 'm2'],
      steps: ['Spiegel', 'Dusche'],
      stepsDone: [0],
    };
    upsertFlatshareTask(task);
    toggleFlatshareTaskStep('task-bath', 1);
    expect(flatshareStore.get().tasks[0].stepsDone).toEqual([0, 1]);

    const log = completeFlatshareTask('task-bath', 'm1', ['m1', 'm2'], today);
    expect(log).not.toBeNull();
    expect(log?.points).toBe(4);
    expect(flatshareStore.get().logs).toHaveLength(1);
    expect(flatshareStore.get().tasks[0].dueDate).toBe('2026-05-27');
    expect(flatshareStore.get().tasks[0].assigneeId).toBe('m2');
    expect(flatshareStore.get().tasks[0].stepsDone).toEqual([]);

    // Undo restores previous dueDate and assignee and removes the log
    undoFlatshareLog(log!.id);
    expect(flatshareStore.get().logs).toHaveLength(0);
    expect(flatshareStore.get().tasks[0].dueDate).toBe('2026-05-20');
    expect(flatshareStore.get().tasks[0].assigneeId).toBe('m1');
  });

  it('supports reassign, snooze, supplies, rules, presence, starter kit, and member pruning', () => {
    seedFlatshareStarter(['m1', 'm2', 'm3'], 'de');
    expect(flatshareStore.get().tasks.length).toBeGreaterThanOrEqual(5);
    expect(flatshareStore.get().supplies.length).toBeGreaterThan(0);
    expect(flatshareStore.get().rules.length).toBeGreaterThan(0);

    const firstTask = flatshareStore.get().tasks[0];
    reassignFlatshareTask(firstTask.id, 'm3');
    expect(flatshareStore.get().tasks[0].assigneeId).toBe('m3');

    const prevDue = flatshareStore.get().tasks[0].dueDate;
    snoozeFlatshareTask(firstTask.id, 1);
    expect(flatshareStore.get().tasks[0].dueDate).not.toBe(prevDue);

    addFlatshareSupply('Hafermilch', '🥛');
    const addedSupply = flatshareStore.get().supplies.find((s) => s.name === 'Hafermilch');
    expect(addedSupply?.status).toBe('low');
    expect(toggleFlatshareSupply(addedSupply!.id, 'm2')).toBe('ok');
    expect(flatshareStore.get().supplies.find((s) => s.id === addedSupply!.id)?.status).toBe('ok');
    removeFlatshareSupply(addedSupply!.id);
    expect(flatshareStore.get().supplies.find((s) => s.id === addedSupply!.id)).toBeUndefined();

    upsertFlatshareRule({ title: 'Musik', body: 'Ab 22 Uhr leise', emoji: '🎵' });
    const addedRule = flatshareStore.get().rules.find((r) => r.title === 'Musik');
    expect(addedRule).toBeDefined();
    removeFlatshareRule(addedRule!.id);
    expect(flatshareStore.get().rules.some((r) => r.id === addedRule!.id)).toBe(false);

    setMemberPresence('m2', 'focus');
    expect(flatshareStore.get().presence.m2).toBe('focus');

    // Prune member m2 cleanly removes references without deleting tasks
    pruneFlatshareMember('m2');
    expect(flatshareStore.get().presence.m2).toBeUndefined();
    expect(flatshareStore.get().tasks.every((t) => t.assigneeId !== 'm2' && !t.rotationOrder.includes('m2'))).toBe(true);

    removeFlatshareTask(firstTask.id);
    expect(flatshareStore.get().tasks.some((t) => t.id === firstTask.id)).toBe(false);
  });

  it('sanitizes malformed persisted state and settings gracefully', () => {
    flatshareStore.restore({
      tasks: [
        { id: 'ok', title: 'Küche', icon: 'invalid', points: 99, frequency: 'bogus', dueDate: 'not-a-date', rotationOrder: ['m1', 123] },
        { id: '', title: '' },
      ],
      logs: [{ id: 'l1', taskId: 'ok', taskTitle: 'Küche', memberId: 'm1', points: -2, date: '2026-05-01', completedAt: 10 }],
      presence: { m1: 'home', m2: 'invalid-status' },
    });
    const st = flatshareStore.get();
    expect(st.tasks).toHaveLength(1);
    expect(st.tasks[0].icon).toBe('kitchen');
    expect(st.tasks[0].points).toBe(5);
    expect(st.tasks[0].frequency).toBe('weekly');
    expect(st.tasks[0].rotationOrder).toEqual(['m1']);
    expect(st.logs[0].points).toBe(1);
    expect(st.presence).toEqual({ m1: 'home' });

    flatshareSettingsStore.restore({ assignMode: 'bogus', fairnessWindowDays: 42, showInCalendar: 'nope' });
    expect(flatshareSettingsStore.get()).toEqual({ assignMode: 'fairness', fairnessWindowDays: 30, showInCalendar: true });
  });
});
