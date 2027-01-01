import { PersonPicker } from '../../components/PersonPicker';
import { t } from '../../i18n';
import { useLocalNotificationSettings } from '../../lib/localNotifications';
import { useSoundSettings } from '../../lib/sounds';
import { capabilities } from '../../native/platform';
import { setBuiltInMiniAppMembers, useMiniApps, type ToggleableBuiltInId } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Group } from '../controls';

/** Says so when a reminder switch cannot work because reminders are off for this whole device. */
export function useReminderHint(hint: string, android?: 'meds' | 'waste') {
  const { remindersEnabled } = useSoundSettings();
  const { settings } = useLocalNotificationSettings();
  const notified = android && capabilities.nativeNotifications && settings.enabled && settings[android];
  return remindersEnabled || notified ? hint : t('settings.sections.remindersOff');
}

export function MiniAppMembersPicker({ appId }: { appId: ToggleableBuiltInId }) {
  const { members } = useStore();
  const miniApps = useMiniApps();
  if (members.length === 0) return null;
  const scope = miniApps.builtInMembers?.[appId];
  const selected = scope?.filter((id) => members.some((m) => m.id === id)) ?? [];
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    setBuiltInMiniAppMembers(appId, next);
  };
  return (
    <Group
      title={appId === 'finance' ? t('finance.allowancePeople') : t('settings.miniApps.participantsTitle')}
      note={
        scope && !selected.length
          ? t('settings.miniApps.noParticipants')
          : appId === 'finance'
            ? t('finance.allowanceScope')
            : t('settings.miniApps.participantsNote')
      }
    >
      <PersonPicker
        mode="multi"
        members={members}
        selectedIds={selected}
        avatarSize={24}
        label={t('settings.miniApps.participantsTitle')}
        allOption={{ label: t('common.all'), active: !scope, onSelectAll: () => setBuiltInMiniAppMembers(appId, undefined) }}
        onToggle={(m) => toggle(m.id)}
      />
    </Group>
  );
}
