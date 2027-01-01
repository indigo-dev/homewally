import { t } from '../i18n';
import { dayKey, fmt, fmtHHMM, parseYmd } from '../lib/dates';
import { daysUntilDue, type ReminderItem } from '../lib/reminders';

export const dateLabel = (ymd: string) => fmt(parseYmd(ymd), { day: 'numeric', month: 'short', year: 'numeric' });
export const monthLabel = (ymd: string) => fmt(parseYmd(ymd), { month: 'short', year: 'numeric' });

/** What a reminder wants right now, in a few words. Without a known step the title has to be enough. */
export function reminderAsk(item: ReminderItem, today: Date): string | null {
  const day = dayKey(today);
  if (item.appointment === day)
    return item.appointmentTime
      ? t('reminders.appointmentTodayAt', { time: fmtHHMM(item.appointmentTime) })
      : t('reminders.appointmentToday');
  if (item.appointment && item.appointment < day) return t('reminders.appointmentPast');
  return item.task ? t(`reminders.tasks.${item.task}`) : null;
}

export function reminderLeft(dueDate: string, today: Date): string {
  const days = daysUntilDue(dueDate, today);
  if (days < 0) return t('reminders.overdueDays', { n: -days });
  return days === 0 ? t('reminders.lastDay') : t('reminders.daysLeft', { n: days });
}

/** How long something may still sleep, in the roughest unit that is still honest. */
export function reminderSleep(wake: string, today: Date): string {
  const days = Math.max(0, daysUntilDue(wake, today));
  if (days < 60) return t('reminders.daysLeft', { n: days });
  const months = Math.floor(days / 30.44);
  return months < 24 ? t('reminders.monthsLeft', { n: months }) : t('reminders.yearsLeft', { n: Math.floor(days / 365.25) });
}

export const appointmentLabel = (item: ReminderItem) =>
  item.appointment ? [dateLabel(item.appointment), item.appointmentTime && fmtHHMM(item.appointmentTime)].filter(Boolean).join(', ') : '';
