import { PersonPicker } from '../../components/PersonPicker';
import { t } from '../../i18n';
import { setBuiltInMiniAppMembers, useMiniApps, type ToggleableBuiltInId } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Group } from '../controls';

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
