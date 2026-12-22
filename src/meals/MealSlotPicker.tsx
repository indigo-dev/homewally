import { useState, type CSSProperties } from 'react';
import { Modal } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import type { MealSlot, PlannedMeal } from '../lib/meals';
import { MEAL_TAGS, recipeTotalMin, type Recipe, type MealTag } from '../lib/mealsCatalog';
import { useStore } from '../store';

export type RecipeFilter = 'all' | 'fav' | 'mine' | MealTag;

export function filterRecipes(recipes: Recipe[], query: string, filter: RecipeFilter) {
  const q = query.trim().toLowerCase();
  return recipes
    .filter((r) => {
      if (filter === 'fav' && !r.favorite) return false;
      if (filter === 'mine' && r.builtIn) return false;
      if (filter !== 'all' && filter !== 'fav' && filter !== 'mine' && !r.tags.includes(filter)) return false;
      return !q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q));
    })
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name));
}

export function RecipeSearch({
  query,
  setQuery,
  filter,
  setFilter,
}: {
  query: string;
  setQuery: (q: string) => void;
  filter: RecipeFilter;
  setFilter: (f: RecipeFilter) => void;
}) {
  return (
    <div className="meal-repo-bar">
      <input
        className="meal-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('meals.searchPlaceholder')}
        aria-label={t('meals.searchPlaceholder')}
      />
      <button
        type="button"
        className={`chip ${filter === 'fav' ? 'on' : ''}`}
        aria-pressed={filter === 'fav'}
        onClick={() => setFilter(filter === 'fav' ? 'all' : 'fav')}
      >
        ♡ {t('meals.favorites')}
      </button>
      <select
        className="meal-filter"
        aria-label={t('meals.tagsLabel')}
        value={filter}
        onChange={(e) => setFilter(e.target.value as RecipeFilter)}
      >
        <option value="all">{t('common.all')}</option>
        <option value="fav">{t('meals.favorites')}</option>
        <option value="mine">{t('meals.myRecipes')}</option>
        {MEAL_TAGS.map((tag) => (
          <option key={tag} value={tag}>
            {t(`meals.tags.${tag}`)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function MealSlotPicker({
  date,
  slot,
  current,
  recipes,
  stale,
  onSave,
  onClose,
}: {
  date: Date;
  slot: MealSlot;
  current?: PlannedMeal;
  recipes: Recipe[];
  stale: boolean;
  onSave: (meal?: PlannedMeal) => void;
  onClose: () => void;
}) {
  const { members, memberById } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RecipeFilter>('all');
  const [cook, setCook] = useState(current?.cookMemberId ?? null);
  const [recipeId, setRecipeId] = useState(current?.recipeId);
  const [title, setTitle] = useState(current?.customTitle ?? '');
  const [mode, setMode] = useState<'recipe' | 'text'>(current?.customTitle && !current.recipeId ? 'text' : 'recipe');
  const selected = recipes.find((r) => r.id === recipeId);
  const filtered = filterRecipes(recipes, query, filter);
  const label = `${fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${t(`meals.slots.${slot}`)}`;
  const invalid = stale || (!!cook && !memberById.has(cook));
  return (
    <Modal label={label} onClose={onClose}>
      <div className="modal meal-picker">
        <div className="meal-picker-head">
          <h2>{label}</h2>
          <button className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="meal-pick-scroll">
          {members.length > 0 && (
            <details className="meal-cook">
              <summary>
                {t('meals.whoCooks')} · {cook ? memberById.get(cook)?.name : t('meals.cookAnyone')}
              </summary>
              <PersonPicker
                mode="single"
                members={members}
                label={t('meals.whoCooks')}
                value={cook}
                onChange={setCook}
                allOption={{ label: t('meals.cookAnyone') }}
              />
            </details>
          )}
          <ViewTabs<'recipe' | 'text'>
            ariaLabel={t('meals.pickMeal')}
            options={[
              { id: 'recipe', label: t('meals.pickMeal') },
              { id: 'text', label: t('meals.freeText') },
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'text' ? (
            <input
              type="text"
              aria-label={t('meals.freeText')}
              placeholder={t('meals.freeTextPlaceholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          ) : (
            <>
              <RecipeSearch {...{ query, setQuery, filter, setFilter }} />
              {!filtered.length && <p role="status">{t('meals.noMatches')}</p>}
              <div className="meal-pick-grid">
                {filtered.map((r) => (
                  <button
                    key={r.id}
                    className={`meal-pick-card ${recipeId === r.id ? 'on' : ''}`}
                    aria-pressed={recipeId === r.id}
                    style={{ '--mc': r.color } as CSSProperties}
                    onClick={() => setRecipeId(r.id)}
                  >
                    <span className="meal-pick-orb" aria-hidden>
                      {r.emoji}
                    </span>
                    <span className="meal-pick-info">
                      <strong>{r.name}</strong>
                      <span className="muted small">
                        {t('meals.minutesVal', { n: recipeTotalMin(r) })} · {r.ingredients.length} {t('meals.ingShort')}
                      </span>
                    </span>
                    {recipeId === r.id && '✓'}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="meal-picker-foot">
          {invalid ? (
            <span role="alert">{t('meals.changed')}</span>
          ) : (
            mode === 'recipe' && recipeId && <strong>{selected?.name ?? t('meals.missingRecipe')}</strong>
          )}
          {current && (
            <button className="btn danger" disabled={stale} onClick={() => onSave()}>
              {t('common.remove')}
            </button>
          )}
          <button
            className="btn primary"
            disabled={invalid || (mode === 'recipe' ? !selected : !title.trim())}
            onClick={() =>
              onSave({
                ...(mode === 'recipe' ? { recipeId } : { customTitle: title.trim() }),
                cookMemberId: cook ?? undefined,
                notes: current?.notes,
              })
            }
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
