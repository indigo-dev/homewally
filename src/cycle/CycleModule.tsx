import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import {
  CYCLE_MOODS,
  CYCLE_SYMPTOMS,
  FLOW_LEVELS,
  PHASE_COLORS,
  analyzeCycle,
  classifyCycleDay,
  filterCycleLogs,
  useCycle,
  type CycleDayLog,
  type CycleMood,
  type CycleSymptom,
  type FlowLevel,
} from '../lib/cycle';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { CycleWheelSvg } from './CycleWheelSvg';
import './cycle.css';

const MONTH_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

const FLOW_META: Record<FlowLevel, { drops: string; alpha: number }> = {
  none: { drops: '○', alpha: 0.08 },
  spotting: { drops: '💧', alpha: 0.22 },
  light: { drops: '🩸', alpha: 0.42 },
  medium: { drops: '🩸🩸', alpha: 0.68 },
  heavy: { drops: '🩸🩸🩸', alpha: 0.94 },
};

const MOOD_EMOJI: Record<CycleMood, string> = {
  great: '✨',
  good: '😊',
  calm: '🌿',
  tired: '😴',
  irritable: '😤',
  low: '🌧️',
};

const SYMPTOM_EMOJI: Record<CycleSymptom, string> = {
  cramps: '⚡',
  headache: '🤕',
  bloating: '🫧',
  backache: '💆',
  fatigue: '🔋',
  skin: '🌸',
  cravings: '🍫',
};

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function CycleModule({ onSettings }: { onSettings: () => void }) {
  useLanguage();
  const { logs, settings, upsertDay } = useCycle();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();
  const todayKey = dayKey(today);

  const allowedCycleIds = miniApps.builtInMembers?.cycle;
  const profileMembers = useMemo(
    () => (allowedCycleIds && allowedCycleIds.length > 0 ? members.filter((m) => allowedCycleIds.includes(m.id)) : members),
    [members, allowedCycleIds],
  );
  const profileMemberIds = useMemo(() => profileMembers.map((m) => m.id), [profileMembers]);

  // Confidential profile (DESIGN_SYSTEM §2): always start discrete ("Alle") — never auto-open a profile.
  const [activeProfile, setActiveProfile] = useState<string | null>(null);
  const [checkInDay, setCheckInDay] = useState<string | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);

  const effectiveMemberId = activeProfile && profileMembers.some((m) => m.id === activeProfile) ? activeProfile : undefined;
  const activeMember = effectiveMemberId ? profileMembers.find((m) => m.id === effectiveMemberId) : undefined;
  const activeProfileSet = useMemo(() => (effectiveMemberId ? new Set([effectiveMemberId]) : new Set<string>()), [effectiveMemberId]);

  const memberLogs = useMemo(() => filterCycleLogs(logs, effectiveMemberId), [logs, effectiveMemberId]);
  const summary = useMemo(() => analyzeCycle(memberLogs, settings, today), [memberLogs, settings, today]);

  const logByDate = useMemo(() => {
    const map = new Map<string, CycleDayLog>();
    for (const l of memberLogs) map.set(l.date, l);
    return map;
  }, [memberLogs]);

  const activeCheckInLog = checkInDay ? logByDate.get(checkInDay) : undefined;

  const patchDay = (ymd: string, patch: Partial<CycleDayLog>) => {
    const cur = logByDate.get(ymd);
    const next: CycleDayLog = {
      date: ymd,
      memberId: effectiveMemberId,
      flow: cur?.flow,
      mood: cur?.mood,
      symptoms: cur?.symptoms,
      notes: cur?.notes,
      ...patch,
    };
    upsertDay(next);
    playSound('shopPop');
    haptic('tap');
  };

  const toggleSymptom = (ymd: string, sym: CycleSymptom) => {
    const cur = logByDate.get(ymd)?.symptoms ?? [];
    const next = cur.includes(sym) ? cur.filter((x) => x !== sym) : [...cur, sym];
    patchDay(ymd, { symptoms: next });
  };

  // Month calendar grid
  const monthDate = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const monthCells = useMemo(() => {
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
    const gridStart = startOfWeek(first, 1);
    return Array.from({ length: 42 }, (_, i) => {
      const date = addDays(gridStart, i);
      const ymd = dayKey(date);
      const log = logByDate.get(ymd);
      const pred = classifyCycleDay(ymd, memberLogs, summary, settings);
      return {
        date,
        ymd,
        inMonth: date.getMonth() === monthDate.getMonth(),
        isToday: ymd === todayKey,
        log,
        pred,
      };
    });
  }, [monthDate, logByDate, memberLogs, summary, settings, todayKey]);

  const showPrivateGate = profileMembers.length > 0 && !activeMember;
  const checkInLabel = t('cycle.checkInTitle');

  return (
    <>
      <ModuleHeader
        title={t('titles.cycle')}
        onSettings={onSettings}
        memberScope={
          profileMembers.length > 0
            ? {
                mode: 'private',
                allowedIds: profileMemberIds,
                strictParticipants: true,
                selectedIds: activeProfileSet,
                onSelectOnly: (id) => setActiveProfile((cur) => (cur === id ? null : id)),
                onShowAll: () => setActiveProfile(null),
                multiSelect: false,
              }
            : undefined
        }
        actions={
          !showPrivateGate ? (
            <button
              type="button"
              className="btn primary wapp-primary-btn"
              aria-label={checkInLabel}
              onClick={() => {
                haptic('tap');
                setCheckInDay(todayKey);
              }}
            >
              <Icon name="wappPlus" className="wapp-primary-icon" />
              <span className="wapp-primary-label">{checkInLabel}</span>
            </button>
          ) : undefined
        }
      />
      <div className="cyc-mod">
        {showPrivateGate ? (
          <div className="cyc-scroll">
            <div className="cyc-private-gate">
              <span className="cyc-private-orb" aria-hidden>
                🌸
              </span>
              <h2>{t('cycle.privateTitle')}</h2>
              <p className="muted">{t('cycle.privateHint')}</p>
              <span className="cyc-local-pill" title={t('cycle.localOnlyHint')}>
                🔒 {t('cycle.localOnly')}
              </span>
              <div className="cyc-private-grid">
                {profileMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="cyc-private-card"
                    onClick={() => {
                      haptic('tap');
                      setActiveProfile(m.id);
                    }}
                  >
                    <Avatar member={m} size={52} ring={false} />
                    <strong>{m.name}</strong>
                    <span className="muted small">{t('cycle.privateOpenProfile')}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="cyc-scroll">
            <div className="cyc-unified">
              <div className="cyc-local-row">
                <span className="cyc-local-pill" title={t('cycle.localOnlyHint')}>
                  🔒 {t('cycle.localOnly')}
                </span>
              </div>
              {/* 1. Cycle Wheel + Phase Details */}
              <section className="cyc-card cyc-hero-card">
                <div className="cyc-hero-wheel">
                  <CycleWheelSvg summary={summary} showFertile={settings.showFertileWindow} discreet={settings.discreetMode} />
                </div>

                <div className="cyc-hero-details">
                  {activeMember && (
                    <div className="cyc-member-badge">
                      <Avatar member={activeMember} size={24} ring={false} />
                      <strong>{activeMember.name}</strong>
                    </div>
                  )}

                  {summary.phase && !settings.discreetMode && (
                    <p className="cyc-phase-desc muted">{t(`cycle.phaseHints.${summary.phase}`)}</p>
                  )}

                  <div className="cyc-forecast-grid">
                    <div className="cyc-stat-tile" style={{ '--st-c': PHASE_COLORS.menstruation } as CSSProperties}>
                      <span className="cyc-kicker">{settings.discreetMode ? t('cycle.discreetNext') : t('cycle.nextPeriod')}</span>
                      <strong>
                        {summary.nextPeriodStart
                          ? summary.daysUntilNextPeriod !== null && summary.daysUntilNextPeriod <= 0
                            ? t('common.today')
                            : summary.daysUntilNextPeriod === 1
                              ? t('common.tomorrow')
                              : t('dashboard.inDays', { n: summary.daysUntilNextPeriod ?? 0 })
                          : '–'}
                      </strong>
                      {summary.nextPeriodStart && (
                        <span className="muted small">{fmt(parseYmd(summary.nextPeriodStart), { day: 'numeric', month: 'short' })}</span>
                      )}
                    </div>

                    {settings.showFertileWindow && !settings.discreetMode && (
                      <div className="cyc-stat-tile" style={{ '--st-c': PHASE_COLORS.ovulation } as CSSProperties}>
                        <span className="cyc-kicker">{t('cycle.ovulationLabel')}</span>
                        <strong>
                          {summary.ovulationDate ? fmt(parseYmd(summary.ovulationDate), { day: 'numeric', month: 'short' }) : '–'}
                        </strong>
                        {summary.fertileStart && summary.fertileEnd && (
                          <span className="muted small">
                            {fmt(parseYmd(summary.fertileStart), { day: 'numeric', month: 'short' })} –{' '}
                            {fmt(parseYmd(summary.fertileEnd), { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="cyc-meta-strip">
                    <span className="cyc-meta-pill">
                      {t('cycle.avgCycle')}: <strong>{summary.avgCycleLength} d</strong>
                    </span>
                    <span className="cyc-meta-pill">
                      {t('cycle.avgPeriod')}: <strong>{summary.avgPeriodLength} d</strong>
                    </span>
                  </div>

                  {!settings.discreetMode && (
                    <div className="cyc-legend">
                      {(['menstruation', 'follicular', 'ovulation', 'luteal'] as const).map((p) => (
                        <span key={p} className="cyc-leg-item">
                          <i style={{ background: PHASE_COLORS[p] }} />
                          {t(`cycle.phases.${p}`)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* 2. Month Calendar (tap any day to open the Daily Check-in dialog for that date) */}
              <section className="cyc-card cyc-month-wrap">
                <div className="cyc-month-head">
                  <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setMonthOffset((n) => n - 1)}>
                    ‹
                  </button>
                  <h3>{fmt(monthDate, { month: 'long', year: 'numeric' })}</h3>
                  <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setMonthOffset((n) => n + 1)}>
                    ›
                  </button>
                  {monthOffset !== 0 && (
                    <button type="button" className="btn small" onClick={() => setMonthOffset(0)}>
                      {t('common.today')}
                    </button>
                  )}
                </div>

                <div className="cyc-month-grid">
                  {MONTH_WEEKDAYS.map((d) => (
                    <div key={d} className="cyc-month-wd">
                      {t(`meds.weekdays.d${d}`)}
                    </div>
                  ))}
                  {monthCells.map((cell) => {
                    const selected = cell.ymd === checkInDay;
                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        className={`cyc-day-cell ${cell.inMonth ? '' : 'out'} ${cell.isToday ? 'today' : ''} ${
                          selected ? 'selected' : ''
                        } ${cell.pred ? `pred-${cell.pred}` : ''}`}
                        onClick={() => {
                          haptic('tap');
                          setCheckInDay(cell.ymd);
                        }}
                      >
                        <span className="cyc-day-num">{cell.date.getDate()}</span>
                        <span className="cyc-day-marks" aria-hidden>
                          {cell.pred === 'ovulation' && !settings.discreetMode && <span>✨</span>}
                          {cell.log?.mood && <span>{MOOD_EMOJI[cell.log.mood]}</span>}
                          {!cell.log?.mood && (cell.log?.symptoms?.length ?? 0) > 0 && <span>•</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!settings.discreetMode && (
                  <div className="cyc-legend">
                    <span className="cyc-leg-item">
                      <i style={{ background: PHASE_COLORS.menstruation }} />
                      {t('cycle.phases.menstruation')}
                    </span>
                    <span className="cyc-leg-item">
                      <i className="dashed" style={{ borderColor: PHASE_COLORS.menstruation }} />
                      {t('cycle.predictedPeriod')}
                    </span>
                    {settings.showFertileWindow && (
                      <span className="cyc-leg-item">
                        <i style={{ background: PHASE_COLORS.ovulation }} />
                        {t('cycle.ovulationLabel')}
                      </span>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* Daily Check-in Dialog */}
        {checkInDay && (
          <Modal onClose={() => setCheckInDay(null)} label={t('cycle.checkInTitle')}>
            <div className="modal event-editor cyc-checkin-modal">
              <div className="event-editor-head">
                <div className="cyc-checkin-title">
                  <span className="cyc-kicker">
                    {checkInDay === todayKey
                      ? t('common.today')
                      : fmt(parseYmd(checkInDay), { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                  <h2>{t('cycle.checkInTitle')}</h2>
                </div>
                <div className="cyc-checkin-head-actions">
                  {checkInDay !== todayKey && (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        haptic('tap');
                        setCheckInDay(todayKey);
                      }}
                    >
                      {t('common.today')}
                    </button>
                  )}
                  <button type="button" className="icon-btn" onClick={() => setCheckInDay(null)} aria-label={t('common.close')}>
                    ✕
                  </button>
                </div>
              </div>

              <div className="event-editor-body">
                {/* Flow level tiles */}
                <div className="cyc-group">
                  <span className="cyc-label">{t('cycle.flowLabel')}</span>
                  <div className="cyc-flow-grid" role="radiogroup" aria-label={t('cycle.flowLabel')}>
                    {FLOW_LEVELS.map((fl) => {
                      const active = (activeCheckInLog?.flow ?? 'none') === fl;
                      return (
                        <button
                          key={fl}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`cyc-flow-btn ${active ? 'on' : ''}`}
                          style={{ '--fl-a': FLOW_META[fl].alpha } as CSSProperties}
                          onClick={() => patchDay(checkInDay, { flow: fl === 'none' ? undefined : fl })}
                        >
                          <span className="cyc-flow-icon" aria-hidden>
                            {FLOW_META[fl].drops}
                          </span>
                          <span>{t(`cycle.flows.${fl}`)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mood pills */}
                <div className="cyc-group">
                  <span className="cyc-label">{t('cycle.moodLabel')}</span>
                  <div className="cyc-pill-row" role="radiogroup" aria-label={t('cycle.moodLabel')}>
                    {CYCLE_MOODS.map((m) => {
                      const active = activeCheckInLog?.mood === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`chip ${active ? 'on' : ''}`}
                          onClick={() => patchDay(checkInDay, { mood: active ? undefined : m })}
                        >
                          <span aria-hidden>{MOOD_EMOJI[m]}</span>
                          {t(`cycle.moods.${m}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Symptom multi-select chips */}
                <div className="cyc-group">
                  <span className="cyc-label">{t('cycle.symptomsLabel')}</span>
                  <div className="cyc-pill-row">
                    {CYCLE_SYMPTOMS.map((sym) => {
                      const active = activeCheckInLog?.symptoms?.includes(sym) ?? false;
                      return (
                        <button
                          key={sym}
                          type="button"
                          className={`chip ${active ? 'on' : ''}`}
                          aria-pressed={active}
                          onClick={() => toggleSymptom(checkInDay, sym)}
                        >
                          <span aria-hidden>{SYMPTOM_EMOJI[sym]}</span>
                          {t(`cycle.symptoms.${sym}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="event-editor-foot">
                <div style={{ flex: 1 }} />
                <button type="button" className="btn primary" onClick={() => setCheckInDay(null)}>
                  {t('common.done')}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </>
  );
}
