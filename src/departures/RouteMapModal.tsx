import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import { fmtTime } from '../lib/dates';
import { PRODUCT_META, googleMapsDirectionsUrl, useDeparturesStore, type LiveJourney, type SavedRoute } from '../lib/departures';
import { formatDistanceKm, useTrafficSecrets, type LiveRoadRoute } from '../lib/roadRouting';
import { TRAFFIC_COLORS, attachMapTiles, resolveMapTileConfig, useResolvedDarkMode } from '../lib/mapTiles';

interface Props {
  route: SavedRoute;
  journey?: LiveJourney;
  road?: LiveRoadRoute;
  onClose: () => void;
}

export default function RouteMapModal({ route, journey, road, onClose }: Props) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const { trafficProvider, mapStyle } = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const dark = useResolvedDarkMode();
  const lang = useLanguage();

  const tileCfg = useMemo(
    () =>
      resolveMapTileConfig({
        dark,
        trafficProvider,
        tomtomKey: secrets.tomtomKey,
        mapStyle,
        showTrafficFlow: route.mode === 'car',
        lang,
      }),
    [dark, lang, mapStyle, route.mode, secrets.tomtomKey, trafficProvider],
  );

  useLayoutEffect(() => {
    const el = mapElRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: true,
      attributionControl: true,
    });

    const detachTiles = attachMapTiles(L, map, tileCfg, el);

    const allPoints: L.LatLngExpression[] = [];

    if (journey) {
      for (const leg of journey.legs) {
        const color = leg.walking ? '#64748b' : leg.product ? PRODUCT_META[leg.product].color : '#2563eb';
        if (leg.coords.length >= 2) {
          if (!leg.walking) {
            L.polyline(leg.coords, {
              color: '#ffffff',
              weight: 8,
              opacity: 0.75,
              lineCap: 'round',
              lineJoin: 'round',
            }).addTo(map);
          }
          L.polyline(leg.coords, {
            color,
            weight: leg.walking ? 4 : 5,
            opacity: leg.walking ? 0.85 : 0.95,
            dashArray: leg.walking ? '6 8' : undefined,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);
          for (const pt of leg.coords) allPoints.push(pt);
        }
        if (leg.originLat !== undefined && leg.originLon !== undefined) allPoints.push([leg.originLat, leg.originLon]);
        if (leg.destLat !== undefined && leg.destLon !== undefined) allPoints.push([leg.destLat, leg.destLon]);
      }

      journey.legs.forEach((leg, idx) => {
        const color = leg.walking ? '#64748b' : leg.product ? PRODUCT_META[leg.product].color : '#2563eb';
        if (idx === 0 && leg.originLat !== undefined && leg.originLon !== undefined) {
          L.circleMarker([leg.originLat, leg.originLon], {
            radius: 8,
            color: '#ffffff',
            weight: 3,
            fillColor: '#16a34a',
            fillOpacity: 1,
          })
            .bindTooltip(leg.originName || route.from.name)
            .addTo(map);
        } else if (!leg.walking && leg.originLat !== undefined && leg.originLon !== undefined) {
          L.circleMarker([leg.originLat, leg.originLon], {
            radius: 6,
            color,
            weight: 3,
            fillColor: '#ffffff',
            fillOpacity: 1,
          })
            .bindTooltip(`${leg.line ?? ''} · ${leg.originName}`)
            .addTo(map);
        }
        if (idx === journey.legs.length - 1 && leg.destLat !== undefined && leg.destLon !== undefined) {
          L.circleMarker([leg.destLat, leg.destLon], {
            radius: 8,
            color: '#ffffff',
            weight: 3,
            fillColor: '#dc2626',
            fillOpacity: 1,
          })
            .bindTooltip(leg.destinationName || route.to.name)
            .addTo(map);
        }
      });
    } else if (road) {
      if (road.coords.length >= 2) {
        L.polyline(road.coords, {
          color: '#ffffff',
          weight: 9,
          opacity: 0.75,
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
          weight: 6,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      const startPt: [number, number] = road.coords[0] ?? [route.from.lat, route.from.lon];
      const endPt: [number, number] = road.coords[road.coords.length - 1] ?? [route.to.lat, route.to.lon];
      allPoints.push(startPt, endPt);

      L.circleMarker(startPt, {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#16a34a',
        fillOpacity: 1,
      })
        .bindTooltip(route.from.name)
        .addTo(map);

      L.circleMarker(endPt, {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#dc2626',
        fillOpacity: 1,
      })
        .bindTooltip(route.to.name)
        .addTo(map);
    }

    if (allPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(allPoints), { padding: [36, 36] });
    } else {
      map.setView([route.from.lat, route.from.lon], 13);
    }

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 220);

    return () => {
      window.clearTimeout(resizeTimer);
      detachTiles();
      map.remove();
    };
  }, [journey, road, route, tileCfg]);

  const subtitle = journey
    ? `${fmtTime(new Date(journey.departure))} → ${fmtTime(new Date(journey.arrival))} · ${journey.durationMin} min${journey.delayMin > 0 ? ` (+${journey.delayMin}')` : ''}`
    : road
      ? `${road.durationMin} min · ${formatDistanceKm(road.distanceM)}${road.delayMin > 0 ? ` (+${road.delayMin}')` : ''}`
      : '';

  return (
    <Modal onClose={onClose} label={route.label}>
      <div className="modal dep-map-modal">
        <div className="dep-map-head">
          <div className="dep-map-title">
            <span className="dep-route-orb">{route.icon}</span>
            <div>
              <h3>{route.label}</h3>
              <small className="muted">{subtitle}</small>
            </div>
          </div>
          <a href={googleMapsDirectionsUrl(route)} target="_blank" rel="noopener noreferrer" className="btn dep-maps-link">
            <span aria-hidden>↗</span>
            <span>{t('departures.openInMaps')}</span>
          </a>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="dep-map-body">
          <div ref={mapElRef} className="dep-map-canvas" data-tile-filter={tileCfg.needsDarkFilter ? 'invert' : 'none'} />

          <div className="dep-map-legs">
            {journey ? (
              journey.legs.map((leg, idx) => {
                const meta = leg.product ? PRODUCT_META[leg.product] : null;
                return (
                  <div key={`${leg.departure}:${idx}`} className={`dep-leg-detail ${leg.walking ? 'walk' : ''}`}>
                    <div className="dep-leg-rail">
                      <span
                        className="dep-leg-dot"
                        style={{ background: leg.walking ? 'var(--muted)' : (meta?.color ?? 'var(--accent)') }}
                      />
                      {idx < journey.legs.length - 1 && (
                        <span
                          className={`dep-leg-stem ${leg.walking ? 'dashed' : ''}`}
                          style={{ borderColor: leg.walking ? 'var(--muted)' : (meta?.color ?? 'var(--accent)') }}
                        />
                      )}
                    </div>
                    <div className="dep-leg-info">
                      <div className="dep-leg-top">
                        {leg.walking ? (
                          <span className="dep-walk-pill">🚶 {leg.distanceM ? `${leg.distanceM} m` : t('departures.walkLeg')}</span>
                        ) : (
                          <span className="dep-line-badge sm" style={{ background: meta?.color ?? 'var(--accent)' }}>
                            {leg.line}
                          </span>
                        )}
                        <span className="dep-clock">
                          {fmtTime(new Date(leg.departure))} → {fmtTime(new Date(leg.arrival))}
                        </span>
                        {leg.departurePlatform && (
                          <span className="dep-plat">
                            {t('departures.platformShort')} {leg.departurePlatform}
                          </span>
                        )}
                        {leg.departureDelayMin > 0 && <span className="dep-delay late">+{leg.departureDelayMin}&apos;</span>}
                      </div>
                      <div className="dep-leg-places">
                        <strong>{leg.originName}</strong>
                        {leg.direction && <span className="muted small"> → {leg.direction}</span>}
                        <div className="muted small">↳ {leg.destinationName}</div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : road ? (
              <div className="dep-road-summary">
                <div className={`dep-traffic-banner tf-${road.traffic}`}>
                  <strong>{road.durationMin} min</strong>
                  <span>
                    {road.hasLiveTraffic
                      ? road.delayMin > 0
                        ? t('departures.trafficDelay', { n: road.delayMin })
                        : t('departures.trafficFree')
                      : t('departures.trafficNone')}
                  </span>
                </div>

                <div className="dep-road-kv">
                  <span className="muted">{t('departures.distanceLabel')}</span>
                  <strong>{formatDistanceKm(road.distanceM)}</strong>
                </div>
                {road.baseDurationMin && road.hasLiveTraffic && (
                  <div className="dep-road-kv">
                    <span className="muted">{t('departures.normalTimeLabel')}</span>
                    <strong>{road.baseDurationMin} min</strong>
                  </div>
                )}
                {road.summary && (
                  <div className="dep-road-kv">
                    <span className="muted">{t('departures.viaLabel')}</span>
                    <strong>{road.summary}</strong>
                  </div>
                )}
                <div className="dep-road-kv">
                  <span className="muted">{t('departures.providerLabel')}</span>
                  <strong>{t(`departures.providers.${road.provider}.short`)}</strong>
                </div>

                <div className="dep-road-endpoints">
                  <div>
                    <small className="muted">🟢 {t('departures.fromShort')}</small>
                    <div>
                      <strong>{route.from.name}</strong>
                    </div>
                  </div>
                  <div>
                    <small className="muted">🔴 {t('departures.toShort')}</small>
                    <div>
                      <strong>{route.to.name}</strong>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
