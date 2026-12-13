import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t, useLanguage } from '../../i18n';
import { useToday } from '../../lib/clock';
import { addDays, dayKey, fmt } from '../../lib/dates';
import { findRecipe, planKey, useMeals, type MealSlot, type MealsSettings, type MealsState } from '../../lib/meals';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function MealsWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <MealsView
        size={size}
        state={preview.meals.state}
        settings={preview.meals.settings}
        now={preview.now}
        onOpen={() => openModule('meals')}
      />
    );
  }
  return <MealsLive size={size} />;
}

function MealsLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { state, settings } = useMeals();
  const now = useToday();
  return <MealsView size={size} state={state} settings={settings} now={now} onOpen={() => openModule('meals')} />;
}

function MealsView({
  size,
  state,
  settings,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: MealsState;
  settings: MealsSettings;
  now: Date;
  onOpen: () => void;
}) {
  const lang = useLanguage();
  const { memberById } = useStore();
  const slots: MealSlot[] = settings.showBreakfast ? ['breakfast', 'lunch', 'dinner'] : ['lunch', 'dinner'];

  const upcoming: { ymd: string; date: Date; slot: MealSlot; title: string; emoji: string; color: string; cookId?: string }[] = [];
  for (let i = 0; i < 4; i++) {
    const date = addDays(now, i);
    const ymd = dayKey(date);
    for (const slot of slots) {
      const planned = state.plan[planKey(ymd, slot)];
      if (!planned) continue;
      const rec = findRecipe(state, planned.recipeId, lang);
      const title = rec?.name ?? planned.customTitle;
      if (!title) continue;
      upcoming.push({
        ymd,
        date,
        slot,
        title,
        emoji: rec?.emoji ?? '🍽️',
        color: rec?.color ?? '#f97316',
        cookId: planned.cookMemberId,
      });
    }
  }

  if (upcoming.length === 0) {
    return (
      <div className="w-meal">
        <Head icon="🍽️" iconName="meals" title={t('nav.meals')} />
        <Empty action={t('meals.fillWeekBtn')} onAction={onOpen}>
          {t('meals.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const first = upcoming[0];
  const todayKey = dayKey(now);

  if (size === 's') {
    const cook = first.cookId ? memberById.get(first.cookId) : undefined;
    return (
      <div className="w-meal">
        <Head icon="🍽️" iconName="meals" title={t('nav.meals')} />
        <div className="w-meal-s">
          <span className="w-meal-emoji" aria-hidden>
            {first.emoji}
          </span>
          <strong>{first.title}</strong>
          <span className="muted small">
            {first.ymd === todayKey ? t(`meals.slots.${first.slot}`) : fmt(first.date, { weekday: 'short' })}
          </span>
          {cook && <Avatar member={cook} size={20} ring={false} />}
        </div>
      </div>
    );
  }

  const limit = size === 'm' ? 2 : 4;
  return (
    <div className="w-meal">
      <Head icon="🍽️" iconName="meals" title={t('nav.meals')} />
      <div className="w-meal-list">
        {upcoming.slice(0, limit).map((item) => {
          const cook = item.cookId ? memberById.get(item.cookId) : undefined;
          const dayTxt = item.ymd === todayKey ? t('common.today') : fmt(item.date, { weekday: 'short' });
          return (
            <div key={`${item.ymd}:${item.slot}`} className="w-meal-row" style={{ '--mc': item.color } as CSSProperties}>
              <span aria-hidden>{item.emoji}</span>
              <div className="w-meal-row-main">
                <strong>{item.title}</strong>
                <span>
                  {dayTxt} · {t(`meals.slots.${item.slot}`)}
                </span>
              </div>
              {cook && <Avatar member={cook} size={20} ring={false} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
