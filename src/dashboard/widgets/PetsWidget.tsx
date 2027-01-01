import { useMemo } from 'react';
import { t } from '../../i18n';
import { useMinute } from '../../lib/clock';
import { useSize } from '../../lib/hooks';
import { usePersisted } from '../../lib/persisted';
import { requestPetTask } from '../../lib/petNav';
import { dayKey, fmtTime } from '../../lib/dates';
import { petBowl } from '../../lib/petPlace';
import {
  formatPetCountdown,
  petCareRows,
  petsStore,
  petTaskKind,
  scopedPets,
  type PetCareLog,
  type PetsState,
  isForPet,
} from '../../lib/pets';
import { useMiniApps } from '../../modules/miniAppsStore';
import { PetFace } from '../../pets/PetArt';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function PetsWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <PetsView size={size} {...preview.pets} now={preview.now} /> : <Live size={size} />;
}
function Live({ size }: WidgetProps) {
  const raw = usePersisted(petsStore);
  const allowed = useMiniApps().builtInMembers?.pets;
  const state = useMemo(() => scopedPets(raw, allowed), [raw, allowed]);
  const { members } = useStore();
  return <PetsView size={size} state={state} members={members} now={useMinute()} />;
}

const ROW = 58;

/** Has somebody fed the dog? Every pet answers with its face and its bowl, then comes what is next. */
function PetsView({ size, state, members, now }: WidgetProps & { state: PetsState; members: Member[]; now: Date }) {
  const { preview, openModule } = useDash();
  const [ref, { height }] = useSize<HTMLDivElement>();
  const today = dayKey(now);
  const care = petCareRows(state, now).filter((r) => !['feed', 'water'].includes(petTaskKind(r.task)));
  const who = (l: PetCareLog) =>
    l.sitter ? (l.sitterName ?? t('pets.sitter')) : l.confirmedActor ? members.find((m) => m.id === l.memberId)?.name : undefined;

  const used = new Set<string>();
  const pets = state.pets.map((pet) => {
    const bowl = petBowl(state, pet.id, 'feed', now);
    const next = care.find((r) => isForPet(r.task, pet.id));
    const hungry = bowl.tracked && !bowl.full;
    if (!hungry && next && (next.days <= 0 || !bowl.last)) {
      used.add(next.task.id);
      return { pet, id: next.task.id, line: `${next.task.title} · ${formatPetCountdown(next.days)}`, open: next.days <= 0 };
    }
    const id = bowl.task?.id ?? bowl.last?.taskId;
    if (bowl.conflict) return { pet, id, line: t('pets.checkHistory'), open: true };
    if (hungry) return { pet, id, line: t(pet.species === 'fish' ? 'pets.place.tankEmpty' : 'pets.place.feedEmpty'), open: true };
    if (bowl.last?.date === today)
      return { pet, id, line: ['✓ ' + fmtTime(new Date(bowl.last.completedAt)), who(bowl.last)].filter(Boolean).join(' · '), open: false };
    return { pet, id, line: bowl.tracked ? t('pets.place.feedFull') : t(`pets.species.${pet.species}`), open: false };
  });
  const limit = Math.max(1, Math.floor((height + 6) / ROW));
  const shown = pets.slice(0, limit);
  const more = care.filter((r) => !used.has(r.task.id)).slice(0, Math.max(0, Math.floor((height - shown.length * ROW) / 32)));
  const hidden = pets.length - shown.length;
  function open(id?: string) {
    if (preview) return;
    requestPetTask(id);
    openModule('pets');
  }
  return (
    <div className={`w-pets ${size}`}>
      <Head title={t('nav.pets')} meta={hidden > 0 ? `+${hidden}` : undefined} />
      <div className="w-pets-list" ref={ref}>
        {!pets.length && (
          <Empty action={t('pets.addPetBtn')} onAction={() => open()}>
            {t('pets.widgetEmpty')}
          </Empty>
        )}
        {shown.map(({ pet, id, line, open: due }) => (
          <button
            key={pet.id}
            className={`w-pets-row ${due ? 'due' : ''}`}
            disabled={!!preview}
            onClick={(e) => {
              stop(e);
              open(id);
            }}
          >
            <PetFace species={pet.species} coat={pet.coat} size={42} />
            <span>
              <strong>{pet.name}</strong>
              <span>{line}</span>
            </span>
          </button>
        ))}
        {more.map(({ task, days }) => (
          <button
            key={task.id}
            className="w-pets-next"
            disabled={!!preview}
            onClick={(e) => {
              stop(e);
              open(task.id);
            }}
          >
            <span>{task.title}</span>
            <b>{formatPetCountdown(days)}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
