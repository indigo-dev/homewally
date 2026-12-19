import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { CleaningIcon } from '../../cleaning/CleaningIcon';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import {
  cleaningSettingsStore,
  cleaningStore,
  computeFairness,
  daysUntilDue,
  type CleaningSettings,
  type CleaningState,
} from '../../lib/cleaning';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function CleaningWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <CleaningView
        size={size}
        state={preview.cleaning.state}
        settings={preview.cleaning.settings}
        members={preview.cleaning.members}
        today={preview.now}
        onOpen={() => openModule('cleaning')}
      />
    );
  }
  return <CleaningLive size={size} />;
}

function CleaningLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const state = usePersisted(cleaningStore);
  const settings = usePersisted(cleaningSettingsStore);
  const today = useToday();

  const scoped = useMemo(() => {
    const ids = miniApps.builtInMembers?.cleaning;
    if (ids && ids.length > 0) {
      const filtered = members.filter((m) => ids.includes(m.id));
      if (filtered.length > 0) return filtered;
    }
    return members;
  }, [members, miniApps.builtInMembers]);

  return (
    <CleaningView size={size} state={state} settings={settings} members={scoped} today={today} onOpen={() => openModule('cleaning')} />
  );
}

function CleaningView({
  size,
  state,
  settings,
  members,
  today,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: CleaningState;
  settings: CleaningSettings;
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

  const fairness = useMemo(
    () => computeFairness(state.logs, memberIds, settings.fairnessWindowDays, today),
    [state.logs, memberIds, settings.fairnessWindowDays, today],
  );

  if (activeTasks.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🧽" iconName="cleaning" title={t('nav.cleaning')} />
        <Empty action={t('cleaning.starterBtn')} onAction={onOpen}>
          {t('cleaning.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const tone = fairness.balancePct >= 80 ? 'ok' : fairness.balancePct >= 55 ? 'warn' : 'danger';
  const formatDue = (days: number) =>
    days < 0
      ? t('cleaning.overdueDays', { n: Math.abs(days) })
      : days === 0
        ? t('cleaning.dueToday')
        : days === 1
          ? t('cleaning.dueTomorrow')
          : t('dashboard.inDays', { n: days });

  if (size === 's') {
    const nextItem = activeTasks[0];
    const nextMember = nextItem?.task.assigneeId ? memberById.get(nextItem.task.assigneeId) : undefined;
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🧽" iconName="cleaning" title={t('nav.cleaning')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : dueNowCount > 0 ? 'warn' : 'ok'}`}>
              {dueNowCount === 0 ? '✓' : dueNowCount}
            </span>
            <span className="w-wg-sub">{dueNowCount === 0 ? t('cleaning.widgetAllClear') : t('cleaning.dueNowShort')}</span>
          </div>
          {settings.fairnessEnabled && (
            <div className="w-wg-bar" aria-hidden>
              <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
            </div>
          )}
          <div className="w-wg-foot">
            <span className="w-wg-row-name">{settings.fairnessEnabled ? `⚖️ ${fairness.balancePct}%` : nextItem.task.title}</span>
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
          iconName="cleaning"
          title={t('nav.cleaning')}
          meta={
            overdueCount > 0 ? (
              <span className="w-wg-pill danger">{t('cleaning.overdueShort', { n: overdueCount })}</span>
            ) : settings.fairnessEnabled ? (
              <span className={`w-wg-pill ${tone}`}>⚖️ {fairness.balancePct}%</span>
            ) : dueNowCount > 0 ? (
              <span className="w-wg-pill warn">{t('cleaning.dueTodayCount', { n: dueNowCount })}</span>
            ) : (
              <span className="w-wg-pill ok">✓</span>
            )
          }
        />
        <div className="w-wg-m-row">
          <div className="w-wg-stat-box">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : dueNowCount > 0 ? 'warn' : 'ok'}`}>
              {settings.fairnessEnabled ? `${fairness.balancePct}%` : dueNowCount === 0 ? '✓' : dueNowCount}
            </span>
            {settings.fairnessEnabled && (
              <div className="w-wg-bar" aria-hidden>
                <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
              </div>
            )}
            <span className="w-wg-sub">
              {settings.fairnessEnabled
                ? t('cleaning.fairnessShort')
                : dueNowCount === 0
                  ? t('cleaning.widgetAllClear')
                  : t('cleaning.dueNowShort')}
            </span>
          </div>
          <ul className="w-wg-mini-list">
            {topTasks.map(({ task, days }) => {
              const who = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
              return (
                <li key={task.id} className="w-wg-row">
                  <span className="w-wg-row-ico" style={{ color: task.color }}>
                    <CleaningIcon icon={task.icon} size={14} />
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
        iconName="cleaning"
        title={t('nav.cleaning')}
        meta={
          settings.fairnessEnabled ? (
            <span className={`w-wg-pill ${tone}`}>⚖️ {fairness.balancePct}%</span>
          ) : overdueCount > 0 ? (
            <span className="w-wg-pill danger">{t('cleaning.overdueShort', { n: overdueCount })}</span>
          ) : dueNowCount > 0 ? (
            <span className="w-wg-pill warn">{t('cleaning.dueTodayCount', { n: dueNowCount })}</span>
          ) : (
            <span className="w-wg-pill ok">✓</span>
          )
        }
      />
      {settings.fairnessEnabled && (
        <div className="w-wg-bar-wrap">
          <div className="w-wg-bar" aria-hidden>
            <i className={tone} style={{ width: `${fairness.balancePct}%` }} />
          </div>
        </div>
      )}
      <ul className="w-wg-list">
        {listTasks.map(({ task, days }) => {
          const who = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
          return (
            <li key={task.id} className="w-wg-row">
              <span className="w-wg-row-ico" style={{ color: task.color }}>
                <CleaningIcon icon={task.icon} size={14} />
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
