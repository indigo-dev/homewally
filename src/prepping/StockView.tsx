import { useEffect, useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import { nextPrepStep, type PrepArea, type PrepOutlook } from '../lib/prepAreas';
import type { PrepItem } from '../lib/prepping';
import type { PrepAreaId } from '../lib/preppingCatalog';
import { useIsPhone } from '../lib/hooks';
import { useLifeSign } from '../lib/useLifeSign';
import { PrepHouse } from './PrepHouse';
import { areaStatus, expiryLabel, outlookText, stepText } from './wording';

const BACK_TO_TODAY_MS = 25_000;

function Lane({ area, day, targetDays, onOpen }: { area: PrepArea; day: number; targetDays: number; onOpen: () => void }) {
  const share = area.state === 'missing' ? 0 : area.days === undefined ? 1 : Math.min(1, area.days / targetDays);
  const over = area.days !== undefined && share < 1 && day >= area.days;
  return (
    <button
      type="button"
      className={`prep-lane is-${area.state} ${over ? 'over' : ''} ${area.days === undefined ? 'gear' : ''}`}
      data-area={area.id}
      onClick={onOpen}
    >
      <span className="prep-lane-head">
        <strong>{t(`prepping.areas.${area.id}.title`)}</strong>
        <span className="prep-dots" aria-hidden>
          {area.slots
            .filter((s) => s.official)
            .map((s) => (
              <i key={s.id} className={s.state} />
            ))}
        </span>
        <span className="prep-lane-state">{areaStatus(area)}</span>
      </span>
      <span className="prep-lane-bar" aria-hidden>
        <i style={{ width: `${share * 100}%` }} />
        <b />
      </span>
    </button>
  );
}

/** Start view: how long the household gets by. The slider leads through the days, the house answers. */
export function StockView({
  outlook,
  expiring,
  today,
  stepDone,
  onArea,
  onStep,
  onItem,
  onAllExpiring,
  onList,
}: {
  outlook: PrepOutlook;
  expiring: readonly PrepItem[];
  today: Date;
  /** the next step is already on the shopping list */
  stepDone: boolean;
  onArea: (id: PrepAreaId) => void;
  onStep: () => void;
  onItem: (item: PrepItem) => void;
  onAllExpiring: () => void;
  /** missing while the checklist is switched off */
  onList?: () => void;
}) {
  const [picked, setDay] = useState(0);
  const day = Math.min(picked, outlook.targetDays);
  useEffect(() => {
    if (!day) return;
    const timer = window.setTimeout(() => setDay(0), BACK_TO_TODAY_MS);
    return () => window.clearTimeout(timer);
  }, [day]);
  const visitor = useLifeSign(day === 0 && outlook.foodDays > 0, () => true);
  // House and slider belong together: where the columns stack, the slider moves up to the house.
  const narrow = useIsPhone(860);
  const { title, hint } = outlookText(outlook, day);
  const step = nextPrepStep(outlook);
  const { targetDays } = outlook;
  const half = Math.round(targetDays / 2);
  const slider = (
    <div className="prep-slider">
      <input
        type="range"
        min={0}
        max={targetDays}
        step={1}
        value={day}
        aria-label={t('prepping.sliderLabel')}
        aria-valuetext={day ? t('prepping.outlook.after', { n: day }) : t('common.today')}
        onChange={(e) => setDay(Number(e.target.value))}
      />
      <div className="prep-slider-marks">
        <button type="button" onClick={() => setDay(0)} disabled={!day}>
          {t('common.today')}
        </button>
        <span style={{ left: `${(half / targetDays) * 100}%` }}>{t('prepping.dayMark', { n: half })}</span>
        <span style={{ left: '100%' }}>{t('prepping.dayMark', { n: targetDays })}</span>
      </div>
    </div>
  );
  return (
    <div className="prep-stock" style={{ '--day': `${(day / targetDays) * 100}%` } as CSSProperties}>
      <section className="prep-card prep-home">
        <div className="prep-answer" aria-live="polite">
          <h2 className={day ? 'ahead' : ''}>{title}</h2>
          <p>{hint}</p>
        </div>
        <PrepHouse outlook={outlook} day={day} visitor={!!visitor} onArea={onArea} />
        {narrow && slider}
      </section>
      <section className="prep-card prep-days">
        <div className="prep-lanes">
          {outlook.areas.map((area) => (
            <Lane key={area.id} area={area} day={day} targetDays={targetDays} onOpen={() => onArea(area.id)} />
          ))}
        </div>
        {!narrow && slider}
        <div className="prep-next">
          <p>
            {t('prepping.coverage', { have: outlook.have, total: outlook.total })}
            {outlook.part > 0 && ` ${t('prepping.coveragePart', { n: outlook.part })}`}
          </p>
          {onList && (
            <button type="button" className="btn" onClick={onList}>
              {t('prepping.tabs.list')}
            </button>
          )}
          {step && (
            <button type="button" className={`btn ${stepDone ? '' : 'primary'}`} onClick={onStep}>
              {stepDone ? `✓ ${t('prepping.onShoppingList')}` : stepText(outlook)}
            </button>
          )}
        </div>
        {expiring.length > 0 && (
          <div className="prep-soon">
            <h3>{t('prepping.useSoon')}</h3>
            {expiring.slice(0, 2).map((item) => (
              <button key={item.id} type="button" onClick={() => onItem(item)}>
                <strong>{item.name}</strong>
                <span>{expiryLabel(item, today)}</span>
              </button>
            ))}
            {expiring.length > 2 && (
              <button type="button" onClick={onAllExpiring}>
                <strong>{t('prepping.useSoonMore', { n: expiring.length - 2 })}</strong>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
