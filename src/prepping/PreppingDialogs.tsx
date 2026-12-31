import { useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import {
  PREP_CATEGORY_COLORS,
  daysUntilExpiry,
  expiryStatusOf,
  suggestedRestockQty,
  type PrepEmergencyPlan,
  type PrepItem,
} from '../lib/prepping';
import { PrepIcon } from './PrepIcon';

export function expiryText(days: number) {
  return days < 0 ? t('prepping.expiredAgo', { n: -days }) : t('prepping.expiresIn', { n: days });
}

export function HouseLocationsDialog({
  plan,
  onSave,
  onClose,
}: {
  plan: PrepEmergencyPlan;
  onSave: (patch: Partial<PrepEmergencyPlan>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({
    waterShutoff: plan.waterShutoff,
    fuseBox: plan.fuseBox,
    gasShutoff: plan.gasShutoff,
    fireExtinguisher: plan.fireExtinguisher,
    firstAidLocation: plan.firstAidLocation,
    documentsLocation: plan.documentsLocation,
    meetingPointNear: plan.meetingPointNear,
    meetingPointFar: plan.meetingPointFar,
    radioStation: plan.radioStation,
  });

  const setField = (key: keyof typeof draft, value: string) => setDraft((cur) => ({ ...cur, [key]: value }));

  return (
    <Modal onClose={onClose} label={t('prepping.editHouseTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-house-modal">
        <div className="event-editor-head">
          <h2>🏠 {t('prepping.editHouseTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <small>{t('prepping.offlinePlanHint')}</small>
          <div className="prep-plan-fields two-col">
            <label className="event-field">
              <span>💧 {t('prepping.waterShutoffLabel')}</span>
              <input
                type="text"
                value={draft.waterShutoff}
                onChange={(e) => setField('waterShutoff', e.target.value)}
                placeholder={t('prepping.waterShutoffPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>⚡ {t('prepping.fuseBoxLabel')}</span>
              <input
                type="text"
                value={draft.fuseBox}
                onChange={(e) => setField('fuseBox', e.target.value)}
                placeholder={t('prepping.fuseBoxPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🔥 {t('prepping.gasShutoffLabel')}</span>
              <input
                type="text"
                value={draft.gasShutoff}
                onChange={(e) => setField('gasShutoff', e.target.value)}
                placeholder={t('prepping.gasShutoffPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🧯 {t('prepping.fireExtLabel')}</span>
              <input
                type="text"
                value={draft.fireExtinguisher}
                onChange={(e) => setField('fireExtinguisher', e.target.value)}
                placeholder={t('prepping.fireExtPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🩹 {t('prepping.firstAidLocLabel')}</span>
              <input
                type="text"
                value={draft.firstAidLocation}
                onChange={(e) => setField('firstAidLocation', e.target.value)}
                placeholder={t('prepping.firstAidLocPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>🗂️ {t('prepping.docsLocLabel')}</span>
              <input
                type="text"
                value={draft.documentsLocation}
                onChange={(e) => setField('documentsLocation', e.target.value)}
                placeholder={t('prepping.docsLocPlaceholder')}
              />
            </label>
          </div>

          <h4 className="prep-modal-subhead">📍 {t('prepping.meetingAndRadioTitle')}</h4>
          <div className="prep-plan-fields">
            <label className="event-field">
              <span>{t('prepping.meetingNearLabel')}</span>
              <input
                type="text"
                value={draft.meetingPointNear}
                onChange={(e) => setField('meetingPointNear', e.target.value)}
                placeholder={t('prepping.meetingNearPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>{t('prepping.meetingFarLabel')}</span>
              <input
                type="text"
                value={draft.meetingPointFar}
                onChange={(e) => setField('meetingPointFar', e.target.value)}
                placeholder={t('prepping.meetingFarPlaceholder')}
              />
            </label>
            <label className="event-field">
              <span>📻 {t('prepping.radioStationLabel')}</span>
              <input
                type="text"
                value={draft.radioStation}
                onChange={(e) => setField('radioStation', e.target.value)}
                placeholder={t('prepping.radioStationPlaceholder')}
              />
            </label>
          </div>
        </div>
        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={() => onSave(draft)}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function RestockShoppingModal({
  items,
  onListIds,
  today,
  warnDays,
  onConfirm,
  onClose,
}: {
  items: PrepItem[];
  onListIds: ReadonlySet<string>;
  today: Date;
  warnDays: number;
  onConfirm: (entries: { item: PrepItem; qty: number }[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const item of items) init[item.id] = !onListIds.has(item.id);
    return init;
  });
  const [qtys, setQtys] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const item of items) init[item.id] = suggestedRestockQty(item);
    return init;
  });

  const chosen = items.filter((item) => selected[item.id]);

  return (
    <Modal onClose={onClose} label={t('prepping.shopGapsTitle')}>
      <div className="modal event-editor prep-modal-sheet prep-restock-modal">
        <div className="event-editor-head">
          <div>
            <h2>🛒 {t('prepping.shopGapsTitle')}</h2>
            <p className="muted small" style={{ margin: '3px 0 0' }}>
              {t('prepping.shopGapsHint')}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          {items.length === 0 ? (
            <p className="muted">{t('prepping.stockAllFull')}</p>
          ) : (
            <div className="prep-restock-list">
              {items.map((item) => {
                const isSelected = Boolean(selected[item.id]);
                const onList = onListIds.has(item.id);
                const qty = qtys[item.id] ?? suggestedRestockQty(item);
                const exp = expiryStatusOf(item, today, warnDays);
                const color = item.color ?? PREP_CATEGORY_COLORS[item.category];
                return (
                  <div key={item.id} className={`prep-restock-row ${isSelected ? 'selected' : ''}`}>
                    <label className="prep-restock-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => setSelected((cur) => ({ ...cur, [item.id]: e.target.checked }))}
                      />
                      <span className="prep-restock-info">
                        <span className="prep-restock-name">
                          <PrepIcon category={item.category} color={color} size={20} />
                          <strong>{item.name}</strong>
                        </span>
                        <span className="prep-restock-meta muted small">
                          {item.quantity} / {item.target} {item.unit}
                          {(exp === 'expired' || exp === 'soon') &&
                            item.expiresAt &&
                            ` · ${expiryText(daysUntilExpiry(item.expiresAt, today))}`}
                          {onList && <span className="prep-onlist-tag">✓ {t('prepping.onShoppingList')}</span>}
                        </span>
                      </span>
                    </label>
                    <div className="prep-restock-qty">
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={t('prepping.decrease')}
                        disabled={qty <= 1}
                        onClick={() => setQtys((cur) => ({ ...cur, [item.id]: Math.max(1, (cur[item.id] ?? qty) - 1) }))}
                      >
                        −
                      </button>
                      <span className="prep-restock-val">{qty}</span>
                      <button
                        type="button"
                        className="icon-btn small"
                        aria-label={t('prepping.increase')}
                        disabled={qty >= 99}
                        onClick={() => setQtys((cur) => ({ ...cur, [item.id]: Math.min(99, (cur[item.id] ?? qty) + 1) }))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="event-editor-foot">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={chosen.length === 0}
            onClick={() => onConfirm(chosen.map((item) => ({ item, qty: qtys[item.id] ?? suggestedRestockQty(item) })))}
          >
            {t('prepping.addSelectedToShopping', { n: chosen.length })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
