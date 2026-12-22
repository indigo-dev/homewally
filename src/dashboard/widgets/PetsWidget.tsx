import { useMemo } from 'react';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { writeSessionTab } from '../../lib/hooks';
import { usePersisted } from '../../lib/persisted';
import { requestPetTask } from '../../lib/petNav';
import { formatPetCountdown, petCareRows, petsStore, scopedPets, type PetsState } from '../../lib/pets';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { DeadlineList } from './DeadlineList';
import { useDash, type WidgetProps } from './shared';

export function PetsWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <PetsView size={size} {...preview.pets} today={preview.now} /> : <Live size={size} />;
}
function Live({ size }: WidgetProps) {
  const raw = usePersisted(petsStore);
  const allowed = useMiniApps().builtInMembers?.pets;
  const state = useMemo(() => scopedPets(raw, allowed), [raw, allowed]);
  const { members } = useStore();
  const today = useToday();
  return <PetsView size={size} state={state} members={members} today={today} />;
}
function PetsView({ size, state, members, today }: WidgetProps & { state: PetsState; members: Member[]; today: Date }) {
  const { openModule } = useDash();
  const rows = useMemo(
    () => petCareRows(state, today).map(({ task, pet, days, ownerId }) => ({ item: task, entity: pet, days, ownerId })),
    [state, today],
  );
  return (
    <DeadlineList
      size={size}
      title={t('nav.pets')}
      rows={rows}
      members={members}
      countdown={formatPetCountdown}
      action={state.pets.length ? t('pets.views.profiles') : t('pets.addPetBtn')}
      empty={state.pets.length ? t('pets.noActiveTasks') : t('pets.widgetEmpty')}
      open={(id) => {
        if (!id && state.pets.length) writeSessionTab('pets', 'profiles');
        requestPetTask(id);
        openModule('pets');
      }}
    />
  );
}
