import { t } from '../../i18n';
import { useMinute } from '../../lib/clock';
import {
  PRODUCT_META,
  evaluateWalkStatus,
  filterDeparturesForStop,
  useDeparturesStore,
  useLiveDepartures,
  type DepartureStop,
  type LiveDeparture,
} from '../../lib/departures';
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
  const { stops } = useDeparturesStore();
  const primary = stops[0];
  const { byStop } = useLiveDepartures(primary ? [primary] : []);
  const now = useMinute();
  const list = primary ? filterDeparturesForStop(byStop[primary.id] ?? [], primary) : [];
  return <DeparturesView size={size} stop={primary} departures={list} now={now} onOpen={() => openModule('departures')} />;
}

function DeparturesView({
  size,
  stop,
  departures,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  stop?: DepartureStop;
  departures: LiveDeparture[];
  now: Date;
  onOpen: () => void;
}) {
  if (!stop) {
    return (
      <Empty action={t('departures.addStopBtn')} onAction={onOpen}>
        {t('departures.widgetEmpty')}
      </Empty>
    );
  }

  // Prefer reachable departures first
  const enriched = departures.map((d) => ({ dep: d, ...evaluateWalkStatus(d, stop.walkMin, now) }));
  const reachable = enriched.filter((x) => x.status === 'goNow' || x.status === 'ok');
  const shown = reachable.length > 0 ? reachable : enriched;

  if (shown.length === 0) {
    return <Empty>{t('departures.noDepartures')}</Empty>;
  }

  if (size === 's') {
    const first = shown[0];
    const meta = PRODUCT_META[first.dep.product];
    return (
      <div className="w-dep">
        <Head icon="🚆" title={stop.label || stop.name} />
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

  const limit = size === 'm' ? 2 : 5;
  return (
    <div className="w-dep">
      <Head icon="🚆" title={stop.label || stop.name} meta={`🚶 ${stop.walkMin}m`} />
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
      </div>
    </div>
  );
}
