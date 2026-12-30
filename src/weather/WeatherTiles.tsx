import { useStrip } from './useStrip';
import { useScrub } from './useScrub';
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { dayKey, fmt, hourLabel } from '../lib/dates';
import { locale, t } from '../i18n';
import {
  POLLEN_TYPES,
  airAt,
  aqiLevel,
  beaufort,
  deg,
  describe,
  fmtTime,
  pollenLabel,
  pollenLevel,
  pressureTrend,
  protectionWindow,
  uvLevel,
  type Day,
  type Hour,
  type WeatherData,
} from '../lib/weather';
import { WxIcon } from './WxIcon';

/*
 * Reusable Weather Cockpit panels (tiles, hourly timeline, 7-day forecast).
 * Shared 1:1 between the Weather module (`Forecast.tsx`) and the Dashboard Weather Cockpit widgets.
 */

const compass = (d: number) => t('weather.dirs').split(',')[Math.round(d / 45) % 8];
const num = (v: number, digits = 1) => v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const mm = (v: number) => `${num(v)} mm`;
const hours1 = (seconds: number) => num(seconds / 3600);
const hourOf = (iso: string) => Number(iso.slice(11, 13));

export function dayLabel(date: string, today: string, long = false) {
  if (date === today) return t('common.today');
  const tomorrow = new Date(`${today}T12:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (dayKey(tomorrow) === date) return t('common.tomorrow');
  return fmt(new Date(`${date}T12:00`), long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric' });
}

/* ------------------------------------------------------------------ hour by hour */

/** smooth path through the points (Catmull-Rom as cubic Béziers) */
function smooth(pts: [number, number][]): string {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Puts the handle on the curve, also between two hours. */
function placeKnob(knob: HTMLElement | null, curve: SVGPathElement | null, pos: number, count: number) {
  if (!knob || !curve || !count) return;
  const x = pos + 0.5;
  let from = 0;
  let to = curve.getTotalLength();
  for (let i = 0; i < 14; i++) {
    const mid = (from + to) / 2;
    if (curve.getPointAtLength(mid).x < x) from = mid;
    else to = mid;
  }
  knob.style.left = `${(x / count) * 100}%`;
  knob.style.top = `${curve.getPointAtLength(to).y}%`;
}

/** precipitation of an hour → bar height 0…1 (2 mm/h fills the bar) */
const rainHeight = (h: Hour) => (h.rain + h.snow > 0 ? Math.min(1, 0.12 + (h.rain + h.snow) / 2) : 0);

export function Timeline({
  hours,
  selected,
  onSelect,
  onScrub,
  isToday,
  today,
  day,
  interactive = true,
  showHint = true,
  showHead = true,
  autoScroll = true,
  selectedLabel,
}: {
  hours: Hour[];
  selected?: string | null;
  onSelect?: (time: string) => void;
  /** Dragging through the hours: position in hours from the first one, `done` when the finger lets go. */
  onScrub?: (pos: number, done: boolean) => void;
  isToday: boolean;
  today: string;
  day: Day;
  interactive?: boolean;
  showHint?: boolean;
  showHead?: boolean;
  autoScroll?: boolean;
  selectedLabel?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const curve = useRef<SVGPathElement>(null);
  const knob = useRef<HTMLElement>(null);
  const chosen = hours.findIndex((h) => h.time === selected);
  const { ref, edges, arrow } = useStrip(
    interactive && autoScroll && !dragging ? hours.findIndex((h) => h.time === selected) : -1,
    'hours',
    hours.length,
  );
  const gradId = `wx-tl-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const temps = hours.map((h) => h.temp);
  const lo = temps.length ? Math.min(...temps) : 0;
  const hi = temps.length ? Math.max(...temps) : 10;
  const span = Math.max(4, hi - lo);
  // 0 = top, 100 = bottom of the curve area; leave room above for the labels
  const y = (v: number) => 22 + (1 - (v - lo) / span) * 64;
  const pts = hours.map((h, i) => [i + 0.5, y(h.temp)] as [number, number]);
  const line = smooth(pts);
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]},100 L${pts[0][0]},100 Z` : '';
  const wide = useScrub(
    ref,
    hours.length,
    onScrub &&
      ((pos, done) => {
        setDragging(!done);
        if (!done) placeKnob(knob.current, curve.current, pos, hours.length);
        onScrub(pos, done);
      }),
  );
  useLayoutEffect(() => {
    if (!dragging && chosen >= 0) placeKnob(knob.current, curve.current, chosen, hours.length);
  }, [dragging, chosen, line, hours.length]);
  // label every hour when there is room, otherwise every second (CSS hides the odd ones)
  const maxI = temps.indexOf(hi);
  const minI = temps.indexOf(lo);

  return (
    <section className="wx-tl">
      {showHead && (
        <header className="wx-tl-head">
          <h3 className="wx-h" aria-live="polite">
            {selectedLabel
              ? t('weather.hourlyDay', { day: selectedLabel })
              : isToday
                ? t('weather.hourly')
                : t('weather.hourlyDay', { day: dayLabel(day.date, today, true) })}
          </h3>
          {showHint && <span className="wx-tl-hint">{t(onScrub ? 'weather.dragHint' : 'weather.tapHint')}</span>}
          {interactive && !!edges && (
            <span className="wx-tl-steps">
              {arrow(-1)}
              {arrow(1)}
            </span>
          )}
        </header>
      )}
      <div className={`wx-tl-scroll ${onScrub ? 'can-scrub' : ''} ${wide ? 'wide' : ''} ${dragging ? 'dragging' : ''}`} ref={ref}>
        <div className="wx-tl-grid" style={{ '--n': hours.length } as CSSProperties}>
          <svg className="wx-tl-curve" viewBox={`0 0 ${Math.max(1, hours.length)} 100`} preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="wx-tl-fill-a" />
                <stop offset="1" className="wx-tl-fill-b" />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${gradId})`} />
            <path ref={curve} d={line} className="wx-tl-line" />
          </svg>
          {onScrub && (
            <span className="wx-tl-track" aria-hidden>
              <i ref={knob} className="wx-tl-knob" />
            </span>
          )}
          {hours.map((h, i) => {
            const hh = hourOf(h.time);
            const label = isToday && i === 0 ? t('weather.now') : hh === 0 ? fmt(new Date(h.time), { weekday: 'short' }) : hourLabel(hh);
            const prob = h.rainProb;
            const isSelected = selected != null && h.time === selected;
            const cls = `wx-tl-col ${isSelected ? 'on' : ''} ${h.isDay ? '' : 'night'} ${i % 2 ? 'odd' : ''} ${
              i === maxI || i === minI ? 'ext' : ''
            }`;
            const style = { '--y': `${y(h.temp)}%`, '--r': rainHeight(h), '--p': Math.max(0.25, prob / 100) } as CSSProperties;
            const inner = (
              <>
                <span className="wx-tl-time">{label}</span>
                <WxIcon code={h.code} isDay={h.isDay} className="wx-tl-icon" title="" />
                <span className="wx-tl-chart">
                  <span className="wx-tl-temp">{deg(h.temp)}</span>
                  <span className="wx-tl-dot" />
                </span>
                <span className="wx-tl-rain">
                  <i className={h.snow > 0 ? 'snow' : ''} />
                </span>
                <span className="wx-tl-prob">{prob >= 10 ? `${prob}%` : ''}</span>
                <span className="wx-tl-wind" title={`${compass(h.windDir)} ${Math.round(h.wind)} km/h`}>
                  <span className="wx-tl-arrow" style={{ transform: `rotate(${h.windDir + 180}deg)` }} aria-hidden>
                    ↑
                  </span>
                  {Math.round(h.wind)}
                </span>
              </>
            );
            if (!interactive || !onSelect) {
              return (
                <div key={h.time} className={cls} style={style}>
                  {inner}
                </div>
              );
            }
            return (
              <button
                key={h.time}
                className={cls}
                style={style}
                aria-pressed={isSelected}
                aria-label={`${fmtTime(h.time)}: ${describe(h.code, h.isDay).text}, ${deg(h.temp)}`}
                onClick={() => onSelect(h.time)}
              >
                {inner}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ tiles */

function Tile({ kind, title, when, children }: { kind: string; title: string; when?: string | null; children: ReactNode }) {
  return (
    <section className={`wx-tile wx-tile-${kind}`}>
      <header className="wx-tile-head">
        <h3>{title}</h3>
        {when && <span className="wx-tile-when">{when}</span>}
      </header>
      {children}
    </section>
  );
}

interface DayBucket {
  startHour: number;
  label: string;
  windMax: number;
  gustsMax: number;
  rainSum: number;
  snowSum: number;
  rainProbMax: number;
  uvMax: number;
  active: boolean;
}

/** Groups a day's hourly points into fixed hour slots (e.g. 8×3 h or 8×2 h daytime) for compact tile charts. */
export function bucketDayHours(hours: Hour[], selectedTime: string, slots: number[], step: number): DayBucket[] {
  const selHour = hourOf(selectedTime);
  const byHour = new Map<number, Hour>();
  for (const h of hours) byHour.set(hourOf(h.time), h);
  return slots.map((start) => {
    let windMax = 0;
    let gustsMax = 0;
    let rainSum = 0;
    let snowSum = 0;
    let rainProbMax = 0;
    let uvMax = 0;
    let active = false;
    for (let h = start; h < start + step; h++) {
      const pt = byHour.get(h);
      if (!pt) continue;
      if (pt.wind > windMax) windMax = pt.wind;
      if (pt.gusts > gustsMax) gustsMax = pt.gusts;
      rainSum += pt.rain;
      snowSum += pt.snow;
      if (pt.rainProb > rainProbMax) rainProbMax = pt.rainProb;
      if (pt.uv > uvMax) uvMax = pt.uv;
      if (h === selHour) active = true;
    }
    return {
      startHour: start,
      label: String(start).padStart(2, '0'),
      windMax,
      gustsMax,
      rainSum,
      snowSum,
      rainProbMax,
      uvMax,
      active,
    };
  });
}

const SLOTS_3H = [0, 3, 6, 9, 12, 15, 18, 21];
const SLOTS_UV = [6, 8, 10, 12, 14, 16, 18, 20];

function airFeelKey(humidity: number, dewPoint: number): 'dry' | 'pleasant' | 'humid' | 'muggy' {
  if (dewPoint >= 17) return 'muggy';
  if (humidity < 35) return 'dry';
  if (humidity >= 75 || dewPoint >= 14) return 'humid';
  return 'pleasant';
}

function pressureStateKey(hpa: number): 'low' | 'normal' | 'high' {
  if (hpa < 1005) return 'low';
  if (hpa > 1022) return 'high';
  return 'normal';
}

export function WindTile({ hour, day, hours, when = null }: { hour: Hour; day: Day; hours?: Hour[]; when?: string | null }) {
  const b = beaufort(hour.wind);
  const buckets = hours && hours.length > 0 ? bucketDayHours(hours, hour.time, SLOTS_3H, 3) : [];
  const scaleMax = Math.max(25, day.gustsMax, ...buckets.map((x) => x.gustsMax));
  return (
    <Tile kind="wind" title={t('weather.wind')} when={when}>
      <div className="wx-wind">
        <div className="wx-wind-badge" aria-hidden>
          <svg className="wx-wind-arrow-svg" viewBox="0 0 36 36">
            <g transform={`rotate(${hour.windDir + 180} 18 18)`}>
              <path d="M18 6 L24 23 L18 19.5 L12 23 Z" className="wx-compass-arrow" />
              <line x1="18" y1="19.5" x2="18" y2="30" className="wx-compass-tail" />
            </g>
          </svg>
          <span className="wx-wind-badge-dir">{compass(hour.windDir)}</span>
        </div>
        <div className="wx-wind-read">
          <div className="wx-big">
            {Math.round(hour.wind)}
            <small> km/h</small>
          </div>
          <div className="wx-tile-line">
            {t('weather.windFrom', { dir: compass(hour.windDir) })} · {t('weather.gustsShort', { v: Math.round(hour.gusts) })}
          </div>
          <div className="wx-tile-line muted">
            {t('weather.bft', { n: b.bft })} · {b.label}
          </div>
        </div>
      </div>
      {buckets.length > 0 && (
        <div className="wx-tile-viz" aria-hidden>
          <div className="wx-viz-head">
            <span>{t('weather.dayTrend')}</span>
            <span>{Math.round(scaleMax)} km/h</span>
          </div>
          <div className="wx-mini-bars wx-mini-bars-wind">
            {buckets.map((bk) => {
              const windPct = Math.max(6, Math.round((bk.windMax / scaleMax) * 100));
              const gustPct = Math.max(windPct, Math.round((bk.gustsMax / scaleMax) * 100));
              return (
                <div key={bk.startHour} className={`wx-mini-col ${bk.active ? 'on' : ''}`}>
                  <span className="wx-mini-track">
                    <i className="wx-mini-gust" style={{ height: `${gustPct}%` }} />
                    <i className="wx-mini-bar" style={{ height: `${windPct}%` }} />
                  </span>
                  <span className="wx-mini-lbl">{bk.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="wx-tile-foot">
        {t('weather.dayMaxWind', { v: Math.round(day.windMax), g: Math.round(day.gustsMax) })} ·{' '}
        {t('weather.dominantDir', { dir: compass(day.windDir) })}
      </p>
    </Tile>
  );
}

export function PrecipTile({ hour, day, hours, when = null }: { hour: Hour; day: Day; hours?: Hour[]; when?: string | null }) {
  const n = Math.round(day.rainHours);
  const buckets = hours && hours.length > 0 ? bucketDayHours(hours, hour.time, SLOTS_3H, 3) : [];
  const maxSlot = Math.max(1, ...buckets.map((bk) => bk.rainSum + bk.snowSum));
  const peakHour = hours?.reduce<Hour | null>((best, h) => {
    const amt = h.rain + h.snow;
    if (amt <= 0) return best;
    return !best || amt > best.rain + best.snow ? h : best;
  }, null);
  return (
    <Tile kind="precip" title={t('weather.precipitation')} when={when}>
      <div className="wx-big">
        {num(day.rainSum)}
        <small> mm</small>
        <span className={`wx-lvl ${day.rainProb >= 60 ? 'wx-lvl-rain' : ''}`}>{day.rainProb} %</span>
      </div>
      <div className="wx-tile-line muted">
        {t('weather.rainHours', { n })}
        {day.snowSum > 0 && ` · ${t('weather.snowSum', { cm: num(day.snowSum) })}`}
      </div>
      {buckets.length > 0 && (
        <div className="wx-tile-viz" aria-hidden>
          <div className="wx-viz-head">
            <span>{t('weather.dayTrend')}</span>
            <span>{peakHour ? t('weather.peakHour', { time: fmtTime(peakHour.time) }) : t('weather.rainProb', { p: day.rainProb })}</span>
          </div>
          <div className="wx-mini-bars wx-mini-bars-precip">
            {buckets.map((bk) => {
              const total = bk.rainSum + bk.snowSum;
              const pct = total > 0 ? Math.max(14, Math.round((total / maxSlot) * 100)) : bk.rainProbMax >= 20 ? 10 : 4;
              return (
                <div key={bk.startHour} className={`wx-mini-col ${bk.active ? 'on' : ''}`}>
                  <span className="wx-mini-val">{bk.rainProbMax >= 20 ? `${bk.rainProbMax}%` : ''}</span>
                  <span className="wx-mini-track">
                    <i
                      className={`wx-mini-bar ${bk.snowSum > 0 ? 'snow' : ''} ${total <= 0 ? 'hint' : ''}`}
                      style={{ height: `${pct}%` }}
                    />
                  </span>
                  <span className="wx-mini-lbl">{bk.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="wx-tile-foot">{t('weather.hourRain', { time: fmtTime(hour.time), p: hour.rainProb, mm: mm(hour.rain + hour.snow) })}</p>
    </Tile>
  );
}

export function AirTile({ hour, data, when = null }: { hour: Hour; data: WeatherData; when?: string | null }) {
  const trend = pressureTrend(data.hours, hour.time);
  const km = hour.visibility / 1000;
  const feel = airFeelKey(hour.humidity, hour.dewPoint);
  const pState = pressureStateKey(hour.pressure);
  const visPct = Math.min(100, Math.round((km / 24) * 100));
  return (
    <Tile kind="air" title={t('weather.atmosphere')} when={when}>
      <dl className="wx-stats wx-stats-cards">
        <div className="wx-stat-card">
          <dt>{t('weather.humidity')}</dt>
          <dd>{Math.round(hour.humidity)} %</dd>
          <span className="wx-meter" aria-hidden>
            <i style={{ width: `${Math.min(100, Math.round(hour.humidity))}%` }} />
          </span>
        </div>
        <div className="wx-stat-card">
          <dt>{t('weather.dewPoint')}</dt>
          <dd>{deg(hour.dewPoint)}</dd>
          <span className="wx-stat-sub">{t(`weather.airFeel.${feel}`)}</span>
        </div>
        <div className="wx-stat-card">
          <dt>{t('weather.pressure')}</dt>
          <dd>
            {Math.round(hour.pressure)}
            <small> hPa</small>
            {trend && (
              <span className={`wx-trend ${trend}`} title={t(`weather.trend.${trend}`)}>
                {trend === 'rising' ? '↗' : trend === 'falling' ? '↘' : '→'}
              </span>
            )}
          </dd>
          <span className="wx-stat-sub">{t(`weather.pressureState.${pState}`)}</span>
        </div>
        <div className="wx-stat-card">
          <dt>{t('weather.visibility')}</dt>
          <dd>
            {km >= 10 ? Math.round(km) : num(km)}
            <small> km</small>
          </dd>
          <span className="wx-meter" aria-hidden>
            <i style={{ width: `${visPct}%` }} />
          </span>
        </div>
      </dl>
      <div className="wx-tile-viz wx-air-cloud" aria-hidden>
        <div className="wx-viz-head">
          <span>{t('weather.clouds')}</span>
          <span>{Math.round(hour.cloud)} %</span>
        </div>
        <span className="wx-meter wx-meter-lg">
          <i style={{ width: `${Math.min(100, Math.round(hour.cloud))}%` }} />
        </span>
      </div>
      <p className="wx-tile-foot">
        {km < 1 ? t('weather.fogHint') : `${t('weather.clouds')} ${Math.round(hour.cloud)} %`}
        {trend && ` · ${t('weather.pressure')} ${t(`weather.trend.${trend}`)}`}
      </p>
    </Tile>
  );
}

export function SunTile({ day, at }: { day: Day; at: Date }) {
  const rise = new Date(day.sunrise).getTime();
  const set = new Date(day.sunset).getTime();
  const len = Math.max(1, set - rise);
  const p = Math.min(1, Math.max(0, (at.getTime() - rise) / len));
  const isSameDay = dayKey(at) === day.date;
  const up = at.getTime() > rise && at.getTime() < set && isSameDay;
  const noonDate = new Date(rise + len / 2);
  const noonIso = `${day.date}T${String(noonDate.getHours()).padStart(2, '0')}:${String(noonDate.getMinutes()).padStart(2, '0')}`;
  const dayH = Math.floor(day.daylight / 3600);
  const dayM = String(Math.round((day.daylight % 3600) / 60)).padStart(2, '0');
  const sunShare = day.daylight > 0 ? Math.min(100, Math.round((day.sunshine / day.daylight) * 100)) : 0;
  const remSec = up ? Math.max(0, Math.round((set - at.getTime()) / 1000)) : 0;
  const remH = Math.floor(remSec / 3600);
  const remM = String(Math.floor((remSec % 3600) / 60)).padStart(2, '0');
  const statusPill = up
    ? t('weather.daylightLeft', { h: remH, m: remM })
    : isSameDay
      ? at.getTime() < rise
        ? t('weather.beforeSunrise')
        : t('weather.afterSunset')
      : t('weather.sunshine', { h: hours1(day.sunshine) });
  return (
    <Tile kind="sun" title={t('weather.sun')}>
      <div className="wx-big">
        {dayH}:{dayM}
        <small> h</small>
        <span className="wx-lvl wx-lvl-sun">{statusPill}</span>
      </div>
      <div className="wx-tile-viz wx-sun-viz">
        <div
          className="wx-sun-linear"
          role="img"
          aria-label={t('weather.sunLabel', { rise: fmtTime(day.sunrise), set: fmtTime(day.sunset) })}
        >
          <div className="wx-sun-bar">
            <span className="wx-sun-bar-fill" style={{ width: `${up ? Math.round(p * 100) : at.getTime() >= set ? 100 : 0}%` }} />
            {up && <span className="wx-sun-bar-dot" style={{ left: `${Math.round(p * 100)}%` }} />}
          </div>
        </div>
        <div className="wx-sun-times">
          <span>
            <small>{t('weather.sunrise')}</small>
            {fmtTime(day.sunrise)}
          </span>
          <span className="wx-sun-noon">
            <small>{t('weather.solarNoon')}</small>
            {fmtTime(noonIso)}
          </span>
          <span>
            <small>{t('weather.sunset')}</small>
            {fmtTime(day.sunset)}
          </span>
        </div>
        <div className="wx-sun-share" aria-hidden>
          <div className="wx-viz-head">
            <span>{t('weather.sunShare')}</span>
            <span>
              {hours1(day.sunshine)} h · {sunShare} %
            </span>
          </div>
          <span className="wx-meter wx-meter-sun">
            <i style={{ width: `${sunShare}%` }} />
          </span>
        </div>
      </div>
      <p className="wx-tile-foot">
        {t('weather.sunshine', { h: hours1(day.sunshine) })} · {t('weather.daylightShort', { h: dayH, m: dayM })}
      </p>
    </Tile>
  );
}

export function UvTile({ hour, day, data, when = null }: { hour: Hour; day: Day; data: WeatherData; when?: string | null }) {
  const lvl = uvLevel(hour.uv);
  const dayLvl = uvLevel(day.uvMax);
  const protect = protectionWindow(data.hours, day.date);
  const dayHours = data.hours.filter((h) => h.time.startsWith(day.date));
  const buckets = bucketDayHours(dayHours, hour.time, SLOTS_UV, 2);
  const peak = dayHours.reduce<Hour | null>((best, h) => (h.uv > (best?.uv ?? 0) ? h : best), null);
  const uvScale = Math.max(6, day.uvMax);
  return (
    <Tile kind="uv" title={t('weather.uvIndex')} when={when}>
      <div className="wx-big">
        {Math.round(hour.uv)} <span className={`wx-lvl lvl-${lvl.level}`}>{lvl.label}</span>
      </div>
      <div className="wx-uvbar" aria-hidden>
        <span style={{ left: `${Math.min(100, (hour.uv / 11) * 100)}%` }} />
        <span className="max" style={{ left: `${Math.min(100, (day.uvMax / 11) * 100)}%` }} />
      </div>
      <div className="wx-tile-line muted">
        {peak && peak.uv >= 1
          ? t('weather.uvPeakAt', { v: Math.round(day.uvMax), time: fmtTime(peak.time) })
          : t('weather.uvMax', { v: Math.round(day.uvMax) })}
      </div>
      {buckets.length > 0 && (
        <div className="wx-tile-viz" aria-hidden>
          <div className="wx-viz-head">
            <span>{t('weather.dayTrend')}</span>
            <span>UV {Math.round(day.uvMax)}</span>
          </div>
          <div className="wx-mini-bars wx-mini-bars-uv">
            {buckets.map((bk) => {
              const bkLvl = uvLevel(bk.uvMax).level;
              const pct = bk.uvMax >= 0.3 ? Math.max(14, Math.round((bk.uvMax / uvScale) * 100)) : 5;
              return (
                <div key={bk.startHour} className={`wx-mini-col ${bk.active ? 'on' : ''}`}>
                  <span className="wx-mini-val">{bk.uvMax >= 1 ? Math.round(bk.uvMax) : ''}</span>
                  <span className="wx-mini-track">
                    <i className={`wx-mini-bar uv-lvl-${bkLvl}`} style={{ height: `${pct}%` }} />
                  </span>
                  <span className="wx-mini-lbl">{bk.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="wx-tile-foot">
        {protect
          ? dayLvl.level >= 3
            ? t('weather.protectImportant', { time: protect })
            : t('weather.protectUseful', { time: protect })
          : t('weather.noProtect')}
      </p>
    </Tile>
  );
}

const POLLUTANT_LIMITS = [
  { key: 'pm25', label: 'PM2.5', max: 50 },
  { key: 'pm10', label: 'PM10', max: 100 },
  { key: 'no2', label: 'NO₂', max: 120 },
  { key: 'o3', label: 'O₃', max: 180 },
] as const;

export function QualityTile({ data, hour, day, when = null }: { data: WeatherData; hour: Hour; day: Day; when?: string | null }) {
  const air = airAt(data.air, hour.time);
  const pollenDay = data.pollen?.find((d) => d.date === day.date);
  const flying = pollenDay
    ? POLLEN_TYPES.map((x) => ({ ...x, level: pollenLevel(x.id, pollenDay.values[x.id]) }))
        .filter((x) => x.level > 0)
        .sort((a, b) => b.level - a.level)
    : [];
  const q = air ? aqiLevel(air.aqi) : null;
  return (
    <Tile kind="quality" title={t('weather.aqi.title')} when={air && when ? when : null}>
      {air && q ? (
        <>
          <div className="wx-big" title={t('weather.aqi.index')}>
            {Math.round(air.aqi)} <span className={`wx-lvl aqi-${q.level}`}>{q.label}</span>
          </div>
          <div className="wx-aqi-bar" aria-hidden>
            <span style={{ left: `${Math.min(100, air.aqi)}%` }} />
          </div>
          <div className="wx-tile-viz wx-pollutant-grid" title={t('weather.unitMicro')}>
            {POLLUTANT_LIMITS.map((p) => {
              const val = Math.round(air[p.key]);
              const ratio = Math.min(1, val / p.max);
              const tone = ratio >= 0.75 ? 'lvl-4' : ratio >= 0.5 ? 'lvl-3' : ratio >= 0.28 ? 'lvl-2' : 'lvl-1';
              return (
                <div key={p.key} className="wx-pollutant-cell">
                  <div className="wx-pollutant-head">
                    <span>{p.label}</span>
                    <b>{val}</b>
                  </div>
                  <span className={`wx-meter ${tone}`} aria-hidden>
                    <i style={{ width: `${Math.max(6, Math.round(ratio * 100))}%` }} />
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="wx-tile-line muted">{t('weather.aqi.unavailable')}</p>
      )}
      <div className="wx-tile-foot wx-pollen-line">
        <b>{t('weather.pollen')}:</b>{' '}
        {!data.pollen
          ? t('weather.pollenUnavailable')
          : !pollenDay
            ? '–'
            : flying.length === 0
              ? t('weather.noPollen')
              : flying.map((x) => (
                  <span key={x.id} className={`wx-pollen-tag pl-${x.level}`}>
                    {x.label} {pollenLabel(x.level)}
                  </span>
                ))}
      </div>
    </Tile>
  );
}

/* ------------------------------------------------------------------ seven days */

export function Week({
  days,
  today,
  active,
  onPick,
  interactive = true,
  showHead = true,
}: {
  days: Day[];
  today: string;
  active?: number;
  onPick?: (i: number) => void;
  interactive?: boolean;
  showHead?: boolean;
}) {
  const { ref, edges, arrow } = useStrip(interactive ? (active ?? 0) : -1, 'days', days.length);
  const lo = days.length ? Math.min(...days.map((d) => d.min)) : 0;
  const hi = days.length ? Math.max(...days.map((d) => d.max)) : 10;
  const span = Math.max(1, hi - lo);
  return (
    <section className="wx-week" aria-label={t('weather.weekTitle')}>
      <div className="wx-days" ref={ref}>
        {showHead && <h3 className="wx-h wx-week-head">{t('weather.sevenDays')}</h3>}
        {days.map((d, i) => {
          const isActive = active !== undefined && i === active;
          const style = { '--from': (d.min - lo) / span, '--to': (hi - d.max) / span } as CSSProperties;
          const inner = (
            <>
              <span className="wx-wd-name">
                {dayLabel(d.date, today)}
                <small>☀ {hours1(d.sunshine)} h</small>
              </span>
              <WxIcon code={d.code} className="wx-wd-icon" title={describe(d.code).text} />
              <span className={`wx-wd-rain ${d.rainProb >= 30 ? 'on' : ''}`}>
                {d.rainProb >= 10 ? `${d.rainProb} %` : ''}
                {d.rainProb >= 10 && d.rainSum >= 0.1 && <small>{mm(d.rainSum)}</small>}
              </span>
              <span className="wx-wd-min">{deg(d.min)}</span>
              <span className="wx-wd-bar" aria-hidden>
                <i />
              </span>
              <span className="wx-wd-max">{deg(d.max)}</span>
            </>
          );
          if (!interactive || !onPick) {
            return (
              <div key={d.date} className={`wx-wd ${isActive ? 'on' : ''}`} style={style}>
                {inner}
              </div>
            );
          }
          return (
            <button
              key={d.date}
              className={`wx-wd ${isActive ? 'on' : ''}`}
              aria-pressed={isActive}
              onClick={() => onPick(i)}
              style={style}
            >
              {inner}
            </button>
          );
        })}
      </div>
      {interactive && !!edges && (
        <div className="wx-day-steps">
          {!!(edges & 1) && arrow(-1)}
          {!!(edges & 2) && arrow(1)}
        </div>
      )}
    </section>
  );
}
