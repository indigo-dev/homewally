import { locale, t } from '../i18n';
import { frequencyDays, type CleaningTask } from '../lib/cleaning';
import type { CleaningPace } from '../lib/cleaningStats';
import { dayKey, daysBetweenYmd, fmt, parseYmd } from '../lib/dates';

export const dateLabel = (date: string) => fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' });

/** "heute", "gestern", "vor 19 Tagen", "vor 4 Monaten" */
export function ago(date: string, today: Date): string {
  const days = Math.max(0, daysBetweenYmd(date, dayKey(today)));
  if (days === 0) return t('cleaning.ago.today');
  if (days === 1) return t('cleaning.ago.yesterday');
  if (days < 60) return t('cleaning.ago.days', { n: days });
  return t('cleaning.ago.months', { n: Math.round(days / 30.4) });
}

export function paceLabel(pace: CleaningPace): string {
  const x = pace.n.toLocaleString(locale(), { maximumFractionDigits: 1 });
  return pace.per === 'every' ? t('cleaning.pace.every', { x }) : t(`cleaning.pace.${pace.per}`, { x });
}

/** "ungefähr jede Woche"; empty for chores without rhythm */
export const rhythmLabel = (task: CleaningTask) => (frequencyDays(task.frequency) ? t(`cleaning.freq.${task.frequency}`) : '');
