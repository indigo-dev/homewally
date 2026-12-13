import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { FlatshareIcon } from '../../flatshare/FlatshareIcon';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import {
  computeFairness,
  daysUntilDue,
  flatshareSettingsStore,
  flatshareStore,
  type FlatshareSettings,
  type FlatshareState,
} from '../../lib/flatshare';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function FlatshareWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <FlatshareView
        size={size}
        state={preview.flatshare.state}
        settings={preview.flatshare.settings}
        members={preview.flatshare.members}
        today={preview.now}
        onOpen={() => openModule('flatshare')}
      />
    );
  }
  return <FlatshareLive size={size} />;
}

function FlatshareLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const state = usePersisted(flatshareStore);
  const settings = usePersisted(flatshareSettingsStore);
  const today = useToday();

  const residents = useMemo(() => {
    const scoped = miniApps.builtInMembers?.flatshare;
    if (scoped && scoped.length > 0) {
      const filtered = members.filter((m) => scoped.includes(m.id));
      if (filtered.length > 0) return filtered;
    }
    return members;
  }, [members, miniApps.builtInMembers]);

  return (
    <FlatshareView size={size} state={state} settings={settings} members={residents} today={today} onOpen={() => openModule('flatshare')} />
  );
}

function FlatshareView({
  size,
  state,
  settings,
  members,
  today,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: FlatshareState;
  settings: FlatshareSettings;
  members: Member[];
  today: Date;
  onOpen: () => void;
}) {
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);

  const activeTasks = useMemo(
    () =>
      state.tasks
        .filter((task) => task.active)
        .map((task) => ({ task, days: daysUntilDue(task.dueDate, today) }))
        .sort((a, b) => a.days - b.days || b.task.points - a.task.points),
    [state.tasks, today],
  );

  const overdueCount = useMemo(() => activeTasks.filter((x) => x.days < 0).length, [activeTasks]);
  const dueNowCount = useMemo(() => activeTasks.filter((x) => x.days <= 0).length, [activeTasks]);
  const lowSuppliesCount = useMemo(() => state.supplies.filter((s) => s.status === 'low').length, [state.supplies]);

  const fairness = useMemo(
    () => computeFairness(state.logs, memberIds, settings.fairnessWindowDays, today),
    [state.logs, memberIds, settings.fairnessWindowDays, today],
  );

  if (activeTasks.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🧽" iconName="flatshare" title={t('nav.flatshare')} />
        <Empty action={t('flatshare.starterBtn')} onAction={onOpen}>
          {t('flatshare.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const tone = fairness.balancePct >= 80 ? 'ok' : fairness.balancePct >= 55 ? 'warn' : 'danger';
  const formatDue = (days: number) =>
    days < 0
      ? t('flatshare.overdueDays', { n: Math.abs(days) })
      : days === 0
        ? t('flatshare.dueToday')
        : days === 1
          ? t('flatshare.dueTomorrow')
          : t('dashboard.inDays', { n: days });

  if (size === 's') {
    const nextItem = activeTasks[0];
    const nextMember = nextItem?.task.assigneeId ? memberById.get(nextItem.task.assigneeId) : undefined;
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🧽" iconName="flatshare" title={t('nav.flatshare')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : dueNowCount > 0 ? 'warn' : 'ok'}`}>
              {dueNowCount === 0 ? '✓' : dueNowCount}
            </span>
            <span className="w-wg-sub">{dueNowCount === 0 ? t('flatshare.widgetAllClear') : t('flatshare.dueNowShort')}</span>
          </div>
          <div className="w-wg-bar" aria-hidden>
            <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
          </div>
          <div className="w-wg-foot">
            <span>⚖️ {fairness.balancePct}%</span>
            {nextMember && (
              <span className="w-wg-who">
                <Avatar member={nextMember} size={18} />
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    const topTasks = activeTasks.slice(0, 2);
    return (
      <div className="w-wg w-wg-m">
        <Head
          icon="🧽"
          iconName="flatshare"
          title={t('nav.flatshare')}
          meta={
            overdueCount > 0 ? (
              <span className="w-wg-pill danger">{t('flatshare.overdueShort', { n: overdueCount })}</span>
            ) : (
              <span className={`w-wg-pill ${tone}`}>⚖️ {fairness.balancePct}%</span>
            )
          }
        />
        <div className="w-wg-m-row">
          <div className="w-wg-stat-box">
            <span className={`w-wg-big ${tone}`}>{fairness.balancePct}%</span>
            <div className="w-wg-bar" aria-hidden>
              <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
            </div>
            <span className="w-wg-sub">{t('flatshare.fairnessShort')}</span>
          </div>
          <ul className="w-wg-mini-list">
            {topTasks.map(({ task, days }) => {
              const who = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
              return (
                <li key={task.id} className="w-wg-row">
                  <span className="w-wg-row-ico" style={{ color: task.color }}>
                    <FlatshareIcon icon={task.icon} />
                  </span>
                  <span className="w-wg-row-name">{task.title}</span>
                  {who && <Avatar member={who} size={18} />}
                  <span className={`w-wg-row-badge ${days < 0 ? 'danger' : days === 0 ? 'warn' : ''}`}>{formatDue(days)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  const listTasks = activeTasks.slice(0, size === 't' ? 3 : 4);
  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head
        icon="🧽"
        iconName="flatshare"
        title={t('nav.flatshare')}
        meta={
          <span className={`w-wg-pill ${tone}`}>
            ⚖️ {fairness.balancePct}%{lowSuppliesCount > 0 ? ` · 🧻 ${lowSuppliesCount}` : ''}
          </span>
        }
      />
      <div className="w-wg-bar-wrap">
        <div className="w-wg-bar" aria-hidden>
          <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
        </div>
      </div>
      <ul className="w-wg-list">
        {listTasks.map(({ task, days }) => {
          const who = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
          return (
            <li key={task.id} className="w-wg-row">
              <span className="w-wg-row-ico" style={{ color: task.color }}>
                <FlatshareIcon icon={task.icon} />
              </span>
              <span className="w-wg-row-name">{task.title}</span>
              {who && <Avatar member={who} size={20} />}
              <span className={`w-wg-row-badge ${days < 0 ? 'danger' : days === 0 ? 'warn' : ''}`}>{formatDue(days)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
