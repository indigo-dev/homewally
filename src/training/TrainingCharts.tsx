import { t } from '../i18n';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import type { WorkoutLog } from '../lib/training';

/** Animated SVG progress ring for weekly planned workouts (strictly `--accent`, per DESIGN_SYSTEM §6). */
export function WeekProgressRing({ done, total, size = 88 }: { done: number; total: number; size?: number }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, done / total) : done > 0 ? 1 : 0;
  const pctNum = Math.round(pct * 100);
  const offset = circ * (1 - pct);

  return (
    <svg className="trn-ring" width={size} height={size} viewBox="0 0 88 88" aria-hidden="true">
      <circle className="trn-ring-bg" cx="44" cy="44" r={r} />
      <circle className="trn-ring-fg" cx="44" cy="44" r={r} strokeDasharray={circ} strokeDashoffset={offset} />
      <text x="44" y={total > 0 ? '43' : '49'} textAnchor="middle" className="trn-ring-txt">
        {total > 0 ? `${done}/${total}` : `${done}`}
      </text>
      {total > 0 && (
        <text x="44" y="58" textAnchor="middle" className="trn-ring-pct">
          {pctNum}%
        </text>
      )}
    </svg>
  );
}

/** 12-week GitHub-style consistency heatmap with month headers, weekday labels, `--accent` steps, and minute legend. */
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

  // Month labels above the columns where each month first appears
  const monthLabels = weeks.map((col, wi) => {
    const m = col[0].date.getMonth();
    const prevM = wi > 0 ? weeks[wi - 1][0].date.getMonth() : -1;
    return m !== prevM ? fmt(col[0].date, { month: 'short' }) : '';
  });

  // Short weekday labels for Mon, Wed, Fri, Sun (rows 0, 2, 4, 6)
  const wdLabels = [0, 2, 4, 6].map((offset) => fmt(addDays(thisMonday, offset), { weekday: 'short' }));

  return (
    <div className="trn-heat-wrap">
      <div className="trn-heat-scroll">
        <div className="trn-heat-matrix">
          <div className="trn-heat-months" aria-hidden="true">
            <span className="trn-heat-wd-spacer" />
            {monthLabels.map((lbl, i) => (
              <span key={i} className="trn-heat-month">
                {lbl}
              </span>
            ))}
          </div>
          <div className="trn-heat-body">
            <div className="trn-heat-wds" aria-hidden="true">
              {wdLabels.map((label, i) => (
                <span key={i}>{label}</span>
              ))}
            </div>
            <div className="trn-heat-grid" role="img" aria-label={t('training.heatmapTitle')}>
              {weeks.map((col, wi) => (
                <div key={wi} className="trn-heat-col">
                  {col.map((cell) => (
                    <span
                      key={cell.ymd}
                      className={`trn-heat-cell lvl-${cell.lvl} ${cell.future ? 'future' : ''} ${cell.ymd === todayKey ? 'today' : ''}`}
                      title={`${fmt(cell.date, { day: 'numeric', month: 'short' })}: ${cell.mins > 0 ? t('training.minutes', { n: cell.mins }) : t('training.restDay')}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="trn-heat-legend">
        <div className="trn-heat-legend-items">
          <span className="trn-heat-leg-item">
            <span className="trn-heat-cell lvl-0" />
            <span>{t('training.heatRest')}</span>
          </span>
          <span className="trn-heat-leg-item">
            <span className="trn-heat-cell lvl-1" />
            <span>{t('training.heatLow')}</span>
          </span>
          <span className="trn-heat-leg-item">
            <span className="trn-heat-cell lvl-2" />
            <span>{t('training.heatMid')}</span>
          </span>
          <span className="trn-heat-leg-item">
            <span className="trn-heat-cell lvl-3" />
            <span>{t('training.heatHigh')}</span>
          </span>
        </div>
        <span className="muted small trn-heat-today-hint">{t('training.heatTodayHint')}</span>
      </div>
    </div>
  );
}
