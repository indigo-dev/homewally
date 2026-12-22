import { useEffect, useState, type CSSProperties } from 'react';
import { OverlayToast } from '../components/OverlayToast';
import { collectMealPurchases } from '../lib/meals';
import { MealShopping } from './MealShopping';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { recipeTotalMin, type Recipe } from '../lib/mealsCatalog';

export function RecipeDetailModal({
  recipe,
  hasShopping,
  onToggleFavorite,
  onFork,
  onEdit,
  onClose,
}: {
  recipe: Recipe;
  hasShopping: boolean;
  onToggleFavorite: () => void;
  onFork: () => void;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const [checkedIngs, setCheckedIngs] = useState<Set<number>>(() => new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(() => new Set());
  const [shopping, setShopping] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  if (shopping)
    return (
      <MealShopping
        title={recipe.name}
        items={collectMealPurchases(recipe.ingredients, checkedIngs)}
        onClose={() => setShopping(false)}
        onResult={(message, error) => {
          setShopping(false);
          setNotice({ message, error });
        }}
      />
    );
  return (
    <Modal onClose={onClose} label={recipe.name}>
      <div ref={setPortal} />
      {notice && portal && (
        <OverlayToast portalTarget={portal} tone={notice.error ? 'warn' : 'ok'} onClose={() => setNotice(null)}>
          {notice.message}
        </OverlayToast>
      )}
      <RecipeDetailContent
        recipe={recipe}
        hasShopping={hasShopping}
        onToggleFavorite={onToggleFavorite}
        onShop={() => setShopping(true)}
        {...{ checkedIngs, setCheckedIngs, doneSteps, setDoneSteps }}
        onFork={onFork}
        onEdit={onEdit}
        onClose={onClose}
      />
    </Modal>
  );
}

function RecipeDetailContent({
  checkedIngs,
  setCheckedIngs,
  doneSteps,
  setDoneSteps,
  recipe,
  hasShopping,
  onToggleFavorite,
  onShop,
  onFork,
  onEdit,
  onClose,
}: {
  checkedIngs: Set<number>;
  setCheckedIngs: React.Dispatch<React.SetStateAction<Set<number>>>;
  doneSteps: Set<number>;
  setDoneSteps: React.Dispatch<React.SetStateAction<Set<number>>>;
  recipe: Recipe;
  hasShopping: boolean;
  onToggleFavorite: () => void;
  onShop: () => void;
  onFork: () => void;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const smoothClose = useModalClose(onClose);

  const totalMin = recipeTotalMin(recipe);
  const cookMin = recipe.cookMin ?? 0;
  const steps = recipe.steps ?? [];

  const toggleIng = (idx: number) => {
    haptic('tap');
    setCheckedIngs((cur) => {
      const next = new Set(cur);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleStep = (idx: number) => {
    haptic('tap');
    setDoneSteps((cur) => {
      const next = new Set(cur);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div className="modal meal-detail" style={{ '--mc': recipe.color } as CSSProperties}>
      <div className="meal-detail-head">
        <span className="meal-detail-orb" aria-hidden>
          {recipe.emoji}
        </span>
        <div className="meal-detail-title">
          <h2>{recipe.name}</h2>
          <div className="meal-detail-tags">
            {recipe.forkedFromName && <span className="meal-badge fork">⑂ {t('meals.forkedFrom', { name: recipe.forkedFromName })}</span>}
            {recipe.tags.map((tg) => (
              <span key={tg} className="meal-badge">
                {t(`meals.tags.${tg}`)}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          className={`meal-fav-btn ${recipe.favorite ? 'on' : ''}`}
          aria-label={t('meals.favorites')}
          aria-pressed={Boolean(recipe.favorite)}
          onClick={() => {
            haptic('tap');
            onToggleFavorite();
          }}
        >
          {recipe.favorite ? '❤️' : '🤍'}
        </button>
        <button type="button" className="icon-btn" onClick={smoothClose} aria-label={t('common.close')}>
          ✕
        </button>
      </div>

      <div className="meal-detail-stats" aria-label={t('meals.recipeOverview')}>
        <div className="meal-stat-box">
          <span className="meal-stat-label">🔪 {t('meals.prepTime')}</span>
          <strong>{t('meals.minutesVal', { n: recipe.prepMin })}</strong>
        </div>
        {cookMin > 0 && (
          <div className="meal-stat-box">
            <span className="meal-stat-label">🍳 {t('meals.cookTime')}</span>
            <strong>{t('meals.minutesVal', { n: cookMin })}</strong>
          </div>
        )}
        <div className="meal-stat-box hi">
          <span className="meal-stat-label">⏱ {t('meals.totalTime')}</span>
          <strong>{t('meals.minutesVal', { n: totalMin })}</strong>
        </div>
        <div className="meal-stat-box">
          <span className="meal-stat-label">🍽️ {t('meals.servingsLabel')}</span>
          <strong>{recipe.servings}</strong>
        </div>
      </div>

      <div className="meal-detail-body">
        <section className="meal-detail-col meal-detail-ings" aria-label={t('meals.ingredientsLabel')}>
          <div className="meal-detail-sec-head">
            <h3>{t('meals.ingredientsLabel')}</h3>
            <span className="muted small">{recipe.ingredients.length}</span>
          </div>
          {recipe.ingredients.length > 0 ? (
            <ul className="meal-detail-ing-list">
              {recipe.ingredients.map((ing, idx) => {
                const done = checkedIngs.has(idx);
                return (
                  <li key={`${ing.name}-${idx}`}>
                    <button
                      type="button"
                      className={`meal-detail-ing-row ${done ? 'done' : ''}`}
                      aria-pressed={done}
                      onClick={() => toggleIng(idx)}
                    >
                      <span className="meal-check-dot" aria-hidden>
                        {done ? '✓' : ''}
                      </span>
                      <span className="meal-detail-ing-name">{ing.name}</span>
                      {ing.amount && <span className="meal-detail-ing-amt">{ing.amount}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted small">{t('meals.noIngredientsHint')}</p>
          )}
          {hasShopping && recipe.ingredients.length > 0 && (
            <button type="button" className="btn meal-detail-shop-btn" onClick={onShop}>
              🛒 {t('meals.shopRecipeHint')}
            </button>
          )}
        </section>

        <section className="meal-detail-col meal-detail-steps" aria-label={t('meals.stepsLabel')}>
          <div className="meal-detail-sec-head">
            <h3>{t('meals.stepsLabel')}</h3>
            {steps.length > 0 && (
              <span className="muted small">
                {doneSteps.size}/{steps.length}
              </span>
            )}
          </div>
          {steps.length > 0 ? (
            <ol className="meal-detail-step-list">
              {steps.map((step, idx) => {
                const done = doneSteps.has(idx);
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      className={`meal-detail-step ${done ? 'done' : ''}`}
                      aria-pressed={done}
                      onClick={() => toggleStep(idx)}
                    >
                      <span className="meal-step-num" aria-hidden>
                        {done ? '✓' : idx + 1}
                      </span>
                      <span className="meal-step-text">{step}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="muted small">{t('meals.noStepsHint')}</p>
          )}

          {recipe.notes && (
            <div className="meal-detail-note">
              <strong>💡 {t('calendar.local.notesLabel')}</strong>
              <p>{recipe.notes}</p>
            </div>
          )}
        </section>
      </div>

      <div className="meal-detail-foot">
        <button type="button" className="btn" onClick={onFork}>
          ⑂ {t('meals.forkBtn')}
        </button>
        {onEdit && (
          <button type="button" className="btn" onClick={onEdit}>
            {t('common.edit')}
          </button>
        )}
        <div style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={smoothClose}>
          {t('common.close')}
        </button>
      </div>
    </div>
  );
}
