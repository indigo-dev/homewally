import { useState, type Ref } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import type { PrepArea, PrepAreaSlot, PrepOutlook } from '../lib/prepAreas';
import {
  expiryStatusOf,
  groupPrepItemsByLocation,
  PREP_LOCATIONS,
  type PrepItem,
  type PrepLocation,
  type PrepSlotNote,
  type PreppingState,
} from '../lib/prepping';
import { PREP_AREA_CATEGORIES } from '../lib/preppingCatalog';
import { PrepIcon } from './PrepIcon';
import { areaStatus, expiryLabel, placeText } from './wording';

export interface ItemActions {
  today: Date;
  warnDays: number;
  /** null = no shopping list on this device */
  onListIds: ReadonlySet<string> | null;
  onAdjust: (item: PrepItem, delta: number) => void;
  onShop: (item: PrepItem) => void;
  onEdit: (item: PrepItem) => void;
}

function ItemRow({
  item,
  place = true,
  today,
  warnDays,
  onListIds,
  onAdjust,
  onShop,
  onEdit,
}: ItemActions & { item: PrepItem; place?: boolean }) {
  const status = expiryStatusOf(item, today, warnDays);
  const step = item.unit === 'L' && item.target >= 20 ? 6 : 1;
  const listed = onListIds?.has(item.id);
  return (
    <div className={`prep-row ${status}`} data-item={item.id}>
      <button type="button" className="prep-row-main" onClick={() => onEdit(item)}>
        <strong>{item.name}</strong>
        <span>
          {place && <span>{t(`prepping.locations.${item.location}`)}</span>}
          {item.expiresAt && <span className="prep-row-date">{expiryLabel(item, today)}</span>}
        </span>
      </button>
      <span className="prep-stepper">
        <button
          type="button"
          className="icon-btn"
          aria-label={`${item.name}: ${t('prepping.decrease')}`}
          disabled={item.quantity <= 0}
          onClick={() => onAdjust(item, -Math.min(step, item.quantity))}
        >
          −
        </button>
        <span>
          <strong>{item.quantity}</strong> / {item.target} {item.unit}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label={`${item.name}: ${t('prepping.increase')}`}
          onClick={() => onAdjust(item, step)}
        >
          +
        </button>
        {onListIds && (
          <button
            type="button"
            className={`icon-btn prep-cart ${listed ? 'on' : ''}`}
            aria-pressed={listed}
            aria-label={`${item.name}: ${listed ? t('prepping.onShoppingList') : t('prepping.shopBtn')}`}
            onClick={() => onShop(item)}
          >
            {listed ? '✓' : '🛒'}
          </button>
        )}
      </span>
    </div>
  );
}

function PlaceForm({ note, onSave }: { note?: PrepSlotNote; onSave: (note: PrepSlotNote) => void }) {
  const [text, setText] = useState(note?.note ?? '');
  const [location, setLocation] = useState<PrepLocation | undefined>(note?.location);
  return (
    <form
      className="prep-place-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ location, note: text });
      }}
    >
      <div className="chip-row" role="radiogroup" aria-label={t('prepping.slotNoteLocation')}>
        {PREP_LOCATIONS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={location === id}
            className={`chip small ${location === id ? 'on' : ''}`}
            onClick={() => setLocation(location === id ? undefined : id)}
          >
            {t(`prepping.locations.${id}`)}
          </button>
        ))}
      </div>
      <div className="prep-inline">
        <input
          type="text"
          value={text}
          aria-label={t('prepping.slotNoteLabel')}
          placeholder={t('prepping.slotNotePlaceholder')}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn">
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}

const STATE_MARK = { have: '✓', part: '', missing: '' } as const;

/** Everything about one area: what is recommended, what is there, how much and where. */
export function AreaDialog({
  sheetRef,
  area,
  outlook,
  titles,
  notes,
  actions,
  onTick,
  onAdd,
  onScan,
  onNote,
  onAddCustom,
  onRemoveCustom,
  onClose,
}: {
  sheetRef: Ref<HTMLDivElement>;
  area: PrepArea;
  outlook: PrepOutlook;
  titles: ReadonlyMap<string, { title: string; tip: string }>;
  notes: Record<string, PrepSlotNote>;
  actions: ItemActions;
  onTick: (slot: PrepAreaSlot) => void;
  onAdd: (slot: PrepAreaSlot) => void;
  onScan: (slot: PrepAreaSlot) => void;
  onNote: (slotId: string, note: PrepSlotNote) => void;
  onAddCustom: (title: string) => void;
  onRemoveCustom: (id: string) => void;
  onClose: () => void;
}) {
  const [placing, setPlacing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PrepAreaSlot | null>(null);
  const [own, setOwn] = useState('');
  const name = t(`prepping.areas.${area.id}.title`);
  const text = (slot: PrepAreaSlot) => ({
    title: slot.title ?? titles.get(slot.id)?.title ?? '',
    tip: slot.tip ?? titles.get(slot.id)?.tip,
  });
  return (
    <Modal onClose={onClose} label={name}>
      <div ref={sheetRef} className="modal event-editor prep-modal-sheet prep-area-modal">
        <div className="event-editor-head">
          <div className="prep-ed-head">
            <span className="prep-ed-orb">
              <PrepIcon category={PREP_AREA_CATEGORIES[area.id][0]} size={30} />
            </span>
            <div>
              <h2>{name}</h2>
              <p className="muted">{areaStatus(area)}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          {area.id === 'water' && (
            <p className="prep-note">
              {t('prepping.waterFormula', {
                persons: outlook.persons,
                days: outlook.targetDays,
                litres: outlook.persons * outlook.targetDays * 2,
              })}
            </p>
          )}
          {area.id === 'water' && outlook.waterReview && <p className="prep-note warn">{t('prepping.reviewWater')}</p>}
          {area.id === 'food' && <p className="prep-note">{t('prepping.foodEstimate')}</p>}
          {area.slots.map((slot) => {
            const { title, tip } = text(slot);
            const place = placeText(notes[slot.id] ?? null);
            return (
              <section key={slot.id} className={`prep-slot is-${slot.state}`} data-slot={slot.id}>
                <div className="prep-slot-head">
                  <button
                    type="button"
                    className={`prep-tick ${slot.state}`}
                    aria-pressed={slot.state === 'have'}
                    aria-label={`${title}: ${t('prepping.haveIt')}`}
                    disabled={slot.items.length > 0}
                    onClick={() => onTick(slot)}
                  >
                    <span aria-hidden>{STATE_MARK[slot.state]}</span>
                  </button>
                  <div className="prep-slot-copy">
                    <h3>{title}</h3>
                    {tip && slot.state === 'missing' && <p>{tip}</p>}
                  </div>
                </div>
                {slot.items.map((item) => (
                  <ItemRow key={item.id} item={item} {...actions} />
                ))}
                <div className="prep-slot-actions">
                  {slot.kind !== 'check' && (
                    <button type="button" className="btn small" onClick={() => onAdd(slot)}>
                      {t(slot.items.length ? 'prepping.addAnother' : 'prepping.addAmount')}
                    </button>
                  )}
                  {slot.kind === 'supply' && (
                    <button type="button" className="btn small" onClick={() => onScan(slot)}>
                      {t('prepping.scanBarcodeShort')}
                    </button>
                  )}
                  {slot.ticked && !slot.items.length && slot.kind !== 'check' && (
                    <button
                      type="button"
                      className="btn small"
                      aria-expanded={placing === slot.id}
                      onClick={() => setPlacing(placing === slot.id ? null : slot.id)}
                    >
                      {place || t('prepping.slotNoteLocation')}
                    </button>
                  )}
                  {slot.custom && (
                    <button type="button" className="btn small" onClick={() => setRemoving(slot)}>
                      {t('common.delete')}
                    </button>
                  )}
                </div>
                {placing === slot.id && (
                  <PlaceForm
                    note={notes[slot.id]}
                    onSave={(note) => {
                      onNote(slot.id, note);
                      setPlacing(null);
                    }}
                  />
                )}
              </section>
            );
          })}
          <form
            className="prep-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (!own.trim()) return;
              onAddCustom(own);
              setOwn('');
            }}
          >
            <input
              type="text"
              value={own}
              aria-label={t('prepping.addCheckTitle')}
              placeholder={t('prepping.addCheckPlaceholder')}
              onChange={(e) => setOwn(e.target.value)}
            />
            <button type="submit" className="btn" disabled={!own.trim()}>
              {t('common.add')}
            </button>
          </form>
        </div>
      </div>
      {removing && (
        <ConfirmDialog
          title={t('prepping.deleteCustomSlotTitle')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            onRemoveCustom(removing.id);
            setRemoving(null);
          }}
        >
          <p>
            {removing.items.length
              ? t('prepping.deleteCustomSlotConfirm', { title: text(removing).title, n: removing.items.length })
              : t('prepping.deleteCustomSlotConfirmSimple', { title: text(removing).title })}
          </p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}

/** Where is what? Everything the household keeps, by place. */
export function PlacesDialog({
  sheetRef,
  state,
  outlook,
  titles,
  expiring,
  actions,
  onClose,
}: {
  sheetRef: Ref<HTMLDivElement>;
  state: PreppingState;
  outlook: PrepOutlook;
  titles: ReadonlyMap<string, { title: string; tip: string }>;
  expiring: readonly PrepItem[];
  actions: ItemActions;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLocaleLowerCase();
  const matches = (...text: (string | undefined)[]) => !wanted || text.some((s) => s?.toLocaleLowerCase().includes(wanted));
  const titleOf = (slot: PrepAreaSlot) => slot.title ?? titles.get(slot.id)?.title ?? '';
  const slotTitles = new Map(outlook.areas.flatMap((a) => a.slots.map((s) => [s.id, titleOf(s)] as const)));
  const items = groupPrepItemsByLocation(state.items.filter((i) => matches(i.name, i.notes, slotTitles.get(i.slotId))));
  const ticked = outlook.areas
    .flatMap((a) => a.slots)
    .filter((s) => s.ticked && !s.items.length && s.kind !== 'check' && matches(titleOf(s), state.slotNotes?.[s.id]?.note));
  const groups = [...PREP_LOCATIONS, undefined]
    .map((location) => ({
      location,
      items: items.find((g) => g.location === location)?.items ?? [],
      ticked: ticked.filter((s) => state.slotNotes?.[s.id]?.location === location),
    }))
    .filter((g) => g.items.length || g.ticked.length);
  return (
    <Modal onClose={onClose} label={t('prepping.placesTitle')}>
      <div ref={sheetRef} className="modal event-editor prep-modal-sheet prep-area-modal">
        <div className="event-editor-head">
          <h2>{t('prepping.placesTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <input
            type="search"
            className="prep-search"
            value={query}
            aria-label={t('prepping.placesSearch')}
            placeholder={t('prepping.placesSearch')}
            onChange={(e) => setQuery(e.target.value)}
          />
          {!wanted && expiring.length > 0 && (
            <section className="prep-slot">
              <h3>{t('prepping.useSoon')}</h3>
              {expiring.map((item) => (
                <ItemRow key={item.id} item={item} {...actions} />
              ))}
            </section>
          )}
          {groups.map((group) => (
            <section key={group.location ?? 'none'} className="prep-slot">
              <h3>{group.location ? t(`prepping.locations.${group.location}`) : t('prepping.placesNone')}</h3>
              {group.items.map((item) => (
                <ItemRow key={item.id} item={item} place={false} {...actions} />
              ))}
              {group.ticked.map((slot) => (
                <div key={slot.id} className="prep-row">
                  <span className="prep-row-main">
                    <strong>{titleOf(slot)}</strong>
                    {state.slotNotes?.[slot.id]?.note && <span>{state.slotNotes[slot.id].note}</span>}
                  </span>
                </div>
              ))}
            </section>
          ))}
          {groups.length === 0 && <p className="muted">{t(wanted ? 'prepping.noMatchingItems' : 'prepping.placesEmpty')}</p>}
        </div>
      </div>
    </Modal>
  );
}
