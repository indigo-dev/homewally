import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { ReminderIcon } from '../../reminders/ReminderIcon';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { daysUntilDue, formatReminderCountdown, reminderUrgency, remindersStore, type RemindersState } from '../../lib/reminders';
import { usePersisted } from '../../lib/persisted';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function RemindersWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <RemindersView
        size={size}
        state={preview.reminders.state}
        members={preview.reminders.members}
        today={preview.now}
        onOpen={() => openModule('reminders')}
      />
    );
  }
  return <RemindersLive size={size} />;
}

function RemindersLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const state = usePersisted(remindersStore);
  const today = useToday();
  return <RemindersView size={size} state={state} members={members} today={today} onOpen={() => openModule('reminders')} />;
}

function RemindersView({
  size,
  state,
  members,
  today,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: RemindersState;
  members: Member[];
  today: Date;
  onOpen: () => void;
}) {
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const entityById = useMemo(() => new Map(state.entities.map((e) => [e.id, e])), [state.entities]);

  const active = useMemo(
    () =>
      state.items
        .filter((item) => item.active && entityById.has(item.entityId))
        .map((item) => {
          const entity = entityById.get(item.entityId)!;
          const days = daysUntilDue(item.dueDate, today);
          const urgency = reminderUrgency(item, today);
          return { item, entity, days, urgency };
        })
        .sort((a, b) => a.days - b.days),
    [state.items, entityById, today],
  );

  const overdueCount = useMemo(() => active.filter((x) => x.urgency === 'overdue').length, [active]);
  const attentionCount = useMemo(() => active.filter((x) => x.urgency !== 'ok').length, [active]);

  if (active.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🔔" iconName="reminders" title={t('nav.reminders')} />
        <Empty action={t('reminders.setupFirstBtn')} onAction={onOpen}>
          {t('reminders.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    const next = active[0];
    const ownerId = next.item.memberId ?? next.entity.memberId;
    const owner = ownerId ? memberById.get(ownerId) : undefined;
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🔔" iconName="reminders" title={t('nav.reminders')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : attentionCount > 0 ? 'warn' : 'ok'}`}>
              {attentionCount === 0 ? '✓' : attentionCount}
            </span>
            <span className="w-wg-sub">{attentionCount === 0 ? t('reminders.widgetAllCalm') : t('reminders.widgetAttentionShort')}</span>
          </div>
          <div className="w-wg-foot">
            <span className="w-wg-row-name">{next.item.title}</span>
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
    const top = active.slice(0, 2);
    return (
      <div className="w-wg w-wg-m">
        <Head
          icon="🔔"
          iconName="reminders"
          title={t('nav.reminders')}
          meta={
            overdueCount > 0 ? (
              <span className="w-wg-pill danger">⚠ {overdueCount}</span>
            ) : attentionCount > 0 ? (
              <span className="w-wg-pill warn">{t('reminders.widgetAttentionPill', { n: attentionCount })}</span>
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
            <span className="w-wg-sub">{attentionCount === 0 ? t('reminders.widgetAllCalm') : t('reminders.widgetAttentionShort')}</span>
          </div>
          <ul className="w-wg-mini-list">
            {top.map(({ item, entity, days, urgency }) => {
              const ownerId = item.memberId ?? entity.memberId;
              const owner = ownerId ? memberById.get(ownerId) : undefined;
              return (
                <li key={item.id} className="w-wg-row">
                  <span className="w-wg-row-ico" style={{ color: entity.color }}>
                    <ReminderIcon kind={entity.kind} size={14} />
                  </span>
                  <span className="w-wg-row-name">
                    {entity.name}: {item.title}
                  </span>
                  {owner && <Avatar member={owner} size={18} />}
                  <span className={`w-wg-row-badge ${urgency === 'overdue' ? 'danger' : urgency !== 'ok' ? 'warn' : ''}`}>
                    {formatReminderCountdown(days)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  const list = active.slice(0, size === 't' ? 3 : 4);
  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head
        icon="🔔"
        iconName="reminders"
        title={t('nav.reminders')}
        meta={
          overdueCount > 0 ? (
            <span className="w-wg-pill danger">⚠ {overdueCount}</span>
          ) : attentionCount > 0 ? (
            <span className="w-wg-pill warn">{t('reminders.widgetAttentionPill', { n: attentionCount })}</span>
          ) : (
            <span className="w-wg-pill ok">✓</span>
          )
        }
      />
      <ul className="w-wg-list">
        {list.map(({ item, entity, days, urgency }) => {
          const ownerId = item.memberId ?? entity.memberId;
          const owner = ownerId ? memberById.get(ownerId) : undefined;
          return (
            <li key={item.id} className="w-wg-row">
              <span className="w-wg-row-ico" style={{ color: entity.color }}>
                <ReminderIcon kind={entity.kind} size={14} />
              </span>
              <span className="w-wg-row-name">
                {entity.name}: {item.title}
              </span>
              {owner && <Avatar member={owner} size={20} />}
              <span className={`w-wg-row-badge ${urgency === 'overdue' ? 'danger' : urgency !== 'ok' ? 'warn' : ''}`}>
                {formatReminderCountdown(days)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
