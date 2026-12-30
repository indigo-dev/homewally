import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { TrafficLevel } from '../lib/roadRouting';
import { TRAFFIC_COLORS } from '../lib/mapTiles';
import type { Stretch } from './way';
import './track.css';

export const stretchColor = (level: TrafficLevel) => (level === 'none' ? 'var(--muted)' : TRAFFIC_COLORS[level]);

export function StripBar({ stretches, color }: { stretches: Stretch[]; color: (stretch: Stretch) => string | undefined }) {
  return (
    <span className="dep-strip-bar">
      {stretches.map((stretch) => (
        <span
          key={stretch.from}
          className={color(stretch) ? undefined : 'is-walk'}
          style={{ left: `${stretch.from * 100}%`, width: `${(stretch.to - stretch.from) * 100}%`, background: color(stretch) }}
        />
      ))}
    </span>
  );
}

const STEPS: Partial<Record<string, number>> = {
  ArrowRight: 0.02,
  ArrowUp: 0.02,
  ArrowLeft: -0.02,
  ArrowDown: -0.02,
  PageUp: 0.1,
  PageDown: -0.1,
};

/** The route laid out flat. Tap or drag anywhere: the point on the map follows. Looking changes nothing. */
export function RouteStrip({
  stretches,
  color,
  at,
  onMove,
  label,
  valueText,
  children,
}: {
  stretches: Stretch[];
  color: (stretch: Stretch) => string | undefined;
  /** 0 to 1 */
  at: number;
  onMove: (at: number) => void;
  label: string;
  valueText: string;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const move = (value: number) => onMove(Math.max(0, Math.min(1, value)));
  const follow = (e: PointerEvent) => {
    const box = bar.current?.getBoundingClientRect();
    if (box?.width) move((e.clientX - box.left) / box.width);
  };
  const release = (e: PointerEvent) => {
    if (pointer.current === e.pointerId) pointer.current = null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEPS[e.key];
    if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    move(step === undefined ? (e.key === 'End' ? 1 : 0) : at + step);
  };
  return (
    <div
      className="dep-strip"
      onPointerDown={(e) => {
        if (e.button !== 0 || pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        follow(e);
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) follow(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="dep-strip-run" ref={bar}>
        <StripBar stretches={stretches} color={color} />
        <span
          className="dep-strip-handle"
          style={{ left: `${at * 100}%` }}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(at * 100)}
          aria-valuetext={valueText}
          onKeyDown={onKeyDown}
        >
          {children}
        </span>
      </div>
    </div>
  );
}
