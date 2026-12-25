import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import {
  MEAL_CATEGORIES,
  MEAL_CATEGORY_EMOJI,
  MEAL_TAGS,
  recipeCategoryOf,
  type MealCategory,
  type MealIngredient,
  type MealTag,
  type Recipe,
} from '../lib/mealsCatalog';
import type { CoreShoppingCategoryId } from '../modules/shoppingProviders';

const FOOD_EMOJIS = ['🍝', '🍕', '🍛', '🥗', '🍲', '🌮', '🥞', '🐟', '🍗', '🥕', '🍜', '🥪', '🥣', '🥟', '🍳', '🍰'];
const MEAL_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#16a34a', '#10b981', '#0ea5e9', '#8b5cf6', '#ec4899'];
const ING_CATS: CoreShoppingCategoryId[] = ['produce', 'dairy', 'pantry', 'meat', 'bakery', 'frozen'];

export function RecipeEditor({
  initial,
  isNew,
  stale,
  uses,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Recipe;
  isNew: boolean;
  stale: boolean;
  uses: number;
  onSave: (r: Recipe) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState<MealCategory>(recipeCategoryOf(initial));
  const [emoji, setEmoji] = useState(initial.emoji);
  const [color, setColor] = useState(initial.color);
  const [prepMin, setPrepMin] = useState(String(initial.prepMin));
  const [cookMin, setCookMin] = useState(String(initial.cookMin ?? 0));
  const [servings, setServings] = useState(String(initial.servings));
  const [tags, setTags] = useState<MealTag[]>(initial.tags);
  const [ingredients, setIngredients] = useState<MealIngredient[]>(initial.ingredients);
  const [steps, setSteps] = useState<string[]>(initial.steps ?? []);
  const [stepDraft, setStepDraft] = useState('');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [ingName, setIngName] = useState('');
  const [ingAmount, setIngAmount] = useState('');
  const [ingCat, setIngCat] = useState<CoreShoppingCategoryId>('produce');
  const [askDelete, setAskDelete] = useState(false);

  const toggleTag = (tag: MealTag) => {
    setTags((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag]));
  };

  const addIngredient = () => {
    if (!ingName.trim()) return;
    setIngredients((cur) => [...cur, { name: ingName.trim(), amount: ingAmount.trim() || undefined, cat: ingCat }]);
    setIngName('');
    setIngAmount('');
  };

  const addStep = () => {
    const clean = stepDraft.trim();
    if (!clean) return;
    setSteps((cur) => [...cur, clean]);
    setStepDraft('');
  };

  const canSave = !stale && name.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    const parsedCook = Math.max(0, Math.min(360, Math.round(Number(cookMin) || 0)));
    const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
    onSave({
      ...initial,
      name: name.trim(),
      category,
      emoji,
      color,
      prepMin: Math.max(1, Math.min(240, Math.round(Number(prepMin) || 15))),
      cookMin: parsedCook,
      servings: Math.max(1, Math.min(16, Math.round(Number(servings) || 4))),
      tags,
      ingredients,
      steps: cleanSteps.length > 0 ? cleanSteps : undefined,
      notes: notes.trim() || undefined,
      builtIn: false,
    });
  };

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t('meals.deleteRecipeTitle')}
        confirmLabel={t('common.delete')}
        confirmDisabled={stale}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{stale ? t('meals.changed') : t('meals.deleteRecipeConfirm', { name: initial.name })}</p>
        {!stale && uses > 0 && <p>{t('meals.keepPlan', { n: uses })}</p>}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={isNew ? t('meals.newRecipeTitle') : t('meals.editRecipeTitle')}>
      <div className="modal event-editor meal-editor">
        <div className="event-editor-head">
          <div className="meal-ed-title">
            <span className="meal-ed-orb" style={{ background: `color-mix(in srgb, ${color} 20%, var(--surface-2))` }}>
              {emoji}
            </span>
            <div>
              <h2>{initial.forkedFromName ? t('meals.forkTitle') : isNew ? t('meals.newRecipeTitle') : t('meals.editRecipeTitle')}</h2>
              {initial.forkedFromName && <span className="muted small">⑂ {t('meals.forkedFrom', { name: initial.forkedFromName })}</span>}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <label className="event-field">
            <span>{t('meals.recipeNameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('meals.recipeNamePlaceholder')}
              autoFocus={isNew}
            />
          </label>

          <div className="event-field">
            <span>{t('meals.iconAndColor')}</span>
            <div className="meal-emoji-row">
              {FOOD_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`meal-emoji-btn ${emoji === em ? 'on' : ''}`}
                  aria-pressed={emoji === em}
                  onClick={() => setEmoji(em)}
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="meal-swatches">
              {MEAL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`meal-swatch ${color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  aria-pressed={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>

          <div className="event-editor-grid meal-time-grid">
            <label className="event-field">
              <span>{t('meals.prepMinLabel')}</span>
              <input type="number" min={1} max={240} step={5} value={prepMin} onChange={(e) => setPrepMin(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('meals.cookMinLabel')}</span>
              <input type="number" min={0} max={360} step={5} value={cookMin} onChange={(e) => setCookMin(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('meals.servingsLabel')}</span>
              <input type="number" min={1} max={16} value={servings} onChange={(e) => setServings(e.target.value)} />
            </label>
          </div>

          <div className="event-field">
            <span>{t('meals.categoryLabel')}</span>
            <div className="meal-tag-row">
              {MEAL_CATEGORIES.map((cat) => {
                const on = category === cat;
                return (
                  <button key={cat} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setCategory(cat)}>
                    {MEAL_CATEGORY_EMOJI[cat]} {t(`meals.categories.${cat}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="event-field">
            <span>{t('meals.tagsLabel')}</span>
            <div className="meal-tag-row">
              {MEAL_TAGS.map((tag) => {
                const on = tags.includes(tag);
                return (
                  <button key={tag} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleTag(tag)}>
                    {t(`meals.tags.${tag}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ingredient builder (auto-feeds Shopping pantry!) */}
          <div className="event-field">
            <span>{t('meals.ingredientsLabel')}</span>
            <small className="muted">{t('meals.ingredientsPantryHint')}</small>
            <div className="meal-ing-add">
              <input
                type="text"
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                placeholder={t('meals.ingredientPlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addIngredient();
                  }
                }}
              />
              <input
                type="text"
                className="meal-ing-amt"
                value={ingAmount}
                onChange={(e) => setIngAmount(e.target.value)}
                placeholder={t('meals.amountPlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addIngredient();
                  }
                }}
              />
              <button type="button" className="btn" disabled={!ingName.trim()} onClick={addIngredient}>
                +
              </button>
            </div>
            <div className="meal-ing-cats">
              {ING_CATS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`chip small ${ingCat === c ? 'on' : ''}`}
                  aria-pressed={ingCat === c}
                  onClick={() => setIngCat(c)}
                >
                  {t(`shopping.categories.${c}.label`)}
                </button>
              ))}
            </div>
            {ingredients.length > 0 && (
              <div className="meal-ing-list">
                {ingredients.map((ing, idx) => (
                  <span key={`${ing.name}-${idx}`} className="meal-ing-chip">
                    <strong>{ing.name}</strong>
                    {ing.amount && <span className="muted">{ing.amount}</span>}
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      onClick={() => setIngredients((cur) => cur.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="event-field">
            <span>{t('meals.stepsLabel')}</span>
            <div className="meal-ing-add">
              <input
                type="text"
                value={stepDraft}
                onChange={(e) => setStepDraft(e.target.value)}
                placeholder={t('meals.stepPlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addStep();
                  }
                }}
              />
              <button type="button" className="btn" disabled={!stepDraft.trim()} onClick={addStep}>
                +
              </button>
            </div>
            {steps.length > 0 && (
              <ol className="meal-ed-steps">
                {steps.map((st, idx) => (
                  <li key={idx} className="meal-ed-step-row">
                    <span className="meal-ed-step-num">{idx + 1}.</span>
                    <span className="meal-ed-step-text">{st}</span>
                    <button
                      type="button"
                      className="icon-btn small"
                      aria-label={t('common.delete')}
                      onClick={() => setSteps((cur) => cur.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('meals.notesPlaceholder')} />
          </label>
        </div>

        {stale && <p role="alert">{t('meals.changed')}</p>}
        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" disabled={stale} className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
