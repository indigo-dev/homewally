import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey } from '../../lib/dates';
import { analyzeCycle, filterCycleLogs, useCycle, type CycleDayLog, type CycleSettings } from '../../lib/cycle';
import { CycleWheelSvg } from '../../cycle/CycleWheelSvg';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function CycleWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <CycleView
        size={size}
        logs={preview.cycle.logs}
        settings={preview.cycle.settings}
        now={preview.now}
        onOpen={() => openModule('cycle')}
      />
    );
  }
  return <CycleLive size={size} />;
}

function CycleLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { logs, settings } = useCycle();
  const now = useToday();
  // Use personal logs if present, else first member with logs
  const primaryMemberId = logs.some((l) => !l.memberId) ? undefined : logs[0]?.memberId;
  const scoped = filterCycleLogs(logs, primaryMemberId);
  return <CycleView size={size} logs={scoped} settings={settings} now={now} onOpen={() => openModule('cycle')} />;
}

function CycleView({
  size,
  logs,
  settings,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  logs: CycleDayLog[];
  settings: CycleSettings;
  now: Date;
  onOpen: () => void;
}) {
  const summary = analyzeCycle(logs, settings, now);

  if (!summary.currentDay) {
    return (
      <Empty action={t('cycle.checkInTitle')} onAction={onOpen}>
        {t('cycle.widgetEmpty')}
      </Empty>
    );
  }

  const nextText =
    summary.daysUntilNextPeriod === null
      ? '–'
      : summary.daysUntilNextPeriod <= 0
        ? t('common.today')
        : summary.daysUntilNextPeriod === 1
          ? t('common.tomorrow')
          : t('dashboard.inDays', { n: summary.daysUntilNextPeriod });

  if (size === 's') {
    return (
      <div className="w-cyc s">
        <Head icon="🌸" title={t('nav.cycle')} />
        <div className="w-cyc-body">
          <CycleWheelSvg summary={summary} showFertile={settings.showFertileWindow} discreet={settings.discreetMode} size={86} />
        </div>
      </div>
    );
  }

  const wheelSize = size === 'm' ? 88 : 132;
  const todayLogged = logs.some((l) => l.date === dayKey(now));

  return (
    <div className={`w-cyc ${size}`}>
      <Head
        icon="🌸"
        title={t('nav.cycle')}
        meta={settings.discreetMode ? `🌸 ${summary.currentDay}` : `${t('cycle.cycleDayLabel')} ${summary.currentDay}`}
      />
      <div className="w-cyc-body">
        <CycleWheelSvg summary={summary} showFertile={settings.showFertileWindow} discreet={settings.discreetMode} size={wheelSize} />
        <div className="w-cyc-meta">
          <strong>
            {settings.discreetMode ? t('cycle.discreetActive') : summary.phase ? t(`cycle.phases.${summary.phase}`) : t('titles.cycle')}
          </strong>
          <span className="muted small">
            {settings.discreetMode ? t('cycle.discreetNext') : t('cycle.nextPeriod')}: {nextText}
          </span>
          {size === 'l' && <span className="muted small">{todayLogged ? `✓ ${t('cycle.todayLogged')}` : t('cycle.tapToLog')}</span>}
        </div>
      </div>
    </div>
  );
}
