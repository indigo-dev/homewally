import { useMemo } from 'react';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { usePersisted } from '../../lib/persisted';
import { requestReminder } from '../../lib/reminderNav';
import { formatReminderCountdown, reminderRows, remindersStore, scopedReminders, type RemindersState } from '../../lib/reminders';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { useDash, type WidgetProps } from './shared';
import { DeadlineList } from './DeadlineList';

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
  const { openModule } = useDash();
  const rows = useMemo(() => reminderRows(state, today), [state, today]);
  function open(id?: string) {
    requestReminder(id);
    openModule('reminders');
  }
  return (
    <DeadlineList
      size={size}
      title={t('nav.reminders')}
      rows={rows}
      members={members}
      open={open}
      countdown={formatReminderCountdown}
      action={t('reminders.setupFirstBtn')}
      empty={t('reminders.widgetEmpty')}
    />
  );
}
