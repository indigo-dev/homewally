import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import type { PrepAreaSlot } from '../lib/prepAreas';
import { expiryStatusOf, PREP_LOCATIONS, type PrepItem, type PrepLocation, type PrepSlotNote } from '../lib/prepping';
import { gramsOf, PREP_MEALS_SLOT, typicalPackGrams, unitHasWeight } from '../lib/prepFood';
import type { PrepAreaId, PrepGuideCheck } from '../lib/preppingCatalog';
import { expiryLabel, number, placeText } from './wording';

export interface ItemActions {
  today: Date;
  warnDays: number;
  /** null = no shopping list on this device */
  onListIds: ReadonlySet<string> | null;
  onAdjust: (item: PrepItem, delta: number) => void;
  onShop: (item: PrepItem) => void;
  onEdit: (item: PrepItem) => void;
}

/** What can be done with a point, the same in the checklist and behind a room of the house. */
export interface SlotActions extends ItemActions {
  guide: ReadonlyMap<string, PrepGuideCheck>;
  notes: Record<string, PrepSlotNote>;
  onTick: (slot: PrepAreaSlot) => void;
  onPart: (key: string) => void;
  onAdd: (slot: PrepAreaSlot, pack?: PrepGuideCheck['packs'][number]) => void;
  onScan: (slot: PrepAreaSlot) => void;
  onShopSlot: (slot: PrepAreaSlot) => void;
  onSkip: (slot: PrepAreaSlot, skipped: boolean) => void;
  onNote: (slotId: string, note: PrepSlotNote) => void;
  onAddCustom: (title: string, area: PrepAreaId) => void;
  onRemoveCustom: (id: string) => void;
}

export function ItemRow({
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
  const packs = item.category === 'food' && !unitHasWeight(item.unit);
  return (
    <div className={`prep-row ${status}`} data-item={item.id}>
      <button type="button" className="prep-row-main" onClick={() => onEdit(item)}>
        <strong>{item.name}</strong>
        <span>
          {packs && (
            <span>
              {t(item.packGrams ? 'prepping.packEach' : 'prepping.packAbout', { n: number(item.packGrams ?? typicalPackGrams(item.unit)) })}
            </span>
          )}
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
          <strong>{number(item.quantity)}</strong>
          {item.quantity < item.target && ` / ${number(item.target)}`} {item.unit}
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

/** What is needed and what is there, in a few characters. */
function slotAmount(slot: PrepAreaSlot): string {
  if (slot.amount) {
    const { have, need, unit } = slot.amount;
    return t('prepping.amountOf', { have: number(have), need: number(need), unit });
  }
  if (slot.id === PREP_MEALS_SLOT && slot.items.length) {
    const grams = slot.items.reduce((sum, item) => sum + gramsOf(item), 0);
    return `${number(Math.round(grams / 100) / 10)} kg`;
  }
  const done = slot.parts.filter((p) => p.done).length;
  if (slot.parts.length && done && slot.state !== 'have') return t('prepping.areaHave', { have: done, total: slot.parts.length });
  return '';
}

function Slot({
  slot,
  open,
  actions,
  onToggle,
  onRemove,
}: {
  slot: PrepAreaSlot;
  open: boolean;
  actions: SlotActions;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const [placing, setPlacing] = useState(false);
  const info = actions.guide.get(slot.id);
  const title = slot.title ?? info?.title ?? '';
  const tip = slot.tip ?? info?.tip;
  const note = actions.notes[slot.id];
  const place = placeText(note ?? null);
  const urgent = slot.items.find((i) => ['soon', 'expired'].includes(expiryStatusOf(i, actions.today, actions.warnDays)));
  const sub = urgent
    ? `${urgent.name}: ${expiryLabel(urgent, actions.today)}`
    : slot.items.length
      ? slot.items.map((i) => i.name).join(', ')
      : slot.ticked
        ? place
        : slot.custom
          ? t('prepping.ownPoint')
          : slot.official
            ? ''
            : t('prepping.extraPoint');
  const partsLeft = slot.parts.filter((p) => !p.done);
  const allParts = slot.parts.length > 0 && !partsLeft.length;
  // Supplies and parts speak for themselves. By hand you only tick what nothing else answers.
  const fixed = slot.parts.length ? allParts : slot.items.length > 0 || slot.id === PREP_MEALS_SLOT;
  const canShop =
    actions.onListIds &&
    !slot.ticked &&
    (slot.parts.length ? info?.shopParts && partsLeft.length > 0 : !slot.items.length && (slot.custom || info?.product));
  const body = `prep-slot-${slot.id}`;
  return (
    <section className={`prep-slot is-${slot.state} ${open ? 'open' : ''}`} data-slot={slot.id}>
      <div className="prep-slot-head">
        <button
          type="button"
          className={`prep-tick ${slot.state}`}
          aria-pressed={slot.state === 'have'}
          aria-label={`${title}: ${t(slot.parts.length ? 'prepping.completeForUs' : 'prepping.haveIt')}`}
          disabled={fixed}
          onClick={() => actions.onTick(slot)}
        >
          <span aria-hidden>{slot.state === 'have' ? '✓' : ''}</span>
        </button>
        <button type="button" className="prep-slot-main" aria-expanded={open} aria-controls={body} onClick={onToggle}>
          <span className="prep-slot-copy">
            <strong>{title}</strong>
            {sub && <small className={urgent ? 'urgent' : ''}>{sub}</small>}
          </span>
          <span className="prep-slot-amount">{slotAmount(slot)}</span>
          <i aria-hidden />
          {slot.amount && (
            <span className="prep-slot-bar" aria-hidden>
              <b style={{ width: `${Math.min(1, slot.amount.have / Math.max(0.1, slot.amount.need)) * 100}%` }} />
            </span>
          )}
        </button>
      </div>
      {open && (
        <div id={body} className="prep-slot-body">
          {tip && <p>{tip}</p>}
          {slot.items.map((item) => (
            <ItemRow key={item.id} item={item} {...actions} />
          ))}
          {slot.parts.length > 0 && (
            <div className="prep-parts">
              {slot.parts.map((part, i) => (
                <button key={part.id} type="button" aria-pressed={part.done} data-part={part.id} onClick={() => actions.onPart(part.id)}>
                  <span aria-hidden>{part.done ? '✓' : ''}</span>
                  {info?.parts[i]?.title}
                </button>
              ))}
            </div>
          )}
          {info && info.packs.length > 0 && (
            <div className="prep-packs">
              <span>{t('prepping.packsTitle')}</span>
              {info.packs.map((pack) => (
                <button key={pack.name} type="button" className="chip small" onClick={() => actions.onAdd(slot, pack)}>
                  + {pack.name}
                </button>
              ))}
            </div>
          )}
          <div className="prep-slot-actions">
            {slot.kind !== 'check' && (
              <button type="button" className="btn small" onClick={() => actions.onAdd(slot)}>
                {t(info?.packs.length ? 'prepping.addOther' : slot.items.length ? 'prepping.addAnother' : 'prepping.addAmount')}
              </button>
            )}
            {(slot.category === 'food' || slot.category === 'water') && slot.kind === 'supply' && (
              <button type="button" className="btn small" onClick={() => actions.onScan(slot)}>
                {t('prepping.scanBarcodeShort')}
              </button>
            )}
            {canShop && (
              <button type="button" className="btn small" data-shop={slot.id} onClick={() => actions.onShopSlot(slot)}>
                {slot.parts.length ? t('prepping.shopParts', { n: partsLeft.length }) : t('prepping.shopBtn')}
              </button>
            )}
            {slot.ticked && !slot.items.length && slot.kind !== 'check' && (
              <button type="button" className="btn small" aria-expanded={placing} onClick={() => setPlacing(!placing)}>
                {place || t('prepping.slotNoteLocation')}
              </button>
            )}
            {slot.official && !slot.items.length && slot.id !== 'chk-water-store' && slot.state !== 'have' && (
              <button type="button" className="btn small" onClick={() => actions.onSkip(slot, true)}>
                {t('prepping.skip')}
              </button>
            )}
            {slot.custom && (
              <button type="button" className="btn small" onClick={onRemove}>
                {t('common.delete')}
              </button>
            )}
          </div>
          {placing && (
            <PlaceForm
              note={note}
              onSave={(next) => {
                actions.onNote(slot.id, next);
                setPlacing(false);
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}

/** All points of an area. One unfolds at a time, so that the list stays a list. */
export function SlotList({
  area,
  slots,
  open,
  actions,
  onOpen,
  addOwn = true,
}: {
  area: PrepAreaId;
  slots: readonly PrepAreaSlot[];
  open: string | null;
  actions: SlotActions;
  onOpen: (id: string | null) => void;
  addOwn?: boolean;
}) {
  const [removing, setRemoving] = useState<PrepAreaSlot | null>(null);
  const [own, setOwn] = useState<string | null>(null);
  const title = removing?.title ?? '';
  return (
    <>
      {slots
        .filter((s) => !s.skipped)
        .map((slot) => (
          <Slot
            key={slot.id}
            slot={slot}
            open={open === slot.id}
            actions={actions}
            onToggle={() => onOpen(open === slot.id ? null : slot.id)}
            onRemove={() => setRemoving(slot)}
          />
        ))}
      {slots
        .filter((s) => s.skipped)
        .map((slot) => (
          <div key={slot.id} className="prep-skipped" data-slot={slot.id}>
            <span>
              <s>{actions.guide.get(slot.id)?.title}</s>
              <small>{t('prepping.skipped')}</small>
            </span>
            <button type="button" className="btn small" onClick={() => actions.onSkip(slot, false)}>
              {t('prepping.unskip')}
            </button>
          </div>
        ))}
      {addOwn && own === null && (
        <button type="button" className="prep-own-open" onClick={() => setOwn('')}>
          + {t('prepping.addCheckTitle')}
        </button>
      )}
      {addOwn && own !== null && (
        <form
          className="prep-inline prep-own"
          onSubmit={(e) => {
            e.preventDefault();
            if (!own.trim()) return;
            actions.onAddCustom(own, area);
            setOwn(null);
          }}
        >
          <input
            type="text"
            value={own}
            autoFocus
            aria-label={t('prepping.addCheckTitle')}
            placeholder={t('prepping.ownPlaceholder')}
            onChange={(e) => setOwn(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!own.trim()}>
            {t('common.add')}
          </button>
        </form>
      )}
      {removing && (
        <ConfirmDialog
          title={t('prepping.deleteCustomSlotTitle')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            actions.onRemoveCustom(removing.id);
            setRemoving(null);
          }}
        >
          <p>
            {removing.items.length
              ? t('prepping.deleteCustomSlotConfirm', { title, n: removing.items.length })
              : t('prepping.deleteCustomSlotConfirmSimple', { title })}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
