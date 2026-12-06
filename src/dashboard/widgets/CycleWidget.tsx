import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey } from '../../lib/dates';
import { analyzeCycle, filterCycleLogs, useCycle, type CycleDayLog, type CycleSettings } from '../../lib/cycle';
import { CycleWheelSvg } from '../../cycle/CycleWheelSvg';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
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
  const { memberById } = useStore();
  const miniApps = useMiniApps();
  const now = useToday();
  const allowed = miniApps.builtInMembers?.cycle;
  const allowSet = allowed && allowed.length > 0 ? new Set(allowed) : null;
  const allowedLogs = allowSet ? logs.filter((l) => l.memberId && allowSet.has(l.memberId)) : logs;
  const primaryMemberId = allowSet
    ? (allowedLogs[0]?.memberId ?? allowed?.[0])
    : allowedLogs.some((l) => !l.memberId)
      ? undefined
      : allowedLogs[0]?.memberId;
  const scoped = filterCycleLogs(allowedLogs, primaryMemberId);
  const member = primaryMemberId ? memberById.get(primaryMemberId) : undefined;
  return <CycleView size={size} logs={scoped} settings={settings} now={now} member={member} onOpen={() => openModule('cycle')} />;
}

function CycleView({
  size,
  logs,
  settings,
  now,
  member,
  onOpen,
}: {
  size: WidgetProps['size'];
  logs: CycleDayLog[];
  settings: CycleSettings;
  now: Date;
  member?: Member;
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
          {member && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 700 }}>
              <Avatar member={member} size={20} ring={false} />
              {member.name}
            </span>
          )}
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
