import { locale, t } from '../i18n';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import type { WeightEntry, WorkoutLog } from '../lib/training';

export function measurement(value: number) {
  return value.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Animated SVG progress ring for weekly planned workouts. */
export function WeekProgressRing({ done, total, size = 84 }: { done: number; total: number; size?: number }) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, done / total) : done > 0 ? 1 : 0;
  const offset = circ * (1 - pct);
  const complete = total > 0 && done >= total;

  return (
    <svg className={`trn-ring ${complete ? 'complete' : ''}`} width={size} height={size} viewBox="0 0 84 84" aria-hidden="true">
      <circle className="trn-ring-bg" cx="42" cy="42" r={r} />
      <circle className="trn-ring-fg" cx="42" cy="42" r={r} strokeDasharray={circ} strokeDashoffset={offset} />
      <text x="42" y="47" textAnchor="middle" className="trn-ring-txt">
        {total > 0 ? `${done}/${total}` : `${done}`}
      </text>
    </svg>
  );
}

/** 12-week GitHub-style consistency heatmap showing workout activity intensity per day. */
export function ConsistencyHeatmap({ logs, today }: { logs: WorkoutLog[]; today: Date }) {
  const thisMonday = startOfWeek(today, 1);
  const start = addDays(thisMonday, -11 * 7);
  const todayKey = dayKey(today);

  const minutesByDay = new Map<string, number>();
  for (const l of logs) {
    minutesByDay.set(l.date, (minutesByDay.get(l.date) ?? 0) + l.durationMin);
  }

  const weeks = Array.from({ length: 12 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      const ymd = dayKey(date);
      const mins = minutesByDay.get(ymd) ?? 0;
      const lvl = mins === 0 ? 0 : mins < 25 ? 1 : mins < 50 ? 2 : 3;
      return { date, ymd, mins, lvl, future: ymd > todayKey };
    }),
  );

  return (
    <div className="trn-heat-wrap">
      <div className="trn-heat-grid" role="img" aria-label={t('training.heatmapTitle')}>
        {weeks.map((col, wi) => (
          <div key={wi} className="trn-heat-col">
            {col.map((cell) => (
              <span
                key={cell.ymd}
                className={`trn-heat-cell lvl-${cell.lvl} ${cell.future ? 'future' : ''} ${cell.ymd === todayKey ? 'today' : ''}`}
                title={`${fmt(cell.date, { day: 'numeric', month: 'short' })}: ${cell.mins > 0 ? `${cell.mins} min` : '–'}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="trn-heat-legend">
        <span className="muted small">{t('training.heatLess')}</span>
        <span className="trn-heat-cell lvl-0" />
        <span className="trn-heat-cell lvl-1" />
        <span className="trn-heat-cell lvl-2" />
        <span className="trn-heat-cell lvl-3" />
        <span className="muted small">{t('training.heatMore')}</span>
      </div>
    </div>
  );
}

/** Smooth SVG line & area chart for weight history with optional dashed goal weight line. */
export function WeightTrendSvg({ weights, goalKg }: { weights: WeightEntry[]; goalKg?: number }) {
  const recent = weights.slice(-30);
  if (recent.length === 0) {
    return <p className="muted small">{t('training.weightEmpty')}</p>;
  }

  const W = 520;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vals = recent.map((w) => w.kg);
  if (goalKg !== undefined) vals.push(goalKg);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(2, rawMax - rawMin);
  const minY = Math.floor((rawMin - span * 0.15) * 10) / 10;
  const maxY = Math.ceil((rawMax + span * 0.15) * 10) / 10;

  const xOf = (i: number) => (recent.length === 1 ? padL + plotW / 2 : padL + (i / (recent.length - 1)) * plotW);
  const yOf = (kg: number) => padT + plotH - ((kg - minY) / (maxY - minY)) * plotH;

  const pts = recent.map((w, i) => ({ x: xOf(i), y: yOf(w.kg), ...w }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const goalY = goalKg !== undefined ? yOf(goalKg) : null;

  return (
    <svg className="trn-weight-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('training.weightChartTitle')}>
      <defs>
        <linearGradient id="trnWeightGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Horizontal reference lines */}
      {[minY, (minY + maxY) / 2, maxY].map((val, idx) => {
        const y = yOf(val);
        return (
          <g key={idx}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" opacity="0.1" />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="trn-axis-txt">
              {measurement(val)}
            </text>
          </g>
        );
      })}

      {/* Goal line */}
      {goalY !== null && (
        <g>
          <line x1={padL} y1={goalY} x2={W - padR} y2={goalY} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="5 4" />
          <text x={W - padR} y={goalY - 5} textAnchor="end" className="trn-goal-txt">
            🎯 {goalKg} kg
          </text>
        </g>
      )}

      {/* Area + Line */}
      {areaPath && <path d={areaPath} fill="url(#trnWeightGrad)" />}
      {pts.length > 1 && (
        <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {/* Data points */}
      {pts.map((p, i) => (
        <g key={`${p.date}-${i}`}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
          {(i === 0 || i === pts.length - 1) && (
            <text x={p.x} y={H - 8} textAnchor={i === 0 ? 'start' : 'end'} className="trn-axis-txt">
              {fmt(new Date(`${p.date}T12:00:00`), { day: 'numeric', month: 'short' })}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Smooth SVG line & area chart for optional body fat % history with optional dashed goal line. */
export function BodyFatTrendSvg({ weights, goalPct }: { weights: WeightEntry[]; goalPct?: number }) {
  const recent = weights.filter((w): w is WeightEntry & { bodyFatPct: number } => typeof w.bodyFatPct === 'number').slice(-30);
  if (recent.length === 0) {
    return <p className="muted small">{t('training.bodyFatEmpty')}</p>;
  }

  const W = 520;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vals = recent.map((w) => w.bodyFatPct);
  if (goalPct !== undefined) vals.push(goalPct);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(2, rawMax - rawMin);
  const minY = Math.max(0, Math.floor((rawMin - span * 0.15) * 10) / 10);
  const maxY = Math.ceil((rawMax + span * 0.15) * 10) / 10;

  const xOf = (i: number) => (recent.length === 1 ? padL + plotW / 2 : padL + (i / (recent.length - 1)) * plotW);
  const yOf = (pct: number) => padT + plotH - ((pct - minY) / (maxY - minY)) * plotH;

  const pts = recent.map((w, i) => ({ x: xOf(i), y: yOf(w.bodyFatPct), ...w }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const goalY = goalPct !== undefined ? yOf(goalPct) : null;

  return (
    <svg className="trn-weight-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('training.bodyFatChartTitle')}>
      <defs>
        <linearGradient id="trnBodyFatGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {[minY, (minY + maxY) / 2, maxY].map((val, idx) => {
        const y = yOf(val);
        return (
          <g key={idx}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" opacity="0.1" />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="trn-axis-txt">
              {measurement(val)}%
            </text>
          </g>
        );
      })}

      {goalY !== null && (
        <g>
          <line x1={padL} y1={goalY} x2={W - padR} y2={goalY} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="5 4" />
          <text x={W - padR} y={goalY - 5} textAnchor="end" className="trn-goal-txt">
            🎯 {goalPct} %
          </text>
        </g>
      )}

      {areaPath && <path d={areaPath} fill="url(#trnBodyFatGrad)" />}
      {pts.length > 1 && (
        <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {pts.map((p, i) => (
        <g key={`${p.date}-${i}`}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
          {(i === 0 || i === pts.length - 1) && (
            <text x={p.x} y={H - 8} textAnchor={i === 0 ? 'start' : 'end'} className="trn-axis-txt">
              {fmt(new Date(`${p.date}T12:00:00`), { day: 'numeric', month: 'short' })}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
