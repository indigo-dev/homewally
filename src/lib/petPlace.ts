import { dayKey } from './dates';
import {
  petDaysUntil,
  petFoodSupply,
  petSlots,
  petTaskDailyLimit,
  petTaskKind,
  type PetCareInterval,
  type PetCareLog,
  type PetCareTask,
  type PetSlot,
  type PetsState,
  type PetSupply,
} from './pets';

/** What the place of a pet shows. Everything here is derived, nothing is stored. */

/** This soon after a meal nobody should fill the bowl again without looking twice. */
export const FED_RECENTLY_MS = 3 * 60 * 60_000;

const INTERVAL_DAYS: Record<PetCareInterval, number> = {
  twiceDaily: 1,
  daily: 1,
  weekly: 7,
  '2w': 14,
  '1m': 30,
  '6w': 42,
  '3m': 91,
  '6m': 182,
  '1y': 365,
  once: 30,
};

const running = (task: PetCareTask, today: string) => task.active && !(task.endDate && task.endDate < today);
export const lastOf = (logs: readonly PetCareLog[], match: (log: PetCareLog) => boolean) =>
  logs.reduce<PetCareLog | undefined>((best, l) => (match(l) && (!best || l.completedAt > best.completedAt) ? l : best), undefined);

export interface PetBowl {
  /** is there anything to track at all? */
  tracked: boolean;
  /** the feeding that is open now */
  task?: PetCareTask;
  slot?: PetSlot;
  full: boolean;
  last?: PetCareLog;
  /** two devices recorded the same feeding: nobody may guess */
  conflict: boolean;
}

/** Food or water of a pet right now. A forgotten morning does not haunt the evening. */
export function petBowl(state: PetsState, petId: string, kind: 'feed' | 'water', now: Date): PetBowl {
  const today = dayKey(now);
  const current: PetSlot = now.getHours() < 12 ? 'morning' : 'evening';
  const tasks = state.tasks.filter((x) => x.petId === petId && running(x, today) && petTaskKind(x) === kind);
  const ids = new Set(tasks.map((x) => x.id));
  const last = lastOf(state.logs, (l) => ids.has(l.taskId));
  let conflict = false;
  let open: { task: PetCareTask; slot?: PetSlot } | undefined;
  for (const task of tasks) {
    if (task.dueDate > today) continue;
    const slots = petSlots(state.logs, task.id, today);
    if (task.interval === 'twiceDaily') {
      if (slots.ambiguous) conflict = true;
      else if (!slots[current]) open ??= { task, slot: current };
    } else if (!slots.entries.length) open ??= { task };
  }
  const recent = !!last && kind === 'feed' && now.getTime() - last.completedAt < FED_RECENTLY_MS;
  return { tracked: tasks.length > 0, ...open, full: !!last && (conflict || !open || recent), last, conflict };
}

/** 0 freshly cleaned, 1 due or later. Undefined for pets without such a task. */
export function petDirt(state: PetsState, petId: string, today: Date): { task: PetCareTask; level: number } | undefined {
  const tasks = state.tasks.filter((x) => x.petId === petId && running(x, dayKey(today)) && petTaskKind(x) === 'clean');
  const task = tasks.sort((a, b) => INTERVAL_DAYS[a.interval] - INTERVAL_DAYS[b.interval] || a.createdAt - b.createdAt)[0];
  if (!task) return undefined;
  return { task, level: Math.min(1, Math.max(0, 1 - petDaysUntil(task.dueDate, today) / INTERVAL_DAYS[task.interval])) };
}

/** Whole days the food lasts, or undefined while portion or rhythm are unknown. */
export function petFoodDays(state: PetsState, petId: string, supply = petFoodSupply(state.supplies, petId)): number | undefined {
  if (!supply?.portion) return undefined;
  const perDay = state.tasks
    .filter((x) => x.petId === petId && x.active && x.interval !== 'once' && petTaskKind(x) === 'feed')
    .reduce((sum, x) => sum + petTaskDailyLimit(x.interval) / INTERVAL_DAYS[x.interval], 0);
  return perDay ? Math.floor(supply.amount / supply.portion / perDay + 1e-9) : undefined;
}

export function petSupplyLow(state: PetsState, supply: PetSupply): boolean {
  if (supply.kind === 'count') return supply.amount <= 1;
  const days = petFoodDays(state, supply.petId, supply);
  return days === undefined ? supply.amount <= supply.pack * 0.15 : days <= 7;
}

/** One profile may stand for several animals: “Kiwi & Koko”. */
export const petHeads = (name: string) => Math.min(3, name.split(/\s*(?:&|\+|,|\bund\b|\band\b)\s*/i).filter(Boolean).length || 1);
