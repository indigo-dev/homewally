import { locale, t } from '../i18n';
import { dayKey, daysBetweenYmd, fmt, fmtTime, parseYmd } from '../lib/dates';
import type { PetCareLog } from '../lib/pets';

export const dateLabel = (date: string) => fmt(parseYmd(date), { day: 'numeric', month: 'short', year: 'numeric' });

/** "heute, 07:10", "gestern, 18:35", "vor 12 Tagen" */
export function whenDone(log: Pick<PetCareLog, 'date' | 'completedAt'>, today: Date): string {
  const days = Math.max(0, daysBetweenYmd(log.date, dayKey(today)));
  const time = fmtTime(new Date(log.completedAt));
  if (days === 0) return t('pets.when.today', { time });
  if (days === 1) return t('pets.when.yesterday', { time });
  if (days < 60) return t('pets.when.days', { n: days });
  return t('pets.when.months', { n: Math.round(days / 30.4) });
}

/** 4800 → "4,8 kg", 350 → "350 g" */
export const grams = (g: number) =>
  g >= 1000 ? `${(g / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} kg` : `${Math.round(g).toLocaleString(locale())} g`;

/** Accepts comma and point. Undefined when it is not a quantity. */
export function parseQuantity(text: string): number | undefined {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function petAge(birthDate: string, today: Date): string {
  const born = parseYmd(birthDate);
  const months =
    (today.getFullYear() - born.getFullYear()) * 12 + today.getMonth() - born.getMonth() - (today.getDate() < born.getDate() ? 1 : 0);
  if (months < 0) return '';
  return months < 24 ? t('pets.ageMonths', { n: months }) : t('pets.ageYears', { n: Math.floor(months / 12) });
}

export const telHref = (phone: string) => {
  const num = phone.replace(/[\s()./-]/g, '');
  return /^\+?\d+$/.test(num) ? `tel:${num}` : undefined;
};
