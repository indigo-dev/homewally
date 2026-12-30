import type L from 'leaflet';
import { useEffect, useState } from 'react';
import { getLanguage, t } from '../i18n';
import { platform } from '../native/platform';
import type { MapStyleId } from './departuresTypes';
import type { TrafficLevel, TrafficProvider } from './roadRouting';

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_DE_TILE_URL = 'https://tile.openstreetmap.de/{z}/{x}/{y}.png';
export const OSM_HOT_TILE_URL = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
export const CYCLOSM_TILE_URL = 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png';
export const OPENTOPOMAP_TILE_URL = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';

export const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const OFM_ATTR =
  '&copy; <a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const CYCLOSM_ATTR =
  '&copy; <a href="https://www.cyclosm.org/">CyclOSM</a> · <a href="https://www.openstreetmap.fr/">OpenStreetMap France</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const HOT_ATTR =
  '&copy; <a href="https://www.hotosm.org/">Humanitarian OpenStreetMap Team</a> · <a href="https://www.openstreetmap.fr/">OpenStreetMap France</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const OPENTOPO_ATTR =
  '&copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>) &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM';

export const TRAFFIC_COLORS: Record<TrafficLevel, string> = {
  free: '#16a34a',
  slow: '#f59e0b',
  jam: '#dc2626',
  none: '#2563eb',
};

export interface MapTileConfig {
  kind: 'vector' | 'raster';
  provider: 'tomtom' | 'openfreemap' | 'osm';
  url: string;
  attribution: string;
  subdomains?: string;
  maxZoom: number;
  /** True when light raster tiles should use a CSS dark-mode filter in dark themes. */
  needsDarkFilter: boolean;
  trafficOverlayUrl?: string;
}

/** OpenStreetMap wants apps to use their own user agent (capacitor.config.ts) and no referrer; websites send theirs. */
const OSM_REQUEST = platform !== 'web' ? { referrerPolicy: 'no-referrer' as const } : {};

const OFM_STYLE_URLS: Record<'bright' | 'positron' | 'liberty' | 'dark' | 'fiord', string> = {
  bright: 'https://tiles.openfreemap.org/styles/bright',
  positron: 'https://tiles.openfreemap.org/styles/positron',
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
  fiord: 'https://tiles.openfreemap.org/styles/fiord',
};

/** Resolves the best map layer config for the active mode (light/dark), map style preference and routing provider. */
export function resolveMapTileConfig(opts: {
  dark: boolean;
  trafficProvider: TrafficProvider;
  tomtomKey: string;
  mapStyle?: MapStyleId;
  showTrafficFlow?: boolean;
  lang?: string;
}): MapTileConfig {
  const key = opts.tomtomKey.trim();
  const enc = key ? encodeURIComponent(key) : '';
  const trafficOverlayUrl =
    opts.trafficProvider === 'tomtom' && enc && opts.showTrafficFlow
      ? `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${enc}&tileSize=256`
      : undefined;

  const pref: MapStyleId = opts.mapStyle ?? 'auto';

  if (pref === 'auto') {
    if (opts.trafficProvider === 'tomtom' && enc) {
      const style = opts.dark ? 'night' : 'main';
      const langTag = (opts.lang ?? getLanguage()) === 'de' ? 'de-DE' : 'en-GB';
      return {
        kind: 'raster',
        provider: 'tomtom',
        url: `https://api.tomtom.com/map/1/tile/basic/${style}/{z}/{x}/{y}.png?key=${enc}&tileSize=256&language=${langTag}`,
        attribution: '&copy; <a href="https://www.tomtom.com/">TomTom</a>',
        maxZoom: 20,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    }
    return {
      kind: 'vector',
      provider: 'openfreemap',
      url: opts.dark ? OFM_STYLE_URLS.fiord : OFM_STYLE_URLS.bright,
      attribution: OFM_ATTR,
      maxZoom: 19,
      needsDarkFilter: false,
      trafficOverlayUrl,
    };
  }

  switch (pref) {
    case 'ofm-bright':
      return {
        kind: 'vector',
        provider: 'openfreemap',
        url: OFM_STYLE_URLS.bright,
        attribution: OFM_ATTR,
        maxZoom: 19,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    case 'ofm-positron':
      return {
        kind: 'vector',
        provider: 'openfreemap',
        url: OFM_STYLE_URLS.positron,
        attribution: OFM_ATTR,
        maxZoom: 19,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    case 'ofm-liberty':
      return {
        kind: 'vector',
        provider: 'openfreemap',
        url: OFM_STYLE_URLS.liberty,
        attribution: OFM_ATTR,
        maxZoom: 19,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    case 'ofm-dark':
      return {
        kind: 'vector',
        provider: 'openfreemap',
        url: OFM_STYLE_URLS.dark,
        attribution: OFM_ATTR,
        maxZoom: 19,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    case 'ofm-fiord':
      return {
        kind: 'vector',
        provider: 'openfreemap',
        url: OFM_STYLE_URLS.fiord,
        attribution: OFM_ATTR,
        maxZoom: 19,
        needsDarkFilter: false,
        trafficOverlayUrl,
      };
    case 'osm-de':
      return {
        kind: 'raster',
        provider: 'osm',
        url: OSM_DE_TILE_URL,
        attribution: OSM_ATTR,
        maxZoom: 18,
        needsDarkFilter: true,
        trafficOverlayUrl,
      };
    case 'osm-hot':
      return {
        kind: 'raster',
        provider: 'osm',
        url: OSM_HOT_TILE_URL,
        attribution: HOT_ATTR,
        subdomains: 'abc',
        maxZoom: 19,
        needsDarkFilter: true,
        trafficOverlayUrl,
      };
    case 'cyclosm':
      return {
        kind: 'raster',
        provider: 'osm',
        url: CYCLOSM_TILE_URL,
        attribution: CYCLOSM_ATTR,
        subdomains: 'abc',
        maxZoom: 19,
        needsDarkFilter: true,
        trafficOverlayUrl,
      };
    case 'opentopomap':
      return {
        kind: 'raster',
        provider: 'osm',
        url: OPENTOPOMAP_TILE_URL,
        attribution: OPENTOPO_ATTR,
        subdomains: 'abc',
        maxZoom: 17,
        needsDarkFilter: true,
        trafficOverlayUrl,
      };
    case 'osm-standard':
    default:
      return {
        kind: 'raster',
        provider: 'osm',
        url: OSM_TILE_URL,
        attribution: OSM_ATTR,
        maxZoom: 19,
        needsDarkFilter: true,
        trafficOverlayUrl,
      };
  }
}

let cachedWebGL: boolean | null = null;
function hasWebGL(): boolean {
  if (cachedWebGL !== null) return cachedWebGL;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    cachedWebGL = Boolean(gl);
  } catch {
    cachedWebGL = false;
  }
  return cachedWebGL;
}

function attachRasterLayer(leaflet: typeof L, map: L.Map, cfg: MapTileConfig, containerEl?: HTMLElement | null): void {
  if (containerEl) containerEl.dataset.tileFilter = cfg.needsDarkFilter ? 'invert' : 'none';
  let fellBack = false;
  const base = leaflet.tileLayer(cfg.url, {
    attribution: cfg.attribution,
    maxZoom: cfg.maxZoom,
    ...(cfg.provider === 'osm' ? OSM_REQUEST : {}),
    ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
  });

  const fallbackUrl = cfg.url === OSM_TILE_URL ? OSM_DE_TILE_URL : OSM_TILE_URL;
  const fallbackMaxZoom = fallbackUrl === OSM_DE_TILE_URL ? 18 : 19;
  let errors = 0;
  base.on('tileerror', () => {
    errors++;
    if (!fellBack && errors >= 3) {
      fellBack = true;
      map.removeLayer(base);
      if (containerEl) containerEl.dataset.tileFilter = 'invert';
      const fallback = leaflet.tileLayer(fallbackUrl, { attribution: OSM_ATTR, maxZoom: fallbackMaxZoom, ...OSM_REQUEST });
      const message = t('departures.mapUnavailable');
      let shown = false;
      fallback.on('tileerror', () => {
        if (!shown) {
          map.attributionControl?.addAttribution(message);
          shown = true;
        }
      });
      fallback.on('tileload', () => {
        if (shown) {
          map.attributionControl?.removeAttribution(message);
          shown = false;
        }
      });
      fallback.addTo(map);
    }
  });

  base.addTo(map);
}

/**
 * Attaches the resolved base map layer (OpenFreeMap vector via lazy MapLibre GL or raster tiles with automatic OSM fallback)
 * and optional TomTom live traffic flow overlay. Returns a cleanup handler for async layer cancellation.
 */
export function attachMapTiles(leaflet: typeof L, map: L.Map, cfg: MapTileConfig, containerEl?: HTMLElement | null): () => void {
  let disposed = false;

  const fallbackToOsm = () => {
    if (disposed) return;
    attachRasterLayer(
      leaflet,
      map,
      {
        kind: 'raster',
        provider: 'osm',
        url: OSM_TILE_URL,
        attribution: OSM_ATTR,
        maxZoom: 19,
        needsDarkFilter: true,
      },
      containerEl,
    );
  };

  if (cfg.kind === 'vector') {
    if (containerEl) containerEl.dataset.tileFilter = 'none';
    if (!hasWebGL()) {
      fallbackToOsm();
    } else {
      let glLayer: L.Layer | null = null;
      let fellBack = false;
      let loadTimer: number | undefined;
      void import('./maplibreLayer')
        .then(({ maplibreGL }) => {
          if (disposed) return;
          const layer = maplibreGL({
            style: cfg.url,
            interactive: false,
            attributionControl: false,
          });
          glLayer = layer;
          // A map that failed half way throws while it is taken down. Leaflet must still forget its events,
          // or the next zoom breaks the fallback tiles and, on unmount, the whole view.
          const takeDown = layer.onRemove.bind(layer);
          layer.onRemove = (target) => {
            try {
              takeDown(target);
            } catch {
              // nothing left to clean up
            }
            return layer;
          };
          layer.addTo(map);
          map.attributionControl?.addAttribution(cfg.attribution);

          const glMap = layer.getMaplibreMap?.();
          const triggerFallback = () => {
            if (fellBack || disposed) return;
            fellBack = true;
            window.clearTimeout(loadTimer);
            try {
              map.removeLayer(layer);
            } catch {
              // ignore if map already torn down
            }
            glLayer = null;
            fallbackToOsm();
          };

          let settled = false;
          const markLoaded = () => {
            if (disposed || fellBack || settled) return;
            settled = true;
            window.clearTimeout(loadTimer);
            try {
              map.invalidateSize({ animate: false });
              glMap?.resize();
            } catch {
              // ignore if map already torn down
            }
          };

          loadTimer = window.setTimeout(() => {
            if (!settled) triggerFallback();
          }, 8000);

          if (glMap) {
            glMap.once('load', markLoaded);
            glMap.once('idle', markLoaded);
            glMap.on('error', () => {
              // A failed style leaves no usable vector map. Avoid removing GL inside its own event dispatch.
              if (!settled) queueMicrotask(triggerFallback);
            });
          }
        })
        .catch(() => {
          if (!fellBack && !disposed) {
            fellBack = true;
            window.clearTimeout(loadTimer);
            if (glLayer) map.removeLayer(glLayer);
            glLayer = null;
            fallbackToOsm();
          }
        });

      // Keep traffic overlay above vector tiles
      if (cfg.trafficOverlayUrl) {
        leaflet
          .tileLayer(cfg.trafficOverlayUrl, {
            maxZoom: 18,
            opacity: 0.68,
            zIndex: 3,
          })
          .addTo(map);
      }

      return () => {
        disposed = true;
        window.clearTimeout(loadTimer);
        if (glLayer) {
          try {
            map.removeLayer(glLayer);
          } catch {
            // ignore
          }
          glLayer = null;
        }
      };
    }
  } else {
    attachRasterLayer(leaflet, map, cfg, containerEl);
  }

  if (cfg.trafficOverlayUrl) {
    leaflet
      .tileLayer(cfg.trafficOverlayUrl, {
        maxZoom: 18,
        opacity: 0.68,
        zIndex: 3,
      })
      .addTo(map);
  }

  return () => {
    disposed = true;
  };
}

function readDocumentDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.mode === 'dark';
}

/** Tracks HomeWally's resolved light/dark theme mode reactively for map tiles. */
export function useResolvedDarkMode(): boolean {
  const [dark, setDark] = useState(readDocumentDark);
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setDark(readDocumentDark());
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}
