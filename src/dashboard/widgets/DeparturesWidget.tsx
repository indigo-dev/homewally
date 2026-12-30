import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import {
  atTime,
  departureBaseInfo,
  departureDelayLabel,
  feedNotice,
  isNoticeableDelay,
  journeyTime,
  leaveIn,
  requestBoard,
  roadEstimate,
} from '../../departures/presentation';
import { StripBar, stretchColor } from '../../departures/RouteStrip';
import { Track } from '../../departures/Track';
import { roadStretches } from '../../departures/way';
import { t } from '../../i18n';
import { useMinute } from '../../lib/clock';
import { useDepartureFeed } from '../../lib/departureFeed';
import {
  departureBoard,
  journeyBoard,
  journeyFeed,
  scopedDepartures,
  stopFeed,
  useDeparturesStore,
  type DepartureStop,
  type LiveDeparture,
  type SavedRoute,
} from '../../lib/departures';
import {
  formatDistanceKm,
  roadFeed,
  useTrafficSecrets,
  type LiveRoadRoute,
  type TrafficProvider,
  type TrafficSecrets,
} from '../../lib/roadRouting';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

const RouteMiniMap = lazy(() => import('../../departures/RouteMiniMap'));

/* ================================================================ 1. Transit (ÖPNV) Widget */

export function DeparturesWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  if (!preview) return <LiveTransitWidget size={size} />;
  const { stop: station, list } = preview.departures;
  return (
    <div className="w-dep">
      <Head title={station.label || station.name} />
      <div className={size === 's' ? 'w-dep-s' : 'w-dep-list'}>
        <StopSummary station={station} list={list} now={preview.now} size={size} />
      </div>
    </div>
  );
}

function BoardButton({ id, className = 'w-dep-row', children }: { id: string; className?: string; children: ReactNode }) {
  const { openModule } = useDash();
  return (
    <button
      type="button"
      className={className}
      onClick={(e) => {
        stop(e);
        requestBoard(id);
        openModule('departures');
      }}
    >
      {children}
    </button>
  );
}

function StopSummary({
  station,
  list,
  now,
  size,
}: {
  station: DepartureStop;
  list: LiveDeparture[];
  now: Date;
  size: WidgetProps['size'];
}) {
  const { first, rows, reachable } = departureBoard(list, station, now);
  const cancelled = rows.find((row) => row.status === 'cancelled')?.dep;
  const alternative = reachable[1];
  const warning = cancelled && (
    <span className="w-dep-warning">
      {cancelled.line} · {atTime(new Date(cancelled.when), now)} · {t('departures.cancelled')}
    </span>
  );
  return (
    <BoardButton id={`stop:${station.id}`}>
      {!first ? (
        warning || (rows.length ? t('departures.missed') : t('departures.noDepartures'))
      ) : size === 's' ? (
        <>
          <b>
            {first.dep.line} · {first.dep.direction}
          </b>
          <strong className="w-dep-cd">{t('departures.leaveAt', { time: atTime(first.leave, now) })}</strong>
          <span>
            <span className="w-dep-detail">{leaveIn(first.remaining)} · </span>
            {t('departures.departsAt', { time: atTime(new Date(first.dep.when), now) })}
            {isNoticeableDelay(first.dep) && <span className="w-dep-warning"> (+{first.dep.delayMin})</span>}
          </span>
        </>
      ) : (
        <>
          <span className="w-dep-top">
            <strong className="w-dep-cd">{leaveIn(first.remaining)}</strong>
            <b>
              <span className="w-dep-when">
                {atTime(new Date(first.dep.when), now)}
                {isNoticeableDelay(first.dep) && <span className="w-dep-warning"> (+{first.dep.delayMin})</span>}
                {' · '}
              </span>
              {first.dep.line} · {first.dep.direction}
            </b>
          </span>
          <span className="w-dep-meta">
            {departureBaseInfo(first.dep, now)}
            {departureDelayLabel(first.dep) && (
              <>
                {' · '}
                <span className={isNoticeableDelay(first.dep) ? 'w-dep-warning' : undefined}>{departureDelayLabel(first.dep)}</span>
              </>
            )}
          </span>
          <Track compact rows={rows} walkMin={station.walkMin} now={now} first={first} picked={first} />
          {warning}
          {alternative && size === 'l' && (
            <span>
              {alternative.dep.line} · {alternative.dep.direction} · {t('departures.leaveAt', { time: atTime(alternative.leave, now) })}
            </span>
          )}
        </>
      )}
    </BoardButton>
  );
}

function LiveTransitWidget({ size }: WidgetProps) {
  const { openModule } = useDash();
  const { deviceMemberId } = useStore();
  const { stops, routes } = useDeparturesStore();
  const selected = new Set(deviceMemberId ? [deviceMemberId] : []);
  const station = scopedDepartures(stops, selected)[0];
  const transitRoutes = scopedDepartures(routes, selected).filter((r) => r.mode === 'transit');
  const route = !station || size === 'l' ? transitRoutes[0] : undefined;
  useMinute();
  const now = new Date();
  const departures = useDepartureFeed(station ? stopFeed(station) : undefined, now);
  const transit = useDepartureFeed(route ? journeyFeed(route) : undefined, now);
  const board = route && journeyBoard(transit.data ?? [], route, now);
  const routeNotice = route ? feedNotice(transit) : null;
  const cancelled = board?.rows.find((j) => j.cancelled);
  return (
    <div className="w-dep">
      <Head title={station?.label || station?.name || route?.label || t('dashboard.widgets.departures.title')} />
      {!station && !route ? (
        <Empty action={t('common.add')} onAction={() => openModule('departures')}>
          {t(deviceMemberId ? 'departures.noneForMember' : 'departures.emptyTitle')}
        </Empty>
      ) : (
        <div className={size === 's' ? 'w-dep-s' : 'w-dep-list'}>
          {station &&
            (departures.data ? (
              <StopSummary station={station} list={departures.data} now={now} size={size} />
            ) : (
              <BoardButton id={`stop:${station.id}`}>{feedNotice(departures)}</BoardButton>
            ))}
          {route && board && (
            <BoardButton id={`route:${route.id}`}>
              {station && <b>{route.label}</b>}
              {routeNotice ??
                (board.first ? (
                  <>
                    <strong className="w-dep-cd">{journeyTime(board.first, now)}</strong>
                    <span>
                      {t('departures.walkShort', { n: board.first.durationMin })} ·{' '}
                      {board.first.legs
                        .map((l) => l.line)
                        .filter(Boolean)
                        .join(' › ') || route.to.name}
                    </span>
                    {board.target && <span>{t('departures.onTarget', { time: atTime(board.target, now) })}</span>}
                  </>
                ) : cancelled ? (
                  <span className="w-dep-warning">
                    {journeyTime(cancelled, now)} · {t('departures.cancelled')}
                  </span>
                ) : board.target ? (
                  t('departures.noMatch', { time: atTime(board.target, now) })
                ) : (
                  t('departures.noJourneys')
                ))}
            </BoardButton>
          )}
        </div>
      )}
    </div>
  );
}

/* ================================================================ 2. Driving / Road Routes Widget */

function trafficBadgeLabel(road: LiveRoadRoute): string {
  if (!road.hasLiveTraffic) return t('departures.trafficNoneShort');
  if (road.delayMin > 0) return t('departures.trafficDelay', { n: road.delayMin });
  return t('departures.trafficFree');
}

function RoadRouteRowContent({
  route,
  road,
  now,
  showLabel,
  compact,
}: {
  route: SavedRoute;
  road: LiveRoadRoute;
  now: Date;
  showLabel: boolean;
  compact: boolean;
}) {
  const stretches = useMemo(() => (road.hasLiveTraffic ? roadStretches(road) : []), [road]);
  return (
    <>
      <div className="w-route-top">
        {showLabel && (
          <span className="w-route-name">
            <span aria-hidden>{route.icon}</span>
            <b>{route.label}</b>
          </span>
        )}
        <span className={`w-route-traffic tf-${road.traffic}`}>{trafficBadgeLabel(road)}</span>
      </div>
      <div className="w-route-main">
        <strong className="w-dep-cd">{t('departures.walkShort', { n: road.durationMin })}</strong>
        <span className="w-route-eta">{roadEstimate(route.arriveBy, road.durationMin, now)}</span>
      </div>
      {!compact &&
        (stretches.length > 0 ? (
          <StripBar stretches={stretches} color={(stretch) => stretchColor(stretch.level ?? 'none')} />
        ) : (
          <span className="w-route-sub">{formatDistanceKm(road.distanceM)}</span>
        ))}
    </>
  );
}

function LiveRoadRouteRow({
  route,
  trafficProvider,
  secrets,
  now,
  showLabel,
  compact,
}: {
  route: SavedRoute;
  trafficProvider: TrafficProvider;
  secrets: TrafficSecrets;
  now: Date;
  showLabel: boolean;
  compact: boolean;
}) {
  const feed = useDepartureFeed(roadFeed(route, trafficProvider, secrets), now);
  const notice = feedNotice(feed);
  return (
    <BoardButton id={`route:${route.id}`} className={`w-dep-row w-route-card tf-${feed.data?.traffic ?? 'none'}`}>
      {feed.data ? (
        <RoadRouteRowContent route={route} road={feed.data} now={now} showLabel={showLabel} compact={compact} />
      ) : (
        <>
          {showLabel && (
            <span className="w-route-name">
              <span aria-hidden>{route.icon}</span>
              <b>{route.label}</b>
            </span>
          )}
          <span>{notice}</span>
        </>
      )}
    </BoardButton>
  );
}

export function RoutesWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  if (!preview) return <LiveRoutesWidget size={size} />;
  const items = preview.departures.routes.slice(0, size === 's' ? 1 : size === 'm' ? 2 : 3);
  const first = items[0];
  return (
    <div className="w-dep w-routes">
      <Head title={size === 's' && first ? first.route.label : t('dashboard.widgets.routes.title')} />
      <div className={size === 's' ? 'w-dep-s' : 'w-dep-list'}>
        {items.map(({ route, road }) => (
          <BoardButton key={route.id} id={`route:${route.id}`} className={`w-dep-row w-route-card tf-${road.traffic}`}>
            <RoadRouteRowContent route={route} road={road} now={preview.now} showLabel={size !== 's'} compact={size === 's'} />
          </BoardButton>
        ))}
      </div>
    </div>
  );
}

function LiveRoutesWidget({ size }: WidgetProps) {
  const { openModule } = useDash();
  const { deviceMemberId } = useStore();
  const { routes, trafficProvider } = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const selected = new Set(deviceMemberId ? [deviceMemberId] : []);
  const roadRoutes = scopedDepartures(routes, selected).filter((r) => r.mode !== 'transit');
  const limit = size === 's' ? 1 : size === 'm' ? 2 : 3;
  const shown = roadRoutes.slice(0, limit);
  useMinute();
  const now = new Date();
  return (
    <div className="w-dep w-routes">
      <Head title={size === 's' && shown[0] ? shown[0].label : t('dashboard.widgets.routes.title')} />
      {shown.length === 0 ? (
        <Empty action={t('common.add')} onAction={() => openModule('departures')}>
          {t(deviceMemberId ? 'departures.noneForMember' : 'departures.noRoadRoutes')}
        </Empty>
      ) : (
        <div className={size === 's' ? 'w-dep-s' : 'w-dep-list'}>
          {shown.map((r) => (
            <LiveRoadRouteRow
              key={r.id}
              route={r}
              trafficProvider={trafficProvider}
              secrets={secrets}
              now={now}
              showLabel={size !== 's'}
              compact={size === 's'}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================================================ 3. Visual Route Map Widget */

function PreviewVectorMap() {
  return (
    <svg className="w-rmap-preview-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect className="w-rmap-bg" x="0" y="0" width="320" height="180" />
      <g className="w-rmap-grid">
        <path d="M-10 42 L330 22 M-10 98 L330 76 M-10 154 L330 132" />
        <path d="M58 -10 L36 190 M142 -10 L124 190 M238 -10 L218 190" />
        <path d="M0 128 C90 122 145 78 215 62 C265 50 295 34 320 18" className="w-rmap-road" />
      </g>
      <path d="M46 132 C98 124 128 84 176 74 C216 66 244 58 274 44" className="w-rmap-casing" />
      <path d="M46 132 C98 124 128 84 176 74" stroke="#16a34a" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M176 74 C210 67 228 62 246 54" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M246 54 C258 49 266 47 274 44" stroke="#16a34a" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="46" cy="132" r="7" fill="#16a34a" stroke="#ffffff" strokeWidth="2.5" />
      <circle cx="274" cy="44" r="7" fill="#dc2626" stroke="#ffffff" strokeWidth="2.5" />
    </svg>
  );
}

export function RouteMapWidget({ size, widget }: WidgetProps) {
  const { preview } = useDash();
  if (!preview) return <LiveRouteMapWidget size={size} widget={widget} />;
  const item = preview.departures.routes[0];
  if (!item) return null;
  const { route, road } = item;
  return (
    <div className="w-dep w-rmap">
      <Head title={route.label} meta={<span className={`w-route-traffic tf-${road.traffic}`}>{trafficBadgeLabel(road)}</span>} />
      <div className="w-rmap-stage">
        <PreviewVectorMap />
        <div className="w-rmap-bar">
          <strong className="w-rmap-dur">{t('departures.walkShort', { n: road.durationMin })}</strong>
          <span className="w-rmap-eta">{roadEstimate(route.arriveBy, road.durationMin, preview.now)}</span>
          <span className="w-rmap-dist">{formatDistanceKm(road.distanceM)}</span>
        </div>
      </div>
    </div>
  );
}

function LiveRouteMapWidget({ widget }: WidgetProps) {
  const { openModule } = useDash();
  const { deviceMemberId } = useStore();
  const { routes, trafficProvider, mapStyle } = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const selected = new Set(deviceMemberId ? [deviceMemberId] : []);
  const scoped = scopedDepartures(routes, selected);
  const roadRoutes = scoped.filter((r) => r.mode !== 'transit');
  const pinned = widget?.routeId ? routes.find((r) => r.id === widget.routeId) : undefined;
  const route = pinned ?? roadRoutes[0];

  useMinute();
  const now = new Date();
  const feed = useDepartureFeed(route && route.mode !== 'transit' ? roadFeed(route, trafficProvider, secrets) : undefined, now);
  const notice = route ? feedNotice(feed) : null;
  const road = feed.data;

  return (
    <div className="w-dep w-rmap">
      <Head
        title={route?.label || t('dashboard.widgets.routeMap.title')}
        meta={road ? <span className={`w-route-traffic tf-${road.traffic}`}>{trafficBadgeLabel(road)}</span> : undefined}
      />
      {!route ? (
        <Empty action={t('common.add')} onAction={() => openModule('departures')}>
          {t(deviceMemberId ? 'departures.noneForMember' : 'departures.noRoadRoutes')}
        </Empty>
      ) : (
        <button
          type="button"
          className="w-rmap-stage w-rmap-btn"
          aria-label={route.label}
          onClick={(e) => {
            stop(e);
            requestBoard(`route:${route.id}`);
            openModule('departures');
          }}
        >
          {road ? (
            <Suspense fallback={<PreviewVectorMap />}>
              <RouteMiniMap route={route} road={road} trafficProvider={trafficProvider} tomtomKey={secrets.tomtomKey} mapStyle={mapStyle} />
            </Suspense>
          ) : (
            <div className="w-rmap-placeholder">{notice ?? t('departures.trafficNoneShort')}</div>
          )}
          {road && (
            <div className="w-rmap-bar">
              <strong className="w-rmap-dur">{t('departures.walkShort', { n: road.durationMin })}</strong>
              <span className="w-rmap-eta">{roadEstimate(route.arriveBy, road.durationMin, now)}</span>
              <span className="w-rmap-dist">{formatDistanceKm(road.distanceM)}</span>
            </div>
          )}
        </button>
      )}
    </div>
  );
}
