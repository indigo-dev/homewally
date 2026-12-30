import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import type { CycleSymptom } from '../lib/cycle';
import type { CycleRing, StartRange } from '../lib/cycleRings';
import { haptic } from '../lib/haptics';

const SIZE = 360;
const C = SIZE / 2;
const R0 = 158;
const R1 = 134;
const GAP = 13;
const radius = (i: number) => (i === 0 ? R0 : R1 - (i - 1) * GAP);

export interface CycleRingsProps {
  /** newest first; the current cycle lies outside */
  rings: CycleRing[];
  total: number;
  day: number;
  maxDay: number;
  todayDay: number;
  /** the count shown in the knob; beyond the end of the ring it is larger than `day` */
  label: number;
  valueText: string;
  range: StartRange | null;
  fertile: { from: number; to: number; ovulation: number } | null;
  focus: CycleSymptom | null;
  onDay: (day: number) => void;
  onToday: () => void;
  /** the middle of the rings */
  children: ReactNode;
}

/** Every cycle is a ring, the current one lies outside. One pointer passes through the same day of all of them. */
export function CycleRings({
  rings,
  total,
  day,
  maxDay,
  todayDay,
  label,
  valueText,
  range,
  fertile,
  focus,
  onDay,
  onToday,
  children,
}: CycleRingsProps) {
  const dragging = useRef(false);
  const last = useRef(day);
  const deg = (d: number) => ((d - 0.5) / total) * 360;
  const arc = (i: number, from: number, to: number) => ({
    cx: C,
    cy: C,
    pathLength: total,
    strokeDasharray: `${Math.max(0.2, to - from + 0.4)} ${total}`,
    style: { r: radius(i), transform: `rotate(${((from - 0.7) / total) * 360 - 90}deg)` } as CSSProperties,
  });

  const follow = (e: PointerEvent<SVGSVGElement>, start: boolean) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    const turn = (Math.atan2(y, x) / (2 * Math.PI) + 1.25) % 1;
    let next = Math.min(maxDay, Math.floor(turn * total) + 1);
    // The ring has a beginning and an end: turning past them stops there instead of jumping across.
    if (!start && Math.abs(next - last.current) > total / 2) next = last.current > total / 2 ? maxDay : 1;
    if (next === last.current) return;
    last.current = next;
    haptic('tap');
    onDay(next);
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    last.current = day;
    e.currentTarget.setPointerCapture(e.pointerId);
    follow(e, true);
  };
  const stop = () => {
    dragging.current = false;
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step && e.key !== 'Home') return;
    e.preventDefault();
    if (step) onDay(Math.min(maxDay, Math.max(1, day + step)));
    else onToday();
  };

  const active = rings.length > 0;
  return (
    <div className="cyc-stage">
      <svg
        className={`cyc-rings ${active ? 'interactive' : ''}`}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        {...(active
          ? {
              role: 'slider',
              tabIndex: 0,
              'aria-valuemin': 1,
              'aria-valuemax': maxDay,
              'aria-valuenow': day,
              'aria-valuetext': valueText,
              onPointerDown: down,
              onPointerMove: (e) => dragging.current && follow(e, false),
              onPointerUp: stop,
              onPointerCancel: stop,
              onKeyDown: key,
            }
          : { role: 'img' })}
        aria-label={t('cycle.wheelAria')}
      >
        {!active && <circle className="cyc-ring-empty" cx={C} cy={C} r={R0} />}
        {/* oldest first, so that the current ring stays on top */}
        {rings
          .map((ring, i) => ({ ring, i }))
          .reverse()
          .map(({ ring, i }) => (
            <g key={ring.start} className={`cyc-ring ${i === 0 ? 'now' : ''}`} style={{ '--i': i } as CSSProperties}>
              {i === 0 && <circle className="cyc-ring-ahead" cx={C} cy={C} r={R0} />}
              <circle className="cyc-ring-track" {...arc(i, 1, Math.min(ring.length, total))} />
              {i === 0 && fertile && <circle className="cyc-ring-fertile" {...arc(0, fertile.from, fertile.to)} />}
              <circle className="cyc-ring-bleed" {...arc(i, 1, Math.min(ring.periodLength, total))} />
              {[...ring.logs].map(([d, log]) => {
                const marks = log.symptoms?.length ? 'mark' : i === 0 && !log.flow ? 'note' : '';
                if (!marks || d > total) return null;
                const lit = focus && log.symptoms?.includes(focus);
                return (
                  <g key={d} className="cyc-ring-spoke" style={{ transform: `rotate(${deg(d)}deg)` }}>
                    <circle
                      className={`cyc-ring-dot ${marks} ${lit ? 'lit' : ''} ${Math.abs(d - day) <= 1 ? 'near' : ''}`}
                      cx={C}
                      style={{ cy: C - radius(i) } as CSSProperties}
                    />
                  </g>
                );
              })}
              {i === 0 && range && range.state !== 'past' && (
                <>
                  {Array.from({ length: range.max - range.min + 1 }, (_, n) => range.min + 1 + n)
                    .filter((d) => d <= maxDay)
                    .map((d) => (
                      <g key={d} className="cyc-ring-spoke" style={{ transform: `rotate(${deg(d)}deg)` }}>
                        <circle className="cyc-ring-maybe" cx={C} cy={C - R0} r={4.5} />
                      </g>
                    ))}
                </>
              )}
              {i === 0 && fertile && (
                <g className="cyc-ring-spoke" style={{ transform: `rotate(${deg(fertile.ovulation)}deg)` }}>
                  <rect className="cyc-ring-ovulation" x={C - 4.5} y={C - R0 - 4.5} width={9} height={9} rx={1.5} />
                </g>
              )}
            </g>
          ))}
        {active && (
          <>
            {day !== todayDay && (
              <g className="cyc-ring-spoke" style={{ transform: `rotate(${deg(todayDay)}deg)` }}>
                <circle className="cyc-ring-today" cx={C} cy={C - R0} r={6} />
              </g>
            )}
            <g className="cyc-needle" style={{ transform: `rotate(${deg(day)}deg)` }}>
              <line x1={C} x2={C} y1={C - radius(6) + 7} y2={C - R0} />
              <circle cx={C} cy={C - R0} r={17} />
              <text x={C} y={C - R0} style={{ transform: `rotate(${-deg(day)}deg)`, transformOrigin: `${C}px ${C - R0}px` }}>
                {label}
              </text>
            </g>
          </>
        )}
      </svg>
      <div className="cyc-stage-middle">{children}</div>
    </div>
  );
}
