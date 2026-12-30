import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import { fmtTime } from '../lib/dates';
import type { WalkStatus } from '../lib/departures';
import { placeRides, rideKey, trackSpan, trackTicks, type BoardRow } from './way';
import { Vehicle } from './Vehicle';
import './track.css';

export type TrackSurprise = 'dog' | 'ducks' | 'wink';

interface Props {
  rows: BoardRow[];
  walkMin: number;
  now: Date;
  /** First reachable ride: it sets the scale. */
  first?: BoardRow;
  /** The ride the big number belongs to */
  picked?: BoardRow;
  onPick?: (row: BoardRow) => void;
  /** Small and without controls, for widgets */
  compact?: boolean;
  /** No current data: the track stays, nothing rolls. */
  still?: boolean;
  surprise?: TrackSurprise | null;
}

/** Room a clock time needs from the middle of the door label, in pixels */
const DOOR_LABEL = 52;

function rideLabel({ dep, status }: BoardRow) {
  const values = { line: dep.line, direction: dep.direction, time: fmtTime(new Date(dep.when)) };
  const state: Partial<Record<WalkStatus, string>> = { cancelled: t('departures.cancelled'), missed: t('departures.missed') };
  const late = !dep.cancelled && dep.delayMin > 0 ? `+${dep.delayMin}` : undefined;
  return [t('departures.pickRide', values), late, state[status]].filter(Boolean).join(' · ');
}

/**
 * Vehicles roll towards the stop on the left. The front door stands where the walk begins, so the distance
 * between a vehicle and the door is the time left at home. Moves once a minute, never continuously.
 */
export function Track({ rows, walkMin, now, first, picked, onPick, compact, still, surprise }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const span = trackSpan(walkMin, first);
  const pickedKey = picked && rideKey(picked.dep);
  const items = still ? [] : placeRides(rows, now, span, { width, vehicle: compact ? 40 : 52, levels: compact ? 1 : 2 }, pickedKey);
  const chosen = items.find((item) => rideKey(item.row.dep) === pickedKey);
  const pos = (min: number) => `${(Math.max(0, Math.min(span, min)) / span) * 100}%`;
  const labelMin = width ? (DOOR_LABEL / width) * span : 0;
  const doorShare = walkMin / span;
  const levels = items.reduce((max, item) => Math.max(max, item.level + 1), 1);

  return (
    <div
      ref={ref}
      className={`dep-track ${compact ? 'is-compact' : ''} ${still ? 'is-still' : ''}`}
      style={{ '--dep-levels': levels } as CSSProperties}
      role={onPick ? 'group' : undefined}
      aria-label={onPick ? t('departures.trackLabel') : undefined}
      aria-hidden={onPick ? undefined : true}
    >
      <span className="dep-track-lanes">
        {items.map(({ row, at, planned, level }) => {
          const { dep, status } = row;
          const key = rideKey(dep);
          const style = { left: pos(at), '--dep-level': level } as CSSProperties;
          const className = `dep-ride st-${status} ${key === pickedKey ? 'is-picked' : ''}`;
          const body = (
            <>
              <Vehicle product={dep.product} line={dep.line} cancelled={dep.cancelled} awake={surprise === 'wink' && key === pickedKey} />
              {!compact && (dep.cancelled || dep.delayMin > 0) && (
                <span className={`dep-ride-tag ${dep.cancelled || dep.delayMin >= 3 ? 'is-late' : ''}`}>
                  {dep.cancelled ? t('departures.cancelled') : `+${dep.delayMin}`}
                </span>
              )}
            </>
          );
          return (
            <span key={key} className="dep-ride-slot">
              {planned !== undefined && !compact && (
                <span className="dep-ghost" style={{ left: pos(planned), '--dep-level': level } as CSSProperties} />
              )}
              {onPick && (status === 'ok' || status === 'goNow') ? (
                <button
                  type="button"
                  className={className}
                  style={style}
                  aria-label={rideLabel(row)}
                  aria-pressed={key === pickedKey}
                  onClick={() => onPick(row)}
                >
                  {body}
                </button>
              ) : (
                <span
                  className={className}
                  style={style}
                  role={onPick ? 'img' : undefined}
                  aria-label={onPick ? rideLabel(row) : undefined}
                >
                  {body}
                </span>
              )}
            </span>
          );
        })}
        {surprise === 'dog' && chosen && (
          <span className="dep-dog" style={{ left: pos(chosen.at) }} aria-hidden>
            🐕
          </span>
        )}
      </span>
      <span className="dep-rail" />
      <span className="dep-ground">
        <span className="dep-walk" style={{ width: pos(walkMin) }}>
          {surprise === 'ducks' && walkMin >= 4 && (
            <span className="dep-ducks" aria-hidden>
              🦆🐥🐥
            </span>
          )}
        </span>
        {chosen && <span className="dep-air" style={{ left: pos(walkMin), width: pos(Math.max(0, chosen.at - walkMin)) }} />}
        <svg
          className={`dep-door ${picked?.status === 'goNow' && !still ? 'is-open' : ''}`}
          style={{ left: pos(walkMin) }}
          viewBox="0 0 24 32"
          aria-hidden
          focusable="false"
        >
          <rect className="dep-door-frame" x="1" y="1" width="22" height="30" rx="3" />
          <g className="dep-door-leaf">
            <rect x="4" y="4" width="16" height="27" rx="1" />
            <circle cx="16.5" cy="18" r="1.5" />
          </g>
        </svg>
      </span>
      {!compact && (
        <span className="dep-ticks">
          <b style={{ left: pos(walkMin) }} className={doorShare * width < 30 ? 'at-start' : undefined}>
            {t('departures.frontDoor')}
          </b>
          {width > 0 &&
            trackTicks(now, span, [walkMin - labelMin, walkMin + labelMin * (doorShare * width < 30 ? 2 : 1)]).map(({ at, time }) => (
              <span key={time.getTime()} style={{ left: pos(at) }}>
                {fmtTime(time)}
              </span>
            ))}
        </span>
      )}
    </div>
  );
}
