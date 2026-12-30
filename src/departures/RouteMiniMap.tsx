import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLanguage } from '../i18n';
import { PRODUCT_META, type LiveJourney, type MapStyleId, type SavedRoute } from '../lib/departures';
import type { LiveRoadRoute, TrafficProvider } from '../lib/roadRouting';
import { TRAFFIC_COLORS, attachMapTiles, resolveMapTileConfig, useResolvedDarkMode } from '../lib/mapTiles';

interface Props {
  route: SavedRoute;
  road?: LiveRoadRoute;
  journey?: LiveJourney;
  trafficProvider: TrafficProvider;
  tomtomKey: string;
  mapStyle?: MapStyleId;
  className?: string;
  /** Place on the route someone is looking at */
  at?: [number, number];
}

/** Lightweight, non-interactive Leaflet mini-map for the Dashboard Route Map widget and Departures route cards. */
export default function RouteMiniMap({
  route,
  road,
  journey,
  trafficProvider,
  tomtomKey,
  mapStyle,
  className = 'w-rmap-canvas',
  at,
}: Props) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const spotRef = useRef<L.CircleMarker | null>(null);
  const dark = useResolvedDarkMode();
  const lang = useLanguage();

  const tileCfg = useMemo(
    () =>
      resolveMapTileConfig({
        dark,
        trafficProvider,
        tomtomKey,
        mapStyle,
        showTrafficFlow: route.mode === 'car',
        lang,
      }),
    [dark, lang, mapStyle, route.mode, tomtomKey, trafficProvider],
  );

  useLayoutEffect(() => {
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
    mapRef.current = map;

    const detachTiles = attachMapTiles(L, map, tileCfg, el);

    const allPoints: L.LatLngExpression[] = [];
    const casingColor = dark ? '#0f172a' : '#ffffff';

    if (journey) {
      for (const leg of journey.legs) {
        const color = leg.walking ? '#64748b' : leg.product ? PRODUCT_META[leg.product].color : '#2563eb';
        if (leg.coords.length >= 2) {
          if (!leg.walking) {
            L.polyline(leg.coords, {
              color: casingColor,
              weight: 7,
              opacity: 0.78,
              lineCap: 'round',
              lineJoin: 'round',
            }).addTo(map);
          }
          L.polyline(leg.coords, {
            color,
            weight: leg.walking ? 3.5 : 4.5,
            opacity: leg.walking ? 0.85 : 0.96,
            dashArray: leg.walking ? '5 7' : undefined,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);
          for (const pt of leg.coords) allPoints.push(pt);
        }
        if (leg.originLat !== undefined && leg.originLon !== undefined) allPoints.push([leg.originLat, leg.originLon]);
        if (leg.destLat !== undefined && leg.destLon !== undefined) allPoints.push([leg.destLat, leg.destLon]);
      }

      const firstLeg = journey.legs[0];
      const lastLeg = journey.legs[journey.legs.length - 1];
      const startPt: [number, number] =
        firstLeg?.originLat !== undefined && firstLeg?.originLon !== undefined
          ? [firstLeg.originLat, firstLeg.originLon]
          : [route.from.lat, route.from.lon];
      const endPt: [number, number] =
        lastLeg?.destLat !== undefined && lastLeg?.destLon !== undefined
          ? [lastLeg.destLat, lastLeg.destLon]
          : [route.to.lat, route.to.lon];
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
    } else if (road) {
      if (road.coords.length >= 2) {
        L.polyline(road.coords, {
          color: casingColor,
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
    } else {
      const startPt: [number, number] = [route.from.lat, route.from.lon];
      const endPt: [number, number] = [route.to.lat, route.to.lon];
      allPoints.push(startPt, endPt);
      L.polyline([startPt, endPt], {
        color: '#64748b',
        weight: 3,
        opacity: 0.65,
        dashArray: '6 8',
      }).addTo(map);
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
    }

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
      detachTiles();
      map.remove();
      mapRef.current = null;
      spotRef.current = null;
    };
  }, [dark, journey, road, route, tileCfg]);

  // Only the point moves; the map itself is never rebuilt while dragging.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!at) {
      spotRef.current?.remove();
      spotRef.current = null;
    } else if (spotRef.current) spotRef.current.setLatLng(at);
    else spotRef.current = L.circleMarker(at, { radius: 10, color: '#ffffff', weight: 4, fillColor: '#111827', fillOpacity: 1 }).addTo(map);
  }, [at, dark, journey, road, route, tileCfg]);

  return <div ref={elRef} className={className} data-tile-filter={tileCfg.needsDarkFilter ? 'invert' : 'none'} aria-hidden />;
}
