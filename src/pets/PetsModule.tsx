import { useVisibleChoice } from '../components/useVisibleChoice';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt, fmtTime } from '../lib/dates';

import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { pendingPetTask, onPetTaskRequest, onPetView } from '../lib/petNav';
import {
  canUndoPetCare,
  formatPetCountdown,
  parsePetYmd,
  petCareRows,
  petOrder,
  petSlots,
  PET_SLOTS,
  type PetSlot,
  scopedPets,
  seedPetsStarter,
  usePets,
  type PetCareLog,
  type PetCareTask,
  type PetProfile,
} from '../lib/pets';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { PetCareTaskEditor, PetProfileEditor, PetWizard } from './PetEditors';
import { PetIcon } from './PetIcon';
import './pets.css';

type View = 'care' | 'profiles';
type Row = ReturnType<typeof petCareRows>[number];
type Panel =
  | { kind: 'wizard' | 'history' | 'sitter' }
  | { kind: 'profile'; pet: PetProfile }
  | { kind: 'add'; pet?: PetProfile }
  | { kind: 'edit'; row: Row }
  | { kind: 'confirm'; row: Row; day: string; actorId?: string; slot?: PetSlot; sitter?: boolean; fromSitter?: boolean; ack?: boolean }
  | { kind: 'assign'; pet: PetProfile; task?: PetCareTask; person?: string };
type Notice = { message: string; undo?: string; error?: boolean };
const dateLabel = (date: string) => fmt(parsePetYmd(date), { day: 'numeric', month: 'short', year: 'numeric' });

function Emergency({ phone }: { phone: string }) {
  const num = phone.replace(/[\s()./-]/g, '');
  const text = t('pets.emergencyPhone') + ' · ' + phone;
  return /^\+?\d+$/.test(num) ? (
    <a className="btn" href={'tel:' + num}>
      {text}
    </a>
  ) : (
    <strong>{text}</strong>
  );
}
function PetFacts({ pet: p }: { pet: PetProfile }) {
  const facts = [
    [t('pets.sitterNotes'), p.sitterNotes],
    [p.species === 'horse' ? t('pets.equineIdLabel') : t('pets.ringLabel'), p.ringNumber],
    [t('pets.livingLabel'), p.livingMode && t(`pets.livingModes.${p.livingMode}`)],
    [t('pets.weights'), p.weightHistory?.map((x) => (x.date ? dateLabel(x.date) : t('pets.undated')) + ' · ' + x.weight).join(' / ')],
    [t('pets.birthDateLabel'), p.birthDate && dateLabel(p.birthDate)],
    [t('pets.insuranceLabel'), p.insuranceProvider],
    [t('pets.insurancePolicyLabel'), p.insurancePolicy],
    [t('pets.tankLitersLabel'), p.tankLiters],
    [t('pets.climateLabel'), p.habitatClimate],
    [t('pets.uvLampLabel'), p.uvLampType],
    [t('pets.foodNotesLabel'), p.foodNotes],
    [t('calendar.local.notesLabel'), p.notes],
  ].filter(([, value]) => value);
  return facts.length ? (
    <details>
      <summary>{t('pets.moreDetails')}</summary>
      <dl className="pet-facts">
        {facts.map(([key, value]) => (
          <div key={key} className="pet-fact">
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  ) : null;
}

export function PetsModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const today = useToday();
  const day = dayKey(today);
  const { members, memberById, deviceMemberId } = useStore();
  const allowed = useMiniApps().builtInMembers?.pets;
  const people = members.filter((m) => !allowed || allowed.includes(m.id));
  const ids = people.map((m) => m.id);
  const { settings, state: raw, upsertPet, removePet, upsertTask, createPetWithTasks, removeTask, completeTask, undoLog } = usePets();
  const state = useMemo(() => scopedPets(raw, allowed), [raw, allowed]);
  const rows = useMemo(() => petCareRows(state, today), [state, today]);
  const [target] = useState(pendingPetTask);
  const order = petOrder(settings);
  const [view, setView] = useSessionTab<View>('pets', order[0], order, target ? 'care' : undefined);
  const [filter, setFilter] = useSessionState<string | null>(
    'pets:filter',
    () => (deviceMemberId && rows.some((r) => r.ownerId === deviceMemberId) ? deviceMemberId : null),
    target ? null : undefined,
  );
  const selected = filter && ids.includes(filter) ? filter : null;
  const [animal, setAnimal] = useSessionState<string | null>('pets:animal', null, target ? null : undefined);
  const matches = (id?: string) => !selected || !id || id === selected;
  const todayLogs = state.logs.filter((l) => l.date === day);
  const personal = rows.filter((r) => matches(r.ownerId) || r.days <= 0 || todayLogs.some((l) => l.taskId === r.task.id));
  const pets = state.pets.filter((p) => matches(p.memberId) || personal.some((r) => r.pet === p));
  const activePet = pets.find((p) => p.id === animal);
  const petFilter = useVisibleChoice(activePet?.id, pets.length);
  const visible = personal.filter((r) => !activePet || r.pet === activePet);
  const profiles = activePet ? [activePet] : pets;
  const logs = state.logs
    .filter((l) => (l.date === day || matches(l.memberId)) && (!activePet || l.petId === activePet.id))
    .sort((a, b) => b.completedAt - a.completedAt);
  const done = logs.filter((l) => l.date === day);
  const actorLabel = (l: PetCareLog) =>
    l.sitter
      ? [l.sitterName, t('pets.sitter')].filter(Boolean).join(' · ')
      : l.confirmedActor && l.memberId
        ? (memberById.get(l.memberId)?.name ?? t('pets.unknownActor'))
        : t('pets.unknownActor');
  const logText = (l: PetCareLog) => fmtTime(new Date(l.completedAt)) + ' · ' + actorLabel(l);
  const urgent = visible.filter((r) => r.days <= 0);
  const [expanded, setExpanded] = useSessionState<string | null | undefined>('pets:expanded', undefined, target);
  const open = expanded === undefined ? urgent[0]?.task.id : expanded;
  const [sitterName, setSitterName] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => {
    if (panel?.kind === 'confirm' && panel.fromSitter) setPanel({ kind: 'sitter' });
    else {
      setSitterName('');
      setPanel(null);
    }
  };
  const [notice, setNotice] = useState<Notice | null>(() =>
    target && !rows.some((r) => r.task.id === target) ? { message: t('pets.changed'), error: true } : null,
  );
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();
  const focus = useRef<HTMLButtonElement>(null);
  const [jump, setJump] = useState(target);
  const [profileTarget, setProfileTarget] = useState<string>();
  const scroll = useSessionScroll<HTMLDivElement>(
    jump || profileTarget ? null : `pets:scroll:${view}:${selected ?? 'all'}:${animal ?? 'all'}`,
  );
  const profileFocus = useRef<HTMLElement>(null);
  useEffect(
    () =>
      onPetView((next) => {
        if (!panel) {
          setView(next);
          setJump(undefined);
          setProfileTarget(undefined);
        }
      }),
    [panel, setView],
  );
  useEffect(
    () =>
      onPetTaskRequest((id) => {
        if (panel || !rows.some((r) => r.task.id === id)) {
          setNotice({ message: t('pets.changed'), error: true });
          return;
        }
        setFilter(null);
        setAnimal(null);
        setView('care');
        setExpanded(id);
        setJump(id);
      }),
    [panel, rows, setAnimal, setExpanded, setFilter, setView],
  );
  useEffect(() => {
    if (view === 'profiles' && profileTarget) {
      profileFocus.current?.focus({ preventScroll: true });
      profileFocus.current?.scrollIntoView({ block: 'nearest' });
    } else if (jump) {
      focus.current?.focus({ preventScroll: true });
      focus.current?.closest('article')?.scrollIntoView({ block: 'nearest' });
    }
  }, [jump, profileTarget, view]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const excludedPets = raw.pets.filter((p) => !state.pets.includes(p));
  const excludedTasks = raw.tasks.filter((x) => x.active && !state.tasks.includes(x) && state.pets.some((p) => p.id === x.petId));
  const hidden = excludedPets.length + excludedTasks.length;
  function choose(id: string | null, pet: string | null) {
    setFilter(id);
    setAnimal(pet);
    setExpanded(undefined);
    setJump(undefined);
    setProfileTarget(undefined);
    scroll.current?.scrollTo(0, 0);
  }
  function changeView(next: View) {
    setView(next);
    setJump(undefined);
    setProfileTarget(undefined);
    scroll.current?.scrollTo(0, 0);
  }
  function undo(id: string) {
    const ok = undoLog(id);
    close();
    setExpanded(undefined);
    setNotice({ message: t(ok ? 'pets.restored' : 'pets.changed'), error: !ok });
    if (ok) playSound('shopPop');
  }
  function begin(row: Row, slot?: PetSlot, fromSitter = false) {
    const actorId = deviceMemberId && ids.includes(deviceMemberId) ? deviceMemberId : undefined;
    if (!slot && !fromSitter && actorId && row.days <= 0 && row.task.interval !== 'once' && !row.task.endDate) {
      triggerCheckOff(row.task.id, () => finish(row, actorId));
      return;
    }
    setPanel({ kind: 'confirm', row, day, slot, fromSitter, sitter: fromSitter, actorId: fromSitter ? undefined : actorId });
  }
  function finish({ task, pet }: Row, actorId?: string, slot?: PetSlot, sitter = false, fromSitter = false) {
    const log =
      day === dayKey(new Date()) && (sitter || (actorId && ids.includes(actorId)))
        ? completeTask(task.id, today, actorId, task, slot, sitter ? sitterName : undefined)
        : null;
    if (!fromSitter) setSitterName('');
    setPanel(fromSitter ? { kind: 'sitter' } : null);
    setExpanded(task.interval === 'twiceDaily' ? task.id : null);
    if (!log) {
      setNotice({ message: t('pets.changed'), error: true });
      return;
    }

    setNotice({ message: t('pets.completedToast', { pet: pet.name, title: task.title }), undo: log.id });
  }
  function portrait(p: PetProfile) {
    return (
      <span
        className="pet-dossier-badge"
        style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))', color: 'var(--accent-ink, var(--accent))' }}
      >
        <PetIcon species={p.species} size={24} />
      </span>
    );
  }
  function card(row: Row) {
    const { task, pet, days, ownerId } = row;
    const owner = ownerId ? memberById.get(ownerId) : undefined;
    const showing = open === task.id;
    const twice = task.interval === 'twiceDaily';
    const slots = petSlots(state.logs, task.id, day);
    const completed = slots.entries.length >= (twice ? 2 : 1);
    const latest = slots.entries.find((l) => canUndoPetCare(raw, l));
    const showSlots = twice && (days <= 0 || slots.entries.length > 0);
    const completing = isCompleting(task.id);
    return (
      <article className={`pet-card ${days < 0 ? 'late' : ''} ${completing ? 'hw-completing' : ''}`} key={task.id}>
        <button
          className="pet-card-top"
          aria-expanded={showing}
          ref={jump === task.id ? focus : undefined}
          onClick={() => {
            setExpanded(showing ? null : task.id);
            setJump(undefined);
          }}
        >
          {portrait(pet)}
          <span className="pet-meta">
            {showSlots && showing ? (
              <strong>
                {pet.name} · {task.title}
              </strong>
            ) : (
              <>
                <span className="muted small">
                  {pet.name} · {owner?.name ?? t('pets.household')}
                </span>
                <strong>{task.title}</strong>
              </>
            )}
            {showSlots && !showing ? (
              <span className="small">
                {slots.ambiguous
                  ? t('pets.checkHistory')
                  : PET_SLOTS.map((slot) => t(`pets.${slot}`) + ' ' + (slots[slot] ? logText(slots[slot]) : t('pets.open'))).join(' · ')}
              </span>
            ) : (
              <span className="small">
                <span className={days < 0 ? 'pet-late' : ''}>{formatPetCountdown(days)}</span>
                {showSlots && showing && pet.foodNotes && /fütter|feed/i.test(task.title)
                  ? ' · ' + pet.foodNotes
                  : (showing || days > 1) && ' · ' + dateLabel(task.dueDate)}
              </span>
            )}
          </span>
          {owner && <Avatar member={owner} size={26} ring={false} />}
          <span aria-hidden>{showing ? '⌃' : '›'}</span>
        </button>
        {showing && (
          <>
            {showSlots && !slots.ambiguous ? (
              <div className="pet-slots">
                {PET_SLOTS.map((slot) => (
                  <div key={slot} className={slots[slot] ? 'recorded' : ''}>
                    <b>{t(`pets.${slot}`)}</b>
                    <strong>{slots[slot] ? '✓ ' + logText(slots[slot]) : t('pets.open')}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="pet-info small">{showSlots ? t('pets.checkHistory') : t(`pets.intervals.${task.interval}`)}</div>
            )}
            {task.endDate && <div className="small">{t('pets.until', { date: dateLabel(task.endDate) })}</div>}
            {task.notes && <div className="small">{task.notes}</div>}
            <div className="pet-actions">
              {latest && (
                <button className="btn" onClick={() => undo(latest.id)}>
                  {t('pets.correct')}
                </button>
              )}
              {showSlots ? (
                !slots.ambiguous &&
                PET_SLOTS.filter((slot) => !slots[slot]).map((slot) => (
                  <button key={slot} className="btn pet-slot-action" disabled={completing} onClick={() => begin(row, slot)}>
                    {t(`pets.${slot}`)} ›
                  </button>
                ))
              ) : completed ? (
                <strong>{t('pets.doneToday')}</strong>
              ) : days <= 0 || !twice ? (
                <button className="btn primary pet-done-btn" disabled={completing} onClick={() => begin(row)}>
                  ✓ {t('pets.doneBtn')}
                </button>
              ) : null}
              <button
                aria-label={t('common.edit') + ' · ' + task.title}
                className={showSlots ? 'icon-btn pet-edit-btn' : 'btn pet-edit-btn'}
                onClick={() => setPanel({ kind: 'edit', row })}
              >
                {showSlots ? '✎' : t('common.edit')}
              </button>
            </div>
          </>
        )}
      </article>
    );
  }
  function group(label: string, list: Row[]) {
    return (
      list.length > 0 && (
        <section className="pet-group">
          <div className="pet-group-head">
            <h3>{label}</h3>
            <span className="pet-group-count">{list.length}</span>
          </div>
          {list.map(card)}
        </section>
      )
    );
  }
  function logRow(l: PetCareLog) {
    const task = state.tasks.find((x) => x.id === l.taskId);

    return (
      <div key={l.id} className="pet-log-row">
        <div className="pet-meta">
          <strong>
            ✓ {l.petName} · {l.title}
          </strong>
          <span className="small muted">
            {dateLabel(l.date)} · {fmtTime(new Date(l.completedAt))}
            {l.slot && ' · ' + t(`pets.${l.slot}`)} · {actorLabel(l)}
          </span>
          {l.date === day && task?.active && (
            <span className="small">
              {t('pets.dueDateLabel')}: {dateLabel(task.dueDate)}
            </span>
          )}
        </div>
        {canUndoPetCare(raw, l) && (
          <button className="btn" onClick={() => undo(l.id)}>
            {t('dashboard.undo')}
          </button>
        )}
      </div>
    );
  }
  function profile(p: PetProfile) {
    const tasks = visible.filter((r) => r.pet === p);
    const vaccineEntry = state.logs
      .filter((l) => l.petId === p.id && /^(impfung|vaccination|vaccine)$/i.test(l.title))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const phone = p.vetPhone?.replace(/[\s()./-]/g, '');
    return (
      <section key={p.id} className="pet-dossier" tabIndex={-1} ref={profileTarget === p.id ? profileFocus : undefined}>
        <div className="pet-dossier-head">
          {portrait(p)}
          <div className="pet-dossier-title">
            <h3>{p.name}</h3>
            <span className="muted small">
              {t(`pets.species.${p.species}`)}
              {p.breed && ` · ${p.breed}`}
            </span>
          </div>
          <button className="icon-btn" aria-label={`${t('common.edit')}: ${p.name}`} onClick={() => setPanel({ kind: 'profile', pet: p })}>
            ✎
          </button>
        </div>
        <div className="pet-health">
          {p.chipNumber && (
            <span>
              {t('pets.chipLabel')} · <b>{p.chipNumber}</b>
            </span>
          )}
          {p.weight && (
            <span>
              {t('pets.weightLabel')} · <b>{p.weight}</b>{' '}
              {p.weightHistory?.at(-1)?.date ? dateLabel(p.weightHistory[p.weightHistory.length - 1].date) : ''}
            </span>
          )}
          {p.allergies && (
            <strong>
              {t('pets.allergies')} · {p.allergies}
            </strong>
          )}
          {!p.lastVaccine && vaccineEntry && (
            <span>
              {t('pets.loggedTask', { title: vaccineEntry.title })} · {dateLabel(vaccineEntry.date)}
            </span>
          )}
          {p.lastVaccine && (
            <span>
              {t('pets.lastVaccine')} · {dateLabel(p.lastVaccine)}
            </span>
          )}
          {p.emergencyPhone && <Emergency phone={p.emergencyPhone} />}
        </div>
        {p.vetName && <strong>{p.vetName}</strong>}
        {p.vetPhone &&
          (phone && /^\+?\d+$/.test(phone) ? (
            <a className="btn" href={`tel:${phone}`}>
              {t('pets.vetPhoneLabel')}: {p.vetPhone}
            </a>
          ) : (
            <span>{p.vetPhone}</span>
          ))}
        {tasks.map(({ task, days, ownerId }) => (
          <button
            key={task.id}
            className="pet-profile-task"
            onClick={() => {
              setView('care');
              setExpanded(task.id);
              setJump(task.id);
            }}
          >
            <strong>{task.title}</strong>
            <span className="small muted">
              {ownerId && `${memberById.get(ownerId)?.name ?? t('pets.household')} · `}
              {formatPetCountdown(days)} · {dateLabel(task.dueDate)} ›
            </span>
          </button>
        ))}
        <PetFacts pet={p} />
        <button className="btn" onClick={() => setPanel({ kind: 'add', pet: p })}>
          {t('pets.addTaskBtn')}
        </button>
      </section>
    );
  }
  function dialog() {
    if (!panel) return null;
    const stale =
      ('row' in panel && (!state.tasks.includes(panel.row.task) || !state.pets.includes(panel.row.pet))) ||
      ('pet' in panel && !!panel.pet && !raw.pets.includes(panel.pet)) ||
      (panel.kind === 'assign' && (panel.task ? !excludedTasks.includes(panel.task) : !excludedPets.includes(panel.pet))) ||
      (panel.kind !== 'assign' && 'pet' in panel && !!panel.pet && !state.pets.includes(panel.pet)) ||
      (panel.kind === 'confirm' && panel.day !== day);
    if (stale)
      return (
        <Modal label={t('pets.changed')} onClose={close}>
          <div className="modal pet-dialog-wide">
            <div className="pet-dialog-body">
              <p role="alert">{t('pets.changed')}</p>
              <button className="btn" onClick={close}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      );
    if (panel.kind === 'wizard')
      return (
        <PetWizard
          members={people}
          today={today}
          onCreate={(pet, tasks) => {
            createPetWithTasks(pet, tasks);
            choose(null, null);
            setView(tasks.length ? 'care' : 'profiles');
            setNotice({ message: t('pets.petCreatedToast', { name: pet.name, n: tasks.length }) });
          }}
          onClose={close}
        />
      );
    if (panel.kind === 'profile')
      return (
        <PetProfileEditor
          pet={panel.pet}
          members={people}
          taskCount={raw.tasks.filter((x) => x.petId === panel.pet.id).length}
          onSave={upsertPet}
          onDelete={removePet}
          onClose={close}
        />
      );
    if (panel.kind === 'edit' || panel.kind === 'add')
      return (
        <PetCareTaskEditor
          initial={
            panel.kind === 'edit'
              ? panel.row.task
              : { petId: panel.pet?.id ?? '', title: '', dueDate: day, interval: 'daily', leadDays: 0, active: true }
          }
          isNew={panel.kind === 'add'}
          pets={state.pets}
          members={people}
          onSave={upsertTask}
          onDelete={removeTask}
          onClose={close}
        />
      );
    const current = panel.kind === 'confirm' ? petSlots(state.logs, panel.row.task.id, day) : undefined;
    const unusual =
      panel.kind === 'confirm' &&
      !!panel.slot &&
      ((panel.slot === 'evening' && new Date().getHours() < 12) ||
        (panel.slot === 'morning' && new Date().getHours() >= 12) ||
        !!current?.entries.some((l) => Date.now() - l.completedAt < 3600000));
    const title =
      panel.kind === 'history'
        ? t('pets.logBtn')
        : panel.kind === 'sitter'
          ? t('pets.sitterTitle')
          : panel.kind === 'assign'
            ? t('pets.reassign')
            : t('pets.confirm');
    return (
      <Modal label={title} onClose={close}>
        <div className="modal pet-dialog-wide">
          <div className="pet-dialog-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={close} aria-label={t('common.close')}>
              ✕
            </button>
          </div>
          <div className="pet-dialog-body">
            {panel.kind === 'history' && logs.map(logRow)}
            {panel.kind === 'sitter' && (
              <>
                <p className="muted small">{t('pets.sitterHint')}</p>
                {profiles.map((p) => {
                  const petTasks = rows.filter((r) => r.pet.id === p.id);
                  const phone = p.vetPhone?.replace(/[\s()./-]/g, '');
                  return (
                    <section key={p.id} className="pet-dossier">
                      <div className="pet-dossier-head">
                        {portrait(p)}
                        <div className="pet-dossier-title">
                          <h3>{p.name}</h3>
                          <span className="muted small">
                            {t(`pets.species.${p.species}`)}
                            {p.breed && ` · ${p.breed}`}
                            {p.weight && ` · ${p.weight}`}
                          </span>
                        </div>
                      </div>
                      {p.foodNotes && (
                        <div>
                          <strong>{t('pets.foodNotesLabel')}:</strong> {p.foodNotes}
                        </div>
                      )}
                      {p.allergies && (
                        <strong>
                          {t('pets.allergies')} · {p.allergies}
                        </strong>
                      )}
                      {p.sitterNotes && <p>{p.sitterNotes}</p>}
                      {p.emergencyPhone && <Emergency phone={p.emergencyPhone} />}
                      {(p.chipNumber || p.ringNumber) && (
                        <div className="small muted">
                          {p.chipNumber ? `${t('pets.chipLabel')}: ${p.chipNumber}` : `${t('pets.ringLabel')}: ${p.ringNumber}`}
                        </div>
                      )}
                      {(p.vetName || p.vetPhone) && (
                        <div className="pet-actions">
                          {p.vetName && <strong>{p.vetName}</strong>}
                          {p.vetPhone &&
                            (phone && /^\+?\d+$/.test(phone) ? (
                              <a className="btn" href={`tel:${phone}`}>
                                📞 {p.vetPhone}
                              </a>
                            ) : (
                              <span>{p.vetPhone}</span>
                            ))}
                        </div>
                      )}
                      {todayLogs
                        .filter((l) => l.petId === p.id)
                        .map((l) => (
                          <b key={l.id}>
                            ✓ {l.title} · {l.slot && t(`pets.${l.slot}`)} {fmtTime(new Date(l.completedAt))}
                          </b>
                        ))}
                      {petTasks.map((row) => {
                        const { task, days } = row;
                        const slots = petSlots(state.logs, task.id, day);
                        return (
                          <div key={task.id} className="pet-handover">
                            <strong>
                              {task.title} · {formatPetCountdown(days)}
                            </strong>
                            <span>
                              {t(`pets.intervals.${task.interval}`)} · {dateLabel(task.dueDate)}
                            </span>
                            {task.notes && task.shareNotes && <span>{task.notes}</span>}
                            {days <= 0 &&
                              (task.interval === 'twiceDaily' ? (
                                slots.ambiguous ? (
                                  <strong>{t('pets.checkHistory')}</strong>
                                ) : (
                                  PET_SLOTS.filter((s) => !slots[s]).map((s) => (
                                    <button key={s} className="btn" onClick={() => begin(row, s, true)}>
                                      {t(`pets.${s}`)} · {t('pets.open')} ›
                                    </button>
                                  ))
                                )
                              ) : (
                                <button className="btn" onClick={() => begin(row, undefined, true)}>
                                  {t('pets.doneBtn')} ›
                                </button>
                              ))}
                          </div>
                        );
                      })}
                    </section>
                  );
                })}
              </>
            )}
            {panel.kind === 'assign' && (
              <>
                <strong>
                  {panel.pet.name}
                  {panel.task && ` · ${panel.task.title}`}
                </strong>
                <PersonPicker
                  mode="single"
                  members={people}
                  label={title}
                  value={panel.person ?? null}
                  onChange={(id) => setPanel({ ...panel, person: id ?? undefined })}
                />
                <button
                  className="btn primary"
                  disabled={!panel.person || !ids.includes(panel.person)}
                  onClick={() => {
                    if (panel.task) upsertTask({ ...panel.task, memberId: panel.person });
                    else upsertPet({ ...panel.pet, memberId: panel.person });
                    close();
                  }}
                >
                  {t('common.save')}
                </button>
              </>
            )}
            {panel.kind === 'confirm' && (
              <>
                <strong>
                  {panel.row.pet.name} · {panel.row.task.title}
                </strong>
                <span>
                  {dateLabel(panel.row.task.dueDate)} · {formatPetCountdown(panel.row.days)}
                </span>
                {panel.slot && <strong>{t(`pets.${panel.slot}`)}</strong>}
                {panel.row.task.notes && (!panel.fromSitter || panel.row.task.shareNotes) && <span>{panel.row.task.notes}</span>}
                {current?.entries.map((l) => (
                  <span key={l.id}>
                    ✓ {l.slot && t(`pets.${l.slot}`)} · {panel.fromSitter ? fmtTime(new Date(l.completedAt)) : logText(l)}
                  </span>
                ))}
                {panel.row.task.interval === 'once' && <span>{t('pets.ends')}</span>}
                {panel.row.task.endDate && <span>{t('pets.until', { date: dateLabel(panel.row.task.endDate) })}</span>}
                {unusual && (
                  <label className="pet-ack">
                    <input type="checkbox" checked={!!panel.ack} onChange={(e) => setPanel({ ...panel, ack: e.target.checked })} />
                    {t('pets.verifySlot')}
                  </label>
                )}
                <strong>{t('pets.doneByLabel')}</strong>
                {!panel.fromSitter && people.length > 0 && (
                  <PersonPicker
                    mode="single"
                    label={t('pets.doneByLabel')}
                    members={people}
                    value={panel.actorId ?? null}
                    onChange={(id) => setPanel({ ...panel, actorId: id ?? undefined, sitter: false })}
                  />
                )}
                {panel.fromSitter ? (
                  <span>{t('pets.sitter')}</span>
                ) : (
                  <button
                    className="btn"
                    aria-pressed={!!panel.sitter}
                    onClick={() => setPanel({ ...panel, sitter: true, actorId: undefined })}
                  >
                    {panel.sitter ? '✓ ' : ''}
                    {t('pets.sitter')}
                  </button>
                )}
                {panel.sitter && (
                  <label className="event-field">
                    <span>{t('pets.sitterName')}</span>
                    <input
                      type="text"
                      maxLength={48}
                      autoComplete="off"
                      value={sitterName}
                      onChange={(e) => setSitterName(e.target.value)}
                    />
                  </label>
                )}
                <div className="pet-actions">
                  <button className="btn" onClick={close}>
                    {t('common.cancel')}
                  </button>
                  <button
                    className="btn primary"
                    disabled={
                      (panel.sitter && !sitterName.trim()) ||
                      (!panel.sitter && (!panel.actorId || !ids.includes(panel.actorId))) ||
                      (unusual && !panel.ack) ||
                      isCompleting(panel.row.task.id)
                    }
                    onClick={() =>
                      triggerCheckOff(panel.row.task.id, () => finish(panel.row, panel.actorId, panel.slot, panel.sitter, panel.fromSitter))
                    }
                  >
                    {t('pets.doneBtn')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <>
      <ModuleHeader
        title={t('titles.pets')}
        onSettings={onSettings}
        memberScope={
          people.length
            ? {
                mode: 'participants',
                allowedIds: ids,
                strictParticipants: true,
                selectedIds: new Set(selected ? [selected] : []),
                onSelectOnly: (id) => choose(selected === id ? null : id, null),
                onShowAll: () => choose(null, null),
                multiSelect: false,
              }
            : undefined
        }
      />
      <div className="pet-mod">
        <WappToolbar<View>
          tabs={
            raw.pets.length
              ? order.map((id) => ({ id, label: t(`pets.views.${id}`) + ' · ' + (id === 'care' ? urgent.length : profiles.length) }))
              : undefined
          }
          value={view}
          ariaLabel={t('titles.pets')}
          onChange={changeView}
          secondary={
            <>
              {profiles.length > 0 && (
                <button className="btn" onClick={() => setPanel({ kind: 'sitter' })}>
                  {t('pets.sitterBtn')}
                </button>
              )}
              {logs.length > 0 && (
                <button className="btn" onClick={() => setPanel({ kind: 'history' })}>
                  {t('pets.logBtn')}
                </button>
              )}
            </>
          }
          primary={
            view === 'care' && state.pets.length
              ? {
                  label: t('pets.addTaskBtn'),
                  icon: 'wappPlus',
                  onClick: () => setPanel({ kind: 'add', pet: activePet ?? (state.pets.length === 1 ? state.pets[0] : undefined) }),
                }
              : { label: t('pets.addPetBtn'), icon: 'wappPlus', onClick: () => setPanel({ kind: 'wizard' }) }
          }
        />
        {notice && (
          <OverlayToast
            onClose={() => setNotice(null)}
            tone={notice.error ? 'danger' : 'ok'}
            action={
              notice.undo ? (
                <button className="btn" onClick={() => notice.undo && undo(notice.undo)}>
                  {t('dashboard.undo')}
                </button>
              ) : undefined
            }
          >
            {notice.message}
          </OverlayToast>
        )}
        <div className="pet-scroll" ref={scroll}>
          {!raw.pets.length ? (
            <div className="pet-empty">
              <div className="pet-empty-orb" aria-hidden>
                🐾
              </div>
              <h3>{t('pets.emptyTitle')}</h3>
              <p className="muted">{t('pets.emptyHint')}</p>
              <button
                className="btn"
                onClick={() => {
                  seedPetsStarter(ids, lang, today);
                  choose(null, null);
                  playSound('eventSaved');
                }}
              >
                {t('pets.seedStarterBtn')}
              </button>
            </div>
          ) : (
            <>
              {pets.length > 1 && (
                <div ref={petFilter} className="pet-filter-bar" role="group" aria-label={t('pets.views.profiles')}>
                  <button className={`chip ${activePet ? 'off' : 'on'}`} aria-pressed={!activePet} onClick={() => choose(selected, null)}>
                    {t('common.all')}
                  </button>
                  {pets.map((p) => (
                    <button
                      key={p.id}
                      className={`chip ${activePet === p ? 'on' : 'off'}`}
                      aria-pressed={activePet === p}
                      onClick={() => choose(selected, activePet === p ? null : p.id)}
                    >
                      <PetIcon species={p.species} size={22} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              )}
              {hidden > 0 && !selected && (
                <details className="pet-hidden">
                  <summary>{t('pets.hidden', { n: hidden })}</summary>
                  {excludedPets.map((p) => (
                    <button key={p.id} className="btn" onClick={() => setPanel({ kind: 'assign', pet: p })}>
                      {p.name} · {t('pets.reassign')}
                    </button>
                  ))}
                  {excludedTasks.map((task) => {
                    const pet = state.pets.find((p) => p.id === task.petId)!;
                    return (
                      <button key={task.id} className="btn" onClick={() => setPanel({ kind: 'assign', pet, task })}>
                        {pet.name} · {task.title} · {t('pets.reassign')}
                      </button>
                    );
                  })}
                </details>
              )}
              {view === 'profiles' ? (
                <div className="pet-profiles-grid">{profiles.map(profile)}</div>
              ) : (
                <div className="pet-split">
                  <div className="pet-main-col">
                    {!urgent.length && (
                      <div className="pet-calm-banner">{visible.length ? t('pets.allCalmTitle') : t('pets.noActiveTasks')}</div>
                    )}
                    {group(
                      t('pets.late'),
                      urgent.filter((r) => r.days < 0),
                    )}
                    {group(
                      t('common.today'),
                      urgent.filter((r) => r.days === 0),
                    )}
                    {done.length > 0 && (
                      <section className="pet-group">
                        <div className="pet-group-head">
                          <h3>{t('pets.doneToday')}</h3>
                        </div>
                        {done.map(logRow)}
                      </section>
                    )}
                    {group(
                      t('pets.groups.soon'),
                      visible.filter((r) => r.urgency === 'soon'),
                    )}
                    {group(
                      t('pets.groups.later'),
                      visible.filter((r) => r.urgency === 'ok'),
                    )}
                  </div>
                  <aside className="pet-side-col">
                    {profiles.length > 0 && (
                      <section className="pet-side-card">
                        <div className="pet-side-head">
                          <h4>{t('pets.views.profiles')}</h4>
                        </div>
                        {profiles.map((p) => (
                          <div className="pet-dossier-head" key={p.id}>
                            <button
                              className="pet-roster-main"
                              onClick={() => {
                                setAnimal(p.id);
                                changeView('profiles');
                                setProfileTarget(p.id);
                              }}
                            >
                              {portrait(p)}
                              <span className="pet-meta">
                                <strong>{p.name}</strong>
                                <span className="muted small">
                                  {p.breed || t(`pets.species.${p.species}`)} · {t('pets.record')} ›
                                </span>
                              </span>
                            </button>
                            <button
                              className="icon-btn"
                              aria-label={`${t('pets.addTaskBtn')}: ${p.name}`}
                              onClick={() => setPanel({ kind: 'add', pet: p })}
                            >
                              +
                            </button>
                          </div>
                        ))}
                      </section>
                    )}
                  </aside>
                </div>
              )}
              {!profiles.length && selected && (
                <button className="btn" onClick={() => choose(null, null)}>
                  {t('pets.resetFilter')}
                </button>
              )}
            </>
          )}
        </div>
        {dialog()}
      </div>
    </>
  );
}
