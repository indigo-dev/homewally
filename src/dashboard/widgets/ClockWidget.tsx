import { dayKey, fmt, isoWeek } from '../../lib/dates';

import { canShowWeather, deg, describe, useHomeWeather, weatherIsStale } from '../../lib/weather';
import { hhmm, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';

export function ClockWidget({ size }: WidgetProps) {
  const { marks } = useDash();
  const now = useMinute();
  const { data } = useHomeWeather();
  const today = dayKey(now);
  const m = marks.get(today);
  const special = m?.publicNames[0] ?? m?.schoolNames[0];
  const freshData = data && canShowWeather(data, today) && !weatherIsStale(data, now) ? data : null;
  const cur = freshData && describe(freshData.current.code, freshData.current.isDay);
  return (
    <div className={`dw-clock ${size}`}>
      <div className="dw-clock-time">{hhmm(now)}</div>
      <div className="dw-clock-day">{fmt(now, { weekday: 'long' })}</div>
      <div className="dw-clock-date">
        {fmt(now, size === 's' ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' })}
        {size !== 's' && <span className="dw-clock-kw"> · {t('dashboard.week', { n: isoWeek(now) })}</span>}
      </div>
      {size !== 's' && (special || cur) && (
        <div className="dw-clock-extra">
          {cur && freshData && (
            <span>
              {cur.icon} {deg(freshData.current.temp)}
            </span>
          )}
          {special && <span className="dw-clock-special">🎉 {special}</span>}
        </div>
      )}
    </div>
  );
}
