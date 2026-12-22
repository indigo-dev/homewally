import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t, useLanguage } from '../../i18n';
import { useMinute } from '../../lib/clock';
import { dayKey, fmt } from '../../lib/dates';
import { useSize } from '../../lib/hooks';
import { upcomingMeals, useMeals, type MealsSettings, type MealsState } from '../../lib/meals';
import { requestMeal } from '../../lib/mealsNav';
import { recipeTotalMin } from '../../lib/mealsCatalog';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function MealsWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <MealsView {...preview.meals} size={size} now={preview.now} /> : <MealsLive size={size} />;
}

function MealsLive({ size }: WidgetProps) {
  const { state, settings } = useMeals();
  const now = useMinute();
  return <MealsView size={size} state={state} settings={settings} now={now} />;
}

function MealsView({ size, state, settings, now }: WidgetProps & { state: MealsState; settings: MealsSettings; now: Date }) {
  const lang = useLanguage();
  const { memberById } = useStore();
  const { openModule, preview } = useDash();
  const upcoming = upcomingMeals(state, settings, now, lang);
  const [ref, { height }] = useSize<HTMLDivElement>();
  const compact = height < 126;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + 6) / (compact ? 50 : 66)));
  const remaining = upcoming.length - limit;
  function open(item?: (typeof upcoming)[number]) {
    if (preview) return;
    requestMeal(item?.date ?? now, item?.slot);
    openModule('meals');
  }
  return (
    <div className={`w-meal ${size}`}>
      <Head title={t('nav.meals')} meta={remaining > 0 ? `+${remaining}` : undefined} />
      <div ref={ref} className={`w-meal-list ${size === 's' ? 'w-meal-s' : ''} ${compact ? 'compact' : ''}`}>
        {!upcoming.length && (
          <Empty action={t('meals.openPlan')} onAction={() => open()}>
            {t('meals.widgetEmpty')}
          </Empty>
        )}
        {upcoming.slice(0, limit).map((item) => {
          const { date, slot, recipe, meal, title } = item;
          const cook = meal.cookMemberId ? memberById.get(meal.cookMemberId) : undefined;
          const day = dayKey(date) === dayKey(now) ? t('common.today') : fmt(date, { weekday: 'short' });
          return (
            <button
              type="button"
              key={`${dayKey(date)}:${slot}`}
              disabled={!!preview}
              className="w-meal-row"
              style={{ '--mc': recipe?.color ?? 'var(--accent)' } as CSSProperties}
              onClick={(e) => {
                if (preview) return;
                stop(e);
                open(item);
              }}
            >
              <span className="w-meal-emoji" aria-hidden>
                {recipe?.emoji ?? '🍽️'}
              </span>
              <span className="w-meal-row-main">
                <strong>{title}</strong>
                <span>
                  {day} · {t(`meals.slots.${slot}`)}
                </span>
              </span>
              {size === 's' ? (
                <span className="w-meal-cook">
                  {cook && <Avatar member={cook} size={20} ring={false} />}
                  {cook?.name}
                  {recipe && ` ${t('meals.minutesVal', { n: recipeTotalMin(recipe) })}`}
                </span>
              ) : (
                cook && <Avatar member={cook} size={22} ring={false} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
