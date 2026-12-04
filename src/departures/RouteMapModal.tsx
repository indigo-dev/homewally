import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { fmtTime } from '../lib/dates';
import { PRODUCT_META, googleMapsDirectionsUrl, type LiveJourney, type SavedRoute } from '../lib/departures';

interface Props {
  route: SavedRoute;
  journey: LiveJourney;
  onClose: () => void;
}

const LIGHT_TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const DARK_TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

export default function RouteMapModal({ route, journey, onClose }: Props) {
  const mapElRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = mapElRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: true,
      attributionControl: true,
    });

    const isDark = () => document.documentElement.dataset.mode === 'dark';
    let tileLayer = L.tileLayer(isDark() ? DARK_TILES : LIGHT_TILES, {
      attribution: TILE_ATTR,
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    const obs = new MutationObserver(() => {
      const nextUrl = isDark() ? DARK_TILES : LIGHT_TILES;
      tileLayer.remove();
      tileLayer = L.tileLayer(nextUrl, {
        attribution: TILE_ATTR,
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(map);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });

    const allPoints: L.LatLngExpression[] = [];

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

      if (leg.originLat !== undefined && leg.originLon !== undefined) {
        allPoints.push([leg.originLat, leg.originLon]);
      }
      if (leg.destLat !== undefined && leg.destLon !== undefined) {
        allPoints.push([leg.destLat, leg.destLon]);
      }
    }

    // Origin, transfer, and destination markers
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

    if (allPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(allPoints), { padding: [36, 36] });
    } else {
      map.setView([route.from.lat, route.from.lon], 13);
    }

    // Ensure Leaflet recalculates size after modal open animation
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 220);

    return () => {
      window.clearTimeout(resizeTimer);
      obs.disconnect();
      map.remove();
    };
  }, [journey, route]);

  return (
    <Modal onClose={onClose} label={route.label}>
      <div className="modal dep-map-modal">
        <div className="dep-map-head">
          <div className="dep-map-title">
            <span className="dep-route-orb">{route.icon}</span>
            <div>
              <h3>{route.label}</h3>
              <small className="muted">
                {fmtTime(new Date(journey.departure))} → {fmtTime(new Date(journey.arrival))} · {journey.durationMin} min
                {journey.delayMin > 0 ? ` (+${journey.delayMin}')` : ''}
              </small>
            </div>
          </div>
          <a href={googleMapsDirectionsUrl(route)} target="_blank" rel="noopener noreferrer" className="btn">
            ↗ {t('departures.openInMaps')}
          </a>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="dep-map-body">
          <div ref={mapElRef} className="dep-map-canvas" />

          <div className="dep-map-legs">
            {journey.legs.map((leg, idx) => {
              const meta = leg.product ? PRODUCT_META[leg.product] : null;
              return (
                <div key={`${leg.departure}:${idx}`} className={`dep-leg-detail ${leg.walking ? 'walk' : ''}`}>
                  <div className="dep-leg-rail">
                    <span className="dep-leg-dot" style={{ background: leg.walking ? 'var(--muted)' : (meta?.color ?? 'var(--accent)') }} />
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
                      {leg.departurePlatform && <span className="dep-plat">Gl. {leg.departurePlatform}</span>}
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
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
