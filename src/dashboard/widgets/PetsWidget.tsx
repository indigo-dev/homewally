import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { PetIcon } from '../../pets/PetIcon';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { formatPetCountdown, petDaysUntil, petTaskUrgency, petsStore, type PetsState } from '../../lib/pets';
import { usePersisted } from '../../lib/persisted';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function PetsWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <PetsView
        size={size}
        state={preview.pets.state}
        members={preview.pets.members}
        today={preview.now}
        onOpen={() => openModule('pets')}
      />
    );
  }
  return <PetsLive size={size} />;
}

function PetsLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const state = usePersisted(petsStore);
  const today = useToday();
  return <PetsView size={size} state={state} members={members} today={today} onOpen={() => openModule('pets')} />;
}

function PetsView({
  size,
  state,
  members,
  today,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: PetsState;
  members: Member[];
  today: Date;
  onOpen: () => void;
}) {
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const petById = useMemo(() => new Map(state.pets.map((p) => [p.id, p])), [state.pets]);

  const active = useMemo(
    () =>
      state.tasks
        .filter((task) => task.active && petById.has(task.petId))
        .map((task) => {
          const pet = petById.get(task.petId)!;
          const days = petDaysUntil(task.dueDate, today);
          const urgency = petTaskUrgency(task, today);
          return { task, pet, days, urgency };
        })
        .sort((a, b) => a.days - b.days),
    [state.tasks, petById, today],
  );

  const overdueCount = useMemo(() => active.filter((x) => x.urgency === 'overdue').length, [active]);
  const attentionCount = useMemo(() => active.filter((x) => x.urgency !== 'ok').length, [active]);

  if (active.length === 0) {
    return (
      <div className="w-wg">
        <Head icon="🐾" iconName="pets" title={t('nav.pets')} />
        <Empty action={t('pets.addPetBtn')} onAction={onOpen}>
          {t('pets.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    const next = active[0];
    const ownerId = next.task.memberId ?? next.pet.memberId;
    const owner = ownerId ? memberById.get(ownerId) : undefined;
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🐾" iconName="pets" title={t('nav.pets')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className={`w-wg-big ${overdueCount > 0 ? 'danger' : attentionCount > 0 ? 'warn' : 'ok'}`}>
              {attentionCount === 0 ? '✓' : attentionCount}
            </span>
            <span className="w-wg-sub">{attentionCount === 0 ? t('pets.widgetAllCalm') : t('pets.widgetDueShort')}</span>
          </div>
          <div className="w-wg-foot">
            <span className="w-wg-row-name">
              {next.pet.name}: {next.task.title}
            </span>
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
          icon="🐾"
          iconName="pets"
          title={t('nav.pets')}
          meta={
            overdueCount > 0 ? (
              <span className="w-wg-pill danger">⚠ {overdueCount}</span>
            ) : attentionCount > 0 ? (
              <span className="w-wg-pill warn">{t('pets.widgetDuePill', { n: attentionCount })}</span>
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
            <span className="w-wg-sub">{attentionCount === 0 ? t('pets.widgetAllCalm') : t('pets.widgetDueShort')}</span>
          </div>
          <ul className="w-wg-mini-list">
            {top.map(({ task, pet, days, urgency }) => {
              const ownerId = task.memberId ?? pet.memberId;
              const owner = ownerId ? memberById.get(ownerId) : undefined;
              return (
                <li key={task.id} className="w-wg-row">
                  <span className="w-wg-row-ico" style={{ color: pet.color }}>
                    <PetIcon species={pet.species} size={14} />
                  </span>
                  <span className="w-wg-row-name">
                    {pet.name}: {task.title}
                  </span>
                  {owner && <Avatar member={owner} size={18} />}
                  <span className={`w-wg-row-badge ${urgency === 'overdue' ? 'danger' : urgency !== 'ok' ? 'warn' : ''}`}>
                    {formatPetCountdown(days)}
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
        icon="🐾"
        iconName="pets"
        title={t('nav.pets')}
        meta={
          overdueCount > 0 ? (
            <span className="w-wg-pill danger">⚠ {overdueCount}</span>
          ) : attentionCount > 0 ? (
            <span className="w-wg-pill warn">{t('pets.widgetDuePill', { n: attentionCount })}</span>
          ) : (
            <span className="w-wg-pill ok">✓</span>
          )
        }
      />
      <ul className="w-wg-list">
        {list.map(({ task, pet, days, urgency }) => {
          const ownerId = task.memberId ?? pet.memberId;
          const owner = ownerId ? memberById.get(ownerId) : undefined;
          return (
            <li key={task.id} className="w-wg-row">
              <span className="w-wg-row-ico" style={{ color: pet.color }}>
                <PetIcon species={pet.species} size={14} />
              </span>
              <span className="w-wg-row-name">
                {pet.name}: {task.title}
              </span>
              {owner && <Avatar member={owner} size={20} />}
              <span className={`w-wg-row-badge ${urgency === 'overdue' ? 'danger' : urgency !== 'ok' ? 'warn' : ''}`}>
                {formatPetCountdown(days)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
