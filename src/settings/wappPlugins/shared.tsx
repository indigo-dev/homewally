import { PersonPicker } from '../../components/PersonPicker';
import { t } from '../../i18n';
import { setBuiltInMiniAppMembers, useMiniApps, type ToggleableBuiltInId } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Group } from '../controls';

export function MiniAppMembersPicker({ appId }: { appId: ToggleableBuiltInId }) {
  const { members } = useStore();
  const miniApps = useMiniApps();
  if (members.length === 0) return null;
  const selected = miniApps.builtInMembers?.[appId] ?? [];
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    setBuiltInMiniAppMembers(appId, next);
  };
  return (
    <Group
      title={appId === 'finance' ? t('finance.allowancePeople') : t('settings.miniApps.participantsTitle')}
      note={appId === 'finance' ? t('finance.allowanceScope') : t('settings.miniApps.participantsNote')}
    >
      <PersonPicker
        mode="multi"
        members={members}
        selectedIds={selected}
        avatarSize={24}
        label={t('settings.miniApps.participantsTitle')}
        allOption={{ label: t('common.all'), onSelectAll: () => setBuiltInMiniAppMembers(appId, []) }}
        onToggle={(m) => toggle(m.id)}
      />
    </Group>
  );
}
