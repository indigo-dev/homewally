import { useEffect, useRef, type ReactNode } from 'react';
import { t, locale } from '../i18n';
import { GlyphIcon } from '../components/Icon';
import { airAt, aqiLevel, fmtTime, uvLevel, type Day, type Hour, type WeatherData } from '../lib/weather';
import type { WeatherDetail } from '../lib/weatherNav';
import { bucketDayHours } from './WeatherTiles';

export const detailTitle = (kind: WeatherDetail) =>
  t(
    (
      {
        wind: 'weather.wind',
        precip: 'weather.precipitation',
        air: 'weather.atmosphere',
        sun: 'weather.sun',
        uv: 'weather.uvIndex',
        quality: 'weather.aqi.title',
      } as const
    )[kind],
  );

interface SummaryProps {
  kind: WeatherDetail;
  data: WeatherData;
  day: Day;
  hours: Hour[];
  hour: Hour;
  at: Date;
  onOpen?: () => void;
  /** Set false when the surrounding dashboard widget renders its own `<Head>` title. */
  showHead?: boolean;
  /** Small line above the figure, only in the dashboard tile. */
  over?: string;
}

const SUN_ARC = 'M10 48A78 78 0 0 1 150 48';

function Trend({ hours, hour, kind }: { hours: Hour[]; hour: Hour; kind: 'wind' | 'precip' }) {
  const slots = bucketDayHours(hours, hour.time, [0, 3, 6, 9, 12, 15, 18, 21], 3);
  const values = slots.map((b) => (kind === 'wind' ? b.windMax : b.rainSum + b.snowSum));
  const max = Math.max(1, ...values);
  return (
    <span className="wx-mini-bars" aria-hidden>
      {slots.map((b, i) => (
        <span key={b.label} className={`wx-mini-col ${b.active ? 'on' : ''}`}>
          <span className="wx-mini-track">
            <i className="wx-mini-bar" style={{ height: Math.min(100, (values[i] / max) * 100) + '%' }} />
          </span>
          <span className="wx-mini-lbl">{b.label}</span>
        </span>
      ))}
    </span>
  );
}

/** One turn a minute per km/h: 5 km/h takes 12 seconds, 30 km/h two. Faster than that only flickers. */
const MAX_SPIN = 60;

/**
 * Turns as long as the wind blows, as fast as it blows in the chosen hour.
 * The rotor is a layer of its own and its speed is the playback rate: nothing is painted again, and a change never jumps.
 */
function Windmill({ wind }: { wind: number }) {
  const rotor = useRef<SVGSVGElement>(null);
  const spin = useRef<Animation | undefined>(undefined);
  const rate = wind < 1 ? 0 : Math.min(MAX_SPIN, wind);
  const current = useRef(rate);
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = () => {
      spin.current?.cancel();
      spin.current = calm.matches
        ? undefined
        : rotor.current?.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 60_000, iterations: Infinity });
      spin.current?.updatePlaybackRate(current.current);
    };
    start();
    calm.addEventListener('change', start);
    return () => {
      calm.removeEventListener('change', start);
      spin.current?.cancel();
    };
  }, []);
  useEffect(() => {
    current.current = rate;
    spin.current?.updatePlaybackRate(rate);
  }, [rate]);
  return (
    <span className="wx-prop wx-mill" aria-hidden>
      <svg viewBox="0 0 48 48">
        <path className="wx-mill-pole" d="M24 24V47" />
      </svg>
      <svg ref={rotor} className="wx-mill-rotor" viewBox="0 0 48 48">
        {[0, 120, 240].map((a) => (
          <path key={a} d="M24 24C20 17 21 9 24 2C26 9 27 17 24 24Z" transform={`rotate(${a} 24 24)`} />
        ))}
        <circle cx="24" cy="24" r="3" />
      </svg>
    </span>
  );
}

/** Rain gauge: what has fallen on this day up to the chosen hour. */
function Gauge({ hours, hour, day }: { hours: Hour[]; hour: Hour; day: Day }) {
  const fallen = hours.reduce((sum, h) => (h.time <= hour.time ? sum + h.rain : sum), 0);
  const level = Math.min(1, fallen / Math.max(5, day.rainSum));
  return (
    <span className="wx-prop wx-gauge" aria-hidden>
      <i style={{ transform: `scaleY(${level})` }} />
    </span>
  );
}

/** Shared reading and graphic. The dashboard tile itself already handles navigation. */
export function WeatherSummary({ kind, data, day, hours, hour, at, onOpen, showHead = true, over }: SummaryProps) {
  let value: ReactNode;
  let note: string;
  let graphic: ReactNode;
  let prop: ReactNode;
  switch (kind) {
    case 'wind': {
      const direction = t('weather.dirs').split(',')[Math.round(hour.windDir / 45) % 8];
      value = (
        <>
          {Math.round(hour.wind)}
          <small>km/h</small>
        </>
      );
      note = direction + ' · ' + t('weather.gustsShort', { v: Math.round(hour.gusts) }) + ' km/h';
      graphic = <Trend kind={kind} hours={hours} hour={hour} />;
      prop = <Windmill wind={hour.wind} />;
      break;
    }
    case 'precip':
      value = (
        <>
          {day.rainSum.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          <small>mm</small>
        </>
      );
      note = t('weather.rainDay', { p: day.rainProb });
      graphic = <Trend kind={kind} hours={hours} hour={hour} />;
      prop = <Gauge hours={hours} hour={hour} day={day} />;
      break;
    case 'air':
      value = Math.round(hour.humidity) + ' %';
      note = t('weather.humidity');
      graphic = (
        <span className="wx-meter" aria-hidden>
          <i style={{ width: Math.min(100, hour.humidity) + '%' }} />
        </span>
      );
      break;
    case 'sun': {
      const rise = Date.parse(day.sunrise),
        set = Date.parse(day.sunset);
      const progress = Math.max(0, Math.min(100, (100 * (at.getTime() - rise)) / Math.max(1, set - rise)));
      const down = progress <= 0 || progress >= 100;
      const before = at.getTime() < rise;
      const nextRise = at.getTime() >= set ? data.days.find((d) => d.date > day.date)?.sunrise : undefined;
      value = fmtTime(nextRise ?? (before ? day.sunrise : day.sunset));
      note = t(before || nextRise ? 'weather.sunriseLong' : 'weather.sunsetLong');
      graphic = (
        <svg className={`wx-arc ${down ? 'down' : ''}`} viewBox="0 0 160 56" aria-hidden>
          <path className="wx-arc-way" d={SUN_ARC} />
          <path className="wx-arc-done" d={SUN_ARC} pathLength={100} style={{ strokeDashoffset: 100 - progress }} />
          <circle className="wx-arc-sun" r="7" style={{ offsetPath: `path('${SUN_ARC}')`, offsetDistance: progress + '%' }} />
        </svg>
      );
      break;
    }
    case 'uv': {
      const peak = hours.reduce((best, h) => (h.uv > best.uv ? h : best), hour);
      // the tile has a line of its own for what the figure means
      value = over ? Math.round(hour.uv) : Math.round(hour.uv) + ' · ' + uvLevel(hour.uv).label;
      note = over
        ? uvLevel(hour.uv).label
        : peak.uv >= 1
          ? t('weather.uvPeakAt', { v: Math.round(day.uvMax), time: fmtTime(peak.time) })
          : t('weather.uvMax', { v: Math.round(day.uvMax) });
      graphic = (
        <span className="wx-uvbar" aria-hidden>
          <span style={{ left: Math.min(100, (hour.uv / 11) * 100) + '%' }} />
          <span className="max" style={{ left: Math.min(100, (day.uvMax / 11) * 100) + '%' }} />
        </span>
      );
      break;
    }
    case 'quality': {
      const air = airAt(data.air, hour.time);
      value = air ? Math.round(air.aqi) : '–';
      note = air ? aqiLevel(air.aqi).label : t('weather.aqi.unavailable');
      if (air)
        graphic = (
          <span className="wx-aqi-bar" aria-hidden>
            <span style={{ left: Math.min(100, air.aqi) + '%' }} />
          </span>
        );
      break;
    }
  }
  const body = (
    <>
      {showHead && (
        <span className="wx-tile-head">
          <span className="wx-summary-name">{detailTitle(kind)}</span>
          {onOpen && <GlyphIcon name="wappRight" glyph="›" />}
        </span>
      )}
      {onOpen && prop}
      {over && <span className="dw-fig-over">{over}</span>}
      <span className="wx-big">{value}</span>
      <span className="wx-summary-note">{note}</span>
      {graphic && <span className="wx-summary-chart">{graphic}</span>}
    </>
  );
  const cls = 'wx-summary wx-tile-' + kind;
  return onOpen ? (
    <button type="button" className={'wx-tile ' + cls} aria-haspopup="dialog" onClick={onOpen}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
