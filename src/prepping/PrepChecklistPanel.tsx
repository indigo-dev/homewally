import { Fragment, useState, type ReactNode } from 'react';
import { locale, t } from '../i18n';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import {
  PREP_LOCATIONS,
  daysUntilExpiry,
  expiryStatusOf,
  parseYmd,
  suggestedRestockQty,
  type PrepCategory,
  type PrepItem,
  type PrepLocation,
  type PrepSlotEvaluation,
  type PrepSlotKind,
  type PrepSlotNote,
} from '../lib/prepping';
import { playSound } from '../lib/sounds';
import { PrepIcon } from './PrepIcon';
import { expiryText } from './PreppingDialogs';

export interface PrepSlotDescriptor {
  id: string;
  title: string;
  tip?: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  isCustom: boolean;
}

const SLOT_MIN_PX = 360;
const SLOT_GAP_PX = 16;

export function PrepSupplyCard({
  item,
  today,
  warnDays,
  hasShopping,
  onList,
  slotLabel,
  hideLocation = false,
  onAdjustQty,
  onToggleShopping,
  onEdit,
}: {
  item: PrepItem;
  today: Date;
  warnDays: number;
  hasShopping: boolean;
  onList: boolean;
  slotLabel?: string;
  hideLocation?: boolean;
  onAdjustQty: (id: string, delta: number) => void;
  onToggleShopping: (item: PrepItem) => void;
  onEdit: (item: PrepItem) => void;
}) {
  const ratio = Math.min(1, item.quantity / Math.max(0.1, item.target));
  const expStatus = expiryStatusOf(item, today, warnDays);
  const expDays = item.expiresAt ? daysUntilExpiry(item.expiresAt, today) : null;
  const step = item.unit === 'L' && item.target >= 20 ? 6 : 1;

  return (
    <article className={`prep-item-card exp-${expStatus}`}>
      <div
        className="prep-item-main"
        role="button"
        tabIndex={0}
        onClick={() => onEdit(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onEdit(item);
          }
        }}
      >
        <span className="prep-item-orb" aria-hidden>
          <PrepIcon category={item.category} size={26} />
        </span>
        <div className="prep-item-info">
          <strong>{item.name}</strong>
          <div className="prep-item-tags">
            {slotLabel && <span className="prep-loc-tag">{slotLabel}</span>}
            {!hideLocation && <span className="prep-loc-tag">{t(`prepping.locations.${item.location}`)}</span>}
            {item.expiresAt && expDays !== null && (
              <span className={`prep-exp-tag ${expStatus}`}>
                {expStatus === 'expired' || expStatus === 'soon'
                  ? expiryText(expDays)
                  : fmt(parseYmd(item.expiresAt), { month: 'short', year: 'numeric' })}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="prep-qty-row">
        <div className="prep-qty-bar-wrap">
          <span className="prep-qty-num">
            <strong>{item.quantity}</strong> / {item.target} {item.unit}
          </span>
          <div className="prep-meter thin" aria-hidden>
            <i style={{ width: `${Math.round(ratio * 100)}%`, background: 'var(--accent)' }} />
          </div>
        </div>
        <div className="prep-stepper">
          <button
            type="button"
            className="icon-btn small"
            aria-label={t('prepping.decrease')}
            onClick={() => {
              onAdjustQty(item.id, -step);
              playSound('shopPop');
              haptic('tap');
            }}
          >
            −
          </button>
          <button
            type="button"
            className="icon-btn small"
            aria-label={t('prepping.increase')}
            onClick={() => {
              onAdjustQty(item.id, step);
              playSound('todoDone');
              haptic('tap');
            }}
          >
            +
          </button>
        </div>
      </div>

      {item.notes && <p className="prep-item-note muted small">{item.notes}</p>}

      <div className="prep-item-foot">
        {hasShopping && (onList || item.quantity < item.target || expStatus === 'expired' || expStatus === 'soon') && (
          <button
            type="button"
            className={`btn small prep-shop-btn ${onList ? 'on' : ''}`}
            aria-pressed={onList}
            onClick={() => onToggleShopping(item)}
          >
            {onList ? `✓ ${t('prepping.onShoppingList')}` : `🛒 ${t('prepping.shopBtnQty', { n: suggestedRestockQty(item) })}`}
          </button>
        )}
        <button type="button" className="btn small" onClick={() => onEdit(item)}>
          {expStatus === 'expired' || expStatus === 'soon' ? t('prepping.rotateBtn') : t('common.edit')}
        </button>
      </div>
    </article>
  );
}

function summarizeSlot(
  slot: PrepSlotDescriptor,
  ev: PrepSlotEvaluation,
  items: readonly PrepItem[],
  note: PrepSlotNote | undefined,
  waterTargetLitres: number,
  targetDays: number,
): string {
  if (slot.id === 'chk-water-store') {
    if (items.length > 0) {
      const base = `${ev.waterLitres ?? 0} / ${ev.waterTarget ?? waterTargetLitres} L`;
      if (ev.expiredCount > 0) return `${base} · ${t('prepping.slotExpiredShort', { n: ev.expiredCount })}`;
      if (ev.soonCount > 0) return `${base} · ${t('prepping.slotSoonShort', { n: ev.soonCount })}`;
      const rooms = [...new Set(items.map((i) => i.location))];
      return rooms.length === 1 ? `${base} · ${t(`prepping.locations.${rooms[0]}`)}` : base;
    }
    if (ev.ok) return t('prepping.slotStatusAvailable');
    return t('prepping.waterTargetMeta', { litres: waterTargetLitres, days: targetDays });
  }

  if (items.length > 0) {
    const first = items[0];
    const head =
      items.length === 1
        ? `${first.quantity}/${first.target} ${first.unit} · ${t(`prepping.locations.${first.location}`)}`
        : t('prepping.slotItemsCount', { n: items.length });
    if (ev.expiredCount > 0) return `${head} · ${t('prepping.slotExpiredShort', { n: ev.expiredCount })}`;
    if (ev.soonCount > 0) return `${head} · ${t('prepping.slotSoonShort', { n: ev.soonCount })}`;
    if (ev.lowCount > 0 && items.length > 1) return `${head} · ${t('prepping.slotLowShort', { n: ev.lowCount })}`;
    return head;
  }

  if (ev.ok) {
    const status = slot.kind === 'check' ? t('prepping.slotStatusDone') : t('prepping.slotStatusAvailable');
    return note?.location ? `${status} · ${t(`prepping.locations.${note.location}`)}` : status;
  }

  if (note?.location) {
    return note.note ? `${t(`prepping.locations.${note.location}`)} · ${note.note}` : t(`prepping.locations.${note.location}`);
  }
  if (note?.note) return note.note;
  return slot.tip || t(`prepping.slotKinds.${slot.kind}`);
}

function PrepSlotDetailPanel({
  slot,
  ev,
  items,
  manualChecked,
  note,
  effectivePersons,
  targetDays,
  waterTargetLitres,
  today,
  warnDays,
  hasShopping,
  onListIds,
  onClose,
  onToggleManual,
  onSetSlotNote,
  onAddItem,
  onScanForSlot,
  onEditItem,
  onAdjustQty,
  onToggleShopping,
  onDeleteCustom,
}: {
  slot: PrepSlotDescriptor;
  ev: PrepSlotEvaluation;
  items: readonly PrepItem[];
  manualChecked: boolean;
  note?: PrepSlotNote;
  effectivePersons: number;
  targetDays: number;
  waterTargetLitres: number;
  today: Date;
  warnDays: number;
  hasShopping: boolean;
  onListIds: ReadonlySet<string>;
  onClose: () => void;
  onToggleManual: (slot: PrepSlotDescriptor) => void;
  onSetSlotNote: (slotId: string, patch: PrepSlotNote) => void;
  onAddItem: (slot: PrepSlotDescriptor) => void;
  onScanForSlot: (slot: PrepSlotDescriptor) => void;
  onEditItem: (item: PrepItem) => void;
  onAdjustQty: (id: string, delta: number) => void;
  onToggleShopping: (item: PrepItem) => void;
  onDeleteCustom: (slot: PrepSlotDescriptor) => void;
}) {
  const externalNote = note?.note ?? '';
  const [prevKey, setPrevKey] = useState(`${slot.id}:${externalNote}`);
  const [noteDraft, setNoteDraft] = useState(externalNote);
  const currentKey = `${slot.id}:${externalNote}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    setNoteDraft(externalNote);
  }

  const commitNote = () => {
    const clean = noteDraft.trim();
    if (clean !== (note?.note ?? '')) {
      onSetSlotNote(slot.id, { note: clean });
    }
  };

  const toggleLocation = (loc: PrepLocation) => {
    haptic('tap');
    onSetSlotNote(slot.id, { location: note?.location === loc ? undefined : loc });
  };

  const primaryToggle = items.length === 0 && !manualChecked && slot.kind !== 'supply';
  const primaryAdd = items.length === 0 && slot.kind === 'supply';

  return (
    <div className="prep-slot-detail" role="region" aria-label={slot.title}>
      <div className="prep-slot-detail-head">
        <span className="prep-slot-ico lg" aria-hidden>
          <PrepIcon category={slot.category} size={26} />
        </span>
        <div className="prep-slot-detail-copy">
          <div className="prep-slot-detail-title-row">
            <h4>{slot.title}</h4>
            {slot.isCustom && <span className="prep-custom-pill">{t('prepping.customBadge')}</span>}
            {ev.ok && <span className="prep-ok-pill">✓ OK</span>}
          </div>
          {slot.tip && <p className="muted small">{slot.tip}</p>}
        </div>
        <div className="prep-slot-detail-head-actions">
          {slot.isCustom && (
            <button type="button" className="icon-btn small" aria-label={t('common.delete')} onClick={() => onDeleteCustom(slot)}>
              🗑️
            </button>
          )}
          <button type="button" className="icon-btn small" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      {slot.id === 'chk-water-store' && (
        <div className="prep-water-callout">
          <span>
            💧{' '}
            {t('prepping.waterFormula', {
              persons: effectivePersons,
              days: targetDays,
              litres: waterTargetLitres.toLocaleString(locale()),
            })}
          </span>
          {ev.needsWaterReview && <strong className="prep-kpi-warn">{t('prepping.reviewWater')}</strong>}
        </div>
      )}

      <div className="prep-slot-detail-actions">
        {items.length === 0 && (
          <button
            type="button"
            className={`btn small ${manualChecked ? 'prep-done-btn' : primaryToggle ? 'primary' : ''}`}
            aria-pressed={manualChecked}
            onClick={() => onToggleManual(slot)}
          >
            {manualChecked
              ? `✓ ${slot.kind === 'check' ? t('prepping.slotStatusDone') : t('prepping.slotStatusAvailable')}`
              : slot.kind === 'check'
                ? t('prepping.markDoneBtn')
                : t('prepping.markAvailableBtn')}
          </button>
        )}
        <button type="button" className={`btn small ${primaryAdd ? 'primary' : ''}`} onClick={() => onAddItem(slot)}>
          + {t('prepping.addSubItemBtn')}
        </button>
        {slot.kind === 'supply' && (
          <button type="button" className="btn small" onClick={() => onScanForSlot(slot)}>
            {t('prepping.scanBarcodeBtn')}
          </button>
        )}
      </div>

      {items.length === 0 && slot.kind === 'gear' && (
        <div className="prep-gear-inline">
          <div className="prep-gear-row">
            <span className="muted small">{t('prepping.slotNoteLocation')}</span>
            <div className="chip-row" role="group" aria-label={t('prepping.slotNoteLocation')}>
              {PREP_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  className={`chip small ${note?.location === loc ? 'on' : ''}`}
                  aria-pressed={note?.location === loc}
                  onClick={() => toggleLocation(loc)}
                >
                  {t(`prepping.locations.${loc}`)}
                </button>
              ))}
            </div>
          </div>
          <label className="prep-gear-note">
            <span className="muted small">{t('prepping.slotNoteLabel')}</span>
            <input
              type="text"
              value={noteDraft}
              placeholder={t('prepping.slotNotePlaceholder')}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={commitNote}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
            />
          </label>
        </div>
      )}

      {items.length > 0 && (
        <div className="prep-subitem-grid">
          {items.map((item) => (
            <PrepSupplyCard
              key={item.id}
              item={item}
              today={today}
              warnDays={warnDays}
              hasShopping={hasShopping}
              onList={onListIds.has(item.id)}
              onAdjustQty={onAdjustQty}
              onToggleShopping={onToggleShopping}
              onEdit={onEditItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PrepSlotGrid({
  slots,
  activeSlotId,
  itemsBySlot,
  evalBySlot,
  checkedSet,
  customDoneSet,
  slotNotes,
  effectivePersons,
  targetDays,
  waterTargetLitres,
  today,
  warnDays,
  hasShopping,
  onListIds,
  onToggleSlot,
  onToggleManual,
  onSetSlotNote,
  onAddItem,
  onScanForSlot,
  onEditItem,
  onAdjustQty,
  onToggleShopping,
  onDeleteCustom,
}: {
  slots: readonly PrepSlotDescriptor[];
  activeSlotId: string | null;
  itemsBySlot: ReadonlyMap<string, PrepItem[]>;
  evalBySlot: ReadonlyMap<string, PrepSlotEvaluation>;
  checkedSet: ReadonlySet<string>;
  customDoneSet: ReadonlySet<string>;
  slotNotes: Readonly<Record<string, PrepSlotNote>>;
  effectivePersons: number;
  targetDays: number;
  waterTargetLitres: number;
  today: Date;
  warnDays: number;
  hasShopping: boolean;
  onListIds: ReadonlySet<string>;
  onToggleSlot: (id: string) => void;
  onToggleManual: (slot: PrepSlotDescriptor) => void;
  onSetSlotNote: (slotId: string, patch: PrepSlotNote) => void;
  onAddItem: (slot: PrepSlotDescriptor) => void;
  onScanForSlot: (slot: PrepSlotDescriptor) => void;
  onEditItem: (item: PrepItem) => void;
  onAdjustQty: (id: string, delta: number) => void;
  onToggleShopping: (item: PrepItem) => void;
  onDeleteCustom: (slot: PrepSlotDescriptor) => void;
}) {
  const [gridRef, { width }] = useSize<HTMLDivElement>('width');
  const cols = width > 0 ? Math.max(1, Math.floor((width + SLOT_GAP_PX) / (SLOT_MIN_PX + SLOT_GAP_PX))) : 1;

  const activeIdx = activeSlotId ? slots.findIndex((s) => s.id === activeSlotId) : -1;
  const activeSlot = activeIdx >= 0 ? slots[activeIdx] : null;
  const insertAfter = activeIdx >= 0 ? Math.min(slots.length - 1, Math.floor(activeIdx / cols) * cols + cols - 1) : -1;

  const nodes: ReactNode[] = [];
  slots.forEach((slot, idx) => {
    const items = itemsBySlot.get(slot.id) ?? [];
    const ev = evalBySlot.get(slot.id) ?? {
      ratio: 0,
      pct: 0,
      ok: false,
      lowCount: 0,
      expiredCount: 0,
      soonCount: 0,
      itemCount: 0,
    };
    const isOpen = slot.id === activeSlotId;
    const note = slotNotes[slot.id];
    const summary = summarizeSlot(slot, ev, items, note, waterTargetLitres, targetDays);

    nodes.push(
      <Fragment key={slot.id}>
        <button
          type="button"
          className={`prep-slot-tile ${isOpen ? 'open' : ''} ${ev.ok ? 'ok' : ''} ${ev.expiredCount > 0 ? 'warn' : ''}`}
          aria-expanded={isOpen}
          onClick={() => {
            haptic('tap');
            onToggleSlot(slot.id);
          }}
        >
          <div className="prep-slot-tile-main">
            <span className="prep-slot-ico" aria-hidden>
              <PrepIcon category={slot.category} size={22} />
            </span>
            <div className="prep-slot-copy">
              <strong className="prep-slot-title">{slot.title}</strong>
              <span className="prep-slot-sub">{summary}</span>
            </div>
            <div className="prep-slot-right">
              {ev.ok ? (
                <span className="prep-slot-badge ok" aria-label={t('prepping.slotOkAria')}>
                  ✓
                </span>
              ) : ev.expiredCount > 0 ? (
                <span className="prep-slot-badge danger" aria-hidden>
                  !
                </span>
              ) : items.length > 0 ? (
                <span className="prep-slot-badge pct">{ev.pct}%</span>
              ) : null}
              <span className={`prep-slot-chev ${isOpen ? 'open' : ''}`} aria-hidden>
                ▾
              </span>
            </div>
          </div>
          <div className="prep-meter slim" aria-hidden>
            <i style={{ width: `${ev.pct}%`, background: 'var(--accent)' }} />
          </div>
        </button>

        {activeSlot && idx === insertAfter && (
          <PrepSlotDetailPanel
            slot={activeSlot}
            ev={
              evalBySlot.get(activeSlot.id) ?? {
                ratio: 0,
                pct: 0,
                ok: false,
                lowCount: 0,
                expiredCount: 0,
                soonCount: 0,
                itemCount: 0,
              }
            }
            items={itemsBySlot.get(activeSlot.id) ?? []}
            manualChecked={activeSlot.isCustom ? customDoneSet.has(activeSlot.id) : checkedSet.has(activeSlot.id)}
            note={slotNotes[activeSlot.id]}
            effectivePersons={effectivePersons}
            targetDays={targetDays}
            waterTargetLitres={waterTargetLitres}
            today={today}
            warnDays={warnDays}
            hasShopping={hasShopping}
            onListIds={onListIds}
            onClose={() => onToggleSlot(activeSlot.id)}
            onToggleManual={onToggleManual}
            onSetSlotNote={onSetSlotNote}
            onAddItem={onAddItem}
            onScanForSlot={onScanForSlot}
            onEditItem={onEditItem}
            onAdjustQty={onAdjustQty}
            onToggleShopping={onToggleShopping}
            onDeleteCustom={onDeleteCustom}
          />
        )}
      </Fragment>,
    );
  });

  return (
    <div ref={gridRef} className="prep-slot-grid">
      {nodes}
    </div>
  );
}
