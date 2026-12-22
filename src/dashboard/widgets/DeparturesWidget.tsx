import { type ReactNode } from 'react';
import { atTime, departureTime, feedNotice, journeyTime, leaveIn, requestBoard, roadEstimate } from '../../departures/presentation';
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
} from '../../lib/departures';
import { roadFeed, useTrafficSecrets } from '../../lib/roadRouting';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function DeparturesWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  if (!preview) return <LiveWidget size={size} />;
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

function BoardButton({ id, children }: { id: string; children: ReactNode }) {
  const { openModule } = useDash();
  return (
    <button
      type="button"
      className="w-dep-row"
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
      ) : (
        <>
          <b>
            {first.dep.line} · {first.dep.direction}
          </b>
          <strong className="w-dep-cd">
            {size === 's' ? t('departures.leaveAt', { time: atTime(first.leave, now) }) : leaveIn(first.remaining)}
          </strong>
          <span>
            {size === 's' ? (
              <span className="w-dep-detail">{leaveIn(first.remaining)} · </span>
            ) : (
              `${t('departures.leaveAt', { time: atTime(first.leave, now) })} · `
            )}
            {size === 's' ? t('departures.departsAt', { time: atTime(new Date(first.dep.when), now) }) : departureTime(first.dep, now)}
          </span>
          {size !== 's' && warning}
          {alternative && (size === 'l' || (size === 'm' && !warning)) && (
            <span>
              {alternative.dep.line} · {alternative.dep.direction} · {t('departures.leaveAt', { time: atTime(alternative.leave, now) })}
            </span>
          )}
        </>
      )}
    </BoardButton>
  );
}

function LiveWidget({ size }: WidgetProps) {
  const { openModule } = useDash();
  const { deviceMemberId } = useStore();
  const { stops, routes, trafficProvider } = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const selected = new Set(deviceMemberId ? [deviceMemberId] : []);
  const station = scopedDepartures(stops, selected)[0];
  const route = !station || size === 'l' ? scopedDepartures(routes, selected)[0] : undefined;
  useMinute();
  const now = new Date();
  const departures = useDepartureFeed(station ? stopFeed(station) : undefined, now);
  const transit = useDepartureFeed(route?.mode === 'transit' ? journeyFeed(route) : undefined, now);
  const road = useDepartureFeed(route && route.mode !== 'transit' ? roadFeed(route, trafficProvider, secrets) : undefined, now);
  const board = route && journeyBoard(transit.data ?? [], route, now);
  const routeNotice = feedNotice(route?.mode === 'transit' ? transit : road);
  const cancelled = board?.rows.find((j) => j.cancelled);
  return (
    <div className="w-dep">
      <Head title={station?.label || station?.name || route?.label || t('nav.departures')} />
      {!station && !route ? (
        <Empty action={t('common.add')} onAction={() => openModule('departures')}>
          {t(deviceMemberId ? 'departures.noneForMember' : 'departures.overviewEmptyTitle')}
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
                (road.data ? (
                  <>
                    <strong className="w-dep-cd">{t('departures.walkShort', { n: road.data.durationMin })}</strong>
                    <span>{roadEstimate(route.arriveBy, road.data.durationMin, now)}</span>
                    <span>
                      {road.data.hasLiveTraffic
                        ? road.data.delayMin
                          ? t('departures.trafficDelay', { n: road.data.delayMin })
                          : t('departures.trafficFree')
                        : t('departures.trafficNone')}
                    </span>
                  </>
                ) : board.first ? (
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
