import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  formatPetCountdown,
  parsePetYmd,
  petDaysUntil,
  petTaskUrgency,
  seedPetsStarter,
  usePets,
  type PetCareTask,
  type PetProfile,
} from '../lib/pets';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import { PetCareTaskEditor, PetProfileEditor, PetWizard } from './PetEditors';
import { PetIcon } from './PetIcon';
import './pets.css';

type PetsView = 'care' | 'profiles';

interface ToastState {
  message: string;
  undoLogId?: string;
}

export function PetsModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById } = useStore();
  const { state, upsertPet, removePet, upsertTask, createPetWithTasks, removeTask, completeTask, undoLog } = usePets();

  const petById = useMemo(() => new Map(state.pets.map((p) => [p.id, p])), [state.pets]);
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);

  const [view, setView] = useState<PetsView>('care');
  const [filterPetId, setFilterPetId] = useState<string | null>(null);
  const effectivePetFilter = filterPetId && petById.has(filterPetId) ? filterPetId : null;

  const [showWizard, setShowWizard] = useState(false);
  const [editingPet, setEditingPet] = useState<PetProfile | null>(null);
  const [editingTask, setEditingTask] = useState<{
    task: Omit<PetCareTask, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, undoLogId?: string) => {
    setToast({ message, undoLogId });
    window.setTimeout(() => setToast((cur) => (cur?.message === message ? null : cur)), 4500);
  };

  const activeTasks = useMemo(
    () =>
      state.tasks
        .filter((task) => task.active && petById.has(task.petId))
        .map((task) => {
          const pet = petById.get(task.petId)!;
          const days = petDaysUntil(task.dueDate, today);
          const urgency = petTaskUrgency(task, today);
          const ownerId = task.memberId ?? pet.memberId;
          return { task, pet, days, urgency, ownerId };
        })
        .sort((a, b) => a.days - b.days || a.task.title.localeCompare(b.task.title)),
    [state.tasks, petById, today],
  );

  const filteredTasks = useMemo(
    () => (effectivePetFilter ? activeTasks.filter((r) => r.task.petId === effectivePetFilter) : activeTasks),
    [activeTasks, effectivePetFilter],
  );

  const grouped = useMemo(() => {
    const attention: typeof filteredTasks = [];
    const soon: typeof filteredTasks = [];
    const later: typeof filteredTasks = [];
    for (const row of filteredTasks) {
      if (row.urgency !== 'ok') attention.push(row);
      else if (row.days <= 45) soon.push(row);
      else later.push(row);
    }
    return { attention, soon, later };
  }, [filteredTasks]);

  const attentionCount = useMemo(() => activeTasks.filter((x) => x.urgency !== 'ok').length, [activeTasks]);
  const recentLogs = state.logs.slice(0, 5);
  const nextTask = filteredTasks[0];

  const openNewTaskForPet = (pet: PetProfile) => {
    setEditingTask({
      isNew: true,
      task: {
        petId: pet.id,
        title: '',
        dueDate: dayKey(addDays(startOfDay(today), 7)),
        interval: '1m',
        leadDays: 5,
        memberId: pet.memberId,
        active: true,
      },
    });
  };

  const handleComplete = (task: PetCareTask, pet: PetProfile) => {
    const log = completeTask(task.id, today);
    if (!log) return;
    playSound('todoDone');
    haptic('match');
    showToast(t('pets.completedToast', { pet: pet.name, title: task.title }), log.id);
  };

  const renderTaskCard = (row: (typeof activeTasks)[number], compact = false) => {
    const { task, pet, days, urgency, ownerId } = row;
    const owner = ownerId ? memberById.get(ownerId) : undefined;
    const duePretty = fmt(parsePetYmd(task.dueDate), { day: 'numeric', month: 'short', year: 'numeric' });
    return (
      <article
        key={task.id}
        className={`pet-card ${compact ? 'compact' : ''} urg-${urgency}`}
        style={{ '--pet-c': pet.color } as CSSProperties}
      >
        <span className="pet-card-bar" aria-hidden />
        <div className="pet-card-top">
          <button
            type="button"
            className="pet-card-ico"
            style={{ background: `color-mix(in srgb, ${pet.color} 15%, var(--surface-2))`, color: pet.color }}
            aria-label={t('common.edit')}
            onClick={() => setEditingTask({ task, isNew: false })}
          >
            <PetIcon species={pet.species} size={22} />
          </button>
          <div className="pet-card-main">
            <span className="pet-card-pet muted small">
              {pet.name} · {t(`pets.species.${pet.species}`)}
            </span>
            <button type="button" className="pet-card-title" onClick={() => setEditingTask({ task, isNew: false })}>
              {task.title}
            </button>
            <div className="pet-card-meta">
              <span className={`pet-pill urg-${urgency}`}>{formatPetCountdown(days)}</span>
              <span className="muted small">{duePretty}</span>
              <span className="muted small">· {t(`pets.intervals.${task.interval}`)}</span>
            </div>
          </div>
          {owner && (
            <div className="pet-card-avatar" title={owner.name}>
              <Avatar member={owner} size={26} ring={false} />
            </div>
          )}
        </div>

        {task.notes && !compact && <p className="pet-card-note muted small">{task.notes}</p>}

        <div className="pet-card-actions">
          <button
            type="button"
            className={`btn ${urgency !== 'ok' ? 'primary' : ''} pet-done-btn`}
            onClick={() => handleComplete(task, pet)}
          >
            ✓ {t('pets.doneBtn')}
          </button>
          <button
            type="button"
            className="btn pet-edit-btn"
            onClick={() => {
              haptic('tap');
              setEditingTask({ task, isNew: false });
            }}
          >
            {t('common.edit')}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="pet-mod">
      <div className="pet-toolbar">
        {state.pets.length > 0 && (
          <div className="segmented" role="tablist" aria-label={t('titles.pets')}>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'care'}
              className={view === 'care' ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setView('care');
              }}
            >
              {t('pets.views.care')}
              {attentionCount > 0 ? ` · ${attentionCount}` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'profiles'}
              className={view === 'profiles' ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setView('profiles');
              }}
            >
              {t('pets.views.profiles')} · {state.pets.length}
            </button>
          </div>
        )}

        <div style={{ flex: 1 }} />

        <div className="pet-toolbar-actions">
          {state.logs.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowLogModal(true);
              }}
            >
              📜 {t('pets.logBtn')}
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setShowWizard(true);
            }}
          >
            {t('pets.addPetBtn')}
          </button>
        </div>
      </div>

      {toast && (
        <OverlayToast
          tone="ok"
          action={
            toast.undoLogId ? (
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  if (toast.undoLogId) undoLog(toast.undoLogId);
                  setToast(null);
                  haptic('tap');
                }}
              >
                {t('dashboard.undo')}
              </button>
            ) : undefined
          }
        >
          {toast.message}
        </OverlayToast>
      )}

      <div className="pet-scroll">
        {state.pets.length === 0 ? (
          <div className="pet-empty">
            <div className="pet-empty-orb" aria-hidden>
              🐾
            </div>
            <h3>{t('pets.emptyTitle')}</h3>
            <p className="muted">{t('pets.emptyHint')}</p>
            <div className="pet-empty-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  seedPetsStarter(memberIds, lang, today);
                  playSound('eventSaved');
                  haptic('match');
                }}
              >
                ✨ {t('pets.seedStarterBtn')}
              </button>
            </div>
          </div>
        ) : view === 'care' ? (
          <div className="pet-split">
            <div className="pet-main-col">
              {state.pets.length > 1 && (
                <div className="pet-filter-bar" role="group" aria-label={t('pets.views.profiles')}>
                  <button
                    type="button"
                    className={`chip ${effectivePetFilter === null ? 'on' : 'off'}`}
                    aria-pressed={effectivePetFilter === null}
                    onClick={() => {
                      haptic('tap');
                      setFilterPetId(null);
                    }}
                  >
                    {t('common.all')}
                  </button>
                  {state.pets.map((p) => {
                    const on = effectivePetFilter === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`chip ${on ? 'on tinted' : 'off'}`}
                        style={on ? { borderColor: p.color, background: `color-mix(in srgb, ${p.color} 18%, var(--surface))` } : undefined}
                        aria-pressed={on}
                        onClick={() => {
                          haptic('tap');
                          setFilterPetId(on ? null : p.id);
                        }}
                      >
                        <span style={{ color: p.color, display: 'inline-grid', placeItems: 'center' }}>
                          <PetIcon species={p.species} size={16} />
                        </span>
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {grouped.attention.length > 0 ? (
                <section className="pet-group">
                  <div className="pet-group-head">
                    <h3>{t('pets.groups.attention')}</h3>
                    <span className="pet-group-count warn">{grouped.attention.length}</span>
                  </div>
                  <div className="pet-card-grid">{grouped.attention.map((row) => renderTaskCard(row))}</div>
                </section>
              ) : (
                <section className="pet-calm-banner">
                  <span className="pet-calm-check" aria-hidden>
                    ✓
                  </span>
                  <div>
                    <strong>{t('pets.allCalmTitle')}</strong>
                    <span className="muted small">
                      {nextTask
                        ? t('pets.nextCalmHint', {
                            pet: nextTask.pet.name,
                            title: nextTask.task.title,
                            when: formatPetCountdown(nextTask.days),
                          })
                        : t('pets.noActiveTasks')}
                    </span>
                  </div>
                </section>
              )}

              {grouped.soon.length > 0 && (
                <section className="pet-group">
                  <div className="pet-group-head">
                    <h3>{t('pets.groups.soon')}</h3>
                    <span className="pet-group-count">{grouped.soon.length}</span>
                  </div>
                  <div className="pet-card-grid">{grouped.soon.map((row) => renderTaskCard(row))}</div>
                </section>
              )}

              {grouped.later.length > 0 && (
                <section className="pet-group">
                  <div className="pet-group-head">
                    <h3>{t('pets.groups.later')}</h3>
                    <span className="pet-group-count">{grouped.later.length}</span>
                  </div>
                  <div className="pet-card-grid">{grouped.later.map((row) => renderTaskCard(row, true))}</div>
                </section>
              )}
            </div>

            <aside className="pet-side-col">
              <section className="pet-side-card">
                <div className="pet-side-head">
                  <h4>🐾 {t('pets.views.profiles')}</h4>
                  <button type="button" className="link small" onClick={() => setView('profiles')}>
                    {t('common.all')}
                  </button>
                </div>
                <div className="pet-roster">
                  {state.pets.map((p) => {
                    const petTasks = activeTasks.filter((x) => x.task.petId === p.id);
                    const urgent = petTasks.filter((x) => x.urgency !== 'ok').length;
                    const active = effectivePetFilter === p.id;
                    return (
                      <div key={p.id} className={`pet-roster-row ${active ? 'active' : ''}`}>
                        <button
                          type="button"
                          className="pet-roster-main"
                          onClick={() => {
                            haptic('tap');
                            setFilterPetId(active ? null : p.id);
                          }}
                        >
                          <span
                            className="pet-roster-ico"
                            style={{ background: `color-mix(in srgb, ${p.color} 15%, var(--surface-2))`, color: p.color }}
                          >
                            <PetIcon species={p.species} size={18} />
                          </span>
                          <div className="pet-roster-meta">
                            <strong>{p.name}</strong>
                            <span className="muted small">
                              {p.breed || t(`pets.species.${p.species}`)}
                              {p.chipNumber ? ` · #${p.chipNumber.slice(-6)}` : p.ringNumber ? ` · ${p.ringNumber}` : ''}
                            </span>
                          </div>
                          {urgent > 0 && <span className="pet-badge warn">{urgent}</span>}
                        </button>
                        <button
                          type="button"
                          className="icon-btn small"
                          title={t('pets.addTaskBtn')}
                          aria-label={t('pets.addTaskBtn')}
                          onClick={() => {
                            haptic('tap');
                            openNewTaskForPet(p);
                          }}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="icon-btn small"
                          title={t('common.edit')}
                          aria-label={t('common.edit')}
                          onClick={() => {
                            haptic('tap');
                            setEditingPet(p);
                          }}
                        >
                          ✎
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {recentLogs.length > 0 && (
                <section className="pet-side-card">
                  <div className="pet-side-head">
                    <h4>{t('pets.recentTitle')}</h4>
                    {state.logs.length > 5 && (
                      <button type="button" className="link small" onClick={() => setShowLogModal(true)}>
                        {t('common.all')}
                      </button>
                    )}
                  </div>
                  <ul className="pet-recent-list">
                    {recentLogs.map((entry) => (
                      <li key={entry.id} className="pet-recent-item">
                        <span className="pet-recent-ico" style={{ color: entry.color }}>
                          <PetIcon species={entry.species} size={18} />
                        </span>
                        <div className="pet-recent-text">
                          <strong>{entry.title}</strong>
                          <span className="muted small">
                            {entry.petName ? `${entry.petName} · ` : ''}
                            {fmt(parsePetYmd(entry.date), { day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="icon-btn small"
                          title={t('dashboard.undo')}
                          aria-label={t('dashboard.undo')}
                          onClick={() => {
                            undoLog(entry.id);
                            playSound('shopPop');
                            haptic('tap');
                          }}
                        >
                          ↩
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        ) : (
          <div className="pet-profiles-grid">
            {state.pets.map((p) => {
              const petTasks = activeTasks.filter((x) => x.task.petId === p.id);
              const owner = p.memberId ? memberById.get(p.memberId) : undefined;
              const facts: { label: string; value: string }[] = [];
              if (p.chipNumber) facts.push({ label: t('pets.chipLabel'), value: p.chipNumber });
              if (p.ringNumber)
                facts.push({ label: p.species === 'horse' ? t('pets.equineIdLabel') : t('pets.ringLabel'), value: p.ringNumber });
              if (p.livingMode) facts.push({ label: t('pets.livingLabel'), value: t(`pets.livingModes.${p.livingMode}`) });
              if (p.weight) facts.push({ label: t('pets.weightLabel'), value: p.weight });
              if (p.birthDate)
                facts.push({
                  label: t('pets.birthDateLabel'),
                  value: fmt(parsePetYmd(p.birthDate), { day: 'numeric', month: 'short', year: 'numeric' }),
                });
              if (p.vetName) facts.push({ label: t('pets.vetNameLabel'), value: p.vetPhone ? `${p.vetName} (${p.vetPhone})` : p.vetName });
              if (p.insuranceProvider)
                facts.push({
                  label: t('pets.insuranceLabel'),
                  value: p.insurancePolicy ? `${p.insuranceProvider} · ${p.insurancePolicy}` : p.insuranceProvider,
                });
              if (p.tankLiters) facts.push({ label: t('pets.tankLitersLabel'), value: p.tankLiters });
              if (p.habitatClimate) facts.push({ label: t('pets.climateLabel'), value: p.habitatClimate });
              if (p.uvLampType) facts.push({ label: t('pets.uvLampLabel'), value: p.uvLampType });
              if (p.foodNotes) facts.push({ label: t('pets.foodNotesLabel'), value: p.foodNotes });

              return (
                <section key={p.id} className="pet-dossier" style={{ '--pet-c': p.color } as CSSProperties}>
                  <div className="pet-dossier-head">
                    <span
                      className="pet-dossier-badge"
                      style={{ background: `color-mix(in srgb, ${p.color} 16%, var(--surface-2))`, color: p.color }}
                    >
                      <PetIcon species={p.species} size={26} />
                    </span>
                    <div className="pet-dossier-title">
                      <h3>{p.name}</h3>
                      <span className="muted small">
                        {t(`pets.species.${p.species}`)}
                        {p.breed ? ` · ${p.breed}` : ''}
                      </span>
                    </div>
                    {owner && <Avatar member={owner} size={26} ring={false} />}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('common.edit')}
                      onClick={() => {
                        haptic('tap');
                        setEditingPet(p);
                      }}
                    >
                      ✎
                    </button>
                  </div>

                  {facts.length > 0 && (
                    <dl className="pet-facts">
                      {facts.map((f) => (
                        <div key={f.label} className="pet-fact">
                          <dt>{f.label}</dt>
                          <dd>{f.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {p.notes && <p className="muted small pet-dossier-note">{p.notes}</p>}

                  {petTasks.length > 0 && (
                    <ul className="pet-dossier-tasks">
                      {petTasks.map(({ task, days, urgency }) => (
                        <li key={task.id} className="pet-dossier-task-row">
                          <button type="button" className="pet-dossier-task-main" onClick={() => setEditingTask({ task, isNew: false })}>
                            <strong>{task.title}</strong>
                            <span className="muted small">
                              {fmt(parsePetYmd(task.dueDate), { day: 'numeric', month: 'short' })} · {t(`pets.intervals.${task.interval}`)}
                            </span>
                          </button>
                          <span className={`pet-pill urg-${urgency}`}>{formatPetCountdown(days)}</span>
                          <button
                            type="button"
                            className="btn small"
                            title={t('pets.doneBtn')}
                            aria-label={t('pets.doneBtn')}
                            onClick={() => handleComplete(task, p)}
                          >
                            ✓
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="pet-dossier-foot">
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        haptic('tap');
                        openNewTaskForPet(p);
                      }}
                    >
                      {t('pets.addTaskBtn')}
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {showWizard && (
        <PetWizard
          members={members}
          today={today}
          onCreate={(petDraft, taskDrafts) => {
            createPetWithTasks(petDraft, taskDrafts);
            showToast(t('pets.petCreatedToast', { name: petDraft.name, n: taskDrafts.length }));
          }}
          onClose={() => setShowWizard(false)}
        />
      )}

      {editingPet && (
        <PetProfileEditor
          pet={editingPet}
          members={members}
          taskCount={state.tasks.filter((x) => x.petId === editingPet.id && x.active).length}
          onSave={upsertPet}
          onDelete={removePet}
          onClose={() => setEditingPet(null)}
        />
      )}

      {editingTask && (
        <PetCareTaskEditor
          initial={editingTask.task}
          isNew={editingTask.isNew}
          pets={state.pets}
          members={members}
          onSave={upsertTask}
          onDelete={removeTask}
          onClose={() => setEditingTask(null)}
        />
      )}

      {showLogModal && (
        <Modal onClose={() => setShowLogModal(false)} label={t('pets.logBtn')}>
          <div className="modal pet-dialog-wide">
            <div className="pet-dialog-head">
              <h2>📜 {t('pets.logBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setShowLogModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="pet-dialog-body">
              {state.logs.length === 0 ? (
                <p className="muted pet-dialog-empty">{t('pets.logEmpty')}</p>
              ) : (
                <ul className="pet-recent-list pet-log-full">
                  {state.logs.slice(0, 50).map((entry) => {
                    const who = entry.memberId ? memberById.get(entry.memberId) : undefined;
                    return (
                      <li key={entry.id} className="pet-log-row">
                        <span
                          className="pet-log-ico"
                          style={{ background: `color-mix(in srgb, ${entry.color} 15%, var(--surface))`, color: entry.color }}
                        >
                          <PetIcon species={entry.species} size={18} />
                        </span>
                        <div className="pet-recent-text">
                          <strong>{entry.title}</strong>
                          <span className="muted small">
                            {entry.petName ? `${entry.petName} · ` : ''}
                            {fmt(parsePetYmd(entry.date), { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                        {who && <Avatar member={who} size={24} ring={false} />}
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => {
                            undoLog(entry.id);
                            playSound('shopPop');
                            haptic('tap');
                          }}
                        >
                          {t('dashboard.undo')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
