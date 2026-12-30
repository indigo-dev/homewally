import { dayKey, fmt, isoWeek } from '../../lib/dates';
import { SourceIcon } from '../../components/SourceIcon';
import { useSourceData } from '../../modules/dataSources';
import '../../modules/registerDataSources';
import { hhmm, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';

export function ClockWidget({ size }: WidgetProps) {
  const { marks } = useDash();
  const now = useMinute();
  const { data: weather, feed } = useSourceData('weather');
  const today = dayKey(now);
  const m = marks.get(today);
  const special = m?.publicNames[0] ?? m?.schoolNames[0];
  const cur = weather?.now;
  return (
    <div className={`dw-clock ${size}`}>
      {size !== 's' && feed}
      <div className="dw-clock-time">{hhmm(now)}</div>
      <div className="dw-clock-day">{fmt(now, { weekday: 'long' })}</div>
      <div className="dw-clock-date">
        {fmt(now, size === 's' ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' })}
        {size !== 's' && <span className="dw-clock-kw"> · {t('dashboard.week', { n: isoWeek(now) })}</span>}
      </div>
      {size !== 's' && (special || cur) && (
        <div className="dw-clock-extra">
          {cur && (
            <span>
              <SourceIcon icon={cur.icon} /> {Math.round(cur.temp)}°
            </span>
          )}
          {special && <span className="dw-clock-special">🎉 {special}</span>}
        </div>
      )}
    </div>
  );
}
