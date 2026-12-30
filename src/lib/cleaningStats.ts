import type { CleaningIconId, CleaningLog, CleaningTask } from './cleaning';
import { addDays, dayKey, daysBetweenYmd, parseYmd } from './dates';

/** How often on average. `every` = every n weeks. Missing while there is too little to say something honest. */
export type CleaningPace = { per: 'week' | 'month' | 'every'; n: number };

export interface CleaningTally {
  taskId: string;
  title: string;
  icon: CleaningIconId;
  /** newest first */
  logs: CleaningLog[];
  /** within the last 365 days; only set when there is more than that */
  year?: number;
  pace?: CleaningPace;
}

const MIN_ENTRIES = 3;
const MIN_DAYS = 14;

export const newestFirst = (logs: readonly CleaningLog[]) => [...logs].sort((a, b) => b.completedAt - a.completedAt);

export function lastCleaned(logs: readonly CleaningLog[]): Map<string, CleaningLog> {
  const last = new Map<string, CleaningLog>();
  for (const log of logs) {
    const known = last.get(log.taskId);
    if (!known || log.completedAt > known.completedAt) last.set(log.taskId, log);
  }
  return last;
}

const half = (n: number) => Math.round(n * 2) / 2;

export function cleaningPace(logs: readonly CleaningLog[], today: Date): CleaningPace | undefined {
  const from = dayKey(addDays(today, -364));
  const dates = logs
    .map((l) => l.date)
    .filter((d) => d >= from)
    .sort();
  if (dates.length < MIN_ENTRIES) return undefined;
  const days = daysBetweenYmd(dates[0], dayKey(today)) + 1;
  if (days < MIN_DAYS) return undefined;
  const week = (dates.length / days) * 7;
  if (week >= 0.9) return { per: 'week', n: Math.max(1, half(week)) };
  const month = (dates.length / days) * 30.4;
  if (month >= 0.9) return { per: 'month', n: Math.max(1, half(month)) };
  return { per: 'every', n: Math.max(5, Math.round(1 / week)) };
}

/** One entry per chore, the most frequent first. Deleted chores stay under the name they had. */
export function cleaningTallies(logs: readonly CleaningLog[], tasks: readonly CleaningTask[], today: Date): CleaningTally[] {
  const groups = new Map<string, CleaningLog[]>();
  for (const log of newestFirst(logs)) {
    const group = groups.get(log.taskId);
    if (group) group.push(log);
    else groups.set(log.taskId, [log]);
  }
  const yearAgo = dayKey(addDays(today, -364));
  return [...groups]
    .map(([taskId, list]): CleaningTally => {
      const task = tasks.find((x) => x.id === taskId);
      const year = list.filter((l) => l.date >= yearAgo).length;
      return {
        taskId,
        title: task?.title ?? list[0].taskTitle,
        icon: task?.icon ?? list[0].icon,
        logs: list,
        year: year < list.length ? year : undefined,
        pace: cleaningPace(list, today),
      };
    })
    .sort((a, b) => b.logs.length - a.logs.length || a.title.localeCompare(b.title));
}

export interface CleaningRecords {
  /** the day with the most done */
  busiest?: { date: string; count: number };
  /** 0 = Sunday */
  weekday?: number;
  /** the longest break between two times of the same chore */
  pause?: { title: string; days: number };
}

/** Records of the whole household. They name chores and days, never a person. */
export function cleaningRecords(tallies: readonly CleaningTally[]): CleaningRecords {
  const perDay = new Map<string, number>();
  const perWeekday = Array<number>(7).fill(0);
  let pause: CleaningRecords['pause'];
  for (const { title, logs } of tallies) {
    logs.forEach((log, i) => {
      perDay.set(log.date, (perDay.get(log.date) ?? 0) + 1);
      perWeekday[parseYmd(log.date).getDay()]++;
      const before = logs[i + 1];
      const days = before ? daysBetweenYmd(before.date, log.date) : 0;
      if (days >= MIN_DAYS && days > (pause?.days ?? 0)) pause = { title, days };
    });
  }
  const top = [...perDay].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  const total = perWeekday.reduce((a, b) => a + b, 0);
  const most = Math.max(...perWeekday);
  const clear = total >= 10 && perWeekday.filter((n) => n === most).length === 1;
  return {
    busiest: top && top[1] >= 3 ? { date: top[0], count: top[1] } : undefined,
    weekday: clear ? perWeekday.indexOf(most) : undefined,
    pause,
  };
}

const MILESTONES = new Set([10, 25, 50, 100, 150, 200, 250, 300, 365, 400, 500, 750, 1000, 1500]);
export const isMilestone = (count: number) => MILESTONES.has(count);
