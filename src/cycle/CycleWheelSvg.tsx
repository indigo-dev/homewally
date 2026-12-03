import { t } from '../i18n';
import { PHASE_COLORS, type CycleSummary } from '../lib/cycle';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = Math.max(0.5, Math.min(359.5, endDeg - startDeg));
  const [x1, y1] = polarToCartesian(cx, cy, r, startDeg);
  const [x2, y2] = polarToCartesian(cx, cy, r, startDeg + span);
  const large = span > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Organic 360° 4-phase SVG cycle ring with current-day indicator orb. */
export function CycleWheelSvg({
  summary,
  showFertile,
  discreet,
  size = 228,
}: {
  summary: CycleSummary;
  showFertile: boolean;
  discreet: boolean;
  size?: number;
}) {
  const total = Math.max(20, summary.avgCycleLength);
  const periodLen = Math.min(total - 6, summary.avgPeriodLength);
  const ovDay = Math.max(periodLen + 2, total - 14);
  const gap = 3.2;

  const degPerDay = 360 / total;
  const pEnd = periodLen * degPerDay;
  const fertStart = Math.max(pEnd + gap, (ovDay - 3) * degPerDay);
  const fertEnd = Math.min(360 - gap, (ovDay + 2) * degPerDay);

  const cx = 110;
  const cy = 110;
  const r = 84;

  const curDay = summary.currentDay;
  const clampedDay = curDay ? ((curDay - 1) % total) + 1 : null;
  const markerAngle = clampedDay ? (clampedDay - 0.5) * degPerDay : null;
  const markerPos = markerAngle !== null ? polarToCartesian(cx, cy, r, markerAngle) : null;
  const activeColor = summary.phase ? PHASE_COLORS[summary.phase] : 'var(--accent)';

  return (
    <svg className="cyc-wheel-svg" width={size} height={size} viewBox="0 0 220 220" role="img" aria-label={t('titles.cycle')}>
      {/* Soft inner backdrop */}
      <circle cx={cx} cy={cy} r={r - 16} fill="currentColor" opacity="0.04" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth="14" opacity="0.08" />

      {/* Phase 1: Menstruation */}
      <path
        d={arcPath(cx, cy, r, gap / 2, Math.max(gap, pEnd - gap / 2))}
        fill="none"
        stroke={PHASE_COLORS.menstruation}
        strokeWidth="14"
        strokeLinecap="round"
        opacity="0.9"
      />

      {/* Phase 2: Follicular */}
      <path
        d={arcPath(cx, cy, r, pEnd + gap / 2, Math.max(pEnd + gap, fertStart - gap / 2))}
        fill="none"
        stroke={PHASE_COLORS.follicular}
        strokeWidth="14"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Phase 3: Ovulation / Fertile window */}
      <path
        d={arcPath(cx, cy, r, fertStart + gap / 2, Math.max(fertStart + gap, fertEnd - gap / 2))}
        fill="none"
        stroke={showFertile ? PHASE_COLORS.ovulation : PHASE_COLORS.follicular}
        strokeWidth="14"
        strokeLinecap="round"
        opacity={showFertile ? '0.92' : '0.72'}
      />

      {/* Phase 4: Luteal */}
      <path
        d={arcPath(cx, cy, r, fertEnd + gap / 2, 360 - gap / 2)}
        fill="none"
        stroke={PHASE_COLORS.luteal}
        strokeWidth="14"
        strokeLinecap="round"
        opacity="0.78"
      />

      {/* Current day marker orb */}
      {markerPos && (
        <g>
          <circle cx={markerPos[0]} cy={markerPos[1]} r="12" fill={activeColor} opacity="0.22" />
          <circle cx={markerPos[0]} cy={markerPos[1]} r="7" fill={activeColor} stroke="#ffffff" strokeWidth="2.5" />
        </g>
      )}

      {/* Center typography */}
      <text x={cx} y={cy - 18} textAnchor="middle" className="cyc-wheel-kicker">
        {curDay ? t('cycle.cycleDayLabel') : '🌸'}
      </text>
      <text x={cx} y={cy + 14} textAnchor="middle" className="cyc-wheel-day">
        {curDay ? `${curDay}` : '–'}
      </text>
      <text x={cx} y={cy + 34} textAnchor="middle" className="cyc-wheel-phase" fill={activeColor}>
        {summary.phase ? (discreet ? t('cycle.discreetActive') : t(`cycle.phases.${summary.phase}`)) : t('cycle.startHintShort')}
      </text>
    </svg>
  );
}
