import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { t } from '../i18n';
import { parseYmd, type CycleSymptom } from '../lib/cycle';
import type { CycleRing } from '../lib/cycleRings';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';

const short = (ymd: string) => fmt(parseYmd(ymd), { day: 'numeric', month: 'short' });

/** The same cycles one below the other. Lengths compare best this way; a day picked here opens in the calendar. */
export function CycleRows({
  rings,
  total,
  day,
  row,
  focus,
  onPick,
}: {
  rings: CycleRing[];
  total: number;
  /** day of the cycle the line stands on */
  day: number | null;
  /** start of the cycle the picked day belongs to */
  row: string | null;
  focus: CycleSymptom | null;
  onPick: (start: string, day: number) => void;
}) {
  const dragging = useRef('');
  const last = useRef(0);
  const at = (d: number) => `${(Math.min(d, total) / total) * 100}%`;
  const pick = (e: PointerEvent<HTMLElement>, ring: CycleRing) => {
    const box = e.currentTarget.getBoundingClientRect();
    const raw = Math.floor(((e.clientX - box.left) / box.width) * total) + 1;
    const next = Math.min(ring.length, total, Math.max(1, raw));
    if (next === last.current) return;
    last.current = next;
    haptic('tap');
    onPick(ring.start, next);
  };
  return (
    <div className="cyc-rows">
      {rings.map((ring) => {
        const on = row === ring.start && day !== null;
        const length = ring.ongoing ? t('cycle.dayShort', { day: ring.length }) : t('cycle.daysUnit', { n: ring.length });
        return (
          <div key={ring.start} className={`cyc-rowline ${on ? 'on' : ''}`}>
            <span className="cyc-rowline-name">{short(ring.start)}</span>
            <div
              className="cyc-rowline-track"
              role="slider"
              tabIndex={0}
              aria-label={t('cycle.rowAria', { date: short(ring.start), length })}
              aria-valuemin={1}
              aria-valuemax={Math.min(ring.length, total)}
              aria-valuenow={on ? day : 1}
              aria-valuetext={t('cycle.dayShort', { day: on ? day : 1 })}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragging.current = ring.start;
                last.current = 0;
                pick(e, ring);
              }}
              onPointerMove={(e) => dragging.current === ring.start && pick(e, ring)}
              onPointerUp={() => (dragging.current = '')}
              onPointerCancel={() => (dragging.current = '')}
              onKeyDown={(e) => {
                const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                e.preventDefault();
                onPick(ring.start, Math.min(ring.length, total, Math.max(1, (on ? day : 0) + step)));
              }}
            >
              <span
                className={`cyc-rowline-bar ${ring.ongoing ? 'ongoing' : ''} ${ring.counts ? '' : 'gap'}`}
                style={{ width: at(ring.length) }}
              >
                <i style={{ width: `${(ring.periodLength / Math.min(ring.length, total)) * 100}%` }} />
              </span>
              {[...ring.logs].map(
                ([d, log]) =>
                  d <= total &&
                  log.symptoms?.length && (
                    <b
                      key={d}
                      className={focus && log.symptoms.includes(focus) ? 'lit' : ''}
                      style={{ '--x': `${((d - 0.5) / total) * 100}%` } as CSSProperties}
                    />
                  ),
              )}
            </div>
            <span className="cyc-rowline-len">{ring.counts ? length : t('cycle.gapRow', { n: ring.length })}</span>
          </div>
        );
      })}
      {day !== null && (
        <span className="cyc-rows-line" aria-hidden>
          <i style={{ left: `${((Math.min(day, total) - 0.5) / total) * 100}%` }} />
        </span>
      )}
    </div>
  );
}
