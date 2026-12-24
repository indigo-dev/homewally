import type L from 'leaflet';
import { useEffect, useState } from 'react';
import { getLanguage } from '../i18n';
import type { TrafficLevel, TrafficProvider } from '../lib/roadRouting';

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const CARTO_LIGHT_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const CARTO_DARK_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const CARTO_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>';

export const TRAFFIC_COLORS: Record<TrafficLevel, string> = {
  free: '#16a34a',
  slow: '#f59e0b',
  jam: '#dc2626',
  none: '#2563eb',
};

export interface MapTileConfig {
  provider: 'tomtom' | 'carto' | 'osm';
  url: string;
  attribution: string;
  subdomains?: string;
  maxZoom: number;
  trafficOverlayUrl?: string;
}

/** Resolves the best map tile layer for the active mode (light/dark) and configured routing provider. */
export function resolveMapTileConfig(opts: {
  dark: boolean;
  trafficProvider: TrafficProvider;
  tomtomKey: string;
  showTrafficFlow?: boolean;
  lang?: string;
}): MapTileConfig {
  const key = opts.tomtomKey.trim();
  if (opts.trafficProvider === 'tomtom' && key) {
    const style = opts.dark ? 'night' : 'main';
    const langTag = (opts.lang ?? getLanguage()) === 'de' ? 'de-DE' : 'en-GB';
    const enc = encodeURIComponent(key);
    return {
      provider: 'tomtom',
      url: `https://api.tomtom.com/map/1/tile/basic/${style}/{z}/{x}/{y}.png?key=${enc}&tileSize=256&language=${langTag}`,
      attribution: '&copy; <a href="https://www.tomtom.com/">TomTom</a>',
      maxZoom: 20,
      trafficOverlayUrl: opts.showTrafficFlow
        ? `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${enc}&tileSize=256`
        : undefined,
    };
  }
  return {
    provider: 'carto',
    url: opts.dark ? CARTO_DARK_URL : CARTO_LIGHT_URL,
    attribution: CARTO_ATTR,
    subdomains: 'abcd',
    maxZoom: 19,
  };
}

/** Attaches the resolved base tile layer (with automatic OSM fallback on tile errors) and optional TomTom live traffic flow overlay. */
export function attachMapTiles(leaflet: typeof L, map: L.Map, cfg: MapTileConfig): void {
  let fellBack = false;
  const base = leaflet.tileLayer(cfg.url, {
    attribution: cfg.attribution,
    maxZoom: cfg.maxZoom,
    ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
  });

  if (cfg.provider !== 'osm') {
    let errors = 0;
    base.on('tileerror', () => {
      errors++;
      if (!fellBack && errors >= 3) {
        fellBack = true;
        map.removeLayer(base);
        leaflet.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTR, maxZoom: 19 }).addTo(map);
      }
    });
  }

  base.addTo(map);

  if (cfg.trafficOverlayUrl) {
    leaflet
      .tileLayer(cfg.trafficOverlayUrl, {
        maxZoom: 18,
        opacity: 0.68,
        zIndex: 3,
      })
      .addTo(map);
  }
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
