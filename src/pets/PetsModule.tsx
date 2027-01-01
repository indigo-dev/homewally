import { useVisibleChoice } from '../components/useVisibleChoice';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmtTime } from '../lib/dates';

import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { pendingPetTask, onPetTaskRequest, onPetView } from '../lib/petNav';
import {
  canUndoPetCare,
  isForPet,
  mergePets,
  targetNames,
  targetPetIds,
  formatPetCountdown,
  petCareRows,
  petOrder,
  petSlots,
  PET_SLOTS,
  type PetSlot,
  scopedPets,
  seedPetsStarter,
  usePets,
  type PetCareLog,
  changePetSupply,
  petFoodSupply,
  petTaskKind,
  upsertPetSupply,
  type PetSupply,
  type PetTaskKind,
  type PetCareTask,
  type PetProfile,
  petMates,
} from '../lib/pets';
import { FED_RECENTLY_MS } from '../lib/petPlace';
import { movePetDocs, removePetDocs } from '../lib/petDocs';
import { playSound } from '../lib/sounds';
import { useLifeSign } from '../lib/useLifeSign';
import { useCheckOff } from '../lib/useCheckOff';
import { useMiniApps } from '../modules/miniAppsStore';
import { addNamedToShoppingSink, isItemOnShoppingSink, useHasShoppingSink, useShoppingSinkVersion } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { PetCareTaskEditor, PetProfileEditor, PetWizard } from './PetEditors';
import { dateLabel, telHref } from './format';
import { PetFace } from './PetArt';
import { PetPlace } from './PetPlace';
import { PetRecord, Phone } from './PetRecord';
import type { PetLife } from './PetScene';
import { PetSupplyEditor } from './PetSupplyEditor';
import './pets.css';

type View = 'care' | 'profiles';
type Row = ReturnType<typeof petCareRows>[number];
/** What concerns this pet, seen from its place. */
const rowsOf = (rows: readonly Row[], pet: PetProfile) =>
  rows.flatMap((r) => (r.pet === pet ? [r] : isForPet(r.task, pet.id) ? [{ ...r, pet }] : []));
type Panel =
  | { kind: 'wizard' | 'history' | 'sitter' }
  | { kind: 'profile'; pet: PetProfile }
  | { kind: 'add'; pet?: PetProfile; care?: PetTaskKind }
  | { kind: 'task'; id: string }
  | { kind: 'walkSitter'; pet: PetProfile }
  | { kind: 'supply'; pet: PetProfile; supply?: PetSupply }
  | { kind: 'edit'; row: Row }
  | { kind: 'confirm'; row: Row; day: string; actorId?: string; slot?: PetSlot; sitter?: boolean; fromSitter?: boolean; ack?: boolean }
  | { kind: 'assign'; pet: PetProfile; task?: PetCareTask; person?: string };
type Notice = { message: string; undo?: () => void; error?: boolean };
/** Something done with one tap, waiting for the answer who it was. */
type Asking = { petId: string; key: string; run: (actorId?: string) => void; sitter: () => void };
const ASK_MS = 40_000;
const LIFE: readonly PetLife[] = ['blink', 'ears', 'lick'];
export function PetsModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const today = useToday();
  const day = dayKey(today);
  const { members, memberById, deviceMemberId } = useStore();
  const allowed = useMiniApps().builtInMembers?.pets;
  const people = members.filter((m) => !allowed || allowed.includes(m.id));
  const ids = people.map((m) => m.id);
  const {
    settings,
    state: raw,
    upsertPet,
    removePet,
    upsertTask,
    createPetWithTasks,
    removeTask,
    completeTask,
    undoLog,
    logWalk,
  } = usePets();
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
  const pets = state.pets.filter((p) => matches(p.memberId) || personal.some((r) => isForPet(r.task, p.id)));
  // With one or two animals everything is in view already.
  const activePet = pets.length > 2 ? pets.find((p) => p.id === animal) : undefined;
  const petFilter = useVisibleChoice(activePet?.id, pets.length);
  const visible = personal.filter((r) => !activePet || isForPet(r.task, activePet.id));
  const profiles = activePet ? [activePet] : pets;
  const logs = state.logs
    .filter((l) => (l.date === day || matches(l.memberId)) && (!activePet || isForPet(l, activePet.id)))
    .sort((a, b) => b.completedAt - a.completedAt);
  const actorLabel = (l: PetCareLog) =>
    l.sitter
      ? [l.sitterName, t('pets.sitter')].filter(Boolean).join(' · ')
      : l.confirmedActor && l.memberId
        ? (memberById.get(l.memberId)?.name ?? t('pets.unknownActor'))
        : t('pets.unknownActor');
  const logText = (l: PetCareLog) => fmtTime(new Date(l.completedAt)) + ' · ' + actorLabel(l);
  const [sitterName, setSitterName] = useState('');
  const [panel, setPanel] = useState<Panel | null>(() =>
    target && rows.some((r) => r.task.id === target) ? { kind: 'task', id: target } : null,
  );
  const [asking, setAsking] = useState<Asking | null>(null);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(null), ASK_MS);
    return () => window.clearTimeout(timer);
  }, [asking]);
  const shopping = useHasShoppingSink();
  useShoppingSinkVersion();
  const life = useLifeSign(view === 'care' && profiles.length > 0 && !panel && !asking, () => ({
    pet: Math.floor(Math.random() * profiles.length),
    what: LIFE[Math.floor(Math.random() * LIFE.length)],
  }));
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
  const [profileTarget, setProfileTarget] = useState<string>();
  const scroll = useSessionScroll<HTMLDivElement>(profileTarget ? null : `pets:scroll:${view}:${selected ?? 'all'}:${animal ?? 'all'}`);
  const profileFocus = useRef<HTMLElement>(null);
  useEffect(
    () =>
      onPetView((next) => {
        if (!panel) {
          setView(next);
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
        setAsking(null);
        setPanel({ kind: 'task', id });
      }),
    [panel, rows, setAnimal, setFilter, setView],
  );
  useEffect(() => {
    if (view === 'profiles' && profileTarget) {
      profileFocus.current?.focus({ preventScroll: true });
      profileFocus.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [profileTarget, view]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const excludedPets = raw.pets.filter((p) => !state.pets.includes(p));
  const excludedTasks = raw.tasks.filter((x) => x.active && !state.tasks.includes(x) && state.pets.some((p) => isForPet(x, p.id)));
  const hidden = excludedPets.length + excludedTasks.length;
  function choose(id: string | null, pet: string | null) {
    setFilter(id);
    setAnimal(pet);
    setProfileTarget(undefined);
    scroll.current?.scrollTo(0, 0);
  }
  function changeView(next: View) {
    setView(next);
    setProfileTarget(undefined);
    scroll.current?.scrollTo(0, 0);
  }
  function undo(id: string) {
    const ok = undoLog(id);
    close();
    setNotice({ message: t(ok ? 'pets.restored' : 'pets.changed'), error: !ok });
    if (ok) playSound('shopPop');
  }
  function begin(row: Row, slot?: PetSlot, fromSitter = false) {
    const actorId = deviceMemberId && ids.includes(deviceMemberId) ? deviceMemberId : undefined;
    if (row.task.interval === 'twiceDaily' && !slot) {
      setPanel({ kind: 'task', id: row.task.id });
      return;
    }
    const daily = ['feed', 'water', 'clean'].includes(petTaskKind(row.task)) && row.task.interval !== 'once' && !row.task.endDate;
    if (!slot && !fromSitter && daily) {
      setPanel(null);
      quickTask(row);
      return;
    }
    if (!slot && !fromSitter && actorId && row.days <= 0 && row.task.interval !== 'once' && !row.task.endDate) {
      triggerCheckOff(row.task.id, () => finish(row, actorId));
      return;
    }
    setPanel({ kind: 'confirm', row, day, slot, fromSitter, sitter: fromSitter, actorId: fromSitter ? undefined : actorId });
  }
  function finish({ task, names }: Row, actorId?: string, slot?: PetSlot, sitter = false, fromSitter = false) {
    const log =
      day === dayKey(new Date()) && (sitter || (actorId && ids.includes(actorId)))
        ? completeTask(task.id, today, actorId, task, slot, sitter ? sitterName : undefined)
        : null;
    if (!fromSitter) setSitterName('');
    setPanel(fromSitter ? { kind: 'sitter' } : null);
    if (!log) {
      setNotice({ message: t('pets.changed'), error: true });
      return;
    }

    setNotice({ message: t('pets.completedToast', { pet: names, title: task.title }), undo: () => undo(log.id) });
  }
  /** Daily things take one tap. Who it was is known, or the question follows right away. */
  function quick(pet: PetProfile, key: string, run: Asking['run'], sitter: () => void) {
    const actorId = deviceMemberId && ids.includes(deviceMemberId) ? deviceMemberId : ids.length === 1 ? ids[0] : undefined;
    if (actorId) triggerCheckOff(key, () => run(actorId));
    else if (asking?.key !== key) {
      playSound('shopPop');
      setAsking({ petId: pet.id, key, run, sitter });
    }
  }
  function quickTask(row: Row, slot?: PetSlot) {
    quick(
      row.pet,
      row.task.id,
      (actorId) => finish(row, actorId, slot),
      () => setPanel({ kind: 'confirm', row, day: dayKey(new Date()), slot, sitter: true }),
    );
  }
  function walkDone(pet: PetProfile, actorId?: string, sitter?: string) {
    const log = logWalk(pet.id, t('pets.walk'), actorId, sitter);
    if (log) setNotice({ message: t('pets.place.walkToast', { pet: log.petName }), undo: () => undo(log.id) });
    else {
      const last = state.logs.find((l) => l.walk && isForPet(l, pet.id));
      setNotice({ message: last ? t('pets.place.walkTwice', { when: logText(last) }) : t('pets.changed'), error: !last });
    }
  }
  function use(supply: PetSupply) {
    if (!changePetSupply(supply.id, -1)) {
      setNotice({ message: t('pets.supply.none', { name: supply.name }), error: true });
      return false;
    }
    playSound('shopPop');
    setNotice({
      message: t('pets.supply.usedToast', { name: supply.name, n: supply.amount - 1 }),
      undo: () => {
        changePetSupply(supply.id, 1);
        setNotice({ message: t('pets.supply.back', { name: supply.name }) });
      },
    });
    return true;
  }
  function buy(supply: PetSupply) {
    const listId = addNamedToShoppingSink(supply.name, 1, { emoji: '🐾', cat: 'other' });
    if (!listId) return setNotice({ message: t('pets.supply.buyFailed'), error: true });
    upsertPetSupply({ ...supply, listId });
    playSound('shopPop');
    setNotice({ message: t('pets.supply.listed', { name: supply.name }) });
  }
  function portrait(p: PetProfile) {
    return (
      <span className="pet-face small">
        <PetFace species={p.species} coat={p.coat} size={44} />
      </span>
    );
  }
  function taskSheet({ task, pet, days, ownerId }: Row) {
    const row = { task, pet, days, ownerId } as Row;
    const twice = task.interval === 'twiceDaily';
    const slots = petSlots(state.logs, task.id, day);
    const completed = slots.entries.length >= (twice ? 2 : 1);
    const latest = slots.entries.find((l) => canUndoPetCare(raw, l));
    const showSlots = twice && (days <= 0 || slots.entries.length > 0);
    const completing = isCompleting(task.id);
    const last = state.logs.filter((l) => l.taskId === task.id).sort((a, b) => b.completedAt - a.completedAt)[0];
    const food = petTaskKind(task) === 'feed' ? petFoodSupply(state.supplies, pet.id) : undefined;
    return (
      <>
        <div className="pet-sheet-head">
          {portrait(pet)}
          <span className="pet-meta">
            <strong>{pet.name}</strong>
            <span className="muted">
              {t(`pets.intervals.${task.interval}`)} · {(ownerId && memberById.get(ownerId)?.name) ?? t('pets.household')}
            </span>
          </span>
        </div>
        <p className={`pet-sheet-due ${days < 0 && !['feed', 'water'].includes(petTaskKind(task)) ? 'pet-late' : ''}`}>
          {days < 0 && ['feed', 'water'].includes(petTaskKind(task)) ? t('common.today') : formatPetCountdown(days)}
          {task.time ? `, ${task.time}` : ''} · {dateLabel(days < 0 && ['feed', 'water'].includes(petTaskKind(task)) ? day : task.dueDate)}
        </p>
        {last && last.date !== day && (
          <p className="muted">{t('pets.place.last', { when: `${dateLabel(last.date)}, ${logText(last)}` })}</p>
        )}
        {pet.foodNotes && petTaskKind(task) === 'feed' && <p>{pet.foodNotes}</p>}
        {food && !pet.foodNotes && <p>{t('pets.supply.perMeal', { n: food.portion! })}</p>}
        {showSlots && !slots.ambiguous && (
          <div className="pet-slots">
            {PET_SLOTS.map((slot) => (
              <div key={slot} className={slots[slot] ? 'recorded' : ''}>
                <b>{t(`pets.${slot}`)}</b>
                <strong>{slots[slot] ? '✓ ' + logText(slots[slot]) : t('pets.open')}</strong>
              </div>
            ))}
          </div>
        )}
        {showSlots && slots.ambiguous && (
          <button type="button" className="btn" onClick={() => setPanel({ kind: 'history' })}>
            {t('pets.checkHistory')}
          </button>
        )}
        {!twice && completed && <strong>✓ {logText(slots.entries[0])}</strong>}
        {task.endDate && <span>{t('pets.until', { date: dateLabel(task.endDate) })}</span>}
        {task.notes && <p>{task.notes}</p>}
        <div className="pet-actions">
          {showSlots
            ? !slots.ambiguous &&
              PET_SLOTS.filter((slot) => !slots[slot]).map((slot) => (
                <button key={slot} className="btn pet-slot-action" disabled={completing} onClick={() => begin(row, slot)}>
                  {t(`pets.${slot}`)} ›
                </button>
              ))
            : !completed &&
              !twice && (
                <button className="btn primary" disabled={completing} onClick={() => begin(row)}>
                  ✓ {t('pets.doneBtn')}
                </button>
              )}
          {latest && (
            <button className="btn" onClick={() => undo(latest.id)}>
              {t('pets.correct')}
            </button>
          )}
          <button className="btn" onClick={() => setPanel({ kind: 'edit', row: rows.find((r) => r.task === task)! })}>
            {t('common.edit')}
          </button>
        </div>
      </>
    );
  }
  function logRow(l: PetCareLog) {
    const task = state.tasks.find((x) => x.id === l.taskId);

    return (
      <div key={l.id} className="pet-log-row">
        <div className="pet-meta">
          <strong>
            ✓ {targetNames(l, state.pets) || l.petName} · {l.title}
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
  function dialog() {
    if (!panel) return null;
    const stale =
      ('row' in panel && (!state.tasks.includes(panel.row.task) || !state.pets.includes(panel.row.pet))) ||
      ('pet' in panel && !!panel.pet && !raw.pets.includes(panel.pet)) ||
      (panel.kind === 'assign' && (panel.task ? !excludedTasks.includes(panel.task) : !excludedPets.includes(panel.pet))) ||
      (panel.kind !== 'assign' && 'pet' in panel && !!panel.pet && !state.pets.includes(panel.pet)) ||
      (panel.kind === 'confirm' && panel.day !== day);
    const sheet = panel.kind === 'task' ? rows.find((r) => r.task.id === panel.id) : undefined;
    if (stale || (panel.kind === 'task' && !sheet) || (panel.kind === 'supply' && panel.supply && !state.supplies.includes(panel.supply)))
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
          pets={state.pets}
          members={people}
          taskCount={raw.tasks.filter((x) => targetPetIds(x).every((id) => id === panel.pet.id)).length}
          onSave={upsertPet}
          onJoin={(guest) => {
            if (!mergePets(panel.pet.id, guest.id)) return;
            void movePetDocs(guest.id, panel.pet.id).catch(() => undefined);
            setAnimal(null);
            setNotice({ message: t('pets.mates.joined', { a: panel.pet.name, b: guest.name }) });
          }}
          onDelete={(id) => {
            removePet(id);
            void removePetDocs((doc) => doc.petId === id).catch(() => undefined);
          }}
          onClose={close}
        />
      );
    if (panel.kind === 'supply')
      return (
        <PetSupplyEditor
          pet={panel.pet}
          supply={panel.supply}
          first={!state.supplies.some((x) => x.petId === panel.pet.id)}
          onClose={close}
        />
      );
    if (panel.kind === 'edit' || panel.kind === 'add')
      return (
        <PetCareTaskEditor
          initial={
            panel.kind === 'edit'
              ? panel.row.task
              : {
                  petId: panel.pet?.id ?? '',
                  title: panel.care === 'feed' ? t('pets.kinds.feed') : '',
                  dueDate: day,
                  interval: panel.care && ['dog', 'cat'].includes(panel.pet?.species ?? '') ? 'twiceDaily' : 'daily',
                  leadDays: 0,
                  active: true,
                }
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
        !!current?.entries.some((l) => Date.now() - l.completedAt < FED_RECENTLY_MS));
    const title =
      panel.kind === 'history'
        ? t('pets.logBtn')
        : panel.kind === 'walkSitter'
          ? `${panel.pet.name} · ${t('pets.walk')}`
          : panel.kind === 'sitter'
            ? t('pets.sitterTitle')
            : panel.kind === 'assign'
              ? t('pets.reassign')
              : sheet
                ? sheet.task.title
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
            {sheet && taskSheet(sheet)}
            {panel.kind === 'history' && logs.map(logRow)}
            {panel.kind === 'sitter' && (
              <>
                <p className="muted small">{t('pets.sitterHint')}</p>
                {profiles.map((p) => {
                  const petTasks = rowsOf(rows, p);
                  const vet = p.vetPhone && telHref(p.vetPhone);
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
                      {p.emergencyPhone && <Phone label={t('pets.emergencyPhone')} phone={p.emergencyPhone} />}
                      {petMates(p).map((m) => (
                        <div key={m.id} className="small muted">
                          {[m.name, m.ringNumber && `${t('pets.ringLabel')}: ${m.ringNumber}`].filter(Boolean).join(' · ')}
                        </div>
                      ))}
                      {(p.chipNumber || p.ringNumber) && (
                        <div className="small muted">
                          {p.chipNumber ? `${t('pets.chipLabel')}: ${p.chipNumber}` : `${t('pets.ringLabel')}: ${p.ringNumber}`}
                        </div>
                      )}
                      {(p.vetName || p.vetPhone) && (
                        <div className="pet-actions">
                          {p.vetName && <strong>{p.vetName}</strong>}
                          {p.vetPhone &&
                            (vet ? (
                              <a className="btn" href={vet}>
                                📞 {p.vetPhone}
                              </a>
                            ) : (
                              <span>{p.vetPhone}</span>
                            ))}
                        </div>
                      )}
                      {todayLogs
                        .filter((l) => isForPet(l, p.id))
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
            {panel.kind === 'walkSitter' && (
              <>
                <label className="event-field">
                  <span>{t('pets.sitterName')}</span>
                  <input type="text" maxLength={48} autoComplete="off" value={sitterName} onChange={(e) => setSitterName(e.target.value)} />
                </label>
                <button
                  className="btn primary"
                  disabled={!sitterName.trim()}
                  onClick={() => {
                    walkDone(panel.pet, undefined, sitterName);
                    close();
                  }}
                >
                  {t('pets.doneBtn')}
                </button>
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
                  {panel.row.names} · {panel.row.task.title}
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
          tabs={raw.pets.length ? order.map((id) => ({ id, label: t(`pets.views.${id}`) })) : undefined}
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
                <button className="btn" onClick={() => notice.undo?.()}>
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
              {pets.length > 2 && (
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
                      <PetFace species={p.species} coat={p.coat} size={26} />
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
                    const pet = state.pets.find((p) => isForPet(task, p.id))!;
                    return (
                      <button key={task.id} className="btn" onClick={() => setPanel({ kind: 'assign', pet, task })}>
                        {pet.name} · {task.title} · {t('pets.reassign')}
                      </button>
                    );
                  })}
                </details>
              )}
              {view === 'profiles' ? (
                <div className="pet-profiles-grid">
                  {profiles.map((p) => (
                    <PetRecord
                      key={p.id}
                      pet={p}
                      rows={rowsOf(visible, p)}
                      logs={state.logs}
                      today={today}
                      memberById={memberById}
                      focusRef={profileTarget === p.id ? profileFocus : undefined}
                      onEdit={() => setPanel({ kind: 'profile', pet: p })}
                      onTask={(id) => setPanel({ kind: 'task', id })}
                      onAddTask={() => setPanel({ kind: 'add', pet: p })}
                    />
                  ))}
                </div>
              ) : (
                <div className="pet-places" data-count={Math.min(3, profiles.length)}>
                  {profiles.map((p, index) => (
                    <PetPlace
                      key={p.id}
                      pet={p}
                      state={state}
                      rows={rowsOf(visible, p)}
                      people={people}
                      memberById={memberById}
                      actorName={(l) =>
                        (l.sitter ? l.sitterName || t('pets.sitter') : l.memberId && memberById.get(l.memberId)?.name) || undefined
                      }
                      life={life?.pet === index ? life.what : null}
                      asking={asking?.petId === p.id ? asking.key : undefined}
                      isCompleting={isCompleting}
                      shopping={shopping}
                      onList={(x) => !!x.listId && isItemOnShoppingSink(x.listId)}
                      onQuick={quickTask}
                      onWalk={() =>
                        quick(
                          p,
                          `walk:${p.id}`,
                          (actorId) => walkDone(p, actorId),
                          () => setPanel({ kind: 'walkSitter', pet: p }),
                        )
                      }
                      onWho={(id) => {
                        const run = asking?.run;
                        setAsking(null);
                        run?.(id);
                      }}
                      onSitter={() => {
                        setAsking(null);
                        asking?.sitter();
                      }}
                      onCancel={() => setAsking(null)}
                      onDone={(row) => begin(row)}
                      onTask={(id) => setPanel({ kind: 'task', id })}
                      onAddTask={(care) => setPanel({ kind: 'add', pet: p, care })}
                      onRecord={() => {
                        changeView('profiles');
                        setProfileTarget(p.id);
                      }}
                      onSupply={(supply) => setPanel({ kind: 'supply', pet: p, supply })}
                      onUse={use}
                      onBuy={buy}
                    />
                  ))}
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
