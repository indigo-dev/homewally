import { useState, type Ref } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import type { PrepArea, PrepAreaSlot, PrepOutlook } from '../lib/prepAreas';
import { groupPrepItemsByLocation, PREP_LOCATIONS, type PrepItem, type PreppingState } from '../lib/prepping';
import { foodSlotOf } from '../lib/prepFood';
import { PREP_AREA_CATEGORIES, type PrepGuideCheck } from '../lib/preppingCatalog';
import { PrepIcon } from './PrepIcon';
import { ItemRow, SlotList, type ItemActions, type SlotActions } from './SlotList';
import { areaStatus } from './wording';

/** Everything about one area: the same lines as in the checklist. */
export function AreaDialog({
  sheetRef,
  area,
  outlook,
  actions,
  onClose,
}: {
  sheetRef: Ref<HTMLDivElement>;
  area: PrepArea;
  outlook: PrepOutlook;
  actions: SlotActions;
  onClose: () => void;
}) {
  // Start where something is left to do.
  const [open, setOpen] = useState<string | null>(() => area.slots.find((s) => s.official && s.state !== 'have')?.id ?? null);
  const name = t(`prepping.areas.${area.id}.title`);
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
          <SlotList area={area.id} slots={area.slots} open={open} actions={actions} onOpen={setOpen} />
        </div>
      </div>
    </Modal>
  );
}

/** Where is what? Everything the household keeps, by place. */
export function PlacesDialog({
  sheetRef,
  state,
  outlook,
  guide,
  expiring,
  actions,
  onClose,
}: {
  sheetRef: Ref<HTMLDivElement>;
  state: PreppingState;
  outlook: PrepOutlook;
  guide: ReadonlyMap<string, PrepGuideCheck>;
  expiring: readonly PrepItem[];
  actions: ItemActions;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLocaleLowerCase();
  const matches = (...text: (string | undefined)[]) => !wanted || text.some((s) => s?.toLocaleLowerCase().includes(wanted));
  const titleOf = (slot: PrepAreaSlot) => slot.title ?? guide.get(slot.id)?.title ?? '';
  const slotTitles = new Map(outlook.areas.flatMap((a) => a.slots.map((s) => [s.id, titleOf(s)] as const)));
  const items = groupPrepItemsByLocation(state.items.filter((i) => matches(i.name, i.notes, slotTitles.get(foodSlotOf(i)))));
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
            <section className="prep-place">
              <h3>{t('prepping.useSoon')}</h3>
              {expiring.map((item) => (
                <ItemRow key={item.id} item={item} {...actions} />
              ))}
            </section>
          )}
          {groups.map((group) => (
            <section key={group.location ?? 'none'} className="prep-place">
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
