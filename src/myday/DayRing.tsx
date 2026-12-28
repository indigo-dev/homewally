import { useMemo } from 'react';
import { t } from '../i18n';

interface DayRingProps {
  done: number;
  total: number;
  /** CSS color for the progress arc (harmonized person color or var(--accent)) */
  color?: string;
  /** Outer SVG diameter in px */
  size?: number;
  strokeWidth?: number;
  /** Compact mode hides the sublabel (used in small widgets) */
  compact?: boolean;
  /** Highlights a calm celebratory glow when all tasks are complete */
  celebrate?: boolean;
}

export function DayRing({
  done,
  total,
  color = 'var(--accent)',
  size = 132,
  strokeWidth = 10,
  compact = false,
  celebrate = false,
}: DayRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const allDone = total > 0 && done >= total;
  const dashOffset = useMemo(() => circumference * (1 - ratio), [circumference, ratio]);

  return (
    <div
      className={`myday-ring ${allDone ? 'is-complete' : ''} ${celebrate && allDone ? 'is-celebrate' : ''} ${compact ? 'is-compact' : ''}`}
      style={{
        width: size,
        height: size,
        ['--ring-color' as string]: color,
        ['--ring-stroke' as string]: `${strokeWidth}px`,
      }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.max(1, total)}
      aria-valuenow={done}
      aria-label={t('myday.ringAria', { done, total })}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="myday-ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={strokeWidth} fill="none" />
        <circle
          className="myday-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="myday-ring-center">
        {allDone ? (
          <span className="myday-ring-check" aria-hidden="true">
            ✓
          </span>
        ) : (
          <span className="myday-ring-num">
            {done}
            <span className="myday-ring-sep">/</span>
            {total}
          </span>
        )}
        {!compact && (
          <span className="myday-ring-sub">
            {total === 0 ? t('myday.ringEmpty') : allDone ? t('myday.ringAllDone') : t('myday.ringDoneLabel')}
          </span>
        )}
      </div>
    </div>
  );
}
