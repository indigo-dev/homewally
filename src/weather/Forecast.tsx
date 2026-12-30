import { useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { softly } from '../lib/transition';
import { dateFormat, dayKey } from '../lib/dates';
import { locale, t } from '../i18n';
import { WeatherSummary, detailTitle } from './WeatherSummary';
import { WEATHER_DETAILS, type WeatherDetail } from '../lib/weatherNav';
import { forecastWindow, localIso } from '../lib/weather';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import {
  SEVERITY_LABEL,
  activeAlerts,
  deg,
  describe,
  fmtTime,
  nowcast,
  type Alert,
  type Current,
  type Day,
  type Hour,
  type WeatherData,
} from '../lib/weather';
import { moodOf, sceneAt, sceneOf, type Scene } from '../lib/weatherScene';
import { SkyCanvas } from './SkyCanvas';
import type { SkyWindow } from './skyWindow';
import { AirTile, PrecipTile, QualityTile, SunTile, Timeline, UvTile, Week, WindTile, dayLabel } from './WeatherTiles';

/*
 * The weather module as a cockpit: everything important on one landscape screen.
 *   now      – a window on the sky of the selected hour, the next two hours of precipitation (15-minute nowcast), warnings
 *   timeline – hour by hour: temperature curve, precipitation bars, wind; tap an hour or drag
 *              through the day to select it; the window follows
 *   tiles    – wind, precipitation, air, sun, UV, air quality & pollen for the selected hour / day
 *   week     – seven days as columns; tap a day to select it
 */

const SEVERITY_ORDER = ['minor', 'moderate', 'severe', 'extreme'];
const num = (v: number, digits = 1) => v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const mm = (v: number) => `${num(v)} mm`;
interface ForecastProps {
  data: WeatherData;
  now: Date;
  stale: boolean;
  detail: WeatherDetail | null;
  onDetail: (view: WeatherDetail | null) => void;
}

export function Forecast({ data, now, stale, detail, onDetail }: ForecastProps) {
  const board = useRef<HTMLDivElement>(null);
  const [selectedDay, setDay] = useState<string | null>(null);
  const [selectedTime, setTime] = useState<string | null>(null);
  const hourKey = localIso(now).slice(0, 13);
  const window = useMemo(() => forecastWindow(data, hourKey, selectedDay, selectedTime), [data, hourKey, selectedDay, selectedTime]);
  const [dragging, setDragging] = useState(false);
  const sky = useRef<SkyWindow | null>(null);
  const scenes = useMemo(() => {
    if (!window) return [];
    const dayOf = (h: Hour) => window.days.find((d) => h.time.startsWith(d.date)) ?? window.day;
    return window.hours.map((h, i) =>
      window.rolling && i === 0 ? sceneOf(data.current, dayOf(h), now.getTime()) : sceneOf(h, dayOf(h), Date.parse(h.time)),
    );
  }, [window, data, now]);
  if (!window) return <div className="wx-empty">{t('weather.expired')}</div>;
  const { day, dayHours, hour, days, timelineDay, rolling, hours, isNow } = window;
  const today = hourKey.slice(0, 10);
  const when = isNow ? t('weather.now') : t('weather.hourDetail', { day: dayLabel(day.date, today), time: fmtTime(hour.time) });
  const at = isNow ? now : new Date(hour.time);
  const pickDay = (i: number) => {
    const next = days[i];
    if (!next) return;
    if (i === 0) board.current?.querySelectorAll('.wx-days,.wx-tl-scroll').forEach((el) => el.scrollTo({ left: 0 }));
    softly(
      () => {
        setDay(i === 0 ? null : next.date);
        setTime(null);
      },
      { dir: next.date > timelineDay.date ? 1 : -1, axis: 'x' },
    );
  };
  return (
    <div
      ref={board}
      className="wx-board"
      onKeyDown={(e) => {
        if (!(e.target instanceof HTMLButtonElement) || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        const row = e.target.closest('.wx-days,.wx-tl-grid');
        if (!row) return;
        e.preventDefault();
        const adjacent = e.key === 'ArrowRight' ? e.target.nextElementSibling : e.target.previousElementSibling;
        if (adjacent instanceof HTMLButtonElement) {
          adjacent.focus();
          adjacent.click();
        }
      }}
    >
      <NowCard
        data={data}
        now={now}
        day={day}
        reading={isNow ? data.current : hour}
        when={isNow ? null : when}
        at={at.getTime()}
        scene={scenes[hours.indexOf(hour)]}
        dragging={dragging}
        sky={sky}
        stale={stale}
        onNow={() => pickDay(0)}
      />
      <Week days={days} today={today} active={days.indexOf(day)} onPick={pickDay} showHead={false} />
      <Timeline
        selectedLabel={isNow ? undefined : when}
        hours={hours}
        selected={hour.time}
        onSelect={setTime}
        onScrub={(pos, done) => {
          setDragging(!done);
          setTime(hours[Math.round(pos)].time);
          const scene = done ? null : sceneAt(scenes, pos);
          if (scene) sky.current?.show(scene, true);
        }}
        isToday={rolling}
        today={today}
        day={timelineDay}
      />
      <div className="wx-tiles" role="group" aria-label={t('weather.valuesFor', { when })}>
        {WEATHER_DETAILS.map((kind) => (
          <WeatherSummary key={kind} kind={kind} data={data} hour={hour} day={day} hours={dayHours} at={at} onOpen={() => onDetail(kind)} />
        ))}
      </div>
      {detail && (
        <Modal label={detailTitle(detail)} onClose={() => onDetail(null)}>
          <div className="modal wx-detail">
            <div className="wx-detail-head">
              <strong>{when}</strong>
              <DetailClose onClose={() => onDetail(null)} />
            </div>
            {detail === 'wind' && <WindTile hour={hour} day={day} hours={dayHours} />}
            {detail === 'precip' && <PrecipTile hour={hour} day={day} hours={dayHours} />}
            {detail === 'air' && <AirTile hour={hour} data={data} />}
            {detail === 'sun' && <SunTile day={day} at={at} />}
            {detail === 'uv' && <UvTile hour={hour} day={day} data={data} />}
            {detail === 'quality' && <QualityTile data={data} hour={hour} day={day} />}
          </div>
        </Modal>
      )}
    </div>
  );
}

function DetailClose({ onClose }: { onClose: () => void }) {
  const close = useModalClose(onClose);
  return (
    <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}>
      <GlyphIcon name="wappClose" glyph="×" />
    </button>
  );
}

/* ------------------------------------------------------------------ now */

function NowCard({
  data,
  now,
  day,
  reading: cur,
  when,
  at,
  scene,
  dragging,
  sky,
  stale,
  onNow,
}: {
  stale: boolean;
  onNow: () => void;
  data: WeatherData;
  now: Date;
  day: Day;
  /** the present, or the hour chosen in the timeline */
  reading: Current | Hour;
  /** name of the chosen hour; null for now */
  when: string | null;
  at: number;
  scene: Scene;
  dragging: boolean;
  sky: RefObject<SkyWindow | null>;
}) {
  const [open, setOpen] = useState<Alert | null>(null);
  const alerts = activeAlerts(data, now).sort(
    (a, b) => SEVERITY_ORDER.indexOf(b.severity) - SEVERITY_ORDER.indexOf(a.severity) || a.onset.localeCompare(b.onset),
  );
  return (
    <section className={`wx-now sky-${moodOf(cur, cur.isDay, day, at)}`}>
      <SkyCanvas scene={scene} dragging={dragging} skyRef={sky} />
      <div className="wx-now-main">
        <div className="wx-now-read">
          <div className="wx-now-temp">
            {deg(cur.temp)}
            <button type="button" className={`wx-now-reset ${when ? 'back' : ''}`} onClick={onNow} aria-label={t('weather.toNow')}>
              {when && <GlyphIcon name="wappLeft" glyph="‹" />}
              {stale ? t('weather.stale') : t('weather.now')}
            </button>
          </div>
          {/* always there: the timeline must not move under the finger that drags it */}
          <div className="wx-now-when">{when ?? dayLabel(day.date, dayKey(now))}</div>
          <div className="wx-now-text">{describe(cur.code, cur.isDay).text}</div>
          <div className="wx-now-sub">
            <span>
              {t('weather.high')} {deg(day.max)}
            </span>
            <span>
              {t('weather.low')} {deg(day.min)}
            </span>
            <span>{t('weather.feels', { temp: deg(cur.feels) })}</span>
          </div>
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
