import { isRecord, persisted } from './persisted';
import type { CalEvent } from '../types';
import type { ReminderItem } from './reminders';

export const SNOOZE_MINUTES = 15;
const DELAY = SNOOZE_MINUTES * 60_000;
// Recover a missed alert after a short sleep, without replaying yesterday's alerts on startup.
const GRACE = 2 * 60 * 60_000;
export type Snoozes = Readonly<Record<string, number>>;

export const eventKey = (event: CalEvent) => `event:${event.key}:${event.start.getTime()}`;
/** Also the keys of joined copies: an event keeps its snooze when somebody else shares it meanwhile. */
export const eventKeys = (event: CalEvent) => unique([event.key, ...(event.aliasKeys ?? [])]).map((key) => eventKey({ ...event, key }));
const unique = (keys: string[]) => [...new Set(keys)];
export const deadlineKey = (item: ReminderItem) => `deadline:${item.id}:${item.dueDate}`;

function recent(raw: unknown, now: number): Snoozes {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([key, at]) => /^(event|deadline):/.test(key) && typeof at === 'number' && at > now - GRACE && at <= now + DELAY,
    ),
  ) as Snoozes;
}

// Device-local delivery state, like the last nudge date. Never copy titles, people or notes into it.
export const snoozes = persisted<Snoozes>('fc.reminderSnoozes', (raw) => recent(raw, Date.now()));

export function snoozeReminder(key: string, now = Date.now()) {
  snoozes.set((cur) => ({ ...recent(cur, now), [key]: now + DELAY }));
}

export function clearSnoozes(keys: string[]) {
  snoozes.set((cur) => {
    if (!keys.some((key) => key in cur)) return cur;
    const next = { ...cur };
    for (const key of keys) delete next[key];
    return next;
  });
}

export function snoozeStatus(pending: Snoozes, key: string, now: number) {
  const at = pending[key];
  if (!at || at <= now - GRACE) return;
  return at > now ? 'waiting' : 'due';
}
