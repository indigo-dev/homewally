import { locale, t } from '../i18n';
import { fmt } from '../lib/dates';
import { bottlesOf, stockReach } from '../lib/medPack';
import type { MedLog, MedStock, MedUnit, Medication } from '../lib/meds';

const number = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 2 });

/** “3 Stück”, “260 ml”, “1 Tropfen” */
export function amountText(n: number, unit?: MedUnit): string {
  return t(`meds.amount.${unit ?? 'pieces'}`, { n, count: number(n) });
}

/** “2 Flaschen und 60 ml” */
export function bottlesText(stock: MedStock): string {
  const bottles = bottlesOf(stock);
  if (!bottles || !stock.unit) return amountText(stock.remaining, stock.unit);
  const full = bottles.full ? packsText(bottles.full, stock.unit) : '';
  const rest = bottles.rest || !full ? amountText(bottles.rest, stock.unit) : '';
  return full && rest ? t('meds.fullAndRest', { full, rest }) : full || rest;
}

export function packsText(n: number, unit: MedUnit): string {
  return t(unit === 'puffs' ? 'meds.packsSpray' : 'meds.packsBottle', { n });
}

/** How far the supply goes, as a date wherever the plan allows it. */
export function reachText(med: Medication, logs: readonly MedLog[], today: Date, short = false): string | undefined {
  const reach = stockReach(med, logs, today);
  if (reach?.kind === 'until')
    return t('meds.lastsUntil', { date: fmt(reach.date, { ...(short ? {} : { weekday: 'long' }), day: 'numeric', month: 'long' }) });
  if (reach?.kind === 'course') return t('meds.lastsCourse');
  if (reach?.kind === 'short') return t('meds.lastsShort');
  return med.stock && med.stock.remaining <= 0 ? t('meds.stockEmpty') : undefined;
}
