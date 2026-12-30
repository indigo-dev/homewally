import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { attachMapTiles, resolveMapTileConfig, useResolvedDarkMode } from '../departures/mapTiles';
import { t, useLanguage } from '../i18n';
import { fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { fetchRainRadar, hasRadarCoverage, paintRadar, radarLookup, radarValues, roundRadarCoord, type RadarData } from '../lib/rainRadar';
import type { Place } from '../lib/weather';

const PLAY_INTERVAL_MS = 450;
/** Width of the painted radar image in pixels, a little finer than the 1 km grid */
const IMAGE_WIDTH = 480;
const ATTRIBUTION =
  '&copy; <a href="https://www.dwd.de/" target="_blank" rel="noreferrer">Deutscher Wetterdienst</a> (CC BY 4.0) · <a href="https://brightsky.dev/" target="_blank" rel="noreferrer">Bright Sky</a>';

/** Canvas in the shape of the radar section, with the grid position of every pixel. */
function radarImage(data: RadarData) {
  const nw = L.CRS.EPSG3857.project(L.latLng(data.bounds.north, data.bounds.west));
  const se = L.CRS.EPSG3857.project(L.latLng(data.bounds.south, data.bounds.east));
  const canvas = document.createElement('canvas');
  canvas.width = IMAGE_WIDTH;
  canvas.height = Math.max(1, Math.round((IMAGE_WIDTH * (nw.y - se.y)) / (se.x - nw.x)));
  return { canvas, lookup: radarLookup(data, canvas.width, canvas.height) };
}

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
  const markerRef = useRef<L.CircleMarker | null>(null);
  const dark = useResolvedDarkMode();
  const lang = useLanguage();

  const [radar, setRadar] = useState<RadarData | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const centerLat = roundRadarCoord(place.lat);
  const centerLon = roundRadarCoord(place.lon);
  const covered = hasRadarCoverage(centerLat, centerLon);
  const [loading, setLoading] = useState(covered);
  const [error, setError] = useState(false);

  const loadRadar = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(false);
      try {
        const data = await fetchRainRadar(centerLat, centerLon, force);
        setRadar(data);
        setFrameIdx(data.nowIndex);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [centerLat, centerLon],
  );

  useEffect(() => {
    if (!covered) return;
    const controller = new AbortController();
    fetchRainRadar(centerLat, centerLon, false, controller.signal)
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
  }, [covered, centerLat, centerLon]);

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

  // One canvas over the map; every frame only repaints its pixels
  const currentFrame = radar?.frames[frameIdx];
  const image = useMemo(() => (radar ? radarImage(radar) : null), [radar]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !radar || !image) return;
    const { south, west, north, east } = radar.bounds;
    // Leaflet's SVG overlay places any element on the map, a canvas as well
    const overlay = L.svgOverlay(
      image.canvas as unknown as SVGElement,
      [
        [south, west],
        [north, east],
      ],
      { opacity: 0.75, attribution: ATTRIBUTION },
    ).addTo(map);
    return () => {
      overlay.remove();
    };
  }, [radar, image, tileCfg]);

  useEffect(() => {
    if (!radar || !image || !currentFrame) return;
    let stale = false;
    radarValues(currentFrame, radar.compressed)
      .then((values) => {
        const ctx = stale ? null : image.canvas.getContext('2d');
        if (!ctx) return;
        const pixels = ctx.createImageData(image.canvas.width, image.canvas.height);
        paintRadar(values, image.lookup, pixels.data);
        ctx.putImageData(pixels, 0, 0);
      })
      .catch(() => !stale && setError(true));
    return () => {
      stale = true;
    };
  }, [radar, image, currentFrame]);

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
    : currentFrame.kind === 'forecast'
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
            <span className={`wx-radar-badge ${currentFrame.kind === 'forecast' ? 'is-forecast' : ''}`}>
              {fmtTime(new Date(currentFrame.time * 1000))} · {frameKindLabel}
            </span>
          )}
        </div>
        <div className="wx-radar-head-actions">
          <button
            type="button"
            className={`icon-btn wx-refresh ${loading ? 'spin' : ''}`}
            aria-label={t('common.refresh')}
            disabled={loading || !covered}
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
        {!covered && (
          <div className="wx-radar-overlay" role="status">
            <p className="muted">{t('weather.radar.notCovered')}</p>
          </div>
        )}
        {covered && error && !radar && (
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
