import { useState } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import type { PrepArea, PrepOutlook } from '../lib/prepAreas';
import { parseYmd } from '../lib/prepping';
import { PREP_AREA_CATEGORIES, PREP_SOURCES } from '../lib/preppingCatalog';
import { PrepIcon } from './PrepIcon';
import { SlotList, type SlotActions } from './SlotList';

/** Everything the state recommends next to what is there: checklist and inventory in one. */
export function ChecklistView({ outlook, actions }: { outlook: PrepOutlook; actions: SlotActions }) {
  const [open, setOpen] = useState<string | null>(null);
  const [show, setShow] = useState<'all' | 'missing'>('all');
  const wanted = (area: PrepArea) =>
    show === 'all'
      ? area.slots
      : area.slots.filter((s) => !s.skipped && (s.id === open || (s.state !== 'have' && (s.official || s.custom))));
  const areas = outlook.areas.map((area) => ({ area, slots: wanted(area) })).filter((a) => a.slots.length > 0);
  const card = ({ area, slots }: (typeof areas)[number]) => (
    <section key={area.id} className="prep-card prep-group" data-area={area.id}>
      <header>
        <PrepIcon category={PREP_AREA_CATEGORIES[area.id][0]} size={28} />
        <h3>{t(`prepping.areas.${area.id}.title`)}</h3>
        <span>{t('prepping.areaHave', { have: area.have, total: area.total })}</span>
      </header>
      {area.id === 'water' && outlook.waterReview && <p className="prep-note warn">{t('prepping.reviewWater')}</p>}
      <SlotList area={area.id} slots={slots} open={open} actions={actions} onOpen={setOpen} addOwn={show === 'all'} />
    </section>
  );
  // Two fixed columns: unfolding a point must not push cards from one side to the other.
  const left = areas.filter(({ area }) => ['water', 'food', 'light'].includes(area.id));
  const right = areas.filter((a) => !left.includes(a));
  return (
    <div className="prep-checklist">
      <section className="prep-card prep-list-head">
        <div>
          <h2>{t('prepping.listTitle', { have: outlook.have, total: outlook.total })}</h2>
          <p>
            {t('prepping.listFor', {
              persons: t('prepping.persons', { n: outlook.persons }),
              days: t('prepping.dayMark', { n: outlook.targetDays }),
            })}
          </p>
        </div>
        <OptionGroup
          label={t('prepping.listFilter')}
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: t('prepping.listAll') },
            { value: 'missing', label: t('prepping.listMissing') },
          ]}
        />
      </section>
      {areas.length ? (
        <div className="prep-columns">
          {[left, right]
            .filter((c) => c.length)
            .map((column, i) => (
              <div key={i}>{column.map(card)}</div>
            ))}
        </div>
      ) : (
        <p className="prep-card prep-all-there">{t('prepping.listDone')}</p>
      )}
      <footer className="prep-source">
        <p>{t('prepping.sourceNote', { date: fmt(parseYmd(PREP_SOURCES.checkedOn), { month: 'long', year: 'numeric' }) })}</p>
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
