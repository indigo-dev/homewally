import { describe, expect, it } from 'vitest';
import type { CleaningLog } from './cleaning';
import { cleaningPace, cleaningRecords, cleaningTallies, isMilestone, lastCleaned } from './cleaningStats';
import { addDays, dayKey, parseYmd } from './dates';

const today = new Date(2026, 4, 20); // Wednesday
let n = 0;
const log = (daysAgo: number, taskId = 'a', memberId = 'm1'): CleaningLog => {
  const date = dayKey(addDays(today, -daysAgo));
  return {
    id: `l${++n}`,
    taskId,
    taskTitle: `Alt ${taskId}`,
    icon: 'bath',
    color: '#0ea5e9',
    memberId,
    points: 2,
    date,
    completedAt: parseYmd(date).getTime() + n,
  };
};
const every = (step: number, until: number, taskId = 'a') =>
  Array.from({ length: Math.floor(until / step) + 1 }, (_, i) => log(i * step, taskId));

describe('cleaning statistics', () => {
  it('gives an average only when there is enough to go by', () => {
    expect(cleaningPace([log(0), log(30)], today)).toBeUndefined();
    expect(cleaningPace([log(0), log(1), log(2), log(3)], today)).toBeUndefined();
  });

  it('speaks of weeks, months or a distance, whatever fits', () => {
    expect(cleaningPace(every(3, 90), today)).toEqual({ per: 'week', n: 2.5 });
    expect(cleaningPace(every(7, 91), today)).toEqual({ per: 'week', n: 1 });
    expect(cleaningPace(every(14, 140), today)).toEqual({ per: 'month', n: 2.5 });
    expect(cleaningPace(every(60, 300), today)).toEqual({ per: 'every', n: 7 });
  });

  it('looks back one year for averages but counts everything', () => {
    const [tally] = cleaningTallies([...every(7, 350), ...[400, 500, 600].map((d) => log(d))], [], today);
    expect(tally).toMatchObject({ title: 'Alt a', year: 51, pace: { per: 'week', n: 1 } });
    expect(tally.logs).toHaveLength(54);
    expect(cleaningTallies(every(7, 70), [], today)[0].year).toBeUndefined();
  });

  it('orders by frequency and finds the last time per chore', () => {
    const logs = [log(9, 'b'), log(5, 'a'), log(2, 'b')];
    expect(cleaningTallies(logs, [], today).map((x) => x.taskId)).toEqual(['b', 'a']);
    expect(lastCleaned(logs).get('b')?.date).toBe('2026-05-18');
  });

  it('collects records of the household without naming a person', () => {
    const logs = [log(4, 'a'), log(4, 'b'), log(4, 'c'), log(1, 'a'), log(50, 'b')];
    const records = cleaningRecords(cleaningTallies(logs, [], today));
    expect(records).toEqual({ busiest: { date: '2026-05-16', count: 3 }, weekday: undefined, pause: { title: 'Alt b', days: 46 } });
    expect(cleaningRecords(cleaningTallies(every(7, 77), [], today)).weekday).toBe(3);
    expect(cleaningRecords([])).toEqual({ busiest: undefined, weekday: undefined, pause: undefined });
  });

  it('celebrates round numbers only', () => {
    expect([9, 10, 100, 101].map(isMilestone)).toEqual([false, true, true, false]);
  });
});
