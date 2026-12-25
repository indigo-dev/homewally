import type { ReactNode } from 'react';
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
}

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

/** Shared reading and graphic. The dashboard tile itself already handles navigation. */
export function WeatherSummary({ kind, data, day, hours, hour, at, onOpen, showHead = true }: SummaryProps) {
  let value: ReactNode;
  let note: string;
  let graphic: ReactNode;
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
      const progress = Math.max(0, Math.min(100, (100 * (at.getTime() - rise)) / Math.max(1, set - rise))) + '%';
      const before = at.getTime() < rise;
      const nextRise = at.getTime() >= set ? data.days.find((d) => d.date > day.date)?.sunrise : undefined;
      value = fmtTime(nextRise ?? (before ? day.sunrise : day.sunset));
      note = t(before || nextRise ? 'weather.sunriseLong' : 'weather.sunsetLong');
      graphic = (
        <span className="wx-sun-bar" aria-hidden>
          <span className="wx-sun-bar-fill" style={{ width: progress }} />
          <span className="wx-sun-bar-dot" style={{ left: progress }} />
        </span>
      );
      break;
    }
    case 'uv': {
      const peak = hours.reduce((best, h) => (h.uv > best.uv ? h : best), hour);
      value = Math.round(hour.uv) + ' · ' + uvLevel(hour.uv).label;
      note =
        peak.uv >= 1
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
