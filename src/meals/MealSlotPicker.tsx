import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import type { MealSlot, PlannedMeal } from '../lib/meals';
import { MEAL_TAGS, type MealTag, type Recipe } from '../lib/mealsCatalog';
import { useStore } from '../store';

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function MealSlotPicker({
  ymd,
  slot,
  current,
  recipes,
  onPick,
  onClear,
  onClose,
}: {
  ymd: string;
  slot: MealSlot;
  current?: PlannedMeal;
  recipes: Recipe[];
  onPick: (meal: PlannedMeal) => void;
  onClear?: () => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<MealTag | 'all' | 'fav'>('all');
  const [cookId, setCookId] = useState(current?.cookMemberId ?? '');
  const [customTitle, setCustomTitle] = useState(current?.customTitle ?? '');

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
      <div className="modal event-editor meal-picker">
        <div className="event-editor-head">
          <div>
            <span className="meal-kicker">{dateTitle}</span>
            <h2>🍽️ {t(`meals.slots.${slot}`)}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {/* Who cooks? Avatar pills only */}
          {members.length > 0 && (
            <div className="event-field">
              <span>👨‍🍳 {t('meals.whoCooks')}</span>
              <div className="meal-cook-pills" role="group" aria-label={t('meals.whoCooks')}>
                <button
                  type="button"
                  className={`chip ${cookId === '' ? 'on' : 'off'}`}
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
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                      }}
                      aria-pressed={on}
                      onClick={() => setCookId(m.id)}
                    >
                      <Avatar member={m} size={24} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick free-text meal (e.g. leftovers / restaurant) */}
          <div className="meal-custom-row">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={t('meals.freeTextPlaceholder')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customTitle.trim()) {
                  e.preventDefault();
                  onPick({ customTitle: customTitle.trim(), cookMemberId: cookId || undefined });
                }
              }}
            />
            <button
              type="button"
              className="btn"
              disabled={!customTitle.trim()}
              onClick={() => onPick({ customTitle: customTitle.trim(), cookMemberId: cookId || undefined })}
            >
              {t('common.save')}
            </button>
          </div>

          {/* Search & tag filter */}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('meals.searchPlaceholder')} />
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

          {/* Visual recipe grid */}
          <div className="meal-pick-grid">
            {filtered.map((r) => {
              const selected = current?.recipeId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`meal-pick-card ${selected ? 'on' : ''}`}
                  style={{ '--mc': r.color } as CSSProperties}
                  onClick={() => onPick({ recipeId: r.id, cookMemberId: cookId || undefined })}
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

        <div className="event-editor-foot">
          {current && onClear && (
            <button type="button" className="btn danger" onClick={onClear}>
              {t('common.remove')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
