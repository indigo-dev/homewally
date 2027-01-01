import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmt } from '../lib/dates';
import { calm, lift } from '../lib/flight';
import { blisterOf, bottlesOf, packFormOf, sinceParts } from '../lib/medPack';
import { medColorOf, medIconOf, stockExpiryStatus, type MedLog, type Medication } from '../lib/meds';
import { MedIcon } from './MedIcon';
import { amountText, packsText, reachText } from './medAmount';

const DOUBLE_MS = 700;

/** Marks the place of a dose in the pillbox, so that a pressed tablet finds it. */
export const plateId = (slot: string, medId: string) => `${slot}:${medId}`;

function BlisterStrip({ med, taken, order }: { med: Medication; taken: boolean; order: number[] }) {
  const dose = med.stock?.perDose ?? 1;
  // Without a counted supply, or when the count ran out, only today's dose lies here.
  const counted = !!med.stock && (med.stock.remaining > 0 || taken);
  const count = Math.max(1, Math.min(10, Math.ceil(dose)));
  const { cells, next, spare } = counted
    ? blisterOf(med.stock!.remaining, dose)
    : { cells: Array.from({ length: count }, () => (taken ? 0 : 1)), next: Array.from({ length: count }, (_, i) => i), spare: 0 };
  const shown = cells.length ? cells : Array.from({ length: 10 }, () => 0);
  const icon = medIconOf(med);
  return (
    <>
      <span className={`med-strip${shown.length < 5 ? ' is-loose' : ''}`}>
        {shown.map((_, i) => {
          const source = order.length === shown.length ? order[i] : i;
          const amount = shown[source];
          return (
            <i
              key={i}
              data-cell={source}
              className={`med-cell${amount ? '' : ' is-out'}${!taken && next.includes(source) ? ' is-next' : ''}`}
            >
              {amount > 0 && (
                <span className="med-cell-pill" style={amount < 1 ? { clipPath: `inset(0 0 0 ${(1 - amount) * 100}%)` } : undefined}>
                  <MedIcon
                    icon={icon === 'effervescent' ? 'tablet-round' : icon}
                    color={medColorOf(med)}
                    design={med.pillDesign}
                    size={28}
                  />
                </span>
              )}
            </i>
          );
        })}
      </span>
      {spare > 0 && <span className="med-spare">{t('meds.spareStrips', { n: spare })}</span>}
    </>
  );
}

/** Bottles and everything else that is not pressed out: the level sinks instead. */
function LevelPack({ med, bottle }: { med: Medication; bottle: boolean }) {
  const full = med.stock && Math.max(med.stock.lowThreshold * 4, 30, med.stock.remaining);
  const bottles = bottlesOf(med.stock);
  const level = bottles ? bottles.level : med.stock && full ? Math.max(0, Math.min(1, med.stock.remaining / full)) : 1;
  const style = { '--level': `${Math.round(level * 1000) / 10}%` } as CSSProperties;
  return (
    <>
      <span className={bottle ? 'med-bottle' : 'med-thing'} style={style}>
        {(bottle || med.stock) && (
          <span className="med-level">
            <i />
          </span>
        )}
        <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={bottle ? 34 : 48} />
        <span className="med-drop" />
      </span>
      {!!bottles?.spare && med.stock?.unit && <span className="med-spare">+ {packsText(bottles.spare, med.stock.unit)}</span>}
    </>
  );
}

/**
 * The pack of a medicine. Pressing it is the confirmation: the dose leaves the pack and lands in its compartment.
 * Once a dose is confirmed, nothing comes out any more.
 */
export function MedPack({
  med,
  taken = false,
  readOnly = false,
  label,
  hint,
  target,
  after,
  onPress,
}: {
  med: Medication;
  taken?: boolean;
  readOnly?: boolean;
  label: string;
  hint: string;
  /** see `plateId` */
  target?: string;
  /** takes the place of the hint once the dose is confirmed, so that nothing below moves */
  after?: ReactNode;
  onPress: () => void;
}) {
  const form = packFormOf(med);
  // The hole appears where the finger was: that cell trades places with the one that was up next.
  const [order, setOrder] = useState<number[]>([]);
  const ref = useRef<HTMLButtonElement>(null);
  const lastPress = useRef(-Infinity);
  const style = { '--med-c': medColorOf(med) } as CSSProperties;
  const body =
    form === 'blister' ? <BlisterStrip med={med} taken={taken} order={order} /> : <LevelPack med={med} bottle={form === 'bottle'} />;

  if (readOnly) {
    return (
      <span className={`med-pack med-pack-col is-${form} is-preview`} style={style} aria-hidden>
        {body}
      </span>
    );
  }

  const press = (e: MouseEvent) => {
    const el = ref.current;
    // One press, one dose: a trembling or doubled tap must never count twice.
    if (!el || taken || e.timeStamp - lastPress.current < DOUBLE_MS) return;
    lastPress.current = e.timeStamp;
    const touched = (e.target as HTMLElement).closest<HTMLElement>('.med-cell:not(.is-out)');
    const cell = touched ?? el.querySelector<HTMLElement>('.med-cell.is-next');
    const symbol = cell?.querySelector<HTMLElement>('.med-cell-pill') ?? el.querySelector<HTMLElement>('.med-drop');
    const place = target ? document.querySelector(`[data-plate="${CSS.escape(target)}"]`) : null;
    if (symbol && place && !calm()) lift(symbol)(place.getBoundingClientRect(), { scale: 0.9 });
    if (!calm()) {
      el.querySelector(form === 'blister' ? '.med-strip' : '.med-bottle, .med-thing')?.animate(
        form === 'blister'
          ? [{ transform: 'none' }, { transform: 'scale(0.97)' }, { transform: 'none' }]
          : [{ transform: 'none' }, { transform: 'rotate(-9deg)' }, { transform: 'none' }],
        { duration: 260, easing: 'ease-out' },
      );
    }
    const cells = [...el.querySelectorAll<HTMLElement>('.med-cell')].map((c) => Number(c.dataset.cell));
    const first = el.querySelector<HTMLElement>('.med-cell.is-next');
    if (cell && first) {
      const [a, b] = [cells.indexOf(Number(cell.dataset.cell)), cells.indexOf(Number(first.dataset.cell))];
      [cells[a], cells[b]] = [cells[b], cells[a]];
      setOrder(cells);
    }
    onPress();
  };

  return (
    <div className="med-pack-col">
      <button
        ref={ref}
        type="button"
        className={`med-pack is-${form}${taken ? ' is-done' : ''}`}
        style={style}
        aria-label={label}
        aria-disabled={taken || undefined}
        onClick={press}
      >
        {body}
        {!taken && <span className="med-pack-hint">{hint}</span>}
      </button>
      {taken && <div className="med-pack-hint">{after}</div>}
    </div>
  );
}

/** What is left, said as a date wherever the plan allows it. */
export function MedSupply({ med, logs, today }: { med: Medication; logs: readonly MedLog[]; today: Date }) {
  if (!med.stock) return null;
  const low = med.stock.remaining <= med.stock.lowThreshold;
  const left = t('meds.amountLeft', { amount: amountText(med.stock.remaining, med.stock.unit) });
  const reach = reachText(med, logs, today);
  // of a bottle nobody sees the amount, so it is said next to the date
  const text = reach ? (med.stock.unit && med.stock.remaining > 0 ? `${left} · ${reach}` : reach) : left;
  return (
    <>
      <small className={`med-reach${low ? ' is-low' : ''}`}>{text}</small>
      {stockExpiryStatus(med.stock, today) === 'expired' && (
        <small className="med-reach is-expired">
          {t('meds.expiredOn', {
            date: fmt(new Date(`${med.stock.expiresAt}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }),
          })}
        </small>
      )}
    </>
  );
}

/** Shopping list and refill, right where the supply runs low. */
export function MedSupplyActions({
  name,
  onList,
  onShop,
  onRefill,
}: {
  name: string;
  onList: boolean;
  onShop?: () => void;
  onRefill: () => void;
}) {
  return (
    <div className="med-low-actions">
      {onShop && (
        <button type="button" className="btn small" disabled={onList} aria-label={`${t('meds.addToShopping')} · ${name}`} onClick={onShop}>
          <GlyphIcon name={onList ? 'wappCheck' : 'shopping'} glyph={onList ? '✓' : '🛒'} />
          {onList ? t('meds.onShoppingList') : t('meds.addToShopping')}
        </button>
      )}
      <button type="button" className="btn small" aria-label={`${t('meds.refillBtn')} · ${name}`} onClick={onRefill}>
        {t('meds.refillBtn')}
      </button>
    </div>
  );
}

/** Only this small part changes every minute. */
export function MedSince({ takenAt }: { takenAt: number }) {
  const { days, hours, minutes } = sinceParts(takenAt, useMinute().getTime());
  return (
    <strong className="med-since">
      {days
        ? t('meds.daysAgo', { n: days })
        : hours
          ? minutes && hours < 24
            ? t('meds.sinceHoursMinutes', { h: hours, m: minutes })
            : t('meds.sinceHours', { h: hours })
          : minutes
            ? t('meds.sinceMinutes', { m: minutes })
            : t('meds.sinceNow')}
    </strong>
  );
}
