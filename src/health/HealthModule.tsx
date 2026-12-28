import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import {
  SPECIALTY_ICON,
  addHealthMonths,
  boosterDraft,
  formatHealthRemaining,
  healthDaysUntil,
  healthMembers,
  parseHealthYmd,
  useHealth,
  vaccineStatus,
  visibleHealthFeatures,
  type HealthAllergy,
  type HealthAppointment,
  type HealthCheckup,
  type HealthCondition,
  type HealthFeatureId,
  type HealthVaccine,
} from '../lib/health';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { AllergyEditor, AppointmentEditor, CheckupEditor, ConditionEditor, HealthProfileEditor, VaccineEditor } from './HealthEditors';
import './health.css';

function Contact({ label, value }: { label: string; value: string }) {
  const number = value.match(/(?:^|[ ·,:])(\+?\d[\d ()./-]*\d)$/)?.[1]?.replace(/[\s()./-]/g, '');
  return (
    <div className="hlth-contact">
      <span>
        <strong>{label}</strong>
        <br />
        {value}
      </span>
      {number && /^\+?\d{3,15}$/.test(number) && (
        <a className="btn" href={`tel:${number}`}>
          {t('health.call')}
        </a>
      )}
    </div>
  );
}

type HealthProps = { onSettings: () => void; onProfile: (id: string | null) => void };

export function HealthModule(props: HealthProps) {
  const { members } = useStore();
  const miniApps = useMiniApps();
  const { settings } = useHealth();
  const scopedMembers = useMemo(() => healthMembers(members, miniApps.builtInMembers?.health), [members, miniApps.builtInMembers?.health]);
  return (
    <HealthRecord
      key={JSON.stringify([scopedMembers.map((m) => m.id), visibleHealthFeatures(settings)])}
      {...props}
      scopedMembers={scopedMembers}
    />
  );
}

function HealthRecord({ onSettings, onProfile, scopedMembers }: HealthProps & { scopedMembers: Member[] }) {
  useLanguage();
  const today = useToday();
  const { memberById } = useStore();
  const {
    state,
    settings,
    upsertProfile,
    upsertVaccine,
    removeVaccine,
    upsertAllergy,
    removeAllergy,
    upsertCondition,
    removeCondition,
    upsertCheckup,
    completeCheckup,
    removeCheckup,
    upsertAppointment,
    toggleAppointmentDone,
    removeAppointment,
  } = useHealth();

  const scopedIds = useMemo(() => new Set(scopedMembers.map((m) => m.id)), [scopedMembers]);
  const scopedMemberIds = useMemo(() => scopedMembers.map((m) => m.id), [scopedMembers]);
  const visibleTabs = useMemo(() => visibleHealthFeatures(settings), [settings]);

  const [activeTab, setTab] = useSessionTab<HealthFeatureId>('health', visibleTabs[0], visibleTabs);
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();

  // Confidential records (DESIGN_SYSTEM §2): always start discrete ("Alle") — never auto-open the first profile.
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const activeMemberId = selectedMemberId && scopedIds.has(selectedMemberId) ? selectedMemberId : null;
  const activeMember = activeMemberId ? (memberById.get(activeMemberId) ?? null) : null;
  const profile = activeMemberId ? state.profiles[activeMemberId] : undefined;
  useLayoutEffect(() => {
    onProfile(activeMemberId);
    return () => onProfile(null);
  }, [activeMemberId, onProfile]);
  const selectedPrivateSet = useMemo(() => (activeMemberId ? new Set([activeMemberId]) : new Set<string>()), [activeMemberId]);
  const defaultEditorMemberId = activeMemberId ?? scopedMembers[0]?.id ?? '';

  const [editingProfileMember, setEditingProfileMember] = useState<Member | null>(null);
  const [editingVaccine, setEditingVaccine] = useState<{
    previous?: HealthVaccine;
    item: Omit<HealthVaccine, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [editingAllergy, setEditingAllergy] = useState<{
    item: Omit<HealthAllergy, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [editingCondition, setEditingCondition] = useState<{
    item: Omit<HealthCondition, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [editingCheckup, setEditingCheckup] = useState<{
    item: Omit<HealthCheckup, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<{
    item: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [completion, setCompletion] = useState<HealthCheckup | null>(null);
  const [toast, setToast] = useState<{ memberId: string | null; msg: string } | null>(null);

  const showToast = (msg: string) => {
    const notice = { memberId: activeMemberId, msg };
    setToast(notice);
    window.setTimeout(() => setToast((cur) => (cur === notice ? null : cur)), 3200);
  };

  const matchMember = useCallback(
    (id: string) => Boolean(activeMemberId) && scopedIds.has(id) && id === activeMemberId,
    [scopedIds, activeMemberId],
  );

  const displayedMembers = useMemo(() => (activeMember ? [activeMember] : []), [activeMember]);

  const vaccines = useMemo(() => {
    const rank = { expired: 0, soon: 1, valid: 2, unscheduled: 3 };
    return state.vaccines
      .filter((v) => matchMember(v.memberId))
      .map((v) => ({ v, info: vaccineStatus(v, today) }))
      .sort((a, b) => rank[a.info.status] - rank[b.info.status] || (a.info.daysLeft ?? 99999) - (b.info.daysLeft ?? 99999));
  }, [state.vaccines, today, matchMember]);

  const allergies = useMemo(() => {
    const sevRank = { severe: 0, moderate: 1, mild: 2 };
    return state.allergies
      .filter((a) => matchMember(a.memberId))
      .sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || a.name.localeCompare(b.name));
  }, [state.allergies, matchMember]);

  const conditions = useMemo(
    () => state.conditions.filter((c) => matchMember(c.memberId)).sort((a, b) => a.name.localeCompare(b.name)),
    [state.conditions, matchMember],
  );

  const checkups = useMemo(
    () =>
      state.checkups
        .filter((c) => matchMember(c.memberId))
        .map((c) => ({ c, days: healthDaysUntil(c.dueDate, today) }))
        .sort((a, b) => a.days - b.days),
    [state.checkups, today, matchMember],
  );

  const appointments = useMemo(() => {
    const list = state.appointments.filter((a) => matchMember(a.memberId)).map((a) => ({ a, days: healthDaysUntil(a.date, today) }));
    const open = list
      .filter((x) => !x.a.done)
      .sort((a, b) => Number(a.days < 0) - Number(b.days < 0) || a.days - b.days || (a.a.time ?? '').localeCompare(b.a.time ?? ''));
    const done = list.filter((x) => x.a.done).sort((a, b) => b.days - a.days);
    return { open, done };
  }, [state.appointments, today, matchMember]);

  const urgentVaccines = useMemo(() => vaccines.filter((x) => x.info.status === 'expired' || x.info.status === 'soon'), [vaccines]);
  const dueCheckups = useMemo(() => checkups.filter((x) => x.days <= 45), [checkups]);

  const tabOptions = useMemo(
    () =>
      visibleTabs.map((id) => ({
        id,
        label:
          id === 'overview' ? t('health.tabs.overview') : id === 'vaccines' ? t('health.tabs.vaccines') : t('health.tabs.appointments'),
      })),
    [visibleTabs],
  );

  const openNewVaccine = () => {
    if (!defaultEditorMemberId) return;
    setEditingVaccine({
      isNew: true,
      item: {
        memberId: defaultEditorMemberId,
        name: '',
        lastDate: dayKey(startOfDay(today)),
      },
    });
  };

  const openNewAppointment = () => {
    if (!defaultEditorMemberId) return;
    setEditingAppointment({
      isNew: true,
      item: {
        memberId: defaultEditorMemberId,
        title: '',
        specialty: 'gp',
        date: dayKey(addDays(startOfDay(today), 7)),
      },
    });
  };

  const openNewCheckup = () => {
    if (!defaultEditorMemberId) return;
    setEditingCheckup({
      isNew: true,
      item: {
        memberId: defaultEditorMemberId,
        title: '',
        specialty: 'dentist',
        dueDate: dayKey(addHealthMonths(startOfDay(today), 6)),
        intervalMonths: 6,
      },
    });
  };

  const openNewAllergy = () => {
    if (!defaultEditorMemberId) return;
    setEditingAllergy({
      isNew: true,
      item: {
        memberId: defaultEditorMemberId,
        name: '',
        kind: 'allergy',
        severity: 'moderate',
      },
    });
  };

  const openNewCondition = () => {
    if (!defaultEditorMemberId) return;
    setEditingCondition({
      isNew: true,
      item: {
        memberId: defaultEditorMemberId,
        name: '',
      },
    });
  };

  const primaryAction = activeMember
    ? activeTab === 'vaccines' || !visibleTabs.includes('appointments')
      ? { label: t('health.addVaccineBtn'), ariaLabel: t('health.addVaccineTitle'), icon: 'wappPlus' as const, onClick: openNewVaccine }
      : {
          label: t('health.addAppointmentBtn'),
          ariaLabel: t('health.addAppointmentTitle'),
          icon: 'wappPlus' as const,
          onClick: openNewAppointment,
        }
    : null;

  return (
    <>
      <ModuleHeader
        title={t('titles.health')}
        onSettings={onSettings}
        memberScope={
          scopedMembers.length > 0
            ? {
                mode: 'private',
                allowedIds: scopedMemberIds,
                strictParticipants: true,
                selectedIds: selectedPrivateSet,
                onSelectOnly: (id) => setSelectedMemberId((cur) => (cur === id ? null : id)),
                onShowAll: () => setSelectedMemberId(null),
                multiSelect: false,
              }
            : undefined
        }
      />
      <div className="hlth-mod">
        {activeMember && (
          <WappToolbar
            tabs={tabOptions.length > 1 ? tabOptions : undefined}
            value={activeTab}
            ariaLabel={t('titles.health')}
            onChange={setTab}
            secondary={
              <>
                {activeTab === 'appointments' && (
                  <button type="button" className="btn" onClick={openNewCheckup}>
                    {t('health.addCheckupBtn')}
                  </button>
                )}
                <button type="button" className="btn" onClick={() => setSelectedMemberId(null)}>
                  {t('health.closeRecord')}
                </button>
              </>
            }
            primary={primaryAction}
          />
        )}

        {activeMember && toast?.memberId === activeMember.id && <OverlayToast tone="ok">{toast.msg}</OverlayToast>}

        <div className="hlth-scroll" key={activeMemberId}>
          {scopedMembers.length === 0 ? (
            <div className="hlth-empty">
              <span className="hlth-empty-orb" aria-hidden>
                🩺
              </span>
              <h3>{t('health.noMembersTitle')}</h3>
              <p className="muted">{t('health.noMembersHint')}</p>
            </div>
          ) : !activeMember ? (
            <div className="hlth-private-gate">
              <span className="hlth-empty-orb" aria-hidden>
                🩺
              </span>
              <h2>{t('health.privateTitle')}</h2>
              <p className="muted">{t('health.privateHint')}</p>
              <div className="hlth-private-grid">
                {scopedMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="hlth-private-card"
                    onClick={() => {
                      haptic('tap');
                      setSelectedMemberId(m.id);
                    }}
                  >
                    <Avatar member={m} size={52} ring={false} />
                    <strong>{m.name}</strong>
                    <span className="muted small">{t('health.privateOpenProfile')}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : activeTab === 'overview' ? (
            <div className="hlth-split">
              <div className="hlth-main-col">
                {(profile?.gpPhone || profile?.gpName || profile?.emergencyContact) && (
                  <section className="hlth-side-card">
                    {(profile.gpName || profile.gpPhone) && (
                      <Contact label={profile.gpName || t('health.gpNameLabel')} value={profile.gpPhone ?? ''} />
                    )}
                    {profile.emergencyContact && <Contact label={t('health.emergencyContactLabel')} value={profile.emergencyContact} />}
                  </section>
                )}
                {/* Person Health Cards (Blood Type, GP, Insurance, Emergency) */}
                <section className="hlth-sec">
                  <div className="hlth-sec-head">
                    <h3>🪪 {t('health.profilesTitle')}</h3>
                  </div>
                  <div className="hlth-profile-grid">
                    {displayedMembers.map((m) => {
                      const p = state.profiles[m.id];
                      return (
                        <article key={m.id} className="hlth-id-card">
                          <div className="hlth-id-head">
                            <Avatar member={m} size={38} ring={false} />
                            <div className="hlth-id-name">
                              <strong>{m.name}</strong>
                              {p?.insurance && (
                                <span className="muted small">
                                  {p.insurance}
                                  {p.insuranceNumber ? ` · ${p.insuranceNumber}` : ''}
                                </span>
                              )}
                            </div>
                            <span className={`hlth-blood-badge ${p?.bloodType ? 'set' : ''}`} title={t('health.bloodTypeLabel')}>
                              {p?.bloodType ?? '–'}
                            </span>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={t('common.edit')}
                              onClick={() => {
                                haptic('tap');
                                setEditingProfileMember(m);
                              }}
                            >
                              ✎
                            </button>
                          </div>
                          <div className="hlth-id-meta">
                            {p?.organDonor && p.organDonor !== 'unset' && (
                              <span className="hlth-meta-pill">
                                ❤️ {t('health.organDonorLabel')}: {t(`health.organDonor.${p.organDonor}`)}
                              </span>
                            )}
                            {!p?.bloodType && !p?.gpName && !p?.insurance && (
                              <button type="button" className="link small" onClick={() => setEditingProfileMember(m)}>
                                {t('health.fillProfileHint')}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>

                {/* Allergies & Intolerances */}
                <section className="hlth-sec">
                  <div className="hlth-sec-head">
                    <h3>⚠️ {t('health.allergiesTitle')}</h3>
                    <button type="button" className="btn small" onClick={openNewAllergy}>
                      {t('common.add')}
                    </button>
                  </div>
                  {allergies.length === 0 ? (
                    <p className="muted small hlth-inline-empty">{t('health.allergiesEmpty')}</p>
                  ) : (
                    <div className="hlth-chip-cards">
                      {allergies
                        .filter((a) => a.severity !== 'severe')
                        .map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            className={`hlth-allergy-card sev-${a.severity}`}
                            onClick={() => setEditingAllergy({ item: a, isNew: false })}
                          >
                            <div className="hlth-allergy-top">
                              <strong>{a.name}</strong>
                              <span className={`hlth-sev-pill sev-${a.severity}`}>{t(`health.severities.${a.severity}`)}</span>
                            </div>
                            <div className="hlth-allergy-sub muted small">
                              <span>{a.kind === 'allergy' ? t('health.kindAllergy') : t('health.kindIntolerance')}</span>
                              {a.reaction && <span>· {a.reaction}</span>}
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
                </section>

                {/* Chronic Conditions */}
                <section className="hlth-sec">
                  <div className="hlth-sec-head">
                    <h3>📋 {t('health.conditionsTitle')}</h3>
                    <button type="button" className="btn small" onClick={openNewCondition}>
                      {t('common.add')}
                    </button>
                  </div>
                  {conditions.length === 0 ? (
                    <p className="muted small hlth-inline-empty">{t('health.conditionsEmpty')}</p>
                  ) : (
                    <div className="hlth-chip-cards">
                      {conditions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="hlth-cond-card"
                          onClick={() => setEditingCondition({ item: c, isNew: false })}
                        >
                          <strong>{c.name}</strong>
                          <span className="muted small">
                            {[c.sinceYear ? `${t('health.sinceShort')} ${c.sinceYear}` : '', c.doctor].filter(Boolean).join(' · ') ||
                              c.notes ||
                              t('health.conditionTag')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <aside className="hlth-side-col">
                {allergies
                  .filter((a) => a.severity === 'severe')
                  .map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="hlth-allergy-card sev-severe"
                      onClick={() => setEditingAllergy({ item: a, isNew: false })}
                    >
                      <strong>
                        {t(a.kind === 'allergy' ? 'health.kindAllergy' : 'health.kindIntolerance')} · {t('health.severities.severe')}
                      </strong>
                      <span>
                        {a.name}
                        {a.reaction && ` · ${a.reaction}`}
                      </span>
                    </button>
                  ))}
                {visibleTabs.includes('appointments') && (
                  <section className="hlth-side-card">
                    <div className="hlth-side-head">
                      <h4>📅 {t('health.upcomingTitle')}</h4>
                      <button type="button" className="link small" onClick={() => setTab('appointments')}>
                        {t('common.all')}
                      </button>
                    </div>
                    {appointments.open.length === 0 && dueCheckups.length === 0 ? (
                      <p className="muted small hlth-inline-empty">{t('health.noUpcomingHint')}</p>
                    ) : (
                      <ul className="hlth-side-list">
                        {appointments.open.slice(0, 4).map(({ a, days }) => {
                          return (
                            <li key={a.id} className="hlth-side-row">
                              <span className="hlth-side-ico">{SPECIALTY_ICON[a.specialty]}</span>
                              <div className="hlth-side-text">
                                <strong>{a.title}</strong>
                                <span className="muted small">
                                  {fmt(parseHealthYmd(a.date), { day: 'numeric', month: 'short' })}
                                  {a.time ? ` · ${a.time}` : ''}
                                </span>
                              </div>
                              <span className={`hlth-pill ${days <= 3 ? 'warn' : ''}`}>
                                {days < 0 ? t('health.reviewStatus') : formatHealthRemaining(days)}
                              </span>
                            </li>
                          );
                        })}
                        {dueCheckups.slice(0, 3).map(({ c, days }) => {
                          return (
                            <li key={c.id} className="hlth-side-row">
                              <span className="hlth-side-ico">{SPECIALTY_ICON[c.specialty]}</span>
                              <div className="hlth-side-text">
                                <strong>{c.title}</strong>
                                <span className="muted small">{t('health.checkupBadge')}</span>
                              </div>
                              <span className={`hlth-pill ${days < 0 ? 'danger' : 'warn'}`}>{formatHealthRemaining(days)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}

                {visibleTabs.includes('vaccines') && (
                  <section className="hlth-side-card">
                    <div className="hlth-side-head">
                      <h4>💉 {t('health.tabs.vaccines')}</h4>
                      <button type="button" className="link small" onClick={() => setTab('vaccines')}>
                        {t('common.all')}
                      </button>
                    </div>
                    {urgentVaccines.length === 0 ? (
                      <p className="muted small hlth-inline-empty">
                        {vaccines.length > 0 ? t('health.allVaccinesValid', { n: vaccines.length }) : t('health.vaccinesEmpty')}
                      </p>
                    ) : (
                      <ul className="hlth-side-list">
                        {urgentVaccines.slice(0, 5).map(({ v, info }) => {
                          return (
                            <li key={v.id} className="hlth-side-row">
                              <div className="hlth-side-text">
                                <strong>{v.name}</strong>
                                <span className="muted small">
                                  {v.validUntil
                                    ? fmt(parseHealthYmd(v.validUntil), { day: 'numeric', month: 'short', year: 'numeric' })
                                    : ''}
                                </span>
                              </div>
                              <span className={`hlth-pill ${info.status === 'expired' ? 'danger' : 'warn'}`}>
                                {info.daysLeft !== undefined ? formatHealthRemaining(info.daysLeft) : t('health.noReminder')}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}
              </aside>
            </div>
          ) : activeTab === 'vaccines' ? (
            vaccines.length === 0 ? (
              <div className="hlth-empty">
                <span className="hlth-empty-orb" aria-hidden>
                  💉
                </span>
                <h3>{t('health.vaccinesEmptyTitle')}</h3>
                <p className="muted">{t('health.vaccinesEmptyHint')}</p>
              </div>
            ) : (
              <div className="hlth-vac-grid">
                {vaccines.map(({ v, info }) => {
                  const m = memberById.get(v.memberId);
                  return (
                    <article key={v.id} className={`hlth-vac-card st-${info.status}`}>
                      <div className="hlth-vac-top">
                        <button type="button" className="hlth-vac-title" onClick={() => setEditingVaccine({ item: v, isNew: false })}>
                          {v.name}
                        </button>
                        {m && <Avatar member={m} size={26} ring={false} />}
                      </div>
                      <div className="hlth-vac-meta">
                        <span className={`hlth-pill st-${info.status}`}>
                          {info.status === 'unscheduled'
                            ? t('health.noFollowUp')
                            : info.status === 'expired'
                              ? t('health.vaccineExpired')
                              : t('health.vaccineValidFor', { span: formatHealthRemaining(info.daysLeft ?? 0) })}
                        </span>
                        <span className="muted small">
                          {t('health.lastLabel')}:{' '}
                          {v.datePrecision === 'year'
                            ? v.lastDate.slice(0, 4)
                            : fmt(parseHealthYmd(v.lastDate), { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                        {v.validUntil && (
                          <span className="muted small">
                            · {t('health.untilLabel')}:{' '}
                            {fmt(parseHealthYmd(v.validUntil), { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                      {v.notes && <p className="muted small hlth-vac-note">{v.notes}</p>}
                      <div className="hlth-vac-actions">
                        <button
                          type="button"
                          className={`btn small ${info.status === 'expired' || info.status === 'soon' ? 'primary' : ''}`}
                          onClick={() => setEditingVaccine({ item: boosterDraft(v, today), previous: v, isNew: false })}
                        >
                          ✓ {t('health.logBoosterBtn')}
                        </button>
                        <button type="button" className="btn small" onClick={() => setEditingVaccine({ item: v, isNew: false })}>
                          {t('common.edit')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            <div className="hlth-apt-split">
              {/* Sporadic Doctor Appointments */}
              <section className="hlth-sec">
                <div className="hlth-sec-head">
                  <h3>📅 {t('health.appointmentsTitle')}</h3>
                  <span className="hlth-count">{appointments.open.length}</span>
                </div>
                {appointments.open.length === 0 && appointments.done.length === 0 ? (
                  <div className="hlth-empty compact">
                    <span aria-hidden>📅</span>
                    <p className="muted small">{t('health.appointmentsEmpty')}</p>
                  </div>
                ) : (
                  <div className="hlth-apt-list">
                    {appointments.open.map(({ a, days }) => {
                      const completing = isCompleting(a.id);
                      return (
                        <article key={a.id} className={`hlth-apt-card ${completing ? 'hw-completing' : ''}`}>
                          <span className="hlth-apt-ico">{SPECIALTY_ICON[a.specialty]}</span>
                          <button type="button" className="hlth-apt-main" onClick={() => setEditingAppointment({ item: a, isNew: false })}>
                            <strong>{a.title}</strong>
                            <span className="muted small">
                              {fmt(parseHealthYmd(a.date), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                              {a.time ? ` · ${a.time}` : ''}
                              {a.doctor ? ` · ${a.doctor}` : ''}
                            </span>
                            {a.location && <span className="muted small">📍 {a.location}</span>}
                            {a.notes && <span className="muted small">📝 {a.notes}</span>}
                          </button>
                          <span className={`hlth-pill ${days < 0 ? 'danger' : days <= 3 ? 'warn' : ''}`}>
                            {days < 0 ? t('health.reviewStatus') : formatHealthRemaining(days)}
                          </span>
                          <button
                            type="button"
                            className="btn small"
                            disabled={completing}
                            title={t('health.markDoneBtn')}
                            aria-label={t('health.markDoneBtn')}
                            onClick={() => triggerCheckOff(a.id, () => toggleAppointmentDone(a.id))}
                          >
                            ✓
                          </button>
                        </article>
                      );
                    })}
                    {appointments.done.length > 0 && (
                      <details>
                        <summary>
                          {t('health.history')} · {appointments.done.length}
                        </summary>
                        {appointments.done.map(({ a }) => {
                          return (
                            <article key={a.id} className="hlth-apt-card done">
                              <span className="hlth-apt-ico">{SPECIALTY_ICON[a.specialty]}</span>
                              <button
                                type="button"
                                className="hlth-apt-main"
                                onClick={() => setEditingAppointment({ item: a, isNew: false })}
                              >
                                <strong>{a.title}</strong>
                                <span className="muted small">
                                  {fmt(parseHealthYmd(a.date), { day: 'numeric', month: 'short', year: 'numeric' })}
                                  {a.doctor ? ` · ${a.doctor}` : ''}
                                </span>
                                {a.notes && <span className="muted small">📝 {a.notes}</span>}
                              </button>
                              <button
                                type="button"
                                className="icon-btn small"
                                title={t('dashboard.undo')}
                                aria-label={t('dashboard.undo')}
                                onClick={() => {
                                  toggleAppointmentDone(a.id);
                                  playSound('shopPop');
                                  haptic('tap');
                                }}
                              >
                                ↩
                              </button>
                            </article>
                          );
                        })}
                      </details>
                    )}
                  </div>
                )}
              </section>

              {/* Preventive Checkups */}
              <section className="hlth-sec">
                <div className="hlth-sec-head">
                  <h3>🛡️ {t('health.checkupsTitle')}</h3>
                  <span className="hlth-count">{checkups.length}</span>
                </div>
                {checkups.length === 0 ? (
                  <div className="hlth-empty compact">
                    <span aria-hidden>🛡️</span>
                    <p className="muted small">{t('health.checkupsEmpty')}</p>
                  </div>
                ) : (
                  <div className="hlth-apt-list">
                    {checkups.map(({ c, days }) => {
                      return (
                        <article key={c.id} className={`hlth-apt-card ${days < 0 ? 'overdue' : ''}`}>
                          <span className="hlth-apt-ico">{SPECIALTY_ICON[c.specialty]}</span>
                          <button type="button" className="hlth-apt-main" onClick={() => setEditingCheckup({ item: c, isNew: false })}>
                            <strong>{c.title}</strong>
                            <span className="muted small">
                              {fmt(parseHealthYmd(c.dueDate), { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                              {t('health.everyMonths', { n: c.intervalMonths })}
                              {c.doctor ? ` · ${c.doctor}` : ''}
                            </span>
                          </button>
                          <span className={`hlth-pill ${days < 0 ? 'danger' : days <= 30 ? 'warn' : ''}`}>
                            {formatHealthRemaining(days)}
                          </span>
                          <button
                            type="button"
                            className={`btn small ${days <= 30 ? 'primary' : ''}`}
                            aria-label={`${t('health.markDoneBtn')}: ${c.title}`}
                            onClick={() => setCompletion(c)}
                          >
                            ✓
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {completion && (
          <ConfirmDialog
            title={completion.title}
            confirmLabel={t('health.markDoneBtn')}
            onClose={() => setCompletion(null)}
            confirmDisabled={!state.checkups.includes(completion)}
            onConfirm={() => {
              completeCheckup(completion.id, today);
              setCompletion(null);
              playSound('todoDone');
              haptic('match');
              showToast(t('health.checkupDoneToast', { title: completion.title }));
            }}
          >
            {state.checkups.includes(completion) ? (
              <>
                <p>
                  {activeMember?.name} · {t('health.markDoneBtn')}: {fmt(today, { dateStyle: 'medium' })}
                </p>
                <p>
                  {t('health.dueDateLabel')}: {fmt(addHealthMonths(today, completion.intervalMonths), { dateStyle: 'medium' })} ·{' '}
                  {t('health.everyMonths', { n: completion.intervalMonths })}
                </p>
              </>
            ) : (
              t('health.changed')
            )}
          </ConfirmDialog>
        )}
        {editingProfileMember && (
          <HealthProfileEditor
            member={editingProfileMember}
            initial={state.profiles[editingProfileMember.id]}
            onSave={upsertProfile}
            onClose={() => setEditingProfileMember(null)}
          />
        )}

        {editingVaccine && (
          <VaccineEditor
            previous={editingVaccine.previous}
            changed={!!editingVaccine.previous && !state.vaccines.includes(editingVaccine.previous)}
            initial={editingVaccine.item}
            isNew={editingVaccine.isNew}
            members={scopedMembers}
            today={today}
            onSave={upsertVaccine}
            onDelete={removeVaccine}
            onClose={() => setEditingVaccine(null)}
          />
        )}

        {editingAllergy && (
          <AllergyEditor
            initial={editingAllergy.item}
            isNew={editingAllergy.isNew}
            members={scopedMembers}
            onSave={upsertAllergy}
            onDelete={removeAllergy}
            onClose={() => setEditingAllergy(null)}
          />
        )}

        {editingCondition && (
          <ConditionEditor
            initial={editingCondition.item}
            isNew={editingCondition.isNew}
            members={scopedMembers}
            onSave={upsertCondition}
            onDelete={removeCondition}
            onClose={() => setEditingCondition(null)}
          />
        )}

        {editingCheckup && (
          <CheckupEditor
            initial={editingCheckup.item}
            isNew={editingCheckup.isNew}
            members={scopedMembers}
            onSave={upsertCheckup}
            onDelete={removeCheckup}
            onClose={() => setEditingCheckup(null)}
          />
        )}

        {editingAppointment && (
          <AppointmentEditor
            initial={editingAppointment.item}
            isNew={editingAppointment.isNew}
            members={scopedMembers}
            onSave={upsertAppointment}
            onDelete={removeAppointment}
            onClose={() => setEditingAppointment(null)}
          />
        )}
      </div>
    </>
  );
}
