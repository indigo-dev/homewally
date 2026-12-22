import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmtTime } from '../lib/dates';
import { useDepartureFeed } from '../lib/departureFeed';
import {
  PRODUCT_META,
  departureBoard,
  googleMapsDirectionsUrl,
  journeyBoard,
  journeyFeed,
  scopedDepartures,
  stopFeed,
  useDeparturesStore,
  type DepartureStop,
  type LiveJourney,
  type SavedRoute,
} from '../lib/departures';
import { haptic } from '../lib/haptics';
import { formatDistanceKm, roadFeed, useTrafficSecrets, type LiveRoadRoute } from '../lib/roadRouting';
import { playSound } from '../lib/sounds';
import { TRANSIT_SOURCES } from '../lib/transitous';
import { useStore } from '../store';
import { RouteEditor } from './RouteEditor';
import { StopEditor } from './StopEditor';
import { atTime, departureTime, feedNotice, focusRequestedBoard, journeyInfo, journeyTime, leaveIn, roadEstimate } from './presentation';
import './departures.css';

const RouteMapModal = lazy(() => import('./RouteMapModal'));
type MapView = { route: SavedRoute; journey?: LiveJourney; road?: LiveRoadRoute };

function BoardHeader({ item, updated, edit }: { item: DepartureStop | SavedRoute; updated?: number; edit: () => void }) {
  const { memberById } = useStore();
  const members = item.memberIds.map((id) => memberById.get(id)).filter((m) => m !== undefined);
  const route = 'mode' in item ? item : undefined;
  return (
    <header className="dep-board-head">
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
      {route && (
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
                <small>{departureTime(first.dep, now)}</small>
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
                  <small>{departureTime(dep, now)}</small>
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
}: {
  route: SavedRoute;
  edit: () => void;
  open: (view: MapView) => void;
  roadSource?: ReturnType<typeof roadFeed>;
}) {
  useMinute();
  const now = new Date();
  const transit = useDepartureFeed(route.mode === 'transit' ? journeyFeed(route) : undefined, now);
  const roadState = useDepartureFeed(roadSource, now);
  const live = roadSource ? roadState : transit;
  const road = roadState.data;
  const { first, rows, target } = journeyBoard(transit.data ?? [], route, now);
  const notice = feedNotice(live);
  return (
    <section id={`route:${route.id}`} tabIndex={-1} className="dep-route-card">
      <BoardHeader item={route} updated={live.stale ? undefined : live.updated} edit={edit} />
      {notice ? (
        <BoardMessage>{notice}</BoardMessage>
      ) : road ? (
        <button type="button" className="dep-row dep-lead dep-journey-hero" onClick={() => open({ route, road })}>
          <div className="dep-row-main">
            <strong>{roadEstimate(route.arriveBy, road.durationMin, now)}</strong>
            <small>
              {t('departures.walkShort', { n: road.durationMin })} · {formatDistanceKm(road.distanceM)} ·{' '}
              {t(`departures.providers.${road.provider}.short`)}
            </small>
            <small>
              {road.hasLiveTraffic
                ? road.delayMin
                  ? t('departures.trafficDelay', { n: road.delayMin })
                  : t('departures.trafficFree')
                : t('departures.trafficNone')}
            </small>
          </div>
          <span className="dep-map-chip">{t('departures.showMap')}</span>
        </button>
      ) : (
        <>
          {first ? (
            <button type="button" className="dep-row dep-lead dep-journey-hero" onClick={() => open({ route, journey: first })}>
              <div className="dep-row-main">
                <strong>{journeyTime(first, now)}</strong>
                <small>{journeyInfo(first)}</small>
                {target && <small>{t('departures.onTarget', { time: atTime(target, now) })}</small>}
              </div>
              <span className="dep-map-chip">{t('departures.showMap')}</span>
            </button>
          ) : (
            <BoardMessage>{target ? t('departures.noMatch', { time: atTime(target, now) }) : t('departures.noJourneys')}</BoardMessage>
          )}
          {rows
            .filter((j) => j !== first)
            .map((j) =>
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
      )}
    </section>
  );
}

export function DeparturesModule() {
  const store = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const { members, deviceMemberId } = useStore();
  const [filter, setFilter] = useState<string | null | undefined>();
  const person = filter === undefined ? deviceMemberId : members.some((m) => m.id === filter) ? filter : null;
  const selected = new Set(person ? [person] : []);
  const stops = scopedDepartures(store.stops, selected);
  const routes = scopedDepartures(store.routes, selected);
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
    <div className="dep-mod">
      <div className="dep-toolbar">
        {members.length > 0 && (
          <PersonPicker
            mode="single"
            members={members}
            value={person}
            onChange={setFilter}
            label={t('calendar.memberFilter')}
            allOption={{ label: t('common.all') }}
            className="dep-people"
          />
        )}
        <WappToolbar
          secondary={
            hasAny && (
              <button type="button" className="icon-btn" aria-label={t('common.refresh')} disabled={refreshing} onClick={refresh}>
                <GlyphIcon glyph="⟳" name="refresh" />
              </button>
            )
          }
          primary={{ label: t('common.add'), onClick: () => setEditor({ kind: 'choose' }) }}
        />
      </div>
      <div className="dep-scroll">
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
  );
}
