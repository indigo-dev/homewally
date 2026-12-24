import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useLanguage } from '../i18n';
import type { SavedRoute } from '../lib/departures';
import type { LiveRoadRoute, TrafficProvider } from '../lib/roadRouting';
import { TRAFFIC_COLORS, attachMapTiles, resolveMapTileConfig, useResolvedDarkMode } from './mapTiles';

interface Props {
  route: SavedRoute;
  road: LiveRoadRoute;
  trafficProvider: TrafficProvider;
  tomtomKey: string;
}

/** Lightweight, non-interactive Leaflet mini-map for the Dashboard Route Map widget. */
export default function RouteMiniMap({ route, road, trafficProvider, tomtomKey }: Props) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const dark = useResolvedDarkMode();
  const lang = useLanguage();

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
      dragging: false,
      touchZoom: false,
      doubleClickZoom: false,
      scrollWheelZoom: false,
      boxZoom: false,
      keyboard: false,
    });
    map.attributionControl?.setPrefix(false);

    const tileCfg = resolveMapTileConfig({
      dark,
      trafficProvider,
      tomtomKey,
      showTrafficFlow: route.mode === 'car',
      lang,
    });
    attachMapTiles(L, map, tileCfg);

    const allPoints: L.LatLngExpression[] = [];
    if (road.coords.length >= 2) {
      L.polyline(road.coords, {
        color: dark ? '#0f172a' : '#ffffff',
        weight: 8,
        opacity: 0.78,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
      for (const pt of road.coords) allPoints.push(pt);
    }

    const segs = road.segments.length > 0 ? road.segments : road.coords.length >= 2 ? [{ coords: road.coords, level: road.traffic }] : [];
    for (const seg of segs) {
      if (seg.coords.length < 2) continue;
      L.polyline(seg.coords, {
        color: TRAFFIC_COLORS[seg.level],
        weight: 5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
    }

    const startPt: [number, number] = road.coords[0] ?? [route.from.lat, route.from.lon];
    const endPt: [number, number] = road.coords[road.coords.length - 1] ?? [route.to.lat, route.to.lon];
    allPoints.push(startPt, endPt);

    L.circleMarker(startPt, {
      radius: 6,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#16a34a',
      fillOpacity: 1,
    }).addTo(map);

    L.circleMarker(endPt, {
      radius: 6,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#dc2626',
      fillOpacity: 1,
    }).addTo(map);

    const fit = () => {
      if (allPoints.length >= 2) {
        map.fitBounds(L.latLngBounds(allPoints), { padding: [22, 22], animate: false });
      } else {
        map.setView([route.from.lat, route.from.lon], 12, { animate: false });
      }
    };
    fit();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
            fit();
          })
        : null;
    ro?.observe(el);

    return () => {
      ro?.disconnect();
      map.remove();
    };
  }, [dark, lang, road, route, tomtomKey, trafficProvider]);

  return <div ref={elRef} className="w-rmap-canvas" aria-hidden />;
}
