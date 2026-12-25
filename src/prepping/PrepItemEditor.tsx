import { useState, type CSSProperties } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import {
  PREP_CATEGORIES,
  PREP_CATEGORY_COLORS,
  PREP_LOCATIONS,
  type PrepCategory,
  type PrepItem,
  type PrepLocation,
} from '../lib/prepping';
import { PrepIcon } from './PrepIcon';

const UNIT_PRESETS = ['L', 'kg', 'Dosen', 'Pack', 'Set', '×'];
const COLOR_SWATCHES = ['#0ea5e9', '#f59e0b', '#eab308', '#10b981', '#ef4444', '#f97316', '#8b5cf6', '#06b6d4', '#6366f1', '#64748b'];

export function PrepItemEditor({
  initial,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  initial: PrepItem;
  isNew: boolean;
  onSave: (item: PrepItem) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState<PrepCategory>(initial.category);
  const [color, setColor] = useState(initial.color ?? PREP_CATEGORY_COLORS[initial.category]);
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
    setColor(PREP_CATEGORY_COLORS[cat]);
    if (cat === 'water' && unit === '×') setUnit('L');
  };

  const canSave = name.trim().length > 0 && quantity !== '' && Number(quantity) >= 0 && Number(target) >= 0.5 && unit.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      name: name.trim(),
      category,
      color,
      quantity: Math.max(0, Math.round((Number(quantity) || 0) * 10) / 10),
      target: Math.max(0.5, Math.round((Number(target) || 1) * 10) / 10),
      unit: unit.trim() || '×',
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
            <span className="prep-ed-orb" style={{ '--pc': color } as CSSProperties}>
              <PrepIcon category={category} color={color} size={30} />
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
              onChange={(e) => setName(e.target.value)}
              placeholder={t('prepping.itemNamePlaceholder')}
              autoFocus={isNew}
            />
          </label>

          <div className="event-field">
            <span>{t('prepping.categoryLabel')}</span>
            <div className="prep-cat-grid" role="radiogroup" aria-label={t('prepping.categoryLabel')}>
              {PREP_CATEGORIES.map((cat) => {
                const on = category === cat;
                const c = on ? color : PREP_CATEGORY_COLORS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`prep-cat-opt ${on ? 'on' : ''}`}
                    style={{ '--pc': c } as CSSProperties}
                    onClick={() => pickCategory(cat)}
                  >
                    <PrepIcon category={cat} color={c} size={26} />
                    <span>{t(`prepping.categories.${cat}`)}</span>
                  </button>
                );
              })}
            </div>
            <div className="prep-swatches" role="radiogroup" aria-label={t('prepping.colorLabel')}>
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  className={`prep-swatch ${color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => {
                    haptic('tap');
                    setColor(c);
                  }}
                />
              ))}
            </div>
          </div>

          <div className="event-editor-grid prep-qty-grid">
            <label className="event-field">
              <span>{t('prepping.quantityLabel')}</span>
              <input type="number" min={0} step={0.1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('prepping.targetLabel')}</span>
              <input type="number" min={0.5} step={0.5} value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('prepping.unitLabel')}</span>
              <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="L / kg / ×" />
            </label>
          </div>

          <div className="prep-unit-pills">
            {UNIT_PRESETS.map((u) => (
              <button key={u} type="button" className={`chip small ${unit === u ? 'on' : ''}`} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </div>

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
