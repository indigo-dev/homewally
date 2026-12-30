import { useStrip } from './useStrip';
import { onWeatherDetailRequest, type WeatherDetail } from '../lib/weatherNav';
import { Suspense, lazy, useEffect, useState } from 'react';
import { useSessionScroll } from '../lib/hooks';
import { softly } from '../lib/transition';

import {
  canShowWeather,
  weatherIsStale,
  activeAlerts,
  deg,
  refresh,
  setActivePlace,
  useWeather,
  useWeatherSettings,
  type Place,
} from '../lib/weather';
import { WxIcon } from './WxIcon';
import { GlyphIcon } from '../components/Icon';
import './weather.css';
import { Forecast } from './Forecast';
import { AddPlace, PlacesSheet } from './Places';
import { useMinute } from '../lib/clock';
import { t } from '../i18n';
import { dayKey, fmt, fmtTime } from '../lib/dates';

const RainRadar = lazy(() => import('./RainRadar'));

function stamp(ms: number, now: Date) {
  if (!Number.isFinite(ms)) return '–';
  const date = new Date(ms);
  return dayKey(date) === dayKey(now) ? fmtTime(date) : fmt(date, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Weather of the chosen place. Places are tabs on top; settings live in Settings -> Mini-Apps -> Weather. */
export function WeatherModule() {
  const now = useMinute();
  const { places, activeId } = useWeatherSettings();
  const place = places.find((p) => p.id === activeId) ?? places[0];
  const { data, loading, error } = useWeather(place);
  const [sheet, setSheet] = useState<'list' | 'manage' | null>(null);
  const [detail, setDetail] = useState<WeatherDetail | null>(null);
  const [radarOpen, setRadarOpen] = useState(false);
  const { ref: placesRef } = useStrip(places.indexOf(place), 'places', places.length);
  const scrollRef = useSessionScroll<HTMLDivElement>(place ? `weather:scroll:${place.id}` : null);
  useEffect(() => onWeatherDetailRequest(setDetail), []);

  if (!place) {
    return (
      <div className="wx">
        <section className="view wx-onboard">
          <div className="wx-onboard-box">
            <WxIcon icon="partly-cloudy-day" className="wx-onboard-icon" />
            <h2>{t('weather.whichPlace')}</h2>
            <p className="muted">{t('weather.locationNote')}</p>
            <AddPlace first />
          </div>
        </section>
      </div>
    );
  }

  const stale = !!data && (!!error || weatherIsStale(data, now));
  const usable = data && canShowWeather(data, dayKey(now));
  const alerts = data ? activeAlerts(data, now) : [];

  return (
    <div className="wx">
      <div className="wx-top">
        <button type="button" className="wx-pill wx-place-picker" aria-haspopup="dialog" onClick={() => setSheet('list')}>
          <span>{place.name}</span>
          <GlyphIcon name="wappDown" glyph="⌄" />
        </button>
        <div className="wx-pills" ref={placesRef} role="group" aria-label={t('weather.places')}>
          {places.map((p, i) => (
            <PlacePill key={p.id} place={p} home={i === 0} now={now} active={p.id === place.id} />
          ))}
        </div>
        <button
          className="wx-pill wx-pill-add"
          aria-haspopup="dialog"
          onClick={() => setSheet('manage')}
          aria-label={t('weather.managePlaces')}
        >
          <span aria-hidden>＋</span>
          <span className="wx-pill-add-t">{t('weather.places')}</span>
        </button>
        <button
          type="button"
          className="wx-pill wx-pill-radar"
          aria-haspopup="dialog"
          aria-label={t('weather.radar.title')}
          onClick={() => setRadarOpen(true)}
        >
          <span aria-hidden>🌧</span>
          <span className="wx-pill-add-t">{t('weather.radar.title')}</span>
        </button>
        <div className="wx-stamp">
          <span className="wx-freshness">
            {data && (
              <span>
                {t('weather.updated', { time: stamp(data.fetchedAt, now) })}
                {stale ? ' · ' + t('weather.stale') : ''}
              </span>
            )}
            {data && (stale || !data.alerts || !alerts.length) && (
              <span className="wx-stamp-ok">{t(stale || !data.alerts ? 'weather.alertsUnknown' : 'weather.noAlerts')}</span>
            )}
          </span>
          <button
            className={`icon-btn wx-refresh ${loading ? 'spin' : ''}`}
            onClick={() => refresh(place, true)}
            disabled={loading}
            aria-label={t('common.refresh')}
          >
            <GlyphIcon glyph="⟳" name="refresh" />
          </button>
        </div>
      </div>
      <div key={place.id} ref={scrollRef} className="wx-scroll" data-vt-section>
        {data && usable ? (
          <Forecast data={data} now={now} stale={stale} detail={detail} onDetail={setDetail} />
        ) : (
          <div className="wx-empty">{loading ? t('dashboard.weatherLoading') : data ? t('weather.expired') : error}</div>
        )}
        <p className="wx-credit">
          {t('weather.credit1')}{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>{' '}
          {t('weather.credit2')}{' '}
          <a href="https://brightsky.dev/" target="_blank" rel="noreferrer">
            Bright Sky
          </a>{' '}
          {t('weather.credit3')} ·{' '}
          <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">
            RainViewer
          </a>
        </p>
      </div>
      {sheet && <PlacesSheet picking={sheet === 'list'} onClose={() => setSheet(null)} />}
      {radarOpen && (
        <Suspense fallback={null}>
          <RainRadar place={place} onClose={() => setRadarOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

function PlacePill({ place, home, active, now }: { now: Date; place: Place; home: boolean; active: boolean }) {
  const { data } = useWeather(place);
  return (
    <button
      aria-pressed={active}
      className={`wx-pill ${active ? 'on' : ''}`}
      onClick={() => !active && softly(() => setActivePlace(place.id))}
    >
      {home && <span aria-label={t('weather.home')}>🏠</span>}
      <span className="wx-pill-name">{place.name}</span>
      {data && !weatherIsStale(data, now) && (
        <span className="wx-pill-now">
          <WxIcon code={data.current.code} isDay={data.current.isDay} />
          {deg(data.current.temp)}
        </span>
      )}
    </button>
  );
}
