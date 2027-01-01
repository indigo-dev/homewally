import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { usePinIdle } from '../components/PinAccess';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  CHECKUP_PRESETS,
  boostHealthVaccine,
  completeHealthCheckup,
  healthMembers,
  healthOf,
  removeHealthAppointment,
  setHealthShared,
  toggleHealthAppointmentDone,
  useHealth,
  visibleHealthFeatures,
  type HealthAllergy,
  type HealthAppointment,
  type HealthCheckup,
  type HealthCondition,
  type HealthFeatureId,
  type HealthVaccine,
} from '../lib/health';
import { careItems, type CareItem } from '../lib/healthCare';
import { healthPins, healthPinStore } from '../lib/healthPin';
import { useSessionTab } from '../lib/hooks';
import { usePersisted } from '../lib/persisted';
import type { PinResult } from '../lib/pins';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useCheckOff } from '../lib/useCheckOff';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import type { CareHandlers } from './CareActions';
import { HealthArea } from './HealthArea';
import { AddDialog, BookDialog, EmergencyDialog, VisitDialog, type Booking, type HealthAdd } from './HealthDialogs';
import { AllergyEditor, AppointmentEditor, CheckupEditor, ConditionEditor, HealthProfileEditor, VaccineEditor } from './HealthEditors';
import { HealthHome } from './HealthHome';
import { HealthPinGate, HealthPinLine } from './HealthPin';
import { AppointmentRecords, VaccineRecords } from './HealthRecords';
import { appointmentLabel } from './wording';
import './health.css';

type HealthProps = { onSettings: () => void; onProfile: (id: string | null) => void };

export function HealthModule(props: HealthProps) {
  const { members } = useStore();
  const miniApps = useMiniApps();
  const { settings } = useHealth();
  const scopedMembers = useMemo(() => healthMembers(members, miniApps.builtInMembers?.health), [members, miniApps.builtInMembers?.health]);
  return (
    <HealthPages
      key={JSON.stringify([scopedMembers.map((m) => m.id), visibleHealthFeatures(settings)])}
      {...props}
      members={scopedMembers}
    />
  );
}

type Draft<T> = Omit<T, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
type Dialog =
  | { type: 'add' }
  | { type: 'profile' }
  | { type: 'vaccine'; item: Draft<HealthVaccine> }
  | { type: 'allergy'; item: Draft<HealthAllergy> }
  | { type: 'condition'; item: Draft<HealthCondition> }
  | { type: 'checkup'; item: Draft<HealthCheckup> }
  | { type: 'appointment'; item: Draft<HealthAppointment> }
  | { type: 'book' | 'visit'; item: CareItem }
  | { type: 'emergency'; memberId: string };

function HealthPages({ onSettings, onProfile, members }: HealthProps & { members: Member[] }) {
  const lang = useLanguage();
  const today = useToday();
  const health = useHealth();
  const { state, settings } = health;
  const pins = usePersisted(healthPinStore);
  const tabs = useMemo(() => visibleHealthFeatures(settings), [settings]);
  const [tab, setTab] = useSessionTab<HealthFeatureId>('health', tabs[0], tabs);
  const { trigger, isCompleting } = useCheckOff();
  const [selected, select] = useState<string | null>(null);
  /** a protected record that waits for its PIN */
  const [asking, setAsking] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const member = members.find((m) => m.id === selected);
  const door = member ? undefined : members.find((m) => m.id === asking);
  const activeId = member?.id ?? null;
  const locked = Boolean(activeId && pins[activeId]);

  // Voice answers only know the record that is open right now.
  useLayoutEffect(() => {
    onProfile(activeId);
    return () => onProfile(null);
  }, [activeId, onProfile]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), notice.undo || notice.text.length > 40 ? 6000 : 2800);
    return () => window.clearTimeout(id);
  }, [notice]);

  function choose(id: string | null) {
    const ask = id !== null && healthPins.hasPin(id);
    setDialog(null);
    setNotice(null);
    softly(() => {
      setAsking(ask ? id : null);
      select(ask ? null : id);
    });
  }
  usePinIdle(locked, () => {
    setDialog(null);
    setNotice(null);
    setAsking(null);
    select(null);
  });
  function opened(id: string, result: PinResult) {
    setAsking(null);
    select(id);
    if (result === 'stopped-wipe') setNotice({ text: t('health.pin.resetStopped') });
  }

  const own = useMemo(() => (activeId ? healthOf(state, (id) => id === activeId) : undefined), [state, activeId]);
  const items = useMemo(() => (own ? careItems(own, settings, today) : []), [own, settings, today]);
  const close = () => setDialog(null);
  const saved = (text: string, undo?: () => void) =>
    setNotice({
      text,
      undo: undo && (() => (undo(), setNotice(null))),
    });

  const handlers: CareHandlers = {
    isCompleting,
    onBook: (item) => setDialog({ type: 'book', item }),
    onVisited: (item) => setDialog({ type: 'visit', item }),
    onDone: (item) => {
      const apt = item.appointment;
      if (!apt) return;
      trigger(item.id, () => {
        toggleHealthAppointmentDone(apt.id);
        saved(t('health.doneToast', { title: apt.title }), () => toggleHealthAppointmentDone(apt.id));
      });
    },
  };

  function book(item: CareItem, booking: Booking) {
    close();
    const known = item.appointment;
    playSound('eventSaved');
    haptic('match');
    if (known) {
      health.upsertAppointment({ ...known, date: booking.date, time: booking.time, doctor: booking.doctor });
      saved(`${t('health.step.booked')} · ${appointmentLabel(booking)}`, () => health.upsertAppointment(known));
      return;
    }
    const apt = health.upsertAppointment({
      memberId: item.memberId,
      title: item.title,
      specialty: item.icon === 'vaccine' ? 'gp' : item.icon,
      ...booking,
      ...(item.checkup?.phone ? { phone: item.checkup.phone } : {}),
      shared: item.shared,
    });
    saved(`${t('health.step.booked')} · ${appointmentLabel(booking)}`, () => removeHealthAppointment(apt.id));
  }

  function visited(item: CareItem, date: Date, precision?: 'year') {
    close();
    trigger(item.id, () => {
      const undo = item.vaccine ? boostHealthVaccine(item.id, date, precision) : completeHealthCheckup(item.id, date, precision);
      saved(t('health.doneToast', { title: item.title }), undo);
    });
  }

  function add(kind: HealthAdd, preset?: string) {
    if (!activeId) return;
    const memberId = activeId;
    const day = dayKey(today);
    if (kind === 'profile') setDialog({ type: 'profile' });
    if (kind === 'vaccine') setDialog({ type: 'vaccine', item: { memberId, name: '', lastDate: day } });
    if (kind === 'allergy') setDialog({ type: 'allergy', item: { memberId, name: '', kind: 'allergy', severity: 'moderate' } });
    if (kind === 'condition') setDialog({ type: 'condition', item: { memberId, name: '' } });
    if (kind === 'appointment')
      setDialog({ type: 'appointment', item: { memberId, title: '', specialty: 'gp', date: dayKey(addDays(today, 7)) } });
    if (kind === 'checkup') {
      const p = CHECKUP_PRESETS.find((x) => x.id === preset);
      setDialog({
        type: 'checkup',
        item: {
          memberId,
          title: p?.[lang === 'de' ? 'de' : 'en'] ?? '',
          specialty: p?.specialty ?? 'dentist',
          dueDate: day,
          intervalMonths: p?.intervalMonths ?? 6,
        },
      });
    }
  }

  function edit(item: CareItem) {
    if (item.checkup) setDialog({ type: 'checkup', item: item.checkup });
    else if (item.vaccine) setDialog({ type: 'vaccine', item: item.vaccine });
    else if (item.appointment) setDialog({ type: 'appointment', item: item.appointment });
  }

  const kinds: HealthAdd[] = [
    ...(tabs.includes('appointments') ? (['checkup', 'appointment'] as const) : []),
    ...(tabs.includes('vaccines') ? (['vaccine'] as const) : []),
    'allergy',
    'condition',
    'profile',
  ];
  const primary =
    tab === 'vaccines'
      ? { label: t('health.add.vaccine'), onClick: () => add('vaccine') }
      : { label: t('health.add.title'), onClick: () => setDialog({ type: 'add' }) };
  const people = member ? [member] : [];
  const bookingFor = dialog?.type === 'book' ? members.find((m) => m.id === dialog.item.memberId) : undefined;
  const emergencyFor = dialog?.type === 'emergency' ? members.find((m) => m.id === dialog.memberId) : undefined;
  const emergencyProfile = emergencyFor && state.profiles[emergencyFor.id];
  const alongFor = (item: CareItem) =>
    careItems(
      healthOf(state, (id) => id === item.memberId),
      settings,
      today,
    ).filter(
      (o) => o.id !== item.id && !o.appointment && o.icon === item.icon && o.icon !== 'vaccine' && (member !== undefined || o.shared),
    );

  return (
    <>
      <ModuleHeader
        title={t('titles.health')}
        onSettings={onSettings}
        memberScope={
          members.length > 0
            ? {
                mode: 'private',
                allowedIds: members.map((m) => m.id),
                strictParticipants: true,
                selectedIds: new Set(activeId ? [activeId] : []),
                onSelectOnly: (id) => choose(activeId === id ? null : id),
                onShowAll: () => choose(null),
                multiSelect: false,
              }
            : undefined
        }
      />
      {member && (
        <WappToolbar
          tabs={
            tabs.length > 1
              ? tabs.map((id) => ({ id, label: id === 'overview' ? t('health.tabs.overview') : t(`health.tabs.${id}`) }))
              : undefined
          }
          value={tab}
          ariaLabel={t('titles.health')}
          onChange={(next) => softly(() => setTab(next), { dir: tabs.indexOf(next) > tabs.indexOf(tab) ? 1 : -1, axis: 'x' })}
          secondary={
            <button type="button" className="btn" onClick={() => choose(null)}>
              {locked ? t('pin.lock') : t('health.closeRecord')}
            </button>
          }
          primary={{ ...primary, ariaLabel: primary.label, icon: 'wappPlus' }}
        />
      )}
      {notice && (
        <OverlayToast
          tone="ok"
          action={
            notice.undo && (
              <button type="button" className="btn" onClick={notice.undo}>
                {t('dashboard.undo')}
              </button>
            )
          }
        >
          {notice.text}
        </OverlayToast>
      )}
      <div className="hlth-mod">
        <div className="hlth-scroll" key={activeId ?? asking ?? 'home'} data-vt-section>
          {members.length === 0 ? (
            <div className="hlth-empty">
              <span className="hlth-empty-orb" aria-hidden>
                🩺
              </span>
              <h3>{t('health.noMembersTitle')}</h3>
              <p className="muted">{t('health.noMembersHint')}</p>
            </div>
          ) : door ? (
            <HealthPinGate
              key={door.id}
              member={door}
              onOpen={(result) => opened(door.id, result)}
              onBack={() => choose(null)}
              onEmergency={state.profiles[door.id]?.emergencyOpen ? () => setDialog({ type: 'emergency', memberId: door.id }) : undefined}
            />
          ) : !member || !own ? (
            <HealthHome
              members={members}
              state={state}
              settings={settings}
              today={today}
              handlers={handlers}
              onOpen={choose}
              onEmergency={(memberId) => setDialog({ type: 'emergency', memberId })}
            />
          ) : tab === 'overview' ? (
            <HealthArea
              member={member}
              state={own}
              items={items}
              today={today}
              lang={lang === 'de' ? 'de' : 'en'}
              handlers={handlers}
              onAdd={add}
              onEditItem={edit}
              onAllergy={(item) => setDialog({ type: 'allergy', item })}
              onCondition={(item) => setDialog({ type: 'condition', item })}
              onProfile={(patch) =>
                patch ? health.upsertProfile({ ...own.profiles[member.id], ...patch, memberId: member.id }) : setDialog({ type: 'profile' })
              }
              onShare={setHealthShared}
              onAll={tabs.includes('appointments') ? () => setTab('appointments') : undefined}
              footer={<HealthPinLine member={member} onDone={(text) => setNotice({ text })} />}
            />
          ) : tab === 'vaccines' ? (
            <VaccineRecords items={items} today={today} onEdit={edit} onVisited={handlers.onVisited} />
          ) : (
            <AppointmentRecords
              items={items}
              state={own}
              today={today}
              onEdit={edit}
              onVisited={handlers.onVisited}
              onAppointment={(item) => setDialog({ type: 'appointment', item })}
            />
          )}
        </div>
      </div>

      {dialog?.type === 'book' && bookingFor && (
        <BookDialog
          item={dialog.item}
          member={bookingFor}
          others={alongFor(dialog.item)}
          today={today}
          onSave={(booking) => book(dialog.item, booking)}
          onClose={close}
        />
      )}
      {dialog?.type === 'visit' && (
        <VisitDialog item={dialog.item} today={today} onSave={(date, precision) => visited(dialog.item, date, precision)} onClose={close} />
      )}
      {emergencyFor && emergencyProfile?.emergencyOpen && (
        <EmergencyDialog
          member={emergencyFor}
          profile={emergencyProfile}
          allergies={state.allergies.filter((a) => a.memberId === emergencyFor.id)}
          onClose={close}
        />
      )}
      {member && dialog?.type === 'add' && <AddDialog kinds={kinds} onPick={add} onClose={close} />}
      {member && dialog?.type === 'profile' && (
        <HealthProfileEditor member={member} initial={state.profiles[member.id]} onSave={health.upsertProfile} onClose={close} />
      )}
      {member && dialog?.type === 'vaccine' && (
        <VaccineEditor
          initial={dialog.item}
          isNew={!dialog.item.id}
          members={people}
          today={today}
          onSave={health.upsertVaccine}
          onDelete={health.removeVaccine}
          onClose={close}
        />
      )}
      {member && dialog?.type === 'allergy' && (
        <AllergyEditor
          initial={dialog.item}
          isNew={!dialog.item.id}
          members={people}
          onSave={health.upsertAllergy}
          onDelete={health.removeAllergy}
          onClose={close}
        />
      )}
      {member && dialog?.type === 'condition' && (
        <ConditionEditor
          initial={dialog.item}
          isNew={!dialog.item.id}
          members={people}
          onSave={health.upsertCondition}
          onDelete={health.removeCondition}
          onClose={close}
        />
      )}
      {member && dialog?.type === 'checkup' && (
        <CheckupEditor
          initial={dialog.item}
          isNew={!dialog.item.id}
          members={people}
          today={today}
          onSave={health.upsertCheckup}
          onDelete={health.removeCheckup}
          onClose={close}
        />
      )}
      {member && dialog?.type === 'appointment' && (
        <AppointmentEditor
          initial={dialog.item}
          isNew={!dialog.item.id}
          members={people}
          care={items.filter((i) => i.checkup || i.vaccine)}
          onSave={health.upsertAppointment}
          onDelete={health.removeAppointment}
          onReopen={() => {
            if (dialog.item.id) toggleHealthAppointmentDone(dialog.item.id);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}
