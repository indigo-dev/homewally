import { ModuleHeader } from '../components/Header';
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmtTime } from '../lib/dates';
import { useDepartureFeed } from '../lib/departureFeed';
import {
  PRODUCT_META,
  departureBoard,
  journeyBoard,
  journeyFeed,
  scopedDepartures,
  stopFeed,
  useDeparturesStore,
  type DepartureStop,
  type LiveJourney,
  type MapStyleId,
  type SavedRoute,
} from '../lib/departures';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState } from '../lib/hooks';
import { formatDistanceKm, roadFeed, useTrafficSecrets, type LiveRoadRoute, type TrafficProvider } from '../lib/roadRouting';
import { playSound } from '../lib/sounds';
import { TRANSIT_SOURCES } from '../lib/transitous';
import { useStore } from '../store';
import { RouteEditor } from './RouteEditor';
import { StopEditor } from './StopEditor';
import {
  atTime,
  departureBaseInfo,
  departureDelayLabel,
  feedNotice,
  focusRequestedBoard,
  isNoticeableDelay,
  journeyInfo,
  journeyTime,
  leaveIn,
  roadEstimate,
} from './presentation';
import './departures.css';

const RouteMapModal = lazy(() => import('./RouteMapModal'));
const RouteMiniMap = lazy(() => import('./RouteMiniMap'));
type MapView = { route: SavedRoute; journey?: LiveJourney; road?: LiveRoadRoute };

function BoardHeader({
  item,
  updated,
  edit,
  onOpen,
}: {
  item: DepartureStop | SavedRoute;
  updated?: number;
  edit: () => void;
  onOpen?: () => void;
}) {
  const { memberById } = useStore();
  const members = item.memberIds.map((id) => memberById.get(id)).filter((m) => m !== undefined);
  const titleBody = (
    <>
      <div className="dep-board-title">
        <h3>{'mode' in item ? `${item.icon} ${item.label}` : item.label || item.name}</h3>
        <small className="muted">
          {'mode' in item
            ? `${t(`departures.modes.${item.mode}`)} · ${item.from.name} → ${item.to.name}`
            : [item.label && item.name, t('departures.walkFromHome', { n: item.walkMin })].filter(Boolean).join(' · ')}
        </small>
        {updated !== undefined && <small className="muted">{t('departures.updatedAt', { time: fmtTime(new Date(updated)) })}</small>}
      </div>
      {members.length > 0 && <AvatarStack members={members} size={24} />}
    </>
  );
  return (
    <header className={`dep-board-head ${onOpen ? 'is-interactive' : ''}`}>
      {onOpen ? (
        <button type="button" className="dep-board-head-btn" onClick={onOpen}>
          {titleBody}
        </button>
      ) : (
        titleBody
      )}
      <button type="button" className="icon-btn" aria-label={t('common.edit')} onClick={edit}>
        <GlyphIcon glyph="✎" name="edit" />
      </button>
    </header>
  );
}

function BoardMessage({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="dep-board-empty">
      {children}
    </div>
  );
}

function DepartureTimeMeta({ dep, now }: { dep: Parameters<typeof departureBaseInfo>[0]; now: Date }) {
  const base = departureBaseInfo(dep, now);
  const status = departureDelayLabel(dep);
  const late = isNoticeableDelay(dep);
  return (
    <small>
      {base}
      {status && (
        <>
          {' · '}
          <span className={late ? 'dep-delay late' : undefined}>{status}</span>
        </>
      )}
    </small>
  );
}

function StopCard({ stop, edit }: { stop: DepartureStop; edit: () => void }) {
  useMinute();
  const now = new Date();
  const live = useDepartureFeed(stopFeed(stop), now);
  const { rows, first } = departureBoard(live.data ?? [], stop, now);
  const notice = feedNotice(live);
  return (
    <section id={`stop:${stop.id}`} tabIndex={-1} className="dep-board-card">
      <BoardHeader item={stop} updated={live.stale ? undefined : live.updated} edit={edit} />
      {notice || !rows.length ? (
        <BoardMessage>{notice ?? t('departures.noDepartures')}</BoardMessage>
      ) : (
        <>
          {first && (
            <div className="dep-row dep-lead">
              <div className="dep-row-main">
                <strong>{leaveIn(first.remaining)}</strong>
                <small>{t('departures.leaveAt', { time: atTime(first.leave, now) })}</small>
              </div>
              <div className="dep-row-main">
                <b>
                  {first.dep.line} · {first.dep.direction}
                </b>
                <DepartureTimeMeta dep={first.dep} now={now} />
              </div>
            </div>
          )}
          {rows
            .filter((row) => row !== first)
            .slice(0, first ? 9 : 10)
            .map(({ dep, status, leave }) => (
              <div key={`${dep.tripId}:${dep.plannedWhen}`} className={`dep-row st-${status}`}>
                <span className="dep-line-badge" style={{ background: PRODUCT_META[dep.product].color }}>
                  {dep.line}
                </span>
                <div className="dep-row-main">
                  <b>{dep.direction}</b>
                  <DepartureTimeMeta dep={dep} now={now} />
                  {dep.remark && <small>{dep.remark}</small>}
                </div>
                <b className="dep-state">
                  {status === 'cancelled'
                    ? t('departures.cancelled')
                    : status === 'missed'
                      ? t('departures.missed')
                      : t('departures.leaveAt', { time: atTime(leave, now) })}
                </b>
              </div>
            ))}
        </>
      )}
    </section>
  );
}

function RouteCard({
  route,
  edit,
  open,
  roadSource,
  trafficProvider,
  tomtomKey,
  mapStyle,
}: {
  route: SavedRoute;
  edit: () => void;
  open: (view: MapView) => void;
  roadSource?: ReturnType<typeof roadFeed>;
  trafficProvider: TrafficProvider;
  tomtomKey: string;
  mapStyle: MapStyleId;
}) {
  useMinute();
  const now = new Date();
  const transit = useDepartureFeed(route.mode === 'transit' ? journeyFeed(route) : undefined, now);
  const roadState = useDepartureFeed(roadSource, now);
  const live = roadSource ? roadState : transit;
  const road = roadState.data;
  const { first, rows, target } = journeyBoard(transit.data ?? [], route, now);
  const notice = feedNotice(live);
  const canOpen = Boolean(road || first);
  const etaLabel = road ? roadEstimate(route.arriveBy, road.durationMin, now) : first ? journeyTime(first, now) : '';
  const trafficLabel = road
    ? road.hasLiveTraffic
      ? road.delayMin
        ? t('departures.trafficDelay', { n: road.delayMin })
        : t('departures.trafficFree')
      : t('departures.trafficNone')
    : null;
  const altRows = !road ? rows.filter((j) => j !== first) : [];

  const openDetail = () => {
    if (road) open({ route, road });
    else if (first) open({ route, journey: first });
  };

  return (
    <section id={`route:${route.id}`} tabIndex={-1} className="dep-route-card">
      <BoardHeader item={route} updated={live.stale ? undefined : live.updated} edit={edit} onOpen={canOpen ? openDetail : undefined} />
      <button
        type="button"
        className="dep-route-map-stage"
        disabled={!canOpen}
        aria-label={`${route.label} · ${t('departures.showMap')}`}
        onClick={openDetail}
      >
        <Suspense fallback={<div className="dep-route-map-fallback" />}>
          <RouteMiniMap
            route={route}
            road={road}
            journey={first}
            trafficProvider={trafficProvider}
            tomtomKey={tomtomKey}
            mapStyle={mapStyle}
            className="dep-route-map-canvas"
          />
        </Suspense>
        {road && trafficLabel && <span className={`dep-route-traffic-pill tf-${road.traffic}`}>{trafficLabel}</span>}
        {canOpen && <span className="dep-route-expand-pill">{t('departures.showMap')}</span>}
      </button>

      {notice ? (
        <BoardMessage>{notice}</BoardMessage>
      ) : road ? (
        <button type="button" className="dep-route-metrics" onClick={() => open({ route, road })}>
          <div className="dep-route-metric-main">
            <strong>{t('departures.walkShort', { n: road.durationMin })}</strong>
            <span className="dep-route-metric-dist">{formatDistanceKm(road.distanceM)}</span>
          </div>
          <div className="dep-route-metric-sub">
            <span>{etaLabel}</span>
            <small className="muted">{t(`departures.providers.${road.provider}.short`)}</small>
          </div>
        </button>
      ) : first ? (
        <>
          <button type="button" className="dep-route-metrics" onClick={() => open({ route, journey: first })}>
            <div className="dep-route-metric-main">
              <strong>{t('departures.walkShort', { n: first.durationMin })}</strong>
              <span className="dep-route-metric-dist">{etaLabel}</span>
            </div>
            <div className="dep-route-metric-sub">
              <span>{journeyInfo(first)}</span>
              {target && <small className="muted">{t('departures.onTarget', { time: atTime(target, now) })}</small>}
            </div>
          </button>
          {altRows.map((j) =>
            j.cancelled ? (
              <div className="dep-row st-cancelled" key={j.id}>
                {journeyTime(j, now)} · {t('departures.cancelled')}
              </div>
            ) : (
              <button type="button" key={j.id} className="dep-row dep-j-alt" onClick={() => open({ route, journey: j })}>
                <div className="dep-row-main">
                  <b>{journeyTime(j, now)}</b>
                  <small>{journeyInfo(j)}</small>
                </div>
                {target && Date.parse(j.arrival) > target.getTime() && <span className="dep-state">{t('departures.tooLate')}</span>} ›
              </button>
            ),
          )}
        </>
      ) : (
        <BoardMessage>{target ? t('departures.noMatch', { time: atTime(target, now) }) : t('departures.noJourneys')}</BoardMessage>
      )}
    </section>
  );
}

export function DeparturesModule({ onSettings }: { onSettings: () => void }) {
  const store = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const { members, deviceMemberId } = useStore();
  const [filter, setFilter] = useSessionState<string | null | undefined>('departures:filter', undefined);
  const person = filter === undefined ? deviceMemberId : members.some((m) => m.id === filter) ? filter : null;
  const scrollRef = useSessionScroll<HTMLDivElement>(`departures:scroll:${person ?? 'all'}`);
  const selected = new Set(person ? [person] : []);
  const stops = scopedDepartures(store.stops, selected);
  const routes = store.commuteRoutesEnabled ? scopedDepartures(store.routes, selected) : [];
  const [editor, setEditor] = useState<
    { kind: 'stop'; item?: DepartureStop } | { kind: 'route'; item?: SavedRoute } | { kind: 'choose' }
  >();
  const [map, setMap] = useState<MapView>();
  const [refreshing, setRefreshing] = useState(false);
  const hasAny = stops.length + routes.length > 0;
  const hasBoth = stops.length > 0 && routes.length > 0;
  useEffect(focusRequestedBoard, []);
  const close = () => setEditor(undefined);
  const saved = () => {
    playSound('eventSaved');
    haptic('tap');
    close();
  };
  const roadSource = (route: SavedRoute) => roadFeed(route, store.trafficProvider, secrets);
  const refresh = async () => {
    haptic('tap');
    setRefreshing(true);
    try {
      await Promise.all([
        ...stops.map((stop) => stopFeed(stop).refresh()),
        ...routes.map((route) => (route.mode === 'transit' ? journeyFeed(route) : roadSource(route)).refresh()),
      ]);
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <>
      <ModuleHeader
        title={t('nav.departures')}
        onSettings={onSettings}
        memberScope={{
          mode: 'family',
          multiSelect: false,
          selectedIds: selected,
          onSelectOnly: setFilter,
          onShowAll: () => setFilter(null),
        }}
        actions={
          <WappToolbar
            inHeader
            secondary={
              hasAny && (
                <button type="button" className="icon-btn" aria-label={t('common.refresh')} disabled={refreshing} onClick={refresh}>
                  <GlyphIcon glyph="⟳" name="refresh" />
                </button>
              )
            }
            primary={{
              label: t('common.add'),
              onClick: () => setEditor(store.commuteRoutesEnabled ? { kind: 'choose' } : { kind: 'stop' }),
            }}
          />
        }
      />
      <div className="dep-mod">
        <div className="dep-scroll" ref={scrollRef}>
          {!hasAny ? (
            <div className="dep-empty">
              <div className="dep-empty-orb" aria-hidden>
                🚆
              </div>
              <h3>{t(person ? 'departures.noneForMember' : 'departures.overviewEmptyTitle')}</h3>
              <p className="muted">{t('departures.overviewEmptyHint')}</p>
            </div>
          ) : (
            <div className={hasBoth ? 'dep-split' : 'dep-boards-grid'}>
              {['stop', 'route'].map((kind) => {
                const cards =
                  kind === 'stop'
                    ? stops.map((stop) => <StopCard key={stop.id} stop={stop} edit={() => setEditor({ kind: 'stop', item: stop })} />)
                    : routes.map((route) => (
                        <RouteCard
                          key={route.id}
                          route={route}
                          edit={() => setEditor({ kind: 'route', item: route })}
                          open={setMap}
                          roadSource={route.mode !== 'transit' ? roadSource(route) : undefined}
                          trafficProvider={store.trafficProvider}
                          tomtomKey={secrets.tomtomKey}
                          mapStyle={store.mapStyle}
                        />
                      ));
                return hasBoth ? (
                  <div className="dep-col-list" key={kind}>
                    {cards}
                  </div>
                ) : (
                  cards
                );
              })}
            </div>
          )}
          <a className="dep-credit muted small" href={TRANSIT_SOURCES} target="_blank" rel="noreferrer">
            {t('departures.dataSources')}
          </a>
        </div>
        {editor?.kind === 'choose' && (
          <Modal onClose={close} label={t('common.add')}>
            <div className="modal dep-choose">
              <button className="btn" onClick={() => setEditor({ kind: 'stop' })}>
                {t('departures.addStopTitle')}
              </button>
              <button className="btn" onClick={() => setEditor({ kind: 'route' })}>
                {t('departures.addRouteTitle')}
              </button>
              <button className="btn" onClick={close}>
                {t('common.cancel')}
              </button>
            </div>
          </Modal>
        )}
        {editor?.kind === 'stop' && (
          <StopEditor
            initial={editor.item}
            isNew={!editor.item}
            defaultMember={person}
            configuredStops={store.stops}
            onSave={(s) => {
              store.upsertStop(s, editor.item?.id);
              saved();
            }}
            onDelete={
              editor.item
                ? () => {
                    if (editor.item) store.removeStop(editor.item.id);
                    close();
                  }
                : undefined
            }
            onClose={close}
          />
        )}
        {editor?.kind === 'route' && (
          <RouteEditor
            initial={editor.item}
            isNew={!editor.item}
            defaultMember={person}
            defaultHome={store.home}
            onSave={(r, remember) => {
              store.upsertRoute(r, remember);
              saved();
            }}
            onDelete={
              editor.item
                ? () => {
                    if (editor.item) store.removeRoute(editor.item.id);
                    close();
                  }
                : undefined
            }
            onClose={close}
          />
        )}
        {map && (
          <Suspense fallback={null}>
            <RouteMapModal {...map} onClose={() => setMap(undefined)} />
          </Suspense>
        )}
      </div>
    </>
  );
}
