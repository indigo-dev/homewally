import { describe, expect, it } from 'vitest';
import { expandTodoEvents, pruneTodosMember, todos, type Todo } from './todos';
import { getCalendarProviders } from '../modules/calendarProviders';

describe('todos calendar & morning reminder provider', () => {
  const sample: Todo[] = [
    { id: 't1', text: 'Steuer abgeben', memberIds: ['m1'], due: '2026-06-10', done: false, createdAt: 1 },
    { id: 't2', text: 'Blumen gießen', memberIds: ['m1'], due: '2026-06-10', done: false, createdAt: 2 },
    { id: 't3', text: 'Schon fertig', memberIds: ['m1'], due: '2026-06-10', done: true, createdAt: 3 },
    { id: 't4', text: 'Ohne Datum', memberIds: ['m1'], done: false, createdAt: 4 },
  ];
  const range = { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) };

  it('keeps unassigned and shared tasks when removing a member', () => {
    todos.set([sample[0], { ...sample[1], memberIds: ['m1', 'm2'] }]);
    pruneTodosMember('m1');
    todos.reload();
    expect(todos.get().map((item) => [item.id, item.memberIds])).toEqual([
      ['t1', []],
      ['t2', ['m2']],
    ]);
  });

  it('expands open due tasks as all-day calendar events and skips done/undated ones', () => {
    const events = expandTodoEvents(sample, { showInCalendar: true, remindMorning: false, remindTime: '09:00' }, range);
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.allDay && e.sourceModuleId === 'todos')).toBe(true);
    expect(events[0].memberIds).toEqual(['m1']);
  });

  it('adds a grouped timed morning reminder event when remindMorning is enabled', () => {
    const events = expandTodoEvents(sample, { showInCalendar: true, remindMorning: true, remindTime: '08:30' }, range);
    expect(events).toHaveLength(3);
    const rem = events.find((e) => !e.allDay);
    expect(rem).toBeDefined();
    expect(rem!.start.getHours()).toBe(8);
    expect(rem!.start.getMinutes()).toBe(30);
    expect(rem!.memberIds).toEqual(['m1']);
  });

  it('returns nothing when showInCalendar is disabled and registers as a calendar provider', () => {
    expect(expandTodoEvents(sample, { showInCalendar: false, remindMorning: true, remindTime: '09:00' }, range)).toEqual([]);
    expect(getCalendarProviders().some((p) => p.moduleId === 'todos')).toBe(true);
  });
});
