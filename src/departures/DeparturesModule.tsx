import { ModuleHeader } from '../components/Header';
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { contrastInk } from '../lib/colors';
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
  type JourneyLeg,
  type LiveJourney,
  type MapStyleId,
  type SavedRoute,
} from '../lib/departures';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSize } from '../lib/hooks';
import { formatDistanceKm, roadFeed, useTrafficSecrets, type LiveRoadRoute, type TrafficProvider } from '../lib/roadRouting';
import { playSound } from '../lib/sounds';
import { TRANSIT_SOURCES } from '../lib/transitous';
import { useArriving } from '../lib/useArriving';
import { useGlide } from '../lib/useGlide';
import { useLifeSign } from '../lib/useLifeSign';
import { useStore } from '../store';
import { RouteEditor } from './RouteEditor';
import { RouteStrip, stretchColor } from './RouteStrip';
import { StopEditor } from './StopEditor';
import { Track, type TrackSurprise } from './Track';
import { Traveller, Vehicle } from './Vehicle';
import {
  isTallWay,
  journeyStretches,
  nextTimes,
  rideKey,
  roadStretches,
  stretchAt,
  worstStretch,
  type BoardRow,
  type Stretch,
} from './way';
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
  timeLeft,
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

/** How long a picked ride or a place on the route stays before the view returns to what is next. */
const REST_MS = 60_000;

function RideRow({ row, now, picked, onPick }: { row: BoardRow; now: Date; picked: boolean; onPick: () => void }) {
  const { dep, status, leave } = row;
  const color = PRODUCT_META[dep.product].color;
  const content = (
    <>
      <span className="dep-line-badge" style={{ background: color, color: contrastInk(color) }}>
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
    </>
  );
  return status === 'cancelled' || status === 'missed' ? (
    <div className={`dep-row st-${status}`}>{content}</div>
  ) : (
    <button type="button" className="dep-row dep-j-alt" aria-pressed={picked} onClick={onPick}>
      {content}
    </button>
  );
}

/** The next rides that can still be reached, with the clock time first. A tap looks at that ride. */
function NextTimes({
  rows,
  picked,
  roomy,
  onPick,
  onAll,
}: {
  rows: readonly BoardRow[];
  picked?: BoardRow;
  roomy: boolean;
  onPick: (row: BoardRow) => void;
  onAll: () => void;
}) {
  const [ref, { width }] = useSize<HTMLDivElement>('width');
  return (
    <div ref={ref} className="dep-times" role="group" aria-label={t('departures.nextTimes')}>
      {nextTimes(rows, width, roomy).map((row) => {
        const color = PRODUCT_META[row.dep.product].color;
        return (
          <button
            key={rideKey(row.dep)}
            type="button"
            className="dep-time"
            aria-pressed={row === picked}
            title={row.dep.direction}
            onClick={() => onPick(row)}
          >
            <b>{fmtTime(new Date(row.dep.when))}</b>
            <span className="dep-time-line" style={{ background: color, color: contrastInk(color) }}>
              {row.dep.line}
            </span>
            <small>
              {leaveIn(row.remaining)}
              {isNoticeableDelay(row.dep) && <span className="dep-delay late"> +{row.dep.delayMin}</span>}
            </small>
          </button>
        );
      })}
      <button type="button" className="dep-time is-all" onClick={onAll}>
        {t('departures.allDepartures')}
      </button>
    </div>
  );
}

function StopCard({ stop, edit, lively, roomy }: { stop: DepartureStop; edit: () => void; lively: boolean; roomy: boolean }) {
  useMinute();
  const now = new Date();
  const live = useDepartureFeed(stopFeed(stop), now);
  const { rows, first, reachable } = departureBoard(live.data ?? [], stop, now);
  const notice = feedNotice(live);
  const [wanted, setWanted] = useState<string>();
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    const timer = window.setTimeout(() => setWanted(undefined), REST_MS);
    return () => window.clearTimeout(timer);
  }, [wanted]);
  const picked = reachable.find((row) => rideKey(row.dep) === wanted) ?? first;
  const cancelled = rows.find((row) => row.status === 'cancelled' && row.remaining >= 0);
  const surprise = useLifeSign<TrackSurprise>(lively && !notice && !!picked, () => {
    const kinds: TrackSurprise[] = ['dog', 'ducks', 'wink'];
    return kinds[Math.floor(Math.random() * kinds.length)];
  });
  const pick = (row: BoardRow) => {
    haptic('tap');
    setWanted(row === first ? undefined : rideKey(row.dep));
  };
  const title = stop.label || stop.name;
  return (
    <section id={`stop:${stop.id}`} tabIndex={-1} className="dep-board-card" data-glide={stop.id} data-glide-size="">
      <BoardHeader item={stop} updated={live.stale ? undefined : live.updated} edit={edit} />
      <div className="dep-way">
        {notice || !rows.length ? (
          <BoardMessage>{notice ?? t('departures.noDepartures')}</BoardMessage>
        ) : picked ? (
          <div className="dep-lead">
            <div className="dep-row-main">
              <strong className="dep-left">{timeLeft(picked.remaining)}</strong>
              <span>{t('departures.leaveAt', { time: atTime(picked.leave, now) })}</span>
            </div>
            <div className="dep-row-main dep-lead-ride">
              <b>
                {picked.dep.line} · {picked.dep.direction}
              </b>
              <DepartureTimeMeta dep={picked.dep} now={now} />
            </div>
          </div>
        ) : (
          <div className="dep-lead">
            <strong className="dep-left">{t('departures.noReach')}</strong>
          </div>
        )}
        {!notice && cancelled && (
          <p className="dep-cancelled">
            {t('departures.cancelledAt', { line: cancelled.dep.line, time: atTime(new Date(cancelled.dep.when), now) })}
          </p>
        )}
        <Track
          rows={rows}
          walkMin={stop.walkMin}
          now={now}
          first={first}
          picked={picked}
          onPick={pick}
          still={!!notice || !rows.length}
          surprise={surprise}
        />
        {!notice && rows.length > 0 && (
          <NextTimes rows={rows} picked={picked} roomy={roomy} onPick={pick} onAll={() => setListOpen(true)} />
        )}
      </div>
      {listOpen && (
        <Modal onClose={() => setListOpen(false)} label={`${title} · ${t('departures.allDepartures')}`}>
          <div className="modal dep-list-modal">
            <header className="dep-map-head">
              <div className="dep-board-title">
                <h3>{title}</h3>
                <small className="muted">{t('departures.walkFromHome', { n: stop.walkMin })}</small>
              </div>
              <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setListOpen(false)}>
                ✕
              </button>
            </header>
            <div className="dep-list-body">
              {notice || !rows.length ? (
                <BoardMessage>{notice ?? t('departures.noDepartures')}</BoardMessage>
              ) : (
                rows.map((row) => (
                  <RideRow
                    key={rideKey(row.dep)}
                    row={row}
                    now={now}
                    picked={row === picked}
                    onPick={() => {
                      pick(row);
                      setListOpen(false);
                    }}
                  />
                ))
              )}
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

const legColor = (leg?: JourneyLeg) => (!leg || leg.walking ? undefined : PRODUCT_META[leg.product ?? 'bus'].color);

/** What the strip says while someone moves along it, and what matters while nobody does. */
function stripText(route: SavedRoute, stretches: Stretch[], at: number | undefined, road?: LiveRoadRoute, journey?: LiveJourney) {
  const here = stretchAt(stretches, at ?? 0);
  if (journey) {
    if (at === undefined || !here) return journeyInfo(journey);
    const start = Date.parse(journey.departure);
    const time = fmtTime(new Date(start + at * (Date.parse(journey.arrival) - start)));
    const leg = journey.legs[here.stretch.leg ?? 0];
    if (here.waiting) return `${time} · ${t('departures.changeHere', { name: leg.destinationName })}`;
    return leg.walking ? `${time} · ${t('departures.walkLeg')}` : `${time} · ${leg.line ?? ''} → ${leg.destinationName}`;
  }
  if (!road) return '';
  const distance = (share: number) => formatDistanceKm(road.distanceM * share);
  if (at !== undefined && here) {
    return [
      t('departures.stretchAfter', { distance: distance(at) }),
      road.hasLiveTraffic && t(`departures.trafficState.${here.stretch.level ?? 'none'}`),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (!road.hasLiveTraffic) return route.mode === 'bike' ? formatDistanceKm(road.distanceM) : t('departures.trafficNone');
  const worst = worstStretch(stretches);
  return worst
    ? t('departures.stretchWorst', {
        state: t(`departures.trafficState.${worst.level ?? 'none'}`),
        distance: distance(worst.from),
        length: distance(worst.to - worst.from),
      })
    : t('departures.trafficFree');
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
  const way = road ? road.coords : (first?.legs.flatMap((leg) => leg.coords) ?? []);
  const ends: [number, number][] = [
    [route.from.lat, route.from.lon],
    [route.to.lat, route.to.lon],
  ];
  const tall = isTallWay(way.length > 1 ? way : ends);
  const notice = feedNotice(live);
  const canOpen = Boolean(road || first);
  const altRows = !road ? rows.filter((j) => j !== first) : [];
  const [at, setAt] = useState<number>();
  useEffect(() => {
    if (at === undefined) return;
    const timer = window.setTimeout(() => setAt(undefined), REST_MS);
    return () => window.clearTimeout(timer);
  }, [at]);
  const stretches = road ? roadStretches(road) : first ? journeyStretches(first) : [];
  const here = stretchAt(stretches, at ?? 0);
  const leg = first && here?.stretch.leg !== undefined ? first.legs[here.stretch.leg] : undefined;
  const text = stripText(route, stretches, at, road, first);

  const openDetail = () => {
    if (road) open({ route, road });
    else if (first) open({ route, journey: first });
  };

  return (
    <section
      id={`route:${route.id}`}
      tabIndex={-1}
      className={`dep-route-card ${tall ? 'is-tall' : ''}`}
      data-glide={route.id}
      data-glide-size=""
    >
      <BoardHeader item={route} updated={live.stale ? undefined : live.updated} edit={edit} onOpen={canOpen ? openDetail : undefined} />
      {notice ? (
        <BoardMessage>{notice}</BoardMessage>
      ) : road ? (
        <div className="dep-lead">
          <div className="dep-row-main">
            <span>{t('departures.ifYouLeaveNow')}</span>
            <strong className="dep-left">{t('departures.walkShort', { n: road.durationMin })}</strong>
          </div>
          <div className="dep-row-main dep-lead-ride">
            <b>{t('departures.etaAt', { time: atTime(new Date(now.getTime() + road.durationMin * 60_000), now) })}</b>
            {route.mode === 'car' && (
              <span className={`dep-traffic tf-${road.traffic}`}>
                {road.hasLiveTraffic
                  ? road.delayMin
                    ? t('departures.trafficDelay', { n: road.delayMin })
                    : t('departures.trafficFree')
                  : t('departures.trafficState.none')}
              </span>
            )}
            {target && <small>{roadEstimate(route.arriveBy, road.durationMin, now)}</small>}
          </div>
        </div>
      ) : first ? (
        <div className="dep-lead">
          <div className="dep-row-main">
            <strong className="dep-left">
              {timeLeft(Math.max(0, Math.floor((Date.parse(first.departure) - now.getTime()) / 60_000)))}
            </strong>
            <span>{t('departures.leaveAt', { time: atTime(new Date(first.departure), now) })}</span>
          </div>
          <div className="dep-row-main dep-lead-ride">
            <b>{t('departures.arriveAt', { time: atTime(new Date(first.arrival), now) })}</b>
            {target && <small>{t('departures.onTarget', { time: atTime(target, now) })}</small>}
          </div>
        </div>
      ) : (
        <BoardMessage>{target ? t('departures.noMatch', { time: atTime(target, now) }) : t('departures.noJourneys')}</BoardMessage>
      )}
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
            at={at === undefined ? undefined : here?.point}
            trafficProvider={trafficProvider}
            tomtomKey={tomtomKey}
            mapStyle={mapStyle}
            className="dep-route-map-canvas"
          />
        </Suspense>
        {canOpen && <span className="dep-route-expand-pill">{t('departures.showMap')}</span>}
      </button>
      {stretches.length > 0 && (
        <div className="dep-route-strip">
          <RouteStrip
            stretches={stretches}
            color={(stretch) => (first ? legColor(first.legs[stretch.leg ?? 0]) : stretchColor(stretch.level ?? 'none'))}
            at={at ?? 0}
            onMove={setAt}
            label={t('departures.stripLabel', { name: route.label })}
            valueText={text}
          >
            {leg && !leg.walking && !here?.waiting ? (
              <Vehicle product={leg.product ?? 'bus'} line={leg.line ?? ''} flip />
            ) : (
              <Traveller mode={route.mode} />
            )}
          </RouteStrip>
          <p className={at === undefined && road?.hasLiveTraffic ? `dep-traffic tf-${road.traffic}` : undefined}>{text}</p>
        </div>
      )}
      {!notice &&
        altRows.map((j) =>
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
  const arriving = useArriving(2500);
  const room = useRef<HTMLDivElement>(null);
  useGlide(room, [...stops, ...routes].map((item) => item.id).join());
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
            <div ref={room} className={`dep-room ${arriving ? 'is-arriving' : ''}`}>
              {['stop', 'route'].map((kind) => {
                const cards =
                  kind === 'stop'
                    ? stops.map((stop, i) => (
                        <StopCard
                          key={stop.id}
                          stop={stop}
                          lively={i === 0}
                          roomy={!routes.length}
                          edit={() => setEditor({ kind: 'stop', item: stop })}
                        />
                      ))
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
                return (
                  cards.length > 0 && (
                    <div
                      className={`dep-zone is-${kind}s`}
                      key={kind}
                      data-n={Math.min(cards.length, 5)}
                      data-odd={cards.length % 2 === 1 || undefined}
                    >
                      {cards}
                    </div>
                  )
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
