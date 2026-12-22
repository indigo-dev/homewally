import { useMemo } from 'react';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { useSize } from '../../lib/hooks';
import { usePersisted } from '../../lib/persisted';
import { requestReminder } from '../../lib/reminderNav';
import { formatReminderCountdown, reminderRows, remindersStore, scopedReminders, type RemindersState } from '../../lib/reminders';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function RemindersWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <RemindersView size={size} {...preview.reminders} today={preview.now} /> : <Live size={size} />;
}
function Live({ size }: WidgetProps) {
  const raw = usePersisted(remindersStore);
  const allowed = useMiniApps().builtInMembers?.reminders;
  const state = useMemo(() => scopedReminders(raw, allowed), [raw, allowed]);
  const { members } = useStore();
  const today = useToday();
  return <RemindersView size={size} state={state} members={members} today={today} />;
}
function RemindersView({ size, state, members, today }: WidgetProps & { state: RemindersState; members: Member[]; today: Date }) {
  const { openModule, preview } = useDash();
  const [ref, { height, width }] = useSize<HTMLDivElement>();
  const rows = useMemo(() => reminderRows(state, today), [state, today]);
  const slim = size === 's' || size === 't' || width < 265;
  const compact = !slim && height < 136;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + 6) / (slim ? 92 : compact ? 52 : 72)));
  const rest = rows.length - limit;
  function open(id?: string) {
    if (preview) return;
    requestReminder(id);
    openModule('reminders');
  }
  return (
    <div className={`w-deadlines ${slim ? 'slim' : ''} ${compact ? 'compact' : ''}`}>
      <Head title={t('nav.reminders')} meta={rest > 0 ? `+${rest}` : undefined} />
      <div className="w-deadline-list" ref={ref}>
        {!rows.length && (
          <Empty action={t('reminders.setupFirstBtn')} onAction={() => open()}>
            {t('reminders.widgetEmpty')}
          </Empty>
        )}
        {rows.slice(0, limit).map(({ item, entity, ownerId, days }) => {
          const owner = members.find((m) => m.id === ownerId);
          return (
            <button
              key={item.id}
              className="w-deadline"
              disabled={!!preview}
              onClick={(e) => {
                stop(e);
                open(item.id);
              }}
            >
              <span>
                {entity.name}
                {owner && ` · ${owner.name}`}
              </span>
              <strong>{item.title}</strong>
              <b className={days < 0 ? 'late' : ''}>{formatReminderCountdown(days)}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}
