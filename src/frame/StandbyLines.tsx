import { SourceIcon } from '../components/SourceIcon';
import { useMinute, useToday } from '../lib/clock';
import { addDays, dayKey, fmtTime } from '../lib/dates';
import { FromSource, type AgendaEntry } from '../modules/dataSources';
import { t } from '../i18n';

/* Lines next to the clock. Standby draws them itself from the data other Wapps offer. */

const deg = (n: number) => `${Math.round(n)}°`;

export function WeatherLine() {
  const today = dayKey(useToday());
  return (
    <FromSource kind="weather">
      {(w) => {
        const day = w?.days.find((d) => d.date === today);
        return (
          w?.now && (
            <div className="pf-weather">
              <SourceIcon icon={w.now.icon} className="pf-weather-i" />
              <span>{deg(w.now.temp)}</span>
              <small>
                {w.now.text}
                {day ? ` · ${deg(day.max)} / ${deg(day.min)}` : ''}
              </small>
            </div>
          )
        );
      }}
    </FromSource>
  );
}

const MAX_EVENTS = 5;

/** Today's remaining and tomorrow's entries. */
export function EventLines() {
  const today = useToday();
  return (
    <FromSource kind="events" from={today} days={2}>
      {(entries) => entries && <EventList entries={entries} today={today} />}
    </FromSource>
  );
}

function EventList({ entries, today }: { entries: AgendaEntry[]; today: Date }) {
  const now = useMinute();
  const tomorrow = addDays(today, 1);
  const first = entries.filter((e) => e.end > now && e.start < tomorrow).slice(0, MAX_EVENTS);
  const then = entries.filter((e) => e.start >= tomorrow).slice(0, MAX_EVENTS - first.length);
  const groups: [string, AgendaEntry[]][] = [
    [t('common.today'), first],
    [t('common.tomorrow'), then],
  ];
  if (!first.length && !then.length) return <div className="pf-events pf-events-none">{t('frame.noEvents')}</div>;
  return (
    <div className="pf-events">
      {groups
        .filter(([, list]) => list.length > 0)
        .map(([label, list]) => (
          <div key={label} className="pf-ev-group">
            <div className="pf-ev-label">{label}</div>
            {list.map((e) => (
              <div key={e.key} className="pf-ev">
                <i style={{ background: e.color }} />
                <span className="pf-ev-time">
                  {e.allDay ? t('frame.allDay') : e.start <= now && e.end > now ? t('dashboard.now') : fmtTime(e.start)}
                </span>
                <span className="pf-ev-title">{e.title}</span>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
