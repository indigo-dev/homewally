import { t } from '../i18n';
import { dayKey } from '../lib/dates';
import { advanceDueDate, findReminderByQuery, type ReminderEntity, type ReminderItem, type RemindersState } from '../lib/reminders';

export interface ReminderDraft {
  turn: number;
  day: string;
  entries: { item: ReminderItem; entity: ReminderEntity }[];
}

/** Only a later voice turn can confirm the same, unchanged deadlines. */
export function reviewReminderCommand(
  state: RemindersState,
  requests: { query: string }[],
  previous: ReminderDraft | null,
  turn: number,
  now = new Date(),
) {
  const entries: ReminderDraft['entries'] = [];
  const day = dayKey(now);
  for (const { query } of requests) {
    const match = findReminderByQuery(state, query);
    if (!match?.entity) return { draft: null, response: { clarify: t('voice.reminderNotFound', { query }) } };
    if (state.logs.some((l) => l.itemId === match.item.id && l.date === day))
      return { draft: null, response: { error: t('reminders.doneToday') } };
    if (!entries.some((e) => e.item === match.item)) entries.push({ item: match.item, entity: match.entity });
  }
  if (
    previous &&
    previous.turn < turn &&
    previous.day === day &&
    previous.entries.length === entries.length &&
    entries.every(({ item, entity }, i) => item === previous.entries[i].item && entity === previous.entries[i].entity)
  )
    return null;
  return {
    draft: { turn, day, entries },
    response: {
      clarify:
        'Ask the user to confirm the deadlines and next dates. Repeat checkReminders only after explicit confirmation. For corrections open the Reminder app.',
      deadlines: entries.map(({ item, entity }) => ({
        object: entity.name,
        title: item.title,
        due: item.dueDate,
        next: item.interval === 'once' ? null : advanceDueDate(item.dueDate, item.interval, now),
      })),
    },
  };
}
