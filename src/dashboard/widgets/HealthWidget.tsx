import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { SPECIALTY_ICON, formatHealthRemaining, healthDaysUntil, healthStore, vaccineStatus, type HealthState } from '../../lib/health';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

interface HealthWidgetEntry {
  id: string;
  icon: string;
  title: string;
  memberId: string;
  days: number;
  tone: 'danger' | 'warn' | 'ok';
}

export function HealthWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <HealthView
        size={size}
        state={preview.health.state}
        members={preview.health.members}
        today={preview.now}
        onOpen={() => openModule('health')}
      />
    );
  }
  return <HealthLive size={size} />;
}

function HealthLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const state = usePersisted(healthStore);
  const today = useToday();
  const scopedMembers = useMemo(() => {
    const allowed = miniApps.builtInMembers?.health;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.health]);
  return <HealthView size={size} state={state} members={scopedMembers} today={today} onOpen={() => openModule('health')} />;
}

function HealthView({
  size,
  state,
  members,
  today,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: HealthState;
  members: Member[];
  today: Date;
  onOpen: () => void;
}) {
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const entries = useMemo<HealthWidgetEntry[]>(() => {
    const out: HealthWidgetEntry[] = [];
    for (const apt of state.appointments) {
      if (apt.done || !memberById.has(apt.memberId)) continue;
      const days = healthDaysUntil(apt.date, today);
      out.push({
        id: `a:${apt.id}`,
        icon: SPECIALTY_ICON[apt.specialty],
        title: apt.title,
        memberId: apt.memberId,
        days,
        tone: days < 0 ? 'danger' : days <= 7 ? 'warn' : 'ok',
      });
    }
    for (const chk of state.checkups) {
      if (!memberById.has(chk.memberId)) continue;
      const days = healthDaysUntil(chk.dueDate, today);
      out.push({
        id: `c:${chk.id}`,
        icon: SPECIALTY_ICON[chk.specialty],
        title: chk.title,
        memberId: chk.memberId,
        days,
        tone: days < 0 ? 'danger' : days <= 30 ? 'warn' : 'ok',
      });
    }
    for (const vac of state.vaccines) {
      if (!memberById.has(vac.memberId)) continue;
      const st = vaccineStatus(vac, today);
      if (st.status === 'expired' || st.status === 'soon') {
        out.push({
          id: `v:${vac.id}`,
          icon: '💉',
          title: vac.name,
          memberId: vac.memberId,
          days: st.daysLeft ?? 0,
          tone: st.status === 'expired' ? 'danger' : 'warn',
        });
      }
    }
    return out.sort((a, b) => a.days - b.days);
  }, [state, memberById, today]);

  const overdueCount = useMemo(() => entries.filter((e) => e.tone === 'danger').length, [entries]);
  const attentionCount = useMemo(() => entries.filter((e) => e.tone !== 'ok').length, [entries]);

  if (entries.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🩺" iconName="health" title={t('nav.health')} />
        <Empty action={t('health.addAppointmentBtn')} onAction={onOpen}>
          {t('health.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    const next = entries[0];
    const owner = memberById.get(next.memberId);
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🩺" iconName="health" title={t('nav.health')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : attentionCount > 0 ? 'warn' : 'ok'}`}>
              {attentionCount === 0 ? '✓' : attentionCount}
            </span>
            <span className="w-wg-sub">{attentionCount === 0 ? t('health.widgetAllCalm') : t('health.widgetDueShort')}</span>
          </div>
          <div className="w-wg-foot">
            <span className="w-wg-row-name">{next.title}</span>
            {owner && (
              <span className="w-wg-who">
                <Avatar member={owner} size={18} />
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    const top = entries.slice(0, 2);
    return (
      <div className="w-wg w-wg-m">
        <Head
          icon="🩺"
          iconName="health"
          title={t('nav.health')}
          meta={
            overdueCount > 0 ? (
              <span className="w-wg-pill danger">⚠ {overdueCount}</span>
            ) : attentionCount > 0 ? (
              <span className="w-wg-pill warn">{t('health.widgetDuePill', { n: attentionCount })}</span>
            ) : (
              <span className="w-wg-pill ok">✓</span>
            )
          }
        />
        <div className="w-wg-m-row">
          <div className="w-wg-stat-box">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : attentionCount > 0 ? 'warn' : 'ok'}`}>
              {attentionCount === 0 ? '✓' : attentionCount}
            </span>
            <span className="w-wg-sub">{attentionCount === 0 ? t('health.widgetAllCalm') : t('health.widgetDueShort')}</span>
          </div>
          <ul className="w-wg-mini-list">
            {top.map((e) => {
              const owner = memberById.get(e.memberId);
              return (
                <li key={e.id} className="w-wg-row">
                  <span className="w-wg-row-ico">{e.icon}</span>
                  <span className="w-wg-row-name">{e.title}</span>
                  {owner && <Avatar member={owner} size={18} />}
                  <span className={`w-wg-row-badge ${e.tone === 'danger' ? 'danger' : e.tone === 'warn' ? 'warn' : ''}`}>
                    {formatHealthRemaining(e.days)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  const list = entries.slice(0, size === 't' ? 3 : 4);
  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head
        icon="🩺"
        iconName="health"
        title={t('nav.health')}
        meta={
          overdueCount > 0 ? (
            <span className="w-wg-pill danger">⚠ {overdueCount}</span>
          ) : attentionCount > 0 ? (
            <span className="w-wg-pill warn">{t('health.widgetDuePill', { n: attentionCount })}</span>
          ) : (
            <span className="w-wg-pill ok">✓</span>
          )
        }
      />
      <ul className="w-wg-list">
        {list.map((e) => {
          const owner = memberById.get(e.memberId);
          return (
            <li key={e.id} className="w-wg-row">
              <span className="w-wg-row-ico">{e.icon}</span>
              <span className="w-wg-row-name">{e.title}</span>
              {owner && <Avatar member={owner} size={20} />}
              <span className={`w-wg-row-badge ${e.tone === 'danger' ? 'danger' : e.tone === 'warn' ? 'warn' : ''}`}>
                {formatHealthRemaining(e.days)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
