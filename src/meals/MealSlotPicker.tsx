import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { ALL_MEAL_SLOTS, planKey, type MealSlot, type PlannedMeal } from '../lib/meals';
import { MEAL_TAGS, type MealTag, type Recipe } from '../lib/mealsCatalog';
import { useStore } from '../store';

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function MealSlotPicker({
  ymd,
  initialSlot,
  slots = ALL_MEAL_SLOTS,
  plan,
  recipes,
  onPick,
  onClear,
  onClose,
}: {
  ymd: string;
  initialSlot: MealSlot;
  slots?: readonly MealSlot[];
  plan: Record<string, PlannedMeal>;
  recipes: Recipe[];
  onPick: (slot: MealSlot, meal: PlannedMeal) => void;
  onClear: (slot: MealSlot) => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [slot, setSlot] = useState<MealSlot>(initialSlot);
  const current = plan[planKey(ymd, slot)];
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<MealTag | 'all' | 'fav'>('all');
  const [cookId, setCookId] = useState(current?.cookMemberId ?? '');
  const [customTitle, setCustomTitle] = useState(current?.customTitle ?? '');

  const switchSlot = (next: MealSlot) => {
    setSlot(next);
    const nextMeal = plan[planKey(ymd, next)];
    setCookId(nextMeal?.cookMemberId ?? '');
    setCustomTitle(nextMeal?.customTitle ?? '');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes
      .filter((r) => {
        if (tag === 'fav' && !r.favorite) return false;
        if (tag !== 'all' && tag !== 'fav' && !r.tags.includes(tag)) return false;
        if (!q) return true;
        return r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q));
      })
      .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.name.localeCompare(b.name));
  }, [recipes, query, tag]);

  const dateTitle = fmt(parseYmd(ymd), { weekday: 'long', day: 'numeric', month: 'short' });

  return (
    <Modal onClose={onClose} label={`${dateTitle} · ${t(`meals.slots.${slot}`)}`}>
      <div className="modal meal-picker">
        <div className="meal-picker-head">
          <div>
            <span className="meal-kicker">{dateTitle}</span>
            <h2>🍽️ {t('meals.pickMeal')}</h2>
          </div>
          <div className="segmented small" role="tablist" aria-label={t('meals.pickMeal')}>
            {slots.map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={slot === s}
                className={slot === s ? 'active' : ''}
                onClick={() => switchSlot(s)}
              >
                {t(`meals.slots.${s}`)}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="meal-picker-controls">
          {/* Who cooks? Avatar pills only */}
          {members.length > 0 && (
            <div className="meal-cook-row">
              <span className="muted small">👨‍🍳 {t('meals.whoCooks')}</span>
              <div className="meal-cook-pills" role="group" aria-label={t('meals.whoCooks')}>
                <button
                  type="button"
                  className={`chip small ${cookId === '' ? 'on' : 'off'}`}
                  aria-pressed={cookId === ''}
                  onClick={() => setCookId('')}
                >
                  {t('meals.cookAnyone')}
                </button>
                {members.map((m) => {
                  const on = cookId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip small ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                      }}
                      aria-pressed={on}
                      onClick={() => setCookId(m.id)}
                    >
                      <Avatar member={m} size={20} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick free-text + search side by side */}
          <div className="meal-inputs-row">
            <div className="meal-custom-row">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={t('meals.freeTextPlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customTitle.trim()) {
                    e.preventDefault();
                    onPick(slot, { customTitle: customTitle.trim(), cookMemberId: cookId || undefined });
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                disabled={!customTitle.trim()}
                onClick={() => onPick(slot, { customTitle: customTitle.trim(), cookMemberId: cookId || undefined })}
              >
                {t('common.save')}
              </button>
            </div>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('meals.searchPlaceholder')} />
          </div>

          <div className="meal-tag-row">
            <button type="button" className={`chip small ${tag === 'all' ? 'on' : ''}`} onClick={() => setTag('all')}>
              {t('common.all')}
            </button>
            <button type="button" className={`chip small ${tag === 'fav' ? 'on' : ''}`} onClick={() => setTag('fav')}>
              ❤️ {t('meals.favorites')}
            </button>
            {MEAL_TAGS.map((tg) => (
              <button key={tg} type="button" className={`chip small ${tag === tg ? 'on' : ''}`} onClick={() => setTag(tg)}>
                {t(`meals.tags.${tg}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Single dedicated scroll region for the recipe cards */}
        <div className="meal-pick-scroll">
          <div className="meal-pick-grid">
            {filtered.map((r) => {
              const selected = current?.recipeId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`meal-pick-card ${selected ? 'on' : ''}`}
                  style={{ '--mc': r.color } as CSSProperties}
                  onClick={() => onPick(slot, { recipeId: r.id, cookMemberId: cookId || undefined })}
                >
                  <span className="meal-pick-orb" aria-hidden>
                    {r.emoji}
                  </span>
                  <div className="meal-pick-info">
                    <strong>{r.name}</strong>
                    <span className="muted small">
                      ⏱ {r.prepMin} min · {r.ingredients.length} {t('meals.ingShort')}
                      {r.forkedFromName ? ' · ⑂' : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Always-visible horizontal footer */}
        <div className="meal-picker-foot">
          {current && (
            <button type="button" className="btn danger" onClick={() => onClear(slot)}>
              {t('common.remove')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
