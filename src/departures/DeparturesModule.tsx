import { Suspense, lazy, useMemo, useState, type CSSProperties } from 'react';
import { AvatarStack } from '../components/Avatar';
import { GlyphIcon, Icon } from '../components/Icon';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmtTime } from '../lib/dates';
import {
  PRODUCT_META,
  computeLeaveBy,
  evaluateWalkStatus,
  filterDeparturesForStop,
  googleMapsDirectionsUrl,
  minutesUntilDeparture,
  useDeparturesStore,
  useLiveDepartures,
  useLiveJourneys,
  type DepartureStop,
  type LiveJourney,
  type SavedRoute,
} from '../lib/departures';
import { haptic } from '../lib/haptics';
import { formatDistanceKm, useLiveRoadRoutes, useTrafficSecrets, type LiveRoadRoute } from '../lib/roadRouting';
import { playSound } from '../lib/sounds';
import { TRANSIT_SOURCES } from '../lib/transitous';
import { useStore } from '../store';
import type { Member } from '../types';
import { RouteEditor } from './RouteEditor';
import { StopEditor } from './StopEditor';
import { TrafficSettingsModal } from './TrafficSettingsModal';
import './departures.css';

const RouteMapModal = lazy(() => import('./RouteMapModal'));

export function DeparturesModule() {
  const { stops, routes, home, trafficProvider, upsertStop, removeStop, upsertRoute, removeRoute, setTrafficProvider } =
    useDeparturesStore();
  const { secrets, setSecrets } = useTrafficSecrets();
  const { memberById } = useStore();
  const now = useMinute();
  const [editingStop, setEditingStop] = useState<{ stop?: DepartureStop; isNew: boolean } | null>(null);
  const [editingRoute, setEditingRoute] = useState<{ route?: SavedRoute; isNew: boolean } | null>(null);
  const [showTrafficSettings, setShowTrafficSettings] = useState(false);
  const [mapView, setMapView] = useState<{ route: SavedRoute; journey?: LiveJourney; road?: LiveRoadRoute } | null>(null);

  const transitRoutes = useMemo(() => routes.filter((r) => r.mode === 'transit'), [routes]);
  const roadRoutes = useMemo(() => routes.filter((r) => r.mode !== 'transit'), [routes]);

  const stopLive = useLiveDepartures(stops);
  const routeLive = useLiveJourneys(transitRoutes);
  const roadLive = useLiveRoadRoutes(roadRoutes, trafficProvider, secrets);

  const hasAny = stops.length > 0 || routes.length > 0;
  const hasBoth = stops.length > 0 && routes.length > 0;
  const activeLoading = stopLive.loading || routeLive.loading || roadLive.loading;
  const activeError =
    (stops.length > 0 && stopLive.error) || (transitRoutes.length > 0 && routeLive.error) || (roadRoutes.length > 0 && roadLive.error);

  const activeUpdatedAt = useMemo(() => {
    const times = [stopLive.updatedAt, routeLive.updatedAt, roadLive.updatedAt].filter((d): d is Date => Boolean(d));
    if (times.length === 0) return null;
    return times.reduce((latest, cur) => (cur.getTime() > latest.getTime() ? cur : latest));
  }, [stopLive.updatedAt, routeLive.updatedAt, roadLive.updatedAt]);

  const renderStops = () => (
    <div className={hasBoth ? 'dep-col-list' : 'dep-boards-grid'}>
      {stops.map((stop) => {
        const raw = stopLive.byStop[stop.id] ?? [];
        const filtered = filterDeparturesForStop(raw, stop).slice(0, 10);
        const stopMembers = stop.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));

        return (
          <section key={stop.id} className="dep-board-card">
            <header className="dep-board-head">
              <div className="dep-board-title">
                <h3>{stop.label || stop.name}</h3>
                <div className="dep-board-sub">
                  {stop.label && <span className="muted small">{stop.name}</span>}
                  <span className="dep-walk-pill">🚶 {t('departures.walkShort', { n: stop.walkMin })}</span>
                </div>
              </div>
              {stopMembers.length > 0 && <AvatarStack members={stopMembers} size={24} />}
              <button
                type="button"
                className="icon-btn"
                aria-label={t('common.edit')}
                onClick={() => setEditingStop({ stop, isNew: false })}
              >
                <GlyphIcon glyph="✎" name="edit" />
              </button>
            </header>

            {filtered.length === 0 ? (
              <div className="dep-board-empty muted small">{stopLive.loading ? t('common.loading') : t('departures.noDepartures')}</div>
            ) : (
              <div className="dep-rows">
                {filtered.map((dep) => {
                  const { mins, status } = evaluateWalkStatus(dep, stop.walkMin, now);
                  const meta = PRODUCT_META[dep.product];
                  const effTime = fmtTime(new Date(dep.when));
                  return (
                    <div
                      key={`${dep.tripId}:${dep.plannedWhen}`}
                      className={`dep-row st-${status}`}
                      style={{ '--line-c': meta.color } as CSSProperties}
                    >
                      <span className="dep-line-badge">{dep.line}</span>

                      <div className="dep-row-main">
                        <div className="dep-dir-line">
                          <strong>{dep.direction}</strong>
                          {dep.platform && (
                            <span className="dep-plat">
                              {t('departures.platformShort')} {dep.platform}
                            </span>
                          )}
                        </div>
                        <div className="dep-meta-line">
                          <span className="dep-clock">{effTime}</span>
                          {dep.cancelled ? (
                            <span className="dep-delay late">{t('departures.cancelled')}</span>
                          ) : dep.delayMin > 0 ? (
                            <span className="dep-delay late">+{dep.delayMin}&apos;</span>
                          ) : (
                            <span className="dep-delay ontime">{t('departures.onTime')}</span>
                          )}
                          {dep.remark && <span className="dep-remark">ℹ️ {dep.remark}</span>}
                        </div>
                      </div>

                      <div className="dep-cd">
                        {status === 'cancelled' ? (
                          <span className="dep-cd-badge cancelled">✕</span>
                        ) : status === 'goNow' ? (
                          <span className="dep-cd-badge go-now">🏃 {t('departures.goNow', { n: Math.max(0, mins) })}</span>
                        ) : status === 'missed' ? (
                          <span className="dep-cd-badge missed">{mins <= 0 ? t('departures.now') : `${mins} min`}</span>
                        ) : (
                          <span className="dep-cd-badge ok">{mins} min</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  const renderRoutes = () => (
    <div className={hasBoth ? 'dep-col-list' : 'dep-routes-grid'}>
      {routes.map((route) => {
        const routeMembers = route.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));
        const modeIcon = route.mode === 'car' ? '🚗' : route.mode === 'bike' ? '🚲' : '🚆';

        if (route.mode !== 'transit') {
          const road = roadLive.byRoute[route.id];
          const leaveBy = road ? computeLeaveBy(route.arriveBy, road.durationMin) : null;
          const eta = road ? fmtTime(new Date(now.getTime() + road.durationMin * 60_000)) : null;

          return (
            <section key={route.id} className="dep-route-card">
              <header className="dep-board-head">
                <span className="dep-route-orb" aria-hidden>
                  {route.icon}
                </span>
                <div className="dep-board-title">
                  <div className="dep-dir-line">
                    <h3>{route.label}</h3>
                    <span className="dep-walk-pill">
                      {modeIcon} {t(`departures.modes.${route.mode}`)}
                    </span>
                  </div>
                  <span className="muted small dep-route-endpoints">
                    {route.from.name} → {route.to.name}
                  </span>
                </div>
                {routeMembers.length > 0 && <AvatarStack members={routeMembers} size={24} />}
                <a
                  href={googleMapsDirectionsUrl(route)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="icon-btn"
                  aria-label={t('departures.openInMaps')}
                  title={t('departures.openInMaps')}
                >
                  ↗
                </a>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('common.edit')}
                  onClick={() => setEditingRoute({ route, isNew: false })}
                >
                  <GlyphIcon glyph="✎" name="edit" />
                </button>
              </header>

              {!road ? (
                <div className="dep-board-empty muted small">{roadLive.loading ? t('common.loading') : t('departures.noJourneys')}</div>
              ) : (
                <div className="dep-route-body">
                  <button
                    type="button"
                    className={`dep-journey-hero tf-${road.traffic}`}
                    onClick={() => {
                      haptic('tap');
                      setMapView({ route, road });
                    }}
                  >
                    <div className="dep-j-hero-top">
                      <div className="dep-j-dur-block">
                        <span className="dep-j-dur">{road.durationMin} min</span>
                        {road.hasLiveTraffic ? (
                          road.delayMin > 0 ? (
                            <span className="dep-delay late">+{road.delayMin}&apos;</span>
                          ) : (
                            <span className="dep-delay ontime">{t('departures.trafficFree')}</span>
                          )
                        ) : (
                          <span className="muted small">{t('departures.trafficNoneShort')}</span>
                        )}
                      </div>

                      <div className="dep-j-times">
                        <strong className="dep-clock">
                          {formatDistanceKm(road.distanceM)}
                          {eta ? ` · ${t('departures.etaAt', { time: eta })}` : ''}
                        </strong>
                        <span className="muted small">
                          {road.summary ? `${road.summary} · ` : ''}
                          {t(`departures.providers.${road.provider}.short`)}
                        </span>
                      </div>

                      <span className="dep-map-chip">🗺️ {t('departures.showMap')}</span>
                    </div>

                    {leaveBy && (
                      <div className="dep-leave-by">⏰ {t('departures.leaveBy', { time: leaveBy, target: route.arriveBy ?? '' })}</div>
                    )}
                  </button>
                </div>
              )}
            </section>
          );
        }

        const journeys = routeLive.byRoute[route.id] ?? [];
        const primary = journeys[0];
        const alts = journeys.slice(1, 3);
        const leaveBy = primary ? computeLeaveBy(route.arriveBy, primary.durationMin) : null;
        const minsUntil = primary ? minutesUntilDeparture(primary.departure, now) : null;

        return (
          <section key={route.id} className="dep-route-card">
            <header className="dep-board-head">
              <span className="dep-route-orb" aria-hidden>
                {route.icon}
              </span>
              <div className="dep-board-title">
                <div className="dep-dir-line">
                  <h3>{route.label}</h3>
                  <span className="dep-walk-pill">
                    {modeIcon} {t('departures.modes.transit')}
                  </span>
                </div>
                <span className="muted small dep-route-endpoints">
                  {route.from.name} → {route.to.name}
                </span>
              </div>
              {routeMembers.length > 0 && <AvatarStack members={routeMembers} size={24} />}
              <a
                href={googleMapsDirectionsUrl(route)}
                target="_blank"
                rel="noopener noreferrer"
                className="icon-btn"
                aria-label={t('departures.openInMaps')}
                title={t('departures.openInMaps')}
              >
                ↗
              </a>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('common.edit')}
                onClick={() => setEditingRoute({ route, isNew: false })}
              >
                <GlyphIcon glyph="✎" name="edit" />
              </button>
            </header>

            {!primary ? (
              <div className="dep-board-empty muted small">{routeLive.loading ? t('common.loading') : t('departures.noJourneys')}</div>
            ) : (
              <div className="dep-route-body">
                <button
                  type="button"
                  className={`dep-journey-hero ${primary.cancelled ? 'cancelled' : primary.delayMin > 0 ? 'delayed' : 'ok'}`}
                  onClick={() => {
                    haptic('tap');
                    setMapView({ route, journey: primary });
                  }}
                >
                  <div className="dep-j-hero-top">
                    <div className="dep-j-dur-block">
                      <span className="dep-j-dur">{primary.durationMin} min</span>
                      {primary.cancelled ? (
                        <span className="dep-delay late">{t('departures.cancelled')}</span>
                      ) : primary.delayMin > 0 ? (
                        <span className="dep-delay late">+{primary.delayMin}&apos;</span>
                      ) : (
                        <span className="dep-delay ontime">{t('departures.onTime')}</span>
                      )}
                    </div>

                    <div className="dep-j-times">
                      <strong className="dep-clock">
                        {fmtTime(new Date(primary.departure))} → {fmtTime(new Date(primary.arrival))}
                      </strong>
                      <span className="muted small">
                        {minsUntil !== null && minsUntil > 0 ? t('departures.departsIn', { n: minsUntil }) : t('departures.now')}
                        {' · '}
                        {primary.transfers === 0 ? t('departures.direct') : t('departures.transfers', { n: primary.transfers })}
                      </span>
                    </div>

                    <span className="dep-map-chip">🗺️ {t('departures.showMap')}</span>
                  </div>

                  {leaveBy && (
                    <div className="dep-leave-by">⏰ {t('departures.leaveBy', { time: leaveBy, target: route.arriveBy ?? '' })}</div>
                  )}

                  <div className="dep-leg-chain">
                    {primary.legs.map((leg, i) => {
                      const meta = leg.product ? PRODUCT_META[leg.product] : null;
                      return (
                        <span key={`${leg.departure}:${i}`} className="dep-leg-item">
                          {i > 0 && <span className="dep-leg-sep">›</span>}
                          {leg.walking ? (
                            <span className="dep-leg-walk">🚶</span>
                          ) : (
                            <span className="dep-line-badge sm" style={{ background: meta?.color ?? 'var(--accent)' }}>
                              {leg.line}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </button>

                {alts.length > 0 && (
                  <div className="dep-j-alts">
                    {alts.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        className="dep-j-alt"
                        onClick={() => {
                          haptic('tap');
                          setMapView({ route, journey: alt });
                        }}
                      >
                        <span className="dep-clock">
                          {fmtTime(new Date(alt.departure))} → {fmtTime(new Date(alt.arrival))}
                        </span>
                        <span className="dep-j-alt-legs">
                          {alt.legs
                            .filter((l) => !l.walking)
                            .slice(0, 3)
                            .map((l, idx) => (
                              <span
                                key={idx}
                                className="dep-mini-badge"
                                style={{ background: l.product ? PRODUCT_META[l.product].color : 'var(--accent)' }}
                              >
                                {l.line}
                              </span>
                            ))}
                        </span>
                        <span className="dep-j-alt-dur">
                          {alt.durationMin} min
                          {alt.delayMin > 0 && <em className="dep-delay late"> +{alt.delayMin}&apos;</em>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  const addStopLabel = t('departures.addStopBtn').replace(/^\+\s*/, '');

  return (
    <div className="dep-mod">
      <div className="wapp-toolbar dep-toolbar">
        <span className="dep-live-pill">
          <i className={activeLoading ? 'pulse' : ''} />
          {activeUpdatedAt ? t('departures.updatedAt', { time: fmtTime(activeUpdatedAt) }) : t('departures.liveLabel')}
        </span>

        <div className="wapp-toolbar-actions">
          {roadRoutes.length > 0 && (
            <button
              type="button"
              className="btn dep-secondary-btn"
              onClick={() => {
                haptic('tap');
                setShowTrafficSettings(true);
              }}
            >
              🚦 {t(`departures.providers.${trafficProvider}.short`)}
            </button>
          )}

          {hasAny && (
            <button
              type="button"
              className={`icon-btn ${activeLoading ? 'spin' : ''}`}
              disabled={activeLoading}
              aria-label={t('common.refresh')}
              onClick={() => {
                haptic('tap');
                if (stops.length > 0) void stopLive.refresh(true);
                if (transitRoutes.length > 0) void routeLive.refresh(true);
                if (roadRoutes.length > 0) void roadLive.refresh(true);
              }}
            >
              <GlyphIcon glyph="⟳" name="refresh" />
            </button>
          )}

          <button
            type="button"
            className="btn dep-secondary-btn"
            onClick={() => {
              haptic('tap');
              setEditingRoute({ isNew: true });
            }}
          >
            {t('departures.addRouteBtn')}
          </button>

          <button
            type="button"
            className="btn primary wapp-primary-btn"
            aria-label={addStopLabel}
            onClick={() => {
              haptic('tap');
              setEditingStop({ isNew: true });
            }}
          >
            <Icon name="wappPlus" className="wapp-primary-icon" />
            <span className="wapp-primary-label">{addStopLabel}</span>
          </button>
        </div>
      </div>

      {activeError && (
        <div className="dep-error-banner" role="alert">
          ⚠️ {t('departures.offlineHint')}
        </div>
      )}

      <div className="dep-scroll">
        {!hasAny ? (
          <div className="dep-empty">
            <div className="dep-empty-orb" aria-hidden>
              🚆
            </div>
            <h3>{t('departures.overviewEmptyTitle')}</h3>
            <p className="muted">{t('departures.overviewEmptyHint')}</p>
          </div>
        ) : hasBoth ? (
          <div className="dep-split">
            <section className="dep-section">
              <header className="dep-section-head">
                <h2>🚉 {t('departures.tabStops')}</h2>
                <span className="dep-section-count">{stops.length}</span>
              </header>
              {renderStops()}
            </section>

            <section className="dep-section">
              <header className="dep-section-head">
                <h2>🧭 {t('departures.tabRoutes')}</h2>
                <span className="dep-section-count">{routes.length}</span>
              </header>
              {renderRoutes()}
            </section>
          </div>
        ) : stops.length > 0 ? (
          renderStops()
        ) : (
          renderRoutes()
        )}
      </div>

      <a className="dep-credit muted small" href={TRANSIT_SOURCES} target="_blank" rel="noreferrer">
        {t('departures.dataSources')}
      </a>

      {editingStop && (
        <StopEditor
          initial={editingStop.stop}
          isNew={editingStop.isNew}
          configuredStops={stops}
          onSave={(s) => {
            upsertStop(s, editingStop.stop?.id);
            playSound('eventSaved');
            haptic('tap');
            setEditingStop(null);
          }}
          onDelete={
            editingStop.isNew || !editingStop.stop
              ? undefined
              : () => {
                  removeStop(editingStop.stop!.id);
                  setEditingStop(null);
                }
          }
          onClose={() => setEditingStop(null)}
        />
      )}

      {editingRoute && (
        <RouteEditor
          initial={editingRoute.route}
          defaultHome={home}
          isNew={editingRoute.isNew}
          onSave={(r) => {
            upsertRoute(r);
            playSound('eventSaved');
            haptic('tap');
            setEditingRoute(null);
          }}
          onDelete={
            editingRoute.isNew || !editingRoute.route
              ? undefined
              : () => {
                  removeRoute(editingRoute.route!.id);
                  setEditingRoute(null);
                }
          }
          onClose={() => setEditingRoute(null)}
        />
      )}

      {showTrafficSettings && (
        <TrafficSettingsModal
          provider={trafficProvider}
          secrets={secrets}
          onSave={(p, s) => {
            setTrafficProvider(p);
            setSecrets(s);
            playSound('eventSaved');
            haptic('tap');
          }}
          onClose={() => setShowTrafficSettings(false)}
        />
      )}

      {mapView && (
        <Suspense fallback={null}>
          <RouteMapModal route={mapView.route} journey={mapView.journey} road={mapView.road} onClose={() => setMapView(null)} />
        </Suspense>
      )}
    </div>
  );
}
