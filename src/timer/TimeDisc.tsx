import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { playDialTick } from '../lib/sounds';
import { useGrowing } from '../lib/useArriving';
import { beginPull, clampPull, discArea, discPoint, extraHours, minuteAt, turnBy } from './disc';
import { fmtTimerClock } from './store';

export type DiscState = 'idle' | 'running' | 'paused' | 'done';

const TICKS = Array.from({ length: 60 }, (_, i) => ({ i, major: i % 5 === 0, a: discPoint(i, i % 5 ? 172 : 168), b: discPoint(i, 180) }));
const AREA_R = 160;
const RING_R = 189;

/**
 * The time as a coloured area that shrinks. It is wound up like a kitchen timer: while it is pulled,
 * `onPull` reports the minutes, letting go calls `onRelease`. Letting go only sets the time and never starts
 * it. While a timer counts only the handle can be grabbed, so a careless touch does not change the time.
 */
export function TimeDisc({
  seconds,
  state,
  onPull,
  onRelease,
  children,
}: {
  seconds: number;
  state: DiscState;
  onPull: (minutes: number | null) => void;
  onRelease: (minutes: number) => void;
  children: ReactNode;
}) {
  const drag = useRef<{ at: number; exact: number; value: number } | null>(null);
  const [pulling, setPulling] = useState(false);
  const minutes = state === 'done' ? 60 : seconds / 60;
  const grown = useGrowing();
  const shown = pulling ? minutes : minutes * grown;
  const area = discArea(shown, AREA_R);
  const [hour2, hour3] = state === 'done' ? [0, 0] : extraHours(shown);
  const [kx, ky] = discPoint(shown, AREA_R);

  const where = (e: RPointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return minuteAt(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
  };
  const click = (value: number) => {
    playDialTick(value % 5 === 0);
    haptic('tap');
    onPull(value);
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (state === 'done' || e.button !== 0 || drag.current) return;
    const at = where(e);
    const exact = beginPull(at, minutes, state === 'idle');
    if (exact === null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const value = clampPull(Math.round(exact));
    drag.current = { at, exact, value };
    setPulling(true);
    click(value);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const at = where(e);
    d.exact = clampPull(d.exact + turnBy(d.at, at));
    d.at = at;
    const value = Math.round(d.exact);
    if (value === d.value) return;
    d.value = value;
    click(value);
  };
  const end = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setPulling(false);
    onPull(null);
    if (keep) onRelease(d.value);
  };
  const key = (e: KeyboardEvent) => {
    if (state === 'done') return;
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = clampPull(Math.ceil(minutes) + step);
    playDialTick(next % 5 === 0);
    onRelease(next);
  };

  return (
    <div className={`tm-disc is-${state} ${pulling ? 'is-pulling' : ''}`}>
      <svg
        viewBox="0 0 400 400"
        role="slider"
        tabIndex={state === 'done' ? -1 : 0}
        aria-label={t('timer.dialLabel')}
        aria-valuemin={1}
        aria-valuemax={180}
        aria-valuenow={Math.max(1, Math.ceil(minutes))}
        aria-valuetext={state === 'done' ? t('timer.done') : fmtTimerClock(seconds)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onKeyDown={key}
      >
        <circle className="tm-disc-face" cx="200" cy="200" r="196" />
        <g className="tm-disc-ticks">
          {TICKS.map(({ i, major, a, b }) => (
            <line key={i} className={major ? 'major' : undefined} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
          ))}
        </g>
        {area === 'full' ? (
          <circle className="tm-disc-area" cx="200" cy="200" r={AREA_R} />
        ) : (
          area && <path className="tm-disc-area" d={area} />
        )}
        {[hour2, hour3].map(
          (share, i) =>
            share > 0 && (
              <circle
                key={i}
                className={`tm-disc-hour h${i + 2}`}
                cx="200"
                cy="200"
                r={i ? RING_R - 10 : RING_R}
                pathLength="100"
                style={{ '--share': share * 100 } as CSSProperties}
                transform="rotate(-90 200 200)"
              />
            ),
        )}
        {state !== 'done' && (
          <g className="tm-disc-knob" transform={`translate(${kx.toFixed(2)} ${ky.toFixed(2)})`}>
            <circle r="16" />
            <circle className="dot" r="5" />
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}
