import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey } from '../../lib/dates';
import { PHASE_COLORS, analyzeCycle, filterCycleLogs, useCycle, type CycleDayLog, type CycleSettings } from '../../lib/cycle';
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
  const { memberById, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const now = useToday();
  const allowed = miniApps.builtInMembers?.cycle;
  const allowSet = allowed && allowed.length > 0 ? new Set(allowed) : null;
  const allowedLogs = allowSet ? logs.filter((l) => l.memberId && allowSet.has(l.memberId)) : logs;
  const preferredOwner = deviceMemberId && (!allowSet || allowSet.has(deviceMemberId)) ? deviceMemberId : undefined;
  const primaryMemberId =
    preferredOwner ??
    (allowSet ? (allowedLogs[0]?.memberId ?? allowed?.[0]) : allowedLogs.some((l) => !l.memberId) ? undefined : allowedLogs[0]?.memberId);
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
      <div className={`w-cyc ${size}`}>
        <Head icon="🌸" iconName="cycle" title={t('nav.cycle')} />
        <Empty action={t('cycle.checkInTitle')} onAction={onOpen}>
          {t('cycle.widgetEmpty')}
        </Empty>
      </div>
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

  const phaseColor = settings.discreetMode || !summary.phase ? 'var(--accent)' : PHASE_COLORS[summary.phase];
  const cycleLen = Math.max(1, summary.avgCycleLength || settings.defaultCycleLength || 28);
  const progressPct = Math.min(100, Math.max(4, Math.round((summary.currentDay / cycleLen) * 100)));
  const phaseLabel = settings.discreetMode
    ? t('cycle.discreetActive')
    : summary.phase
      ? t(`cycle.phases.${summary.phase}`)
      : t('titles.cycle');

  if (size === 's') {
    return (
      <div className="w-cyc s" style={{ '--cyc-c': phaseColor } as CSSProperties}>
        <Head icon="🌸" iconName="cycle" title={t('nav.cycle')} />
        <div className="w-cyc-body w-cyc-linear">
          <strong className="w-cyc-day-num">
            {summary.currentDay}
            <span>/{cycleLen}</span>
          </strong>
          <div className="w-cyc-bar" aria-hidden>
            <i style={{ width: `${progressPct}%` }} />
          </div>
          <span className="w-cyc-phase-pill">{phaseLabel}</span>
        </div>
      </div>
    );
  }

  const todayLogged = logs.some((l) => l.date === dayKey(now));

  return (
    <div className={`w-cyc ${size}`} style={{ '--cyc-c': phaseColor } as CSSProperties}>
      <Head
        icon="🌸"
        iconName="cycle"
        title={t('nav.cycle')}
        meta={settings.discreetMode ? `🌸 ${summary.currentDay}` : `${t('cycle.cycleDayLabel')} ${summary.currentDay}`}
      />
      <div className="w-cyc-body">
        <div className="w-cyc-stat-box">
          <strong className="w-cyc-day-num">
            {summary.currentDay}
            <span>/{cycleLen}</span>
          </strong>
          <div className="w-cyc-bar" aria-hidden>
            <i style={{ width: `${progressPct}%` }} />
          </div>
          <span className="w-cyc-phase-pill">{phaseLabel}</span>
        </div>
        <div className="w-cyc-meta">
          {member && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 700 }}>
              <Avatar member={member} size={20} ring={false} />
              {member.name}
            </span>
          )}
          <strong>{phaseLabel}</strong>
          <span className="muted small">
            {settings.discreetMode ? t('cycle.discreetNext') : t('cycle.nextPeriod')}: {nextText}
          </span>
          {size === 'l' && <span className="muted small">{todayLogged ? `✓ ${t('cycle.todayLogged')}` : t('cycle.tapToLog')}</span>}
        </div>
      </div>
    </div>
  );
}
