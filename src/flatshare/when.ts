import { t } from '../i18n';
import { dayKey, fmt, fmtTime } from '../lib/dates';
import type { Span } from '../lib/flatshareLevel';

/** „Heute“, „Morgen“, then the weekday, further away with the date. */
export function dayName(time: number, now: number): string {
  const day = new Date(time);
  const today = new Date(now);
  const inDays = Math.round(
    (Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
      86_400_000,
  );
  if (inDays === 0) return t('common.today');
  if (inDays === 1) return t('common.tomorrow');
  return fmt(day, inDays > 1 && inDays < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
}

export const clock = (time: number) => fmtTime(new Date(time));

/** „Morgen, 20:00 – 00:00“; names the second day only if the span is longer than a night. */
export function spanText({ from, to }: Span, now: number): string {
  const long = to - from > 18 * 3_600_000 && dayKey(new Date(from)) !== dayKey(new Date(to));
  return `${dayName(from, now)}, ${clock(from)} – ${long ? `${dayName(to, now)}, ` : ''}${clock(to)}`;
}
