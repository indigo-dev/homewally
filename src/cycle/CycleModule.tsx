import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import {
  CYCLE_MOODS,
  CYCLE_SYMPTOMS,
  FLOW_LEVELS,
  analyzeCycle,
  classifyCycleDay,
  daysBetweenYmd,
  filterCycleLogs,
  parseYmd,
  useCycle,
  type CycleDayLog,
  type CycleSettings,
} from '../lib/cycle';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { CycleWheel, phaseForCycleDay } from './CycleWheel';
import './cycle.css';

type CycleTab = 'overview' | 'calendar';

const weekdays = [1, 2, 3, 4, 5, 6, 0] as const;
const shortDate = (date: string) => fmt(parseYmd(date), { day: 'numeric', month: 'short' });
const fullDate = (date: string) => fmt(parseYmd(date), { dateStyle: 'long' });

function describeLog(log: CycleDayLog) {
  return [
    log.flow && `${t('cycle.flowLabel')}: ${t(`cycle.flows.${log.flow}`)}`,
    log.mood && t(`cycle.moods.${log.mood}`),
    ...(log.symptoms?.map((s) => t(`cycle.symptoms.${s}`)) ?? []),
    log.notes,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function CycleModule({ onSettings }: { onSettings: () => void }) {
  useLanguage();
  const { members } = useStore();
  const allowed = useMiniApps().builtInMembers?.cycle;
  const profiles = useMemo(() => (allowed?.length ? members.filter((m) => allowed.includes(m.id)) : members), [allowed, members]);
  return <CycleProfiles key={JSON.stringify(profiles.map((m) => m.id))} profiles={profiles} onSettings={onSettings} />;
}

function CycleProfiles({ profiles, onSettings }: { profiles: Member[]; onSettings: () => void }) {
  const today = useToday();
  const { logs, settings, upsertDay } = useCycle();
  const [selected, select] = useState<string | null>(null);
  const [rawTab, setTab] = useSessionTab<CycleTab>('cycle', 'overview');
  const tab: CycleTab = rawTab === 'calendar' ? 'calendar' : 'overview';
  const member = profiles.find((m) => m.id === selected);
  const [editing, setEditing] = useState<CycleDayLog | null>(null);
  const [notice, setNotice] = useState('');
  const memberLogs = useMemo(() => (member ? filterCycleLogs(logs, member.id) : []), [logs, member]);
  const todayKey = dayKey(today);

  function choose(id: string | null) {
    setEditing(null);
    setNotice('');
    select(id);
  }
  function edit(date: string) {
    if (!member) return;
    haptic('tap');
    setEditing(memberLogs.find((l) => l.date === date) ?? { date, memberId: member.id });
  }

  const tabs: ViewTabOption<CycleTab>[] = [
    { id: 'overview', label: t('cycle.tabCycle') },
    { id: 'calendar', label: t('cycle.tabCalendar') },
  ];

  return (
    <>
      <ModuleHeader
        title={t('titles.cycle')}
        onSettings={onSettings}
        memberScope={
          profiles.length
            ? {
                mode: 'private',
                allowedIds: profiles.map((m) => m.id),
                strictParticipants: true,
                selectedIds: new Set(member ? [member.id] : []),
                onSelectOnly: (id) => choose(member?.id === id ? null : id),
                onShowAll: () => choose(null),
                multiSelect: false,
              }
            : undefined
        }
      />
      {member && (
        <WappToolbar
          tabs={tabs}
          value={tab}
          ariaLabel={t('titles.cycle')}
          onChange={(next) => softly(() => setTab(next), { dir: next === 'calendar' ? 1 : -1, axis: 'x' })}
          secondary={
            <button
              type="button"
              className="btn cyc-close-profile-btn"
              onClick={() => {
                haptic('tap');
                choose(null);
              }}
            >
              <GlyphIcon glyph="✕" name="wappClose" />
              <span>{t('cycle.closeProfile')}</span>
            </button>
          }
          primary={{
            label: t('cycle.checkInTitle'),
            ariaLabel: t('cycle.checkInTitle'),
            icon: 'wappPlus',
            onClick: () => edit(todayKey),
          }}
        />
      )}
      <div className="cyc-mod">
        <div className="cyc-scroll" key={selected ?? 'gate'}>
          {!member ? (
            <div className="cyc-private-gate">
              <h2>{t('cycle.privateTitle')}</h2>
              <p className="muted">{profiles.length ? t('cycle.privateHint') : t('cycle.noProfiles')}</p>
              <div className="cyc-private-grid">
                {profiles.map((m) => (
                  <button key={m.id} type="button" className="cyc-private-card" onClick={() => choose(m.id)}>
                    <Avatar member={m} size={48} ring={false} />
                    <strong>{m.name}</strong>
                    <span className="muted small">{t('cycle.privateOpenProfile')}</span>
                  </button>
                ))}
              </div>
              <p className="muted small">{t('cycle.settingsPrivacyNote')}</p>
            </div>
          ) : tab === 'overview' ? (
            <CycleOverview logs={memberLogs} today={today} settings={settings} edit={edit} />
          ) : (
            <CycleCalendarView logs={memberLogs} today={today} settings={settings} edit={edit} />
          )}
        </div>
        {member && editing && (
          <CheckIn
            initial={editing}
            member={member}
            today={todayKey}
            logs={memberLogs}
            close={() => setEditing(null)}
            save={(entry) => {
              upsertDay(entry, editing.date);
              setEditing(null);
              playSound('eventSaved');
              haptic('tap');
              setNotice(t('cycle.saved'));
              window.setTimeout(() => setNotice(''), 2400);
            }}
          />
        )}
        {notice && <OverlayToast tone="ok">{notice}</OverlayToast>}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- Tab 1: Cycle Wheel & Summary */

function CycleOverview({
  logs,
  today,
  settings,
  edit,
}: {
  logs: CycleDayLog[];
  today: Date;
  settings: CycleSettings;
  edit: (date: string) => void;
}) {
  const todayKey = dayKey(today);
  const summary = useMemo(() => analyzeCycle(logs, settings, today), [logs, settings, today]);
  const byDate = useMemo(() => new Map(logs.map((l) => [l.date, l])), [logs]);
  const lastPeriod = summary.periods.at(-1);
  const late = (summary.daysUntilNextPeriod ?? 0) < 0;
  const totalDays = Math.max(summary.avgCycleLength, summary.currentDay ?? 0, 21);
  const defaultDay = summary.currentDay != null ? Math.min(totalDays, Math.max(1, summary.currentDay)) : 1;

  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const activeDay = pickedDay != null ? Math.min(totalDays, Math.max(1, pickedDay)) : defaultDay;
  const selectedDateKey = lastPeriod ? dayKey(addDays(parseYmd(lastPeriod.start), activeDay - 1)) : todayKey;
  const selectedLog = byDate.get(selectedDateKey);
  const selectedPred = selectedDateKey > todayKey && selectedLog ? null : classifyCycleDay(selectedDateKey, logs, summary, settings);
  const selectedPhase = phaseForCycleDay(activeDay, summary, settings, selectedPred === 'loggedPeriod');
  const isFutureDay = selectedDateKey > todayKey;
  const futureLogs = useMemo(() => logs.filter((l) => l.date > todayKey), [logs, todayKey]);

  const countdownText =
    summary.daysUntilNextPeriod == null
      ? null
      : summary.daysUntilNextPeriod === 0
        ? t('common.today')
        : summary.daysUntilNextPeriod > 0
          ? t('cycle.inDays', { n: summary.daysUntilNextPeriod })
          : t('cycle.daysOverdue', { n: Math.abs(summary.daysUntilNextPeriod) });

  return (
    <div className="cyc-overview-grid">
      {/* Left: Interactive Cycle Wheel */}
      <section className="cyc-card cyc-wheel-card">
        <CycleWheel
          summary={summary}
          settings={settings}
          logs={logs}
          byDate={byDate}
          todayKey={todayKey}
          selectedDay={activeDay}
          onSelectDay={(d) => setPickedDay(d === defaultDay ? null : d)}
          onResetToday={() => {
            haptic('tap');
            setPickedDay(null);
          }}
        />
        {selectedPhase && !settings.discreetMode && <p className="cyc-phase-hint muted small">{t(`cycle.phaseHints.${selectedPhase}`)}</p>}
        {late && <p className="cyc-phase-hint muted small">{t('cycle.uncertain')}</p>}
      </section>

      {/* Right: Selected Day Detail + Forecast & Rhythm */}
      <div className="cyc-column">
        <section className="cyc-card cyc-day-card">
          <div className="cyc-row">
            <div>
              <span className="muted small">{selectedDateKey === todayKey ? t('common.today') : fullDate(selectedDateKey)}</span>
              <h2>
                {selectedDateKey === todayKey
                  ? shortDate(todayKey)
                  : lastPeriod
                    ? t('cycle.dayOfTotal', { day: activeDay, total: totalDays })
                    : shortDate(selectedDateKey)}
              </h2>
            </div>
            {(!isFutureDay || selectedLog) && (
              <button type="button" className="btn" onClick={() => edit(selectedDateKey)}>
                {selectedLog ? t('common.edit') : t('cycle.logDay')}
              </button>
            )}
          </div>

          {selectedLog ? (
            <div className="cyc-day-tags">
              {selectedLog.flow && (
                <span className="cyc-tag period">
                  <span className="cyc-dot period" aria-hidden />
                  {t('cycle.flowLabel')}: {t(`cycle.flows.${selectedLog.flow}`)}
                </span>
              )}
              {selectedLog.mood && <span className="cyc-tag">{t(`cycle.moods.${selectedLog.mood}`)}</span>}
              {selectedLog.symptoms?.map((sym) => (
                <span key={sym} className="cyc-tag subtle">
                  {t(`cycle.symptoms.${sym}`)}
                </span>
              ))}
              {selectedLog.notes && <p className="cyc-day-note muted small">{selectedLog.notes}</p>}
            </div>
          ) : isFutureDay ? (
            <p className="muted">
              {selectedPred === 'predictedPeriod'
                ? t('cycle.predictedPeriod')
                : selectedPred === 'ovulation'
                  ? t('cycle.ovulationLabel')
                  : selectedPred === 'fertile'
                    ? t('cycle.fertile')
                    : t('cycle.previewFuture')}
            </p>
          ) : (
            <p className="muted">{selectedDateKey === todayKey ? t('cycle.noEntry') : t('cycle.noEntryDay')}</p>
          )}
        </section>

        <section className="cyc-card cyc-forecast-card">
          <h3>{t('cycle.estimate')}</h3>

          {summary.nextPeriodStart ? (
            <div className="cyc-milestone period">
              <span className="cyc-milestone-dot period" aria-hidden />
              <div className="cyc-milestone-body">
                <div className="cyc-row">
                  <strong>{late ? t('cycle.pastEstimate') : t('cycle.nextPeriod')}</strong>
                  {countdownText && <span className="cyc-countdown period">{countdownText}</span>}
                </div>
                <span className="muted small">
                  {fullDate(summary.nextPeriodStart)} ·{' '}
                  {summary.cycleLengths.length
                    ? t('cycle.basis', { n: Math.min(6, summary.cycleLengths.length), days: summary.avgCycleLength })
                    : t('cycle.fallback', { days: summary.avgCycleLength })}
                </span>
              </div>
            </div>
          ) : (
            <p className="muted small">{t('cycle.noStart')}</p>
          )}

          {summary.ovulationDate && summary.fertileStart && summary.fertileEnd && (
            <div className="cyc-milestone fertile">
              <span className="cyc-milestone-dot fertile" aria-hidden />
              <div className="cyc-milestone-body">
                <div className="cyc-row">
                  <strong>{t('cycle.ovulationLabel')}</strong>
                  <span className="cyc-countdown fertile">{shortDate(summary.ovulationDate)}</span>
                </div>
                <span className="muted small">
                  {t('cycle.fertile')}: {shortDate(summary.fertileStart)} – {shortDate(summary.fertileEnd)}
                </span>
                <span className="muted small">{t('cycle.estimateHint')}</span>
              </div>
            </div>
          )}

          <div className="cyc-metrics-strip">
            <div className="cyc-metric">
              <span className="muted small">{t('cycle.avgCycle')}</span>
              <strong>{t('cycle.daysUnit', { n: summary.avgCycleLength })}</strong>
            </div>
            <div className="cyc-metric">
              <span className="muted small">{t('cycle.avgPeriod')}</span>
              <strong>{t('cycle.daysUnit', { n: summary.avgPeriodLength })}</strong>
            </div>
          </div>
        </section>

        {futureLogs.length > 0 && (
          <section className="cyc-card">
            <h3>{t('cycle.futureTitle')}</h3>
            <p className="muted small">{t('cycle.futureHint')}</p>
            <div className="cyc-pill-row">
              {futureLogs.map((l) => (
                <button key={l.date} className="btn" type="button" onClick={() => edit(l.date)}>
                  {fullDate(l.date)} · {t('cycle.correct')}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------- Tab 2: Single Month Calendar + History */

function CycleCalendarView({
  logs,
  today,
  settings,
  edit,
}: {
  logs: CycleDayLog[];
  today: Date;
  settings: CycleSettings;
  edit: (date: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const todayKey = dayKey(today);
  const summary = useMemo(() => analyzeCycle(logs, settings, today), [logs, settings, today]);
  const byDate = useMemo(() => new Map(logs.map((l) => [l.date, l])), [logs]);
  const showFertile = Boolean(summary.ovulationDate && settings.showFertileWindow && !settings.discreetMode);

  const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const start = startOfWeek(month, 1);
  const count = Math.ceil((((month.getDay() + 6) % 7) + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7;

  // Build up to 6 recent cycles for the history rhythm bars (newest first)
  const historyRows = useMemo(() => {
    const periods = summary.periods;
    if (periods.length === 0) return [];
    const rows: { start: string; endLabel: string; totalLength: number; periodLength: number; ongoing: boolean }[] = [];
    for (let i = periods.length - 1; i >= 0 && rows.length < 6; i--) {
      const p = periods[i];
      const next = periods[i + 1];
      if (next) {
        const len = daysBetweenYmd(p.start, next.start);
        rows.push({
          start: p.start,
          endLabel: shortDate(dayKey(addDays(parseYmd(next.start), -1))),
          totalLength: Math.max(1, len),
          periodLength: p.length,
          ongoing: false,
        });
      } else {
        const len = Math.max(1, daysBetweenYmd(p.start, todayKey) + 1);
        rows.push({
          start: p.start,
          endLabel: t('cycle.ongoing'),
          totalLength: len,
          periodLength: p.length,
          ongoing: true,
        });
      }
    }
    return rows;
  }, [summary.periods, todayKey]);

  const maxBarDays = useMemo(
    () => Math.max(summary.avgCycleLength + 4, ...historyRows.map((r) => r.totalLength), 32),
    [summary.avgCycleLength, historyRows],
  );

  const recentLogs = useMemo(
    () =>
      [...logs]
        .filter((l) => l.date <= todayKey)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 4),
    [logs, todayKey],
  );

  return (
    <div className="cyc-calendar-layout">
      {/* Left: Single spacious month calendar */}
      <section className="cyc-card cyc-month-card">
        <div className="cyc-row cyc-month-head">
          <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setOffset((n) => n - 1)}>
            ‹
          </button>
          <div className="cyc-month-title">
            <h2 aria-live="polite">{fmt(month, { month: 'long', year: 'numeric' })}</h2>
            {offset !== 0 && (
              <button type="button" className="btn cyc-month-today-btn" onClick={() => setOffset(0)}>
                {t('common.today')}
              </button>
            )}
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setOffset((n) => n + 1)}>
            ›
          </button>
        </div>

        <div className="cyc-month-grid">
          {weekdays.map((d) => (
            <span key={d} className="cyc-weekday muted small">
              {t(`meds.weekdays.d${d}`)}
            </span>
          ))}
          {Array.from({ length: count }, (_, i) => {
            const date = addDays(start, i);
            const key = dayKey(date);
            const log = byDate.get(key);
            const pred = key > todayKey && log ? null : classifyCycleDay(key, logs, summary, settings);
            const description =
              pred === 'predictedPeriod'
                ? t('cycle.predictedPeriod')
                : pred === 'fertile'
                  ? t('cycle.fertile')
                  : pred === 'ovulation'
                    ? t('cycle.ovulationLabel')
                    : '';
            const label = [fullDate(key), log && describeLog(log), description, key > todayKey && log && t('cycle.correct')]
              .filter(Boolean)
              .join(' · ');
            return (
              <button
                key={key}
                type="button"
                className={`cyc-day-cell ${key === todayKey ? 'today' : ''} ${date.getMonth() !== month.getMonth() ? 'out' : ''} ${pred ? `pred-${pred}` : ''}`}
                disabled={key > todayKey && !log}
                aria-current={key === todayKey ? 'date' : undefined}
                aria-label={label}
                title={label}
                onClick={() => edit(key)}
              >
                <span className="cyc-day-num">{date.getDate()}</span>
                <span className="cyc-day-mark" aria-hidden>
                  {log ? (key > todayKey ? '!' : '•') : pred === 'ovulation' ? '◇' : ''}
                </span>
              </button>
            );
          })}
        </div>

        <div className="cyc-legend muted small">
          <span>
            <i className="cyc-swatch period" aria-hidden />
            {t('cycle.flowLabel')}
          </span>
          <span>
            <i className="cyc-swatch predicted" aria-hidden />
            {t('cycle.predictedPeriod')}
          </span>
          {showFertile && (
            <>
              <span>
                <i className="cyc-swatch fertile" aria-hidden />
                {t('cycle.fertile')}
              </span>
              <span>◇ {t('cycle.ovulationLabel')}</span>
            </>
          )}
          <span>• {t('cycle.recorded')}</span>
        </div>
      </section>

      {/* Right: Cycle History & Rhythm column */}
      <div className="cyc-column">
        <section className="cyc-card cyc-history-card">
          <h3>{t('cycle.tabHistory')}</h3>

          <div className="cyc-metrics-strip three">
            <div className="cyc-metric">
              <span className="muted small">{t('cycle.avgCycle')}</span>
              <strong>{t('cycle.daysUnit', { n: summary.avgCycleLength })}</strong>
            </div>
            <div className="cyc-metric">
              <span className="muted small">{t('cycle.avgPeriod')}</span>
              <strong>{t('cycle.daysUnit', { n: summary.avgPeriodLength })}</strong>
            </div>
            <div className="cyc-metric">
              <span className="muted small">{t('cycle.loggedPeriods')}</span>
              <strong>{summary.periods.length}</strong>
            </div>
          </div>

          {historyRows.length === 0 ? (
            <p className="muted small">{t('cycle.historyEmpty')}</p>
          ) : (
            <div className="cyc-rhythm-list">
              {historyRows.map((row) => {
                const totalPct = Math.min(100, (row.totalLength / maxBarDays) * 100);
                const periodPct = Math.min(totalPct, (row.periodLength / maxBarDays) * 100);
                const avgPct = Math.min(100, (summary.avgCycleLength / maxBarDays) * 100);
                return (
                  <div key={row.start} className="cyc-rhythm-row">
                    <div className="cyc-row">
                      <span className="small">
                        <strong>{shortDate(row.start)}</strong> – {row.endLabel}
                      </span>
                      <span className="muted small cyc-rhythm-days">
                        {row.ongoing ? t('cycle.dayShort', { day: row.totalLength }) : t('cycle.daysUnit', { n: row.totalLength })}
                      </span>
                    </div>
                    <div className="cyc-bar-track" aria-hidden>
                      <span className="cyc-bar-avg" style={{ left: `${avgPct}%` }} />
                      <span className={`cyc-bar-total ${row.ongoing ? 'ongoing' : ''}`} style={{ width: `${Math.max(6, totalPct)}%` }} />
                      <span className="cyc-bar-period" style={{ width: `${Math.max(4, periodPct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {recentLogs.length > 0 && (
          <section className="cyc-card cyc-recent-card">
            <h3>{t('cycle.recentEntries')}</h3>
            <div className="cyc-recent-list">
              {recentLogs.map((log) => (
                <button key={log.date} type="button" className="cyc-recent-item" onClick={() => edit(log.date)}>
                  <span className={`cyc-dot ${log.flow && log.flow !== 'none' ? 'period' : 'neutral'}`} aria-hidden />
                  <span className="cyc-recent-date">{shortDate(log.date)}</span>
                  <span className="cyc-recent-desc muted small">{describeLog(log)}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Check-in Modal */

function CheckIn({
  member,
  initial,
  today,
  logs,
  save,
  close,
}: {
  member: Member;
  initial: CycleDayLog;
  today: string;
  logs: CycleDayLog[];
  save: (entry: CycleDayLog) => void;
  close: () => void;
}) {
  const future = initial.date > today;
  const [draft, setDraft] = useState(initial);
  const [remove, setRemove] = useState(false);
  const existing = logs.find((l) => l.date === initial.date);
  const conflict = draft.date !== initial.date && logs.some((l) => l.date === draft.date);
  const empty = !draft.flow && !draft.mood && !draft.symptoms?.length && !draft.notes;
  const title = `${member.name} · ${fullDate(initial.date)}`;
  if (remove)
    return (
      <ConfirmDialog
        title={title}
        confirmLabel={t('common.delete')}
        onClose={() => setRemove(false)}
        onConfirm={() => save({ date: initial.date, memberId: member.id })}
      >
        {t('cycle.deleteDay')}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={close} label={title}>
      <div className="modal event-editor cyc-checkin-modal">
        <div className="event-editor-head">
          <div>
            <span className="muted small">{title}</span>
            <h2>{t('cycle.checkInTitle')}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            <GlyphIcon glyph="✕" name="wappClose" />
          </button>
        </div>
        <div className="event-editor-body">
          {future && (
            <label className="event-field">
              <span>{t('cycle.correct')}</span>
              <input type="date" max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              <span>{conflict ? t('cycle.occupied') : t('cycle.futureHint')}</span>
            </label>
          )}
          <div className="cyc-group">
            <strong>{t('cycle.flowLabel')}</strong>
            <div className="cyc-flow-grid">
              {FLOW_LEVELS.map((flow) => {
                const on = (draft.flow ?? 'none') === flow;
                return (
                  <button
                    key={flow}
                    type="button"
                    className={`cyc-flow-btn chip ${on ? 'on' : ''} ${flow !== 'none' ? 'period' : ''}`}
                    aria-pressed={on}
                    onClick={() => setDraft({ ...draft, flow: flow === 'none' ? undefined : flow })}
                  >
                    {t(`cycle.flows.${flow}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="cyc-group">
            <strong>{t('cycle.moodLabel')}</strong>
            <div className="cyc-pill-row">
              {CYCLE_MOODS.map((mood) => (
                <button
                  key={mood}
                  type="button"
                  className={`chip ${draft.mood === mood ? 'on' : ''}`}
                  aria-pressed={draft.mood === mood}
                  onClick={() => setDraft({ ...draft, mood: draft.mood === mood ? undefined : mood })}
                >
                  {t(`cycle.moods.${mood}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="cyc-group">
            <strong>{t('cycle.symptomsLabel')}</strong>
            <div className="cyc-pill-row">
              {CYCLE_SYMPTOMS.map((sym) => {
                const symptoms = draft.symptoms ?? [];
                const on = symptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    className={`chip ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => setDraft({ ...draft, symptoms: on ? symptoms.filter((s) => s !== sym) : [...symptoms, sym] })}
                  >
                    {t(`cycle.symptoms.${sym}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea
              rows={2}
              maxLength={280}
              value={draft.notes ?? ''}
              placeholder={t('cycle.notesPlaceholder')}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value || undefined })}
            />
          </label>
          {existing && (
            <button type="button" className="btn danger" onClick={() => setRemove(true)}>
              {t('common.delete')}
            </button>
          )}
        </div>
        <div className="event-editor-foot">
          <button type="button" className="btn" onClick={close}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={conflict || !draft.date || draft.date > today || (empty && !existing)}
            onClick={() => (empty ? setRemove(true) : save(draft))}
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
