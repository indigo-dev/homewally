import { useMemo } from 'react';
import { useStore } from '../../store';
import { clockLine } from '../../lib/clockLine';
import { dayKey, fmt, isoWeek } from '../../lib/dates';
import { SourceIcon } from '../../components/SourceIcon';
import { useSourceData } from '../../modules/dataSources';
import '../../modules/registerDataSources';
import { gradient, hhmm, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';

/** Today's appointments in the colours of the people, the time moves through them once a minute. */
function DayLine({ now }: { now: Date }) {
  const { events } = useDash();
  const { memberById } = useStore();
  const line = useMemo(() => clockLine(events, now), [events, now]);
  const people = (ids: string[]) => ids.flatMap((id) => memberById.get(id) ?? []);
  return (
    <div className="dw-day" role="img" aria-label={t('dashboard.dayLine', { n: line.blocks.length })}>
      <div className="dw-day-track" data-lanes={line.lanes}>
        <i className="dw-day-axis" />
        {line.blocks.map((b) => (
          <i
            key={b.key}
            className={`dw-day-block ${b.past ? 'past' : ''}`}
            data-lane={b.lane}
            style={{ left: `${b.left}%`, width: `${b.width}%`, background: gradient(people(b.memberIds)) }}
          />
        ))}
        <i className="dw-day-now" style={{ left: `${line.now}%` }} />
      </div>
      <div className="dw-day-ticks">
        {line.ticks.map((tick) => (
          <span key={tick.hour} style={{ left: `${tick.left}%` }}>
            {tick.hour}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ClockWidget({ size, widget, neighbours = '' }: WidgetProps) {
  const { marks } = useDash();
  const now = useMinute();
  const { data: weather, feed } = useSourceData('weather');
  const beside = (type: string) => neighbours.split(' ').includes(type);
  const m = marks.get(dayKey(now));
  // What a widget next to it already says is not repeated here.
  const special = m?.publicNames[0] ?? (beside('holidays') || beside('timetable') ? undefined : m?.schoolNames[0]);
  const cur = beside('weather') ? undefined : weather?.now;
  const small = size === 's';
  return (
    <div className={`dw-clock ${size} ${widget?.plain ? 'plain' : ''}`}>
      {!small && feed}
      <div className="dw-clock-top">
        <div className="dw-clock-time">{hhmm(now)}</div>
        <div className="dw-clock-side">
          <div className="dw-clock-day">{fmt(now, { weekday: 'long' })}</div>
          <div className="dw-clock-date">{fmt(now, { day: 'numeric', month: small ? 'short' : 'long' })}</div>
          {!small && (
            <div className="dw-clock-extra">
              {special ? <span className="dw-clock-special">{special}</span> : <span>{t('dashboard.week', { n: isoWeek(now) })}</span>}
              {cur && (
                <span>
                  <SourceIcon icon={cur.icon} /> {Math.round(cur.temp)}°
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      {!small && !widget?.plain && <DayLine now={now} />}
    </div>
  );
}
