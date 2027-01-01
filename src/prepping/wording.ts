import { locale, t } from '../i18n';
import { fmt } from '../lib/dates';
import { nextPrepStep, prepAfter, type PrepArea, type PrepOutlook } from '../lib/prepAreas';
import { daysUntilExpiry, parseYmd, type PrepItem, type PrepLocation } from '../lib/prepping';

export const number = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });

const list = (parts: (string | false)[]) => parts.filter(Boolean).join(', ');

/** The answer to “how long do we get by?”, for today and for every day ahead. */
export function outlookText(outlook: PrepOutlook, day = 0): { title: string; hint: string } {
  if (outlook.empty) return { title: t('prepping.outlook.empty'), hint: t('prepping.outlook.emptyHint') };
  if (day === 0) {
    const { days, targetDays } = outlook;
    if (days >= targetDays) return { title: t('prepping.outlook.days', { n: days }), hint: t('prepping.outlook.reached') };
    const goal =
      targetDays === 10
        ? t(days < 3 ? 'prepping.outlook.goalStart' : 'prepping.outlook.goalOfficial')
        : t('prepping.outlook.goalOwn', { n: targetDays });
    return {
      title: days > 0 ? t('prepping.outlook.days', { n: days }) : t(`prepping.outlook.none.${outlook.first}`),
      hint: days > 0 ? `${goal} ${t(`prepping.outlook.first.${outlook.first}`)}` : goal,
    };
  }
  const { litresLeft, foodLeft, litresShort, foodShort } = prepAfter(outlook, day);
  const water = (n: number) => t('prepping.outlook.litres', { n });
  const food = (n: number) => t('prepping.outlook.food', { n });
  const after = t('prepping.outlook.after', { n: day });
  if (litresShort || foodShort)
    return {
      title: `${after}: ${t('prepping.outlook.supply')}`,
      hint: t('prepping.outlook.short', { list: list([litresShort > 0 && water(litresShort), foodShort > 0 && food(foodShort)]) }),
    };
  const gone = litresLeft === 0 ? 'waterGone' : outlook.foodDays <= day ? 'foodGone' : 'enough';
  const rest = list([litresLeft > 0 && water(litresLeft), foodLeft > 0 && food(foodLeft)]);
  return {
    title: `${after}: ${t(`prepping.outlook.${gone}`)}`,
    hint: rest ? t('prepping.outlook.left', { list: rest }) : t('prepping.outlook.supplyHint'),
  };
}

export function areaStatus(area: PrepArea): string {
  if (area.state === 'missing') return t('prepping.areaMissing');
  if (area.days !== undefined)
    return area.days < 1
      ? t('prepping.areaUnderDay')
      : t(area.id === 'food' ? 'prepping.areaAbout' : 'prepping.areaUntil', { n: area.days });
  return t('prepping.areaHave', { have: area.have, total: area.total });
}

export function stepText(outlook: PrepOutlook): string {
  if (outlook.empty) return t('prepping.startStock');
  const step = nextPrepStep(outlook);
  if (!step) return '';
  if (step.litres) return t('prepping.stepWater', { n: step.litres });
  return t('prepping.stepArea', { area: t(`prepping.areas.${step.area}.title`) });
}

export function expiryLabel(item: PrepItem, today: Date): string {
  if (!item.expiresAt) return '';
  const days = daysUntilExpiry(item.expiresAt, today);
  if (days < 0) return t('prepping.expiredAgo', { n: -days });
  if (days <= 60) return t('prepping.expiresIn', { n: days });
  return t('prepping.goodUntil', { date: fmt(parseYmd(item.expiresAt), { month: 'short', year: 'numeric' }) });
}

export const placeText = (place: { location?: PrepLocation; note?: string } | null) =>
  place ? [place.location && t(`prepping.locations.${place.location}`), place.note].filter(Boolean).join(', ') : '';
