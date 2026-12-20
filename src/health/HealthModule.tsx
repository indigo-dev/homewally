import { useCallback, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  SPECIALTY_ICON,
  addHealthMonths,
  formatHealthRemaining,
  healthDaysUntil,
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
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { AllergyEditor, AppointmentEditor, CheckupEditor, ConditionEditor, HealthProfileEditor, VaccineEditor } from './HealthEditors';
import './health.css';

export function HealthModule({ onSettings }: { onSettings: () => void }) {
  useLanguage();
  const today = useToday();
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const {
    state,
    settings,
    upsertProfile,
    upsertVaccine,
    boostVaccine,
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

  const scopedMembers = useMemo(() => {
    const allowed = miniApps.builtInMembers?.health;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.health]);

  const scopedIds = useMemo(() => new Set(scopedMembers.map((m) => m.id)), [scopedMembers]);
  const scopedMemberIds = useMemo(() => scopedMembers.map((m) => m.id), [scopedMembers]);
  const visibleTabs = useMemo(() => visibleHealthFeatures(settings), [settings]);

  const [tab, setTab] = useState<HealthFeatureId>(() => visibleTabs[0]);
  const activeTab: HealthFeatureId = visibleTabs.includes(tab) ? tab : visibleTabs[0];

  // Confidential records (DESIGN_SYSTEM §2): always start discrete ("Alle") — never auto-open the first profile.
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const activeMemberId = selectedMemberId && scopedIds.has(selectedMemberId) ? selectedMemberId : null;
  const activeMember = activeMemberId ? (memberById.get(activeMemberId) ?? null) : null;
  const selectedPrivateSet = useMemo(() => (activeMemberId ? new Set([activeMemberId]) : new Set<string>()), [activeMemberId]);
  const defaultEditorMemberId = activeMemberId ?? scopedMembers[0]?.id ?? '';

  const [editingProfileMember, setEditingProfileMember] = useState<Member | null>(null);
  const [editingVaccine, setEditingVaccine] = useState<{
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
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const matchMember = useCallback(
    (id: string) => Boolean(activeMemberId) && scopedIds.has(id) && id === activeMemberId,
    [scopedIds, activeMemberId],
  );

  const displayedMembers = useMemo(() => (activeMember ? [activeMember] : []), [activeMember]);

  const vaccines = useMemo(() => {
    const rank = { expired: 0, soon: 1, valid: 2, permanent: 3 };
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
    const open = list.filter((x) => !x.a.done).sort((a, b) => a.days - b.days || (a.a.time ?? '').localeCompare(b.a.time ?? ''));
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
        validUntil: dayKey(addHealthMonths(startOfDay(today), 120)),
        boosterYears: 10,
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
    ? activeTab === 'vaccines'
      ? { label: t('health.addVaccineBtn'), ariaLabel: t('health.addVaccineTitle'), icon: 'wappPlus' as const, onClick: openNewVaccine }
      : {
          label: t('health.addAppointmentBtn'),
          ariaLabel: t('health.addAppointmentTitle'),
          icon: 'wappPlus' as const,
          onClick: openNewAppointment,
        }
    : null;

  const singleRowAction =
    activeMember && tabOptions.length <= 1 && primaryAction ? (
      <button type="button" className="btn primary" onClick={primaryAction.onClick}>
        {primaryAction.label}
      </button>
    ) : undefined;

  return (
    <>
      <ModuleHeader
        title={t('titles.health')}
        onSettings={onSettings}
        actions={singleRowAction}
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
        {activeMember && tabOptions.length > 1 && (
          <WappToolbar
            tabs={tabOptions}
            value={activeTab}
            ariaLabel={t('titles.health')}
            onChange={setTab}
            secondary={
              activeTab === 'appointments' ? (
                <button type="button" className="btn" onClick={openNewCheckup}>
                  {t('health.addCheckupBtn')}
                </button>
              ) : undefined
            }
            primary={primaryAction}
          />
        )}

        {toast && <OverlayToast tone="ok">{toast}</OverlayToast>}

        <div className="hlth-scroll">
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
                            {p?.gpName && (
                              <span className="hlth-meta-pill">
                                🩺 {p.gpName}
                                {p.gpPhone ? ` · ${p.gpPhone}` : ''}
                              </span>
                            )}
                            {p?.emergencyContact && <span className="hlth-meta-pill">📞 {p.emergencyContact}</span>}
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
                      {allergies.map((a) => (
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

              {/* Right Column: Upcoming Appointments, Due Checkups & Expiring Vaccines */}
              <aside className="hlth-side-col">
                <section className="hlth-side-card">
                  <div className="hlth-side-head">
                    <h4>📅 {t('health.upcomingTitle')}</h4>
                    {visibleTabs.includes('appointments') && (
                      <button type="button" className="link small" onClick={() => setTab('appointments')}>
                        {t('common.all')}
                      </button>
                    )}
                  </div>
                  {appointments.open.length === 0 && dueCheckups.length === 0 ? (
                    <p className="muted small hlth-inline-empty">{t('health.noUpcomingHint')}</p>
                  ) : (
                    <ul className="hlth-side-list">
                      {appointments.open.slice(0, 4).map(({ a, days }) => {
                        const m = memberById.get(a.memberId);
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
                            {m && <Avatar member={m} size={22} ring={false} />}
                            <span className={`hlth-pill ${days <= 3 ? 'warn' : ''}`}>{formatHealthRemaining(days)}</span>
                          </li>
                        );
                      })}
                      {dueCheckups.slice(0, 3).map(({ c, days }) => {
                        const m = memberById.get(c.memberId);
                        return (
                          <li key={c.id} className="hlth-side-row">
                            <span className="hlth-side-ico">{SPECIALTY_ICON[c.specialty]}</span>
                            <div className="hlth-side-text">
                              <strong>{c.title}</strong>
                              <span className="muted small">{t('health.checkupBadge')}</span>
                            </div>
                            {m && <Avatar member={m} size={22} ring={false} />}
                            <span className={`hlth-pill ${days < 0 ? 'danger' : 'warn'}`}>{formatHealthRemaining(days)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className="hlth-side-card">
                  <div className="hlth-side-head">
                    <h4>💉 {t('health.tabs.vaccines')}</h4>
                    {visibleTabs.includes('vaccines') && (
                      <button type="button" className="link small" onClick={() => setTab('vaccines')}>
                        {t('common.all')}
                      </button>
                    )}
                  </div>
                  {urgentVaccines.length === 0 ? (
                    <p className="muted small hlth-inline-empty">
                      {vaccines.length > 0 ? t('health.allVaccinesValid', { n: vaccines.length }) : t('health.vaccinesEmpty')}
                    </p>
                  ) : (
                    <ul className="hlth-side-list">
                      {urgentVaccines.slice(0, 5).map(({ v, info }) => {
                        const m = memberById.get(v.memberId);
                        return (
                          <li key={v.id} className="hlth-side-row">
                            <div className="hlth-side-text">
                              <strong>{v.name}</strong>
                              <span className="muted small">
                                {v.validUntil ? fmt(parseHealthYmd(v.validUntil), { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                              </span>
                            </div>
                            {m && <Avatar member={m} size={22} ring={false} />}
                            <span className={`hlth-pill ${info.status === 'expired' ? 'danger' : 'warn'}`}>
                              {info.daysLeft !== undefined ? formatHealthRemaining(info.daysLeft) : t('health.vaccinePermanent')}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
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
                          {info.status === 'permanent'
                            ? t('health.vaccinePermanent')
                            : info.status === 'expired'
                              ? t('health.vaccineExpired')
                              : t('health.vaccineValidFor', { span: formatHealthRemaining(info.daysLeft ?? 0) })}
                        </span>
                        <span className="muted small">
                          {t('health.lastLabel')}: {fmt(parseHealthYmd(v.lastDate), { day: 'numeric', month: 'short', year: 'numeric' })}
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
                        {v.validUntil && (
                          <button
                            type="button"
                            className={`btn small ${info.status === 'expired' || info.status === 'soon' ? 'primary' : ''}`}
                            onClick={() => {
                              boostVaccine(v.id, today);
                              playSound('todoDone');
                              haptic('match');
                              showToast(t('health.vaccineBoostedToast', { name: v.name }));
                            }}
                          >
                            ✓ {t('health.logBoosterBtn')}
                          </button>
                        )}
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
                      const m = memberById.get(a.memberId);
                      return (
                        <article key={a.id} className="hlth-apt-card">
                          <span className="hlth-apt-ico">{SPECIALTY_ICON[a.specialty]}</span>
                          <button type="button" className="hlth-apt-main" onClick={() => setEditingAppointment({ item: a, isNew: false })}>
                            <strong>{a.title}</strong>
                            <span className="muted small">
                              {fmt(parseHealthYmd(a.date), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                              {a.time ? ` · ${a.time}` : ''}
                              {a.doctor ? ` · ${a.doctor}` : ''}
                            </span>
                            {a.location && <span className="muted small">📍 {a.location}</span>}
                          </button>
                          {m && <Avatar member={m} size={26} ring={false} />}
                          <span className={`hlth-pill ${days < 0 ? 'danger' : days <= 3 ? 'warn' : ''}`}>
                            {formatHealthRemaining(days)}
                          </span>
                          <button
                            type="button"
                            className="btn small"
                            title={t('health.markDoneBtn')}
                            aria-label={t('health.markDoneBtn')}
                            onClick={() => {
                              toggleAppointmentDone(a.id);
                              playSound('todoDone');
                              haptic('tap');
                            }}
                          >
                            ✓
                          </button>
                        </article>
                      );
                    })}
                    {appointments.done.slice(0, 6).map(({ a }) => {
                      const m = memberById.get(a.memberId);
                      return (
                        <article key={a.id} className="hlth-apt-card done">
                          <span className="hlth-apt-ico">{SPECIALTY_ICON[a.specialty]}</span>
                          <button type="button" className="hlth-apt-main" onClick={() => setEditingAppointment({ item: a, isNew: false })}>
                            <strong>{a.title}</strong>
                            <span className="muted small">
                              {fmt(parseHealthYmd(a.date), { day: 'numeric', month: 'short', year: 'numeric' })}
                              {a.doctor ? ` · ${a.doctor}` : ''}
                            </span>
                          </button>
                          {m && <Avatar member={m} size={22} ring={false} />}
                          <button
                            type="button"
                            className="icon-btn small"
                            title={t('dashboard.undo')}
                            aria-label={t('dashboard.undo')}
                            onClick={() => {
                              toggleAppointmentDone(a.id);
                              haptic('tap');
                            }}
                          >
                            ↩
                          </button>
                        </article>
                      );
                    })}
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
                      const m = memberById.get(c.memberId);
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
                          {m && <Avatar member={m} size={26} ring={false} />}
                          <span className={`hlth-pill ${days < 0 ? 'danger' : days <= 30 ? 'warn' : ''}`}>
                            {formatHealthRemaining(days)}
                          </span>
                          <button
                            type="button"
                            className={`btn small ${days <= 30 ? 'primary' : ''}`}
                            onClick={() => {
                              completeCheckup(c.id, today);
                              playSound('todoDone');
                              haptic('match');
                              showToast(t('health.checkupDoneToast', { title: c.title }));
                            }}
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
