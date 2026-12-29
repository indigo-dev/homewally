import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { attachMapTiles, resolveMapTileConfig, useResolvedDarkMode } from '../departures/mapTiles';
import { t, useLanguage } from '../i18n';
import { fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { fetchRainRadar, radarTileUrl, roundRadarCoord, type RadarData } from '../lib/rainRadar';
import type { Place } from '../lib/weather';

const PLAY_INTERVAL_MS = 750;

export default function RainRadar({ place, onClose }: { place: Place; onClose: () => void }) {
  return (
    <Modal onClose={onClose} label={`${t('weather.radar.title')} · ${place.name}`}>
      <RainRadarModalBody place={place} onClose={onClose} />
    </Modal>
  );
}

function RainRadarModalBody({ place, onClose }: { place: Place; onClose: () => void }) {
  const close = useModalClose(onClose);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const dark = useResolvedDarkMode();
  const lang = useLanguage();

  const [radar, setRadar] = useState<RadarData | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const centerLat = roundRadarCoord(place.lat);
  const centerLon = roundRadarCoord(place.lon);

  const loadRadar = useCallback(async (force = false) => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchRainRadar(force);
      setRadar(data);
      setFrameIdx(data.nowIndex);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchRainRadar(false, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setRadar(data);
        setFrameIdx(data.nowIndex);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const tileCfg = useMemo(
    () =>
      resolveMapTileConfig({
        dark,
        trafficProvider: 'valhalla',
        tomtomKey: '',
        mapStyle: 'auto',
        showTrafficFlow: false,
        lang,
      }),
    [dark, lang],
  );

  // Mount Leaflet base map once per theme/style change
  useEffect(() => {
    const el = mapElRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [centerLat, centerLon],
      zoom: 8,
      minZoom: 5,
      maxZoom: 11,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    const detachTiles = attachMapTiles(L, map, tileCfg, el);

    const marker = L.circleMarker([centerLat, centerLon], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: 'var(--accent)',
      fillOpacity: 1,
      pane: 'markerPane',
    })
      .bindTooltip(place.name)
      .addTo(map);
    markerRef.current = marker;

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(el);

    return () => {
      ro.disconnect();
      detachTiles();
      radarLayerRef.current = null;
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // Center updates are handled smoothly in the next effect so switching places doesn't rebuild Leaflet
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tileCfg]);

  // Smoothly recenter map & marker when user switches place
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([centerLat, centerLon], map.getZoom(), { animate: false });
    markerRef.current?.setLatLng([centerLat, centerLon]).setTooltipContent(place.name);
  }, [centerLat, centerLon, place.name]);

  // Swap RainViewer radar overlay tile layer on frame change
  const currentFrame = radar?.frames[frameIdx];
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !radar || !currentFrame) return;
    const prev = radarLayerRef.current;
    const next = L.tileLayer(radarTileUrl(radar.host, currentFrame), {
      opacity: 0.68,
      zIndex: 4,
      maxNativeZoom: 7,
      maxZoom: 11,
      attribution: '&copy; <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>',
    });
    next.addTo(map);
    radarLayerRef.current = next;
    if (prev) {
      try {
        map.removeLayer(prev);
      } catch {
        // ignore if already removed
      }
    }
  }, [radar, currentFrame]);

  // Playback interval (pauses automatically when hidden or reduced motion is requested)
  useEffect(() => {
    if (!playing || !radar || radar.frames.length < 2) return;
    const onVis = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(() => {
      setFrameIdx((cur) => (cur + 1) % radar.frames.length);
    }, PLAY_INTERVAL_MS);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [playing, radar]);

  const stepFrame = (delta: number) => {
    if (!radar || !radar.frames.length) return;
    setPlaying(false);
    setFrameIdx((cur) => (cur + delta + radar.frames.length) % radar.frames.length);
    haptic('tap');
  };

  const frameKindLabel = !currentFrame
    ? ''
    : currentFrame.kind === 'nowcast'
      ? t('weather.radar.forecast')
      : frameIdx === radar?.nowIndex
        ? t('weather.radar.now')
        : t('weather.radar.past');

  return (
    <div className="modal wx-radar-modal" aria-label={t('weather.radar.title')}>
      <header className="wx-radar-head">
        <div className="wx-radar-title">
          <h2>
            🌧 {t('weather.radar.title')} · {place.name}
          </h2>
          {currentFrame && (
            <span className={`wx-radar-badge ${currentFrame.kind === 'nowcast' ? 'is-forecast' : ''}`}>
              {fmtTime(new Date(currentFrame.time * 1000))} · {frameKindLabel}
            </span>
          )}
        </div>
        <div className="wx-radar-head-actions">
          <button
            type="button"
            className={`icon-btn wx-refresh ${loading ? 'spin' : ''}`}
            aria-label={t('common.refresh')}
            disabled={loading}
            onClick={() => {
              haptic('tap');
              void loadRadar(true);
            }}
          >
            <GlyphIcon glyph="⟳" name="refresh" />
          </button>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            <GlyphIcon name="wappClose" glyph="×" />
          </button>
        </div>
      </header>

      <div className="wx-radar-stage">
        <div ref={mapElRef} className="wx-radar-map" />
        {error && !radar && (
          <div className="wx-radar-overlay" role="status">
            <p className="muted">{t('weather.radar.offline')}</p>
            <button type="button" className="btn" onClick={() => void loadRadar(true)}>
              {t('common.refresh')}
            </button>
          </div>
        )}
      </div>

      {radar && radar.frames.length > 0 && (
        <div className="wx-radar-controls">
          <button
            type="button"
            className={`btn wx-radar-play ${playing ? 'primary' : ''}`}
            aria-pressed={playing}
            aria-label={t(playing ? 'weather.radar.pause' : 'weather.radar.play')}
            onClick={() => {
              haptic('tap');
              setPlaying((p) => !p);
            }}
          >
            {playing ? '⏸' : '▶'} {t(playing ? 'weather.radar.pause' : 'weather.radar.play')}
          </button>

          <button type="button" className="icon-btn" aria-label={t('weather.radar.prevFrame')} onClick={() => stepFrame(-1)}>
            ‹
          </button>

          <input
            type="range"
            className="wx-radar-scrubber"
            aria-label={t('weather.radar.timeline')}
            min={0}
            max={radar.frames.length - 1}
            value={frameIdx}
            onChange={(e) => {
              setPlaying(false);
              setFrameIdx(Number(e.target.value));
            }}
          />

          <button type="button" className="icon-btn" aria-label={t('weather.radar.nextFrame')} onClick={() => stepFrame(1)}>
            ›
          </button>
        </div>
      )}
    </div>
  );
}
