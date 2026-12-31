import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from './dates';
import type { TrainingState, WorkoutLog } from './training';
import { bounceSegments, isMilestone, trainingBounce, trainingSuccess } from './trainingBounce';

// Wed 2026-06-17
const today = new Date(2026, 5, 17);
const logs = (...ago: number[]): WorkoutLog[] =>
  ago.map((n) => ({
    id: `l${n}`,
    planId: 'p',
    date: dayKey(addDays(today, -n)),
    title: 'Rücken',
    category: 'mobility',
    durationMin: 10,
    loggedAt: 1,
  }));
const state = (perWeek: number, ...ago: number[]): TrainingState => ({
  plan: [{ id: 'p', title: 'Rücken', category: 'mobility', weekday: 1, perWeek, durationMin: 10, active: true }],
  logs: logs(...ago),
});

describe('the bouncing ball', () => {
  it('hops through a steady rhythm, also once a week, and rolls out in a longer break', () => {
    expect(bounceSegments([-9, -2], 0).map((s) => s.kind)).toEqual(['hop', 'hop']);
    expect(bounceSegments([-20, -2], 0)).toEqual([
      { kind: 'settle', from: -20, to: -18 },
      { kind: 'settle', from: -18, to: -17 },
      { kind: 'roll', from: -17, to: -2 },
      { kind: 'hop', from: -2, to: 0 },
    ]);
    expect(bounceSegments([], 0)).toEqual([]);
  });

  it('lies at today while something is open and waits at the next day once it is done', () => {
    expect(trainingBounce(state(2, 4), today).ball).toBe(0);
    const done = trainingBounce(state(2, 4, 0), today);
    expect(done.ball).toBe(3);
    expect(done.segments.at(-1)).toEqual({ kind: 'hop', from: 0, to: 3 });
    expect(trainingBounce({ plan: [], logs: logs(3) }, today).ball).toBe(0);
  });

  it('rests during a break of the plan', () => {
    const paused = trainingBounce(state(2, 0), today, { showInCalendar: true, pausedMembers: { all: true } });
    expect(paused).toMatchObject({ ball: 0, paused: true });
  });

  it('joins several workouts of one day in one place and ignores the future', () => {
    const twice = trainingBounce({ plan: [], logs: [...logs(1, -1), { ...logs(1)[0], id: 'second' }] }, today);
    expect(twice.points).toHaveLength(1);
    expect(twice.points[0].logs).toHaveLength(2);
  });
});

describe('what went well', () => {
  it('counts four weeks and weeks in a row, and the running week never breaks a row', () => {
    // nothing yet this week, but in each of the three weeks before
    expect(trainingSuccess(logs(4, 10, 17, 60), today)).toEqual({ total: 4, fourWeeks: 3, weeksInRow: 3, weeksActive: 4 });
    expect(trainingSuccess([], today)).toEqual({ total: 0, fourWeeks: 0, weeksInRow: 0, weeksActive: 0 });
  });

  it('celebrates rarely', () => {
    expect(Array.from({ length: 101 }, (_, n) => n).filter(isMilestone)).toEqual([1, 10, 25, 50, 100]);
  });
});
