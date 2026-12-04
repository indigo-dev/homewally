import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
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

type CycleTab = 'overview' | 'calendar' | 'history';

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

export function CycleModule() {
  const { logs, settings, upsertDay, updateSettings } = useCycle();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();
  const todayKey = dayKey(today);

  const allowedCycleIds = miniApps.builtInMembers?.cycle;
  const profileMembers = useMemo(
    () => (allowedCycleIds && allowedCycleIds.length > 0 ? members.filter((m) => allowedCycleIds.includes(m.id)) : members),
    [members, allowedCycleIds],
  );

  const [tab, setTab] = useState<CycleTab>('overview');
  const [activeProfile, setActiveProfile] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [monthOffset, setMonthOffset] = useState(0);

  const effectiveMemberId =
    activeProfile && profileMembers.some((m) => m.id === activeProfile)
      ? activeProfile
      : profileMembers.length === 1
        ? profileMembers[0].id
        : undefined;
  const activeMember = effectiveMemberId ? profileMembers.find((m) => m.id === effectiveMemberId) : undefined;

  const memberLogs = useMemo(() => filterCycleLogs(logs, effectiveMemberId), [logs, effectiveMemberId]);
  const summary = useMemo(() => analyzeCycle(memberLogs, settings, today), [memberLogs, settings, today]);

  const logByDate = useMemo(() => {
    const map = new Map<string, CycleDayLog>();
    for (const l of memberLogs) map.set(l.date, l);
    return map;
  }, [memberLogs]);

  const currentLog = logByDate.get(selectedDay);

  const patchDay = (patch: Partial<CycleDayLog>) => {
    const next: CycleDayLog = {
      date: selectedDay,
      memberId: effectiveMemberId,
      flow: currentLog?.flow,
      mood: currentLog?.mood,
      symptoms: currentLog?.symptoms,
      notes: currentLog?.notes,
      ...patch,
    };
    upsertDay(next);
    playSound('shopPop');
    haptic('tap');
  };

  const toggleSymptom = (sym: CycleSymptom) => {
    const cur = currentLog?.symptoms ?? [];
    const next = cur.includes(sym) ? cur.filter((x) => x !== sym) : [...cur, sym];
    patchDay({ symptoms: next });
  };

  // Month grid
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

  // Symptom frequency stats
  const symptomStats = useMemo(() => {
    const counts = new Map<CycleSymptom, number>();
    for (const l of memberLogs) {
      for (const s of l.symptoms ?? []) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [memberLogs]);

  const maxCycleLen = Math.max(35, ...summary.cycleLengths);

  const renderCheckIn = () => (
    <section className="cyc-card cyc-checkin">
      <div className="cyc-checkin-head">
        <div>
          <span className="cyc-kicker">
            {selectedDay === todayKey ? t('common.today') : fmt(parseYmd(selectedDay), { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
          <h3>{t('cycle.checkInTitle')}</h3>
        </div>
        {selectedDay !== todayKey && (
          <button type="button" className="btn small" onClick={() => setSelectedDay(todayKey)}>
            {t('common.today')}
          </button>
        )}
      </div>

      {/* Flow level tiles */}
      <div className="cyc-group">
        <span className="cyc-label">{t('cycle.flowLabel')}</span>
        <div className="cyc-flow-grid" role="radiogroup" aria-label={t('cycle.flowLabel')}>
          {FLOW_LEVELS.map((fl) => {
            const active = (currentLog?.flow ?? 'none') === fl;
            return (
              <button
                key={fl}
                type="button"
                role="radio"
                aria-checked={active}
                className={`cyc-flow-btn ${active ? 'on' : ''}`}
                style={{ '--fl-a': FLOW_META[fl].alpha } as CSSProperties}
                onClick={() => patchDay({ flow: fl === 'none' ? undefined : fl })}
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
            const active = currentLog?.mood === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                className={`chip ${active ? 'on' : ''}`}
                onClick={() => patchDay({ mood: active ? undefined : m })}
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
            const active = currentLog?.symptoms?.includes(sym) ?? false;
            return (
              <button
                key={sym}
                type="button"
                className={`chip ${active ? 'on' : ''}`}
                aria-pressed={active}
                onClick={() => toggleSymptom(sym)}
              >
                <span aria-hidden>{SYMPTOM_EMOJI[sym]}</span>
                {t(`cycle.symptoms.${sym}`)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );

  return (
    <div className="cyc-mod">
      <div className="cyc-toolbar">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overview'}
            className={tab === 'overview' ? 'active' : ''}
            onClick={() => setTab('overview')}
          >
            {t('cycle.tabOverview')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'calendar'}
            className={tab === 'calendar' ? 'active' : ''}
            onClick={() => setTab('calendar')}
          >
            {t('cycle.tabCalendar')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={tab === 'history' ? 'active' : ''}
            onClick={() => setTab('history')}
          >
            {t('cycle.tabHistory')}
          </button>
        </div>

        <div style={{ flex: 1 }} />

        <span className="cyc-local-pill" title={t('cycle.localOnlyHint')}>
          🔒 {t('cycle.localOnly')}
        </span>

        <button
          type="button"
          className={`btn small ${settings.discreetMode ? 'primary' : ''}`}
          aria-pressed={settings.discreetMode}
          onClick={() => {
            updateSettings({ discreetMode: !settings.discreetMode });
            haptic('tap');
          }}
        >
          {settings.discreetMode ? `🙈 ${t('cycle.discreetOn')}` : `👁️ ${t('cycle.discreetOff')}`}
        </button>
      </div>

      {/* Single profile selector showing only members enabled for Cycle in Mini-App settings */}
      {profileMembers.length > 1 && (
        <div className="cyc-profile-bar" role="group" aria-label={t('cycle.profileLabel')}>
          <span className="muted small">{t('cycle.profileLabel')}:</span>
          <button
            type="button"
            className={`chip ${!effectiveMemberId ? 'on' : 'off'}`}
            aria-pressed={!effectiveMemberId}
            onClick={() => setActiveProfile('')}
          >
            🌸 {t('cycle.profilePersonal')}
          </button>
          {profileMembers.map((m) => {
            const on = effectiveMemberId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={`chip ${on ? 'on' : 'off'}`}
                style={{
                  borderColor: on ? m.color : undefined,
                  background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                }}
                aria-pressed={on}
                onClick={() => setActiveProfile(m.id)}
              >
                <Avatar member={m} size={22} ring={false} />
                {m.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="cyc-scroll">
        {tab === 'overview' && (
          <div className="cyc-overview-grid">
            {/* Left: Organic 4-Phase Cycle Wheel + Forecast Cards */}
            <section className="cyc-card cyc-wheel-card">
              {activeMember && (
                <div className="cyc-member-badge">
                  <Avatar member={activeMember} size={24} ring={false} />
                  <strong>{activeMember.name}</strong>
                </div>
              )}

              <CycleWheelSvg summary={summary} showFertile={settings.showFertileWindow} discreet={settings.discreetMode} />

              {summary.phase && !settings.discreetMode && <p className="cyc-phase-desc muted">{t(`cycle.phaseHints.${summary.phase}`)}</p>}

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

              {/* Phase legend */}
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
            </section>

            {/* Right: 1-Tap Daily Check-in */}
            {renderCheckIn()}
          </div>
        )}

        {tab === 'calendar' && (
          <div className="cyc-cal-layout">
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
                  const selected = cell.ymd === selectedDay;
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      className={`cyc-day-cell ${cell.inMonth ? '' : 'out'} ${cell.isToday ? 'today' : ''} ${
                        selected ? 'selected' : ''
                      } ${cell.pred ? `pred-${cell.pred}` : ''}`}
                      onClick={() => {
                        setSelectedDay(cell.ymd);
                        haptic('tap');
                      }}
                    >
                      <span className="cyc-day-num">{cell.date.getDate()}</span>
                      <span className="cyc-day-marks" aria-hidden>
                        {cell.pred === 'ovulation' && !settings.discreetMode && <span>✨</span>}
                        {cell.log?.mood && <span>{MOOD_EMOJI[cell.log.mood]}</span>}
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

            {renderCheckIn()}
          </div>
        )}

        {tab === 'history' && (
          <div className="cyc-history">
            <div className="cyc-kpi-grid">
              <div className="cyc-card cyc-kpi">
                <span className="cyc-kicker">{t('cycle.avgCycle')}</span>
                <strong>{summary.avgCycleLength} d</strong>
              </div>
              <div className="cyc-card cyc-kpi">
                <span className="cyc-kicker">{t('cycle.avgPeriod')}</span>
                <strong>{summary.avgPeriodLength} d</strong>
              </div>
              <div className="cyc-card cyc-kpi">
                <span className="cyc-kicker">{t('cycle.loggedPeriods')}</span>
                <strong>{summary.periods.length}</strong>
              </div>
            </div>

            <section className="cyc-card">
              <h3>{t('cycle.cycleLengthsTitle')}</h3>
              {summary.cycleLengths.length === 0 ? (
                <p className="muted small">{t('cycle.historyEmpty')}</p>
              ) : (
                <div className="cyc-bars">
                  {summary.cycleLengths.slice(-8).map((len, idx) => (
                    <div key={idx} className="cyc-bar-col">
                      <span className="cyc-bar-val">{len}</span>
                      <div className="cyc-bar-track">
                        <i style={{ height: `${Math.round((len / maxCycleLen) * 100)}%` }} />
                      </div>
                      <span className="muted small">#{idx + 1}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {symptomStats.length > 0 && (
              <section className="cyc-card">
                <h3>{t('cycle.topSymptoms')}</h3>
                <div className="cyc-sym-bars">
                  {symptomStats.map(([sym, count]) => (
                    <div key={sym} className="cyc-sym-row">
                      <span>
                        {SYMPTOM_EMOJI[sym]} {t(`cycle.symptoms.${sym}`)}
                      </span>
                      <span className="cyc-sym-track">
                        <i style={{ width: `${Math.round((count / symptomStats[0][1]) * 100)}%` }} />
                      </span>
                      <strong>{count}×</strong>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
