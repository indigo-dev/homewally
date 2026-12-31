import { locale, t } from '../i18n';
import { addDays, dayKey, daysBetweenYmd, fmt, fmtHHMM, parseYmd } from '../lib/dates';
import { planDays, type WorkoutLog, type WorkoutPlanItem } from '../lib/training';
import type { trainingSuccess } from '../lib/trainingBounce';

/** "Mo, Mi, Fr" or "2× pro Woche, egal wann" */
export function rhythm(item: WorkoutPlanItem): string {
  const when = item.perWeek
    ? t(item.perWeek === 7 ? 'training.daily' : 'training.timesPerWeek', { n: item.perWeek })
    : planDays(item)
        .map((d) => t(`meds.weekdays.d${d}` as 'meds.weekdays.d0'))
        .join(', ');
  return item.remindAt ? `${when} · ${fmtHHMM(item.remindAt)}` : when;
}

/** The few facts someone chose to write down */
export function facts(log: WorkoutLog, duration = true): string {
  return [
    duration && t('training.minutes', { n: log.durationMin }),
    log.distanceKm !== undefined &&
      `${log.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} ${t('training.distanceUnit')}`,
    log.feeling && t(`training.feelings.${log.feeling}`),
    log.notes,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "gestern", "am Dienstag", "am 3. Dezember" */
export function dayName(date: string, today: Date): string {
  const days = daysBetweenYmd(dayKey(today), date);
  if (days === 0) return t('training.onToday');
  if (days === -1) return t('training.onYesterday');
  if (days === 1) return t('training.onTomorrow');
  const d = parseYmd(date);
  return t('training.onDay', { day: fmt(d, Math.abs(days) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' }) });
}

export const dayNameIn = (days: number, today: Date) => dayName(dayKey(addDays(today, days)), today);

/** Pride in one short line. Nothing is said about a row that ended. */
export function keptUp(success: ReturnType<typeof trainingSuccess>): string {
  if (success.weeksInRow >= 2) return t('training.weeksInRow', { n: success.weeksInRow });
  if (success.weeksActive >= 2) return t('training.weeksActive', { n: success.weeksActive });
  return success.total ? t('training.goodStart') : '';
}
