import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { nextPrepSlot, nextPrepStep, type PrepArea, type PrepAreaSlot, type PrepOutlook } from '../lib/prepAreas';
import { expiryStatusOf, parseYmd } from '../lib/prepping';
import { PREP_AREA_CATEGORIES, PREP_SOURCES, type PrepAreaId } from '../lib/preppingCatalog';
import { PrepIcon } from './PrepIcon';
import { SlotList, type SlotActions } from './SlotList';
import { expiryLabel, number } from './wording';

/** One point in the overview: is it there or not. Amounts and places wait behind the card. */
function Point({ slot, actions }: { slot: PrepAreaSlot; actions: SlotActions }) {
  const state = slot.skipped ? 'skipped' : slot.state;
  const urgent = slot.items.find((i) => ['soon', 'expired'].includes(expiryStatusOf(i, actions.today, actions.warnDays)));
  const aside = slot.skipped
    ? t('prepping.skipped')
    : urgent
      ? expiryLabel(urgent, actions.today)
      : slot.custom
        ? t('prepping.ownShort')
        : slot.official
          ? ''
          : t('prepping.extraPoint');
  return (
    <li className={`is-${state}`} data-slot={slot.id}>
      <i aria-hidden>{state === 'have' ? '✓' : ''}</i>
      <span>{slot.title ?? actions.guide.get(slot.id)?.title}</span>
      {!slot.skipped && <span className="visually-hidden">{t(`prepping.pointState.${slot.state}`)}</span>}
      {aside && <small className={urgent ? 'urgent' : ''}>{aside}</small>}
    </li>
  );
}

/** Everything the state recommends on one page: six cards in rows, details only behind a tap. */
export function ChecklistView({
  outlook,
  actions,
  phone,
  shopStep,
  stepDone,
  onStep,
  onArea,
}: {
  outlook: PrepOutlook;
  actions: SlotActions;
  /** cards unfold in place instead of opening a dialog */
  phone: boolean;
  /** the next step can go straight to the shopping list */
  shopStep: boolean;
  /** … and is already there */
  stepDone: boolean;
  onStep: () => void;
  onArea: (id: PrepAreaId) => void;
}) {
  const step = nextPrepStep(outlook);
  const next = nextPrepSlot(outlook);
  const [openArea, setOpenArea] = useState<PrepAreaId | null>(step?.area ?? null);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [jump, setJump] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (jump) root.current?.querySelector('.prep-group.open')?.scrollIntoView({ block: 'start' });
  }, [jump]);

  const short = next?.amount ? Math.round((next.amount.need - next.amount.have) * 10) / 10 : 0;
  const name = next ? (next.title ?? actions.guide.get(next.id)?.title ?? '') : '';
  const takeStep = () => {
    if (!step || shopStep || !phone) return onStep();
    setOpenArea(step.area);
    setOpenSlot(next?.id ?? null);
    setJump(jump + 1);
  };
  const card = (area: PrepArea) => {
    const open = phone && openArea === area.id;
    const body = `prep-area-${area.id}`;
    return (
      <section key={area.id} className={`prep-card prep-group ${open ? 'open' : ''}`} data-area={area.id}>
        <h3>
          <button
            type="button"
            {...(phone ? { 'aria-expanded': open, 'aria-controls': body } : { 'aria-haspopup': 'dialog' as const })}
            onClick={() => {
              if (!phone) return onArea(area.id);
              setOpenArea(open ? null : area.id);
              setOpenSlot(null);
            }}
          >
            <PrepIcon category={PREP_AREA_CATEGORIES[area.id][0]} size={28} />
            <strong>{t(`prepping.areas.${area.id}.title`)}</strong>
            <span>{t('prepping.areaHave', { have: area.have, total: area.total })}</span>
            <i aria-hidden />
          </button>
        </h3>
        {phone ? (
          open && (
            <div id={body}>
              {area.id === 'water' && outlook.waterReview && <p className="prep-note warn">{t('prepping.reviewWater')}</p>}
              <SlotList area={area.id} slots={area.slots} open={openSlot} actions={actions} onOpen={setOpenSlot} />
            </div>
          )
        ) : (
          <ul className="prep-points">
            {area.slots.map((slot) => (
              <Point key={slot.id} slot={slot} actions={actions} />
            ))}
          </ul>
        )}
      </section>
    );
  };
  return (
    <div className="prep-checklist" ref={root}>
      <section className="prep-card prep-list-head">
        <div>
          <h2>{t('prepping.listTitle', { have: outlook.have, total: outlook.total })}</h2>
          <p>
            {!next
              ? t('prepping.listDone')
              : short > 0 && next.amount
                ? t('prepping.listNextAmount', { name, amount: `${number(short)} ${next.amount.unit}` })
                : t('prepping.listNext', { name })}
          </p>
        </div>
        {next && (
          <button type="button" className={`btn ${stepDone ? '' : 'primary'}`} onClick={takeStep}>
            {stepDone ? `✓ ${t('prepping.onShoppingList')}` : t(shopStep ? 'prepping.listShop' : 'prepping.listOpen')}
          </button>
        )}
      </section>
      <div className="prep-overview">{outlook.areas.map(card)}</div>
      <footer className="prep-source">
        <p>
          {t('prepping.listFor', {
            persons: t('prepping.persons', { n: outlook.persons }),
            days: t('prepping.dayMark', { n: outlook.targetDays }),
          })}{' '}
          {t('prepping.sourceNote', { date: fmt(parseYmd(PREP_SOURCES.checkedOn), { month: 'long', year: 'numeric' }) })}
        </p>
        <a href={PREP_SOURCES.checklist} target="_blank" rel="noreferrer">
          {t('prepping.sourceChecklist')}
        </a>
        <a href={PREP_SOURCES.food} target="_blank" rel="noreferrer">
          {t('prepping.sourceFood')}
        </a>
      </footer>
    </div>
  );
}
