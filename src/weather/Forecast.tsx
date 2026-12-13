import { useMemo, useState, type CSSProperties } from 'react';
import { softly } from '../lib/transition';
import { dateFormat, dayKey } from '../lib/dates';
import { locale, t } from '../i18n';
import { Modal } from '../components/Modal';
import { SEVERITY_LABEL, activeAlerts, deg, describe, fmtTime, nowcast, type Alert, type Day, type WeatherData } from '../lib/weather';
import { skyOf, weatherKey } from '../lib/weatherIcons';
import { WxIcon } from './WxIcon';
import { AirTile, PrecipTile, QualityTile, SunTile, Timeline, UvTile, Week, WindTile, dayLabel } from './WeatherTiles';

/*
 * The weather module as a cockpit: everything important on one landscape screen.
 *   now      – the sky right now, the next two hours of precipitation (15-minute nowcast), warnings
 *   timeline – hour by hour: temperature curve, precipitation bars, wind; tap an hour to select it
 *   tiles    – wind, precipitation, air, sun, UV, air quality & pollen for the selected hour / day
 *   week     – seven days as columns; tap a day to select it
 */

const SEVERITY_ORDER = ['minor', 'moderate', 'severe', 'extreme'];
const num = (v: number, digits = 1) => v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const mm = (v: number) => `${num(v)} mm`;
const hourOf = (iso: string) => Number(iso.slice(11, 13));

export function Forecast({ data, now }: { data: WeatherData; now: Date }) {
  const today = dayKey(now);
  const days = data.days.filter((d) => d.date >= today).slice(0, 7);
  const [dayIdx, setDayIdx] = useState(0);
  const [hourSel, setHourSel] = useState<string | null>(null);
  const day = days[dayIdx] ?? days[0];

  // today: the next 24 hours from now; another day: that whole day
  const hourKey = `${today}T${String(now.getHours()).padStart(2, '0')}`;
  const hours = useMemo(() => {
    if (dayIdx === 0) {
      const start = Math.max(
        0,
        data.hours.findIndex((h) => h.time.startsWith(hourKey)),
      );
      return data.hours.slice(start, start + 24);
    }
    return data.hours.filter((h) => h.time.startsWith(day.date));
  }, [data.hours, dayIdx, day.date, hourKey]);

  // default selection: now (today) or noon (other days)
  const fallback = dayIdx === 0 ? hours[0] : (hours.find((h) => hourOf(h.time) === 12) ?? hours[0]);
  const hour = hours.find((h) => h.time === hourSel) ?? fallback;
  const isNow = dayIdx === 0 && hour === hours[0];
  const pickDay = (i: number) => {
    if (i === dayIdx) return;
    softly(
      () => {
        setDayIdx(i);
        setHourSel(null);
      },
      { dir: i > dayIdx ? 1 : -1, axis: 'x' },
    );
  };

  const dayHours = useMemo(() => data.hours.filter((h) => h.time.startsWith(day.date)), [data.hours, day.date]);

  if (!day || !hour) return null;
  const when = isNow
    ? t('weather.now')
    : t('weather.hourDetail', { day: dayLabel(hour.time.slice(0, 10), today), time: fmtTime(hour.time) });

  return (
    <div className="wx-board">
      <NowCard data={data} now={now} today={days[0]} />
      <Timeline hours={hours} selected={hour.time} onSelect={setHourSel} isToday={dayIdx === 0} today={today} day={day} />
      <div className="wx-tiles" aria-label={t('weather.valuesFor', { when })}>
        <WindTile hour={hour} day={day} hours={dayHours} when={isNow ? null : when} />
        <PrecipTile hour={hour} day={day} hours={dayHours} when={isNow ? null : when} />
        <AirTile hour={hour} data={data} when={isNow ? null : when} />
        <SunTile day={day} at={isNow ? now : new Date(hour.time)} />
        <UvTile hour={hour} day={day} data={data} when={isNow ? null : when} />
        <QualityTile data={data} hour={hour} day={day} today={today} when={isNow ? null : when} />
      </div>
      <Week days={days} today={today} active={dayIdx} onPick={pickDay} />
    </div>
  );
}

/* ------------------------------------------------------------------ now */

function NowCard({ data, now, today }: { data: WeatherData; now: Date; today: Day | undefined }) {
  const cur = data.current;
  const [open, setOpen] = useState<Alert | null>(null);
  const alerts = activeAlerts(data, now).sort(
    (a, b) => SEVERITY_ORDER.indexOf(b.severity) - SEVERITY_ORDER.indexOf(a.severity) || a.onset.localeCompare(b.onset),
  );
  return (
    <section className={`wx-now sky-${skyOf(weatherKey(cur.code, cur.isDay))}`}>
      <div className="wx-now-main">
        <WxIcon code={cur.code} isDay={cur.isDay} className="wx-now-icon" />
        <div className="wx-now-read">
          <div className="wx-now-temp">{deg(cur.temp)}</div>
          <div className="wx-now-text">{describe(cur.code, cur.isDay).text}</div>
          {today && (
            <div className="wx-now-sub">
              <span>
                {t('weather.high')} {deg(today.max)}
              </span>
              <span>
                {t('weather.low')} {deg(today.min)}
              </span>
              <span>{t('weather.feels', { temp: deg(cur.feels) })}</span>
            </div>
          )}
        </div>
      </div>
      <NowcastStrip data={data} now={now} />
      {alerts.length > 0 && (
        <div className="wx-now-alerts">
          {alerts.map((a) => (
            <button key={a.id} className={`wx-alert-chip sev-${a.severity}`} onClick={() => setOpen(a)}>
              <span className="wx-alert-dot" aria-hidden />
              <span className="wx-alert-event">{a.event}</span>
              {a.expires && <span className="wx-alert-until">{t('weather.until', { time: alertTime(a.expires) })}</span>}
            </button>
          ))}
        </div>
      )}
      {open && (
        <Modal onClose={() => setOpen(null)} label={t('weather.alertsTitle')}>
          <div className="modal wx-alert-sheet">
            {alerts.map((a) => (
              <article key={a.id} className={`wx-alert-full sev-${a.severity} ${a.id === open.id ? 'on' : ''}`}>
                <span className="wx-alert-sev">{SEVERITY_LABEL[a.severity]}</span>
                <h3>{a.headline}</h3>
                <p className="muted small">
                  {a.expires
                    ? t('weather.alertFromTo', { from: alertTime(a.onset), to: alertTime(a.expires) })
                    : t('weather.alertFrom', { from: alertTime(a.onset) })}
                </p>
                <p>{a.description}</p>
                {a.instruction && <p className="muted">{a.instruction}</p>}
              </article>
            ))}
            <div className="wx-alert-sheet-foot">
              <button className="btn primary" onClick={() => setOpen(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

function NowcastStrip({ data, now }: { data: WeatherData; now: Date }) {
  const nc = nowcast(data.nowcast, now);
  if (!nc) {
    // outside the nowcast area: the chance of the next two hours
    const next = data.hours.filter((h) => h.time >= `${dayKey(now)}T${String(now.getHours()).padStart(2, '0')}`).slice(0, 2);
    const p = Math.max(0, ...next.map((h) => h.rainProb));
    return <div className="wx-nc wx-nc-plain">{p >= 10 ? t('weather.nowcast.hourly', { p }) : t('weather.nowcast.dry')}</div>;
  }
  const what = nc.snow ? t('weather.nowcast.snow') : t('weather.nowcast.rain');
  const text =
    nc.kind === 'dry'
      ? t('weather.nowcast.dry')
      : nc.kind === 'continues'
        ? t('weather.nowcast.continues', { what })
        : t(`weather.nowcast.${nc.kind}`, { what, time: fmtTime(nc.at!) });
  return (
    <div className={`wx-nc ${nc.kind === 'dry' ? 'dry' : 'wet'}`}>
      <div className="wx-nc-head">
        <span className="wx-nc-title">{t('weather.nowcast.title')}</span>
        <span className="wx-nc-text">
          {text}
          {nc.total > 0 && ` · ${mm(nc.total)}`}
        </span>
      </div>
      <div className="wx-nc-bars" aria-hidden>
        {nc.slots.map((q) => (
          <i
            key={q.time}
            className={q.snow > 0 ? 'snow' : q.rain >= 0.1 ? 'wet' : ''}
            style={{ '--v': Math.min(1, Math.max(q.rain, q.snow) / 1) } as CSSProperties}
          />
        ))}
      </div>
      <div className="wx-nc-axis" aria-hidden>
        <span>{t('weather.now')}</span>
        <span>{t('weather.nowcast.inHour')}</span>
        <span>{t('weather.nowcast.inTwo')}</span>
      </div>
    </div>
  );
}

function alertTime(iso: string) {
  return dateFormat({ weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
