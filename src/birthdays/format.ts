import { t } from '../i18n';
import { fmt, parseYmd } from '../lib/dates';

export function countdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return t('birthdays.today');
  if (daysUntil === 1) return t('birthdays.tomorrow');
  return t('birthdays.inDays', { n: daysUntil });
}

export function formatCelebrationDate(ymd: string): string {
  return fmt(parseYmd(ymd), { day: 'numeric', month: 'short', year: 'numeric' });
}
