import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import {
  PREP_CATEGORIES,
  PREP_CATEGORY_COLORS,
  PREP_LOCATIONS,
  defaultSlotIdForCategory,
  type PrepCategory,
  type PrepItem,
  type PrepLocation,
} from '../lib/prepping';
import { typicalPackGrams, unitHasWeight } from '../lib/prepFood';
import { PrepIcon } from './PrepIcon';
import { number } from './wording';

const unitPresets = () => ['L', 'kg', t('prepping.units.cans'), t('prepping.units.jars'), 'Pack', 'Set', '×'];

export interface PrepSlotOption {
  id: string;
  title: string;
  category: PrepCategory;
}

export function PrepItemEditor({
  initial,
  isNew,
  slotOptions,
  guessSlot,
  onSave,
  onDelete,
  onClose,
}: {
  initial: PrepItem;
  isNew: boolean;
  slotOptions?: readonly PrepSlotOption[];
  /** sorts a new supply by its name until somebody picks a point */
  guessSlot?: (name: string) => string | undefined;
  onSave: (item: PrepItem) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [slotId, setSlotId] = useState(initial.slotId);
  const [slotPicked, setSlotPicked] = useState(!guessSlot);
  // What is there now is what should stay there, until somebody says otherwise.
  const [targetPicked, setTargetPicked] = useState(!isNew || initial.category !== 'food');
  const [packGrams, setPackGrams] = useState(initial.packGrams ? String(initial.packGrams) : '');
  const [category, setCategory] = useState<PrepCategory>(initial.category);
  const [quantity, setQuantity] = useState(String(initial.quantity));
  const [target, setTarget] = useState(String(initial.target));
  const [unit, setUnit] = useState(initial.unit || '×');
  const [location, setLocation] = useState<PrepLocation>(initial.location);
  const [expiresAt, setExpiresAt] = useState(initial.expiresAt ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const pickCategory = (cat: PrepCategory) => {
    haptic('tap');
    setCategory(cat);
    if (cat === 'water' && unit === '×') setUnit('L');
    const matchedSlot = slotOptions?.find((s) => s.id === slotId);
    if (!matchedSlot || matchedSlot.category !== cat) {
      setSlotId(defaultSlotIdForCategory(cat));
    }
  };

  const pickSlot = (nextSlotId: string) => {
    setSlotId(nextSlotId);
    setSlotPicked(true);
    const opt = slotOptions?.find((s) => s.id === nextSlotId);
    if (opt) {
      setCategory(opt.category);
      if (opt.category === 'water' && unit === '×') setUnit('L');
    }
  };

  const weighs = category === 'food' && !unitHasWeight(unit);
  const grams = Math.round(Number(packGrams));
  const pickQuantity = (value: string) => {
    setQuantity(value);
    if (!targetPicked && Number(value) >= 0.5) setTarget(value);
  };

  const canSave = name.trim().length > 0 && quantity !== '' && Number(quantity) >= 0 && Number(target) >= 0.5 && unit.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      slotId: slotId || defaultSlotIdForCategory(category),
      name: name.trim(),
      category,
      color: PREP_CATEGORY_COLORS[category],
      quantity: Math.max(0, Math.round((Number(quantity) || 0) * 10) / 10),
      target: Math.max(0.5, Math.round((Number(target) || 1) * 10) / 10),
      unit: unit.trim() || '×',
      packGrams: weighs && grams >= 1 ? Math.min(50_000, grams) : undefined,
      location,
      expiresAt: expiresAt.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('prepping.newItemTitle') : t('prepping.editItemTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-editor">
        <div className="event-editor-head">
          <div className="prep-ed-head">
            <span className="prep-ed-orb">
              <PrepIcon category={category} size={30} />
            </span>
            <h2>{isNew ? t('prepping.newItemTitle') : t('prepping.editItemTitle')}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <label className="event-field">
            <span>{t('prepping.itemNameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                const guess = !slotPicked && guessSlot?.(e.target.value);
                if (guess) setSlotId(guess);
              }}
              placeholder={t('prepping.itemNamePlaceholder')}
              autoFocus={isNew}
            />
          </label>

          {slotOptions && slotOptions.length > 0 && (
            <label className="event-field">
              <span>{t('prepping.slotLabel')}</span>
              <select value={slotId} onChange={(e) => pickSlot(e.target.value)}>
                {slotOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(!slotOptions || slotOptions.length === 0) && (
            <div className="event-field">
              <span>{t('prepping.categoryLabel')}</span>
              <div className="prep-cat-grid" role="radiogroup" aria-label={t('prepping.categoryLabel')}>
                {PREP_CATEGORIES.map((cat) => {
                  const on = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`prep-cat-opt ${on ? 'on' : ''}`}
                      onClick={() => pickCategory(cat)}
                    >
                      <PrepIcon category={cat} size={26} />
                      <span>{t(`prepping.categories.${cat}`)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="event-editor-grid prep-qty-grid">
            <label className="event-field">
              <span>{t('prepping.quantityLabel')}</span>
              <input type="number" min={0} step={0.1} value={quantity} onChange={(e) => pickQuantity(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('prepping.targetLabel')}</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value);
                  setTargetPicked(true);
                }}
              />
            </label>
            <label className="event-field">
              <span>{t('prepping.unitLabel')}</span>
              <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="L / kg / ×" />
            </label>
          </div>

          <div className="prep-unit-pills">
            {unitPresets().map((u) => (
              <button key={u} type="button" className={`chip small ${unit === u ? 'on' : ''}`} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </div>

          {weighs && (
            <label className="event-field">
              <span>{t('prepping.packLabel')}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={packGrams}
                placeholder={String(typicalPackGrams(unit))}
                onChange={(e) => setPackGrams(e.target.value)}
              />
              <small className="muted">
                {t('prepping.packHint', {
                  kg: number(((Number(quantity) || 0) * (grams >= 1 ? grams : typicalPackGrams(unit))) / 1000),
                })}
              </small>
            </label>
          )}

          <div className="event-field">
            <span>{t('prepping.locationLabel')}</span>
            <div className="chip-row" role="radiogroup" aria-label={t('prepping.locationLabel')}>
              {PREP_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  role="radio"
                  aria-checked={location === loc}
                  className={`chip small ${location === loc ? 'on' : ''}`}
                  onClick={() => {
                    haptic('tap');
                    setLocation(loc);
                  }}
                >
                  {t(`prepping.locations.${loc}`)}
                </button>
              ))}
            </div>
          </div>

          <label className="event-field">
            <span>{t('prepping.expiryLabel')}</span>
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            <small className="muted">{t('prepping.expiryHint')}</small>
          </label>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('prepping.notesPlaceholder')} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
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

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('prepping.deleteItemTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('prepping.deleteItemConfirm', { name: name || initial.name })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
