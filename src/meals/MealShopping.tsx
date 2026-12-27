import { useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { type MealPurchase, resolveMealIngredientShoppingId } from '../lib/meals';
import {
  addNamedToShoppingSink,
  addToShoppingSink,
  isItemOnShoppingSink,
  isShoppingSinkAvailable,
  shoppingSinkSaved,
} from '../modules/shoppingProviders';

export function MealShopping({
  items,
  title,
  onClose,
  onResult,
}: {
  items: MealPurchase[];
  title: string;
  onClose: () => void;
  onResult: (message: string, error: boolean) => void;
}) {
  const [existing] = useState(() => new Set(items.filter((i) => isItemOnShoppingSink(i.id)).map((i) => i.id)));
  const [selection, setSelection] = useState(() => new Set(items.filter((i) => !existing.has(i.id) && !i.checked).map((i) => i.id)));
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    let added = 0;
    try {
      for (const item of items) {
        if (!selection.has(item.id)) continue;
        if (!isShoppingSinkAvailable()) break;
        if (resolveMealIngredientShoppingId(item.name) !== item.id || isItemOnShoppingSink(item.id) !== existing.has(item.id)) continue;
        if (addToShoppingSink(item.id, 1) || Boolean(addNamedToShoppingSink(item.name, 1))) added++;
      }
      if (added && !(await shoppingSinkSaved())) {
        onResult(t('meals.shopFailed'), true);
        return;
      }
    } catch (error) {
      console.error('Meal shopping transfer failed', error);
      onResult(t('meals.shopFailed'), true);
      return;
    }
    onResult(
      added === selection.size ? t('meals.addedToShopping', { n: added }) : t('meals.shopPartial', { added, total: selection.size }),
      added !== selection.size,
    );
  };
  return (
    <Modal label={title} onClose={onClose} dismissible={!busy} onBack={() => busy}>
      <div className="modal meal-picker">
        <div className="meal-picker-head">
          <h2>{title}</h2>
          <button className="icon-btn" disabled={busy} onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="meal-pick-scroll">
          <p className="muted small">{t('meals.demand')}</p>
          {items.map((item) => {
            const amount =
              item.amounts.length === item.count && new Set(item.amounts).size === 1 && item.count > 1
                ? `${item.count} × ${item.amounts[0]}`
                : item.amounts.join(' + ');
            return (
              <label className="meal-purchase" key={item.id}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selection.has(item.id)}
                  onChange={() => {
                    const next = new Set(selection);
                    if (!next.delete(item.id)) next.add(item.id);
                    setSelection(next);
                  }}
                />
                <span>
                  <strong>{item.name}</strong>
                  {amount && ` · ${amount}`}
                  {existing.has(item.id) && <small>{t('meals.alreadyListed')}</small>}
                  {item.checked && <small>{t('meals.checked')}</small>}
                </span>
              </label>
            );
          })}
        </div>
        <div className="meal-picker-foot">
          <button className="btn" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" disabled={busy || !selection.size} onClick={submit}>
            {t('meals.addSelected', { n: selection.size })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
