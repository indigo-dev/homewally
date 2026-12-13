import { t } from '../../i18n';
import { useMinute } from '../../lib/clock';
import { fmtTime } from '../../lib/dates';
import {
  PRODUCT_META,
  evaluateWalkStatus,
  filterDeparturesForStop,
  useDeparturesStore,
  useLiveDepartures,
  useLiveJourneys,
  type DepartureStop,
  type LiveDeparture,
  type LiveJourney,
  type SavedRoute,
} from '../../lib/departures';
import { formatDistanceKm, useLiveRoadRoutes, useTrafficSecrets, type LiveRoadRoute } from '../../lib/roadRouting';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function DeparturesWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <DeparturesView
        size={size}
        stop={preview.departures.stop}
        departures={preview.departures.list}
        now={preview.now}
        onOpen={() => openModule('departures')}
      />
    );
  }
  return <DeparturesLive size={size} />;
}

function DeparturesLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { stops, routes, trafficProvider } = useDeparturesStore();
  const { secrets } = useTrafficSecrets();
  const primaryStop = stops[0];
  const primaryRoute = routes[0];
  const needRoute = Boolean(primaryRoute && (!primaryStop || size === 'l'));
  const { byStop } = useLiveDepartures(primaryStop ? [primaryStop] : []);
  const { byRoute: transitByRoute } = useLiveJourneys(needRoute && primaryRoute?.mode === 'transit' ? [primaryRoute] : []);
  const { byRoute: roadByRoute } = useLiveRoadRoutes(
    needRoute && primaryRoute && primaryRoute.mode !== 'transit' ? [primaryRoute] : [],
    trafficProvider,
    secrets,
  );
  const now = useMinute();
  const list = primaryStop ? filterDeparturesForStop(byStop[primaryStop.id] ?? [], primaryStop) : [];
  const routeJourneys = primaryRoute ? (transitByRoute[primaryRoute.id] ?? []) : [];
  const roadRoute = primaryRoute ? roadByRoute[primaryRoute.id] : undefined;

  return (
    <DeparturesView
      size={size}
      stop={primaryStop}
      departures={list}
      route={primaryRoute}
      journeys={routeJourneys}
      road={roadRoute}
      now={now}
      onOpen={() => openModule('departures')}
    />
  );
}

function DeparturesView({
  size,
  stop,
  departures,
  route,
  journeys = [],
  road,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  stop?: DepartureStop;
  departures: LiveDeparture[];
  route?: SavedRoute;
  journeys?: LiveJourney[];
  road?: LiveRoadRoute;
  now: Date;
  onOpen: () => void;
}) {
  // Route-only fallback if no stops are configured yet
  if (!stop && route) {
    if (route.mode !== 'transit') {
      if (!road) {
        return (
          <div className="w-dep">
            <Head icon={route.icon} iconName="departures" title={route.label} />
            <Empty>{t('departures.noJourneys')}</Empty>
          </div>
        );
      }
      const modeIcon = route.mode === 'car' ? '🚗' : '🚲';
      if (size === 's') {
        return (
          <div className="w-dep">
            <Head icon={route.icon} iconName="departures" title={route.label} />
            <div className="w-dep-s">
              <span className="w-dep-cd">{road.durationMin} min</span>
              <span className="muted small">
                {modeIcon} {formatDistanceKm(road.distanceM)}
                {road.delayMin > 0 ? ` · +${road.delayMin}'` : ''}
              </span>
            </div>
          </div>
        );
      }
      return (
        <div className="w-dep">
          <Head icon={route.icon} iconName="departures" title={route.label} meta={formatDistanceKm(road.distanceM)} />
          <div className="w-dep-list">
            <div className="w-dep-row goNow">
              <span className="w-dep-line" style={{ background: 'var(--accent)' }}>
                {modeIcon}
              </span>
              <span className="w-dep-dir">{route.to.name}</span>
              <span className="w-dep-min">
                {road.durationMin}m{road.delayMin > 0 ? ` +${road.delayMin}` : ''}
              </span>
            </div>
          </div>
        </div>
      );
    }

    const first = journeys[0];
    if (!first) {
      return (
        <div className="w-dep">
          <Head icon={route.icon} iconName="departures" title={route.label} />
          <Empty>{t('departures.noJourneys')}</Empty>
        </div>
      );
    }
    if (size === 's') {
      return (
        <div className="w-dep">
          <Head icon={route.icon} iconName="departures" title={route.label} />
          <div className="w-dep-s">
            <span className="w-dep-cd">{first.durationMin} min</span>
            <span className="muted small">
              {fmtTime(new Date(first.departure))} → {fmtTime(new Date(first.arrival))}
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className="w-dep">
        <Head icon={route.icon} iconName="departures" title={route.label} meta={`${first.durationMin} min`} />
        <div className="w-dep-list">
          {journeys.slice(0, size === 'm' ? 2 : 4).map((j) => {
            const firstTransit = j.legs.find((l) => !l.walking);
            const color = firstTransit?.product ? PRODUCT_META[firstTransit.product].color : 'var(--accent)';
            return (
              <div key={j.id} className="w-dep-row">
                <span className="w-dep-line" style={{ background: color }}>
                  {firstTransit?.line ?? '🚶'}
                </span>
                <span className="w-dep-dir">
                  {fmtTime(new Date(j.departure))} → {fmtTime(new Date(j.arrival))}
                </span>
                <span className="w-dep-min">
                  {j.durationMin}m{j.delayMin > 0 ? ` +${j.delayMin}` : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!stop) {
    return (
      <div className="w-dep">
        <Head icon="🚆" iconName="departures" title={t('nav.departures')} />
        <Empty action={t('departures.addStopBtn')} onAction={onOpen}>
          {t('departures.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  // Prefer reachable departures first
  const enriched = departures.map((d) => ({ dep: d, ...evaluateWalkStatus(d, stop.walkMin, now) }));
  const reachable = enriched.filter((x) => x.status === 'goNow' || x.status === 'ok');
  const shown = reachable.length > 0 ? reachable : enriched;

  if (shown.length === 0) {
    return (
      <div className="w-dep">
        <Head icon="🚆" iconName="departures" title={stop.label || stop.name} />
        <Empty>{t('departures.noDepartures')}</Empty>
      </div>
    );
  }

  if (size === 's') {
    const first = shown[0];
    const meta = PRODUCT_META[first.dep.product];
    return (
      <div className="w-dep">
        <Head icon="🚆" iconName="departures" title={stop.label || stop.name} />
        <div className="w-dep-s">
          <span className="w-dep-line" style={{ background: meta.color }}>
            {first.dep.line}
          </span>
          <span className="w-dep-cd">{first.status === 'goNow' ? `🏃 ${first.mins}m` : `${first.mins} min`}</span>
          <span className="muted small" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {first.dep.direction}
          </span>
        </div>
      </div>
    );
  }

  const routeDuration = route ? (route.mode === 'transit' ? journeys[0]?.durationMin : road?.durationMin) : undefined;
  const routeDelay = route ? (route.mode === 'transit' ? (journeys[0]?.delayMin ?? 0) : (road?.delayMin ?? 0)) : 0;
  const routeSummary = size === 'l' && route && routeDuration ? { route, durationMin: routeDuration, delayMin: routeDelay } : null;
  const limit = size === 'm' ? 2 : routeSummary ? 4 : 5;

  return (
    <div className="w-dep">
      <Head icon="🚆" iconName="departures" title={stop.label || stop.name} meta={`🚶 ${stop.walkMin}m`} />
      <div className="w-dep-list">
        {shown.slice(0, limit).map(({ dep, mins, status }) => {
          const meta = PRODUCT_META[dep.product];
          return (
            <div key={`${dep.tripId}:${dep.plannedWhen}`} className={`w-dep-row ${status}`}>
              <span className="w-dep-line" style={{ background: meta.color }}>
                {dep.line}
              </span>
              <span className="w-dep-dir">{dep.direction}</span>
              <span className="w-dep-min">
                {status === 'goNow' ? `🏃 ${mins}m` : `${mins}m`}
                {dep.delayMin > 0 ? ` +${dep.delayMin}` : ''}
              </span>
            </div>
          );
        })}
        {routeSummary && (
          <div className="w-dep-row goNow">
            <span className="w-dep-line" style={{ background: 'var(--accent)' }}>
              {routeSummary.route.icon}
            </span>
            <span className="w-dep-dir">{routeSummary.route.label}</span>
            <span className="w-dep-min">
              {routeSummary.durationMin}m{routeSummary.delayMin > 0 ? ` +${routeSummary.delayMin}` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
