import { t } from '../i18n';
import { dayKey, fmt, fmtHHMM } from '../lib/dates';
import { SPECIALTY_ICON, parseHealthYmd, type HealthAppointment, type HealthDatePrecision } from '../lib/health';
import type { CareItem } from '../lib/healthCare';

export const monthLabel = (ymd: string) => fmt(parseHealthYmd(ymd), { month: 'short', year: 'numeric' });
export const dateLabel = (ymd: string) => fmt(parseHealthYmd(ymd), { day: 'numeric', month: 'short', year: 'numeric' });
export const doneLabel = (ymd: string, precision?: HealthDatePrecision) => (precision === 'year' ? ymd.slice(0, 4) : dateLabel(ymd));

export const careIcon = (item: Pick<CareItem, 'icon'>) => (item.icon === 'vaccine' ? '💉' : SPECIALTY_ICON[item.icon]);

export const appointmentLabel = (a: Pick<HealthAppointment, 'date' | 'time'>) =>
  [fmt(parseHealthYmd(a.date), { weekday: 'short', day: 'numeric', month: 'short' }), a.time && fmtHHMM(a.time)]
    .filter(Boolean)
    .join(' · ');

/** The line below the title: the appointment if there is one, else when it was the last time. */
export function careLine(item: CareItem): string {
  if (item.appointment) return appointmentLabel(item.appointment);
  if (item.last) return t('health.lastTime', { date: item.last.year ? item.last.date.slice(0, 4) : monthLabel(item.last.date) });
  return t('health.lastUnknown');
}

/** Short state at the right: what to do, or how long there is time. */
export function careState(item: CareItem, today: Date): string {
  if (item.appointment) return item.appointment.date < dayKey(today) ? t('health.step.ask') : t('health.step.booked');
  if (item.step === 'due') return t('health.step.due');
  return item.next ? monthLabel(item.next) : t('health.step.none');
}

/** The dialable number at the end of a text such as "Grandma, 030 555 2203". */
export function phoneOf(text?: string): string | undefined {
  const number = text?.match(/(?:^|[ ·,:])(\+?\d[\d ()./-]*\d)$/)?.[1]?.replace(/[\s()./-]/g, '');
  return number && /^\+?\d{3,15}$/.test(number) ? `tel:${number}` : undefined;
}
