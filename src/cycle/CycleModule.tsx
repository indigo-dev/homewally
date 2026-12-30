import { useEffect, useMemo, useState } from 'react';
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
  extractPeriods,
  filterCycleLogs,
  parseYmd,
  useCycle,
  type CycleDayLog,
  type CycleSettings,
  type CycleSymptom,
  type FlowLevel,
} from '../lib/cycle';
import { PIN_IDLE_MS, cyclePinStore, hasPin, type PinResult } from '../lib/cyclePin';
import { RING_HISTORY, cycleRings, nextStartRange, ringScale, startRanges, symptomsIn } from '../lib/cycleRings';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useIsPhone, useSessionTab } from '../lib/hooks';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { CyclePinGate, CyclePinLine } from './CyclePin';
import { CycleOverview, SymptomChips, type SymptomFocus } from './CycleOverview';
import { CycleRows } from './CycleRows';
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
  const isPhone = useIsPhone();
  const [selected, select] = useState<string | null>(null);
  /** a protected profile that waits for its PIN */
  const [asking, setAsking] = useState<string | null>(null);
  const pins = usePersisted(cyclePinStore);
  const [rawTab, setTab] = useSessionTab<CycleTab>('cycle', 'overview');
  const tab: CycleTab = rawTab === 'calendar' ? 'calendar' : 'overview';
  const member = profiles.find((m) => m.id === selected);
  const door = member ? undefined : profiles.find((m) => m.id === asking);
  const locked = Boolean(selected && pins[selected]);
  const [editing, setEditing] = useState<CycleDayLog | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [focus, setFocus] = useState<SymptomFocus>(undefined);
  const memberLogs = useMemo(() => (member ? filterCycleLogs(logs, member.id) : []), [logs, member]);
  const todayKey = dayKey(today);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), notice.undo || notice.text.length > 40 ? 6000 : 2400);
    return () => window.clearTimeout(id);
  }, [notice]);

  // A protected profile closes when nobody touches it, the screen goes dark or the app is left.
  useEffect(() => {
    if (!locked) return;
    const close = () => {
      setEditing(null);
      setNotice(null);
      setFocus(undefined);
      select(null);
      setAsking(null);
    };
    let id = window.setTimeout(close, PIN_IDLE_MS);
    const touched = () => {
      window.clearTimeout(id);
      id = window.setTimeout(close, PIN_IDLE_MS);
    };
    const hidden = () => document.visibilityState === 'hidden' && close();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, touched, { passive: true }));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.clearTimeout(id);
      events.forEach((e) => window.removeEventListener(e, touched));
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [locked]);

  function opened(id: string, result: PinResult) {
    setAsking(null);
    select(id);
    if (result === 'stopped-wipe') setNotice({ text: t('pin.wipeStopped') });
  }

  function choose(id: string | null) {
    setEditing(null);
    setNotice(null);
    setFocus(undefined);
    const ask = id !== null && hasPin(id);
    setAsking(ask ? id : null);
    select(ask ? null : id);
  }
  function edit(date: string) {
    if (!member) return;
    haptic('tap');
    setEditing(memberLogs.find((l) => l.date === date) ?? { date, memberId: member.id });
  }

  /** The drop only touches the bleeding; mood, complaints and note of that day stay as they are. */
  function saveFlow(date: string, flow: FlowLevel) {
    if (!member) return;
    const before = memberLogs.find((l) => l.date === date);
    const entry: CycleDayLog = { ...before, date, memberId: member.id, flow: flow === 'none' ? undefined : flow };
    const starts = extractPeriods([...memberLogs.filter((l) => l.date !== date), entry]).some((p) => p.start === date);
    upsertDay(entry);
    playSound('eventSaved');
    haptic('match');
    setNotice({
      text: starts
        ? t('cycle.newRing', { date: shortDate(date) })
        : `${shortDate(date)} · ${t('cycle.flowLabel')}: ${t(`cycle.flows.${flow}`)}`,
      undo: () => {
        upsertDay(before ?? { date, memberId: member.id });
        setNotice(null);
      },
    });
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
              <span>{locked ? t('pin.lock') : t('cycle.closeProfile')}</span>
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
        <div className="cyc-scroll" key={selected ?? asking ?? 'gate'}>
          {door ? (
            <CyclePinGate key={door.id} member={door} onOpen={(result) => opened(door.id, result)} onBack={() => choose(null)} />
          ) : !member ? (
            <div className="cyc-private-gate">
              <h2>{t('cycle.privateTitle')}</h2>
              <p className="muted">{profiles.length ? t('cycle.privateHint') : t('cycle.noProfiles')}</p>
              <div className="cyc-private-grid">
                {profiles.map((m) => (
                  <button key={m.id} type="button" className="cyc-private-card" onClick={() => choose(m.id)}>
                    <Avatar member={m} size={48} ring={false} />
                    <strong>{m.name}</strong>
                    <span className="muted small">{pins[m.id] ? t('pin.protected') : t('cycle.privateOpenProfile')}</span>
                  </button>
                ))}
              </div>
              <p className="muted small">{t('cycle.settingsPrivacyNote')}</p>
              {!isPhone && <p className="muted small">{t('pin.phoneHint')}</p>}
            </div>
          ) : tab === 'overview' ? (
            <CycleOverview
              logs={memberLogs}
              today={today}
              settings={settings}
              focus={focus}
              onFocus={setFocus}
              edit={edit}
              onFlow={saveFlow}
            />
          ) : (
            <CycleCalendarView logs={memberLogs} today={today} settings={settings} focus={focus} onFocus={setFocus} edit={edit} />
          )}
          {member && <CyclePinLine member={member} onDone={(text) => setNotice({ text })} />}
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
              setNotice({ text: t('cycle.saved') });
            }}
          />
        )}
        {notice && (
          <OverlayToast
            tone="ok"
            action={
              notice.undo && (
                <button type="button" className="btn" onClick={notice.undo}>
                  {t('cycle.undo')}
                </button>
              )
            }
          >
            {notice.text}
          </OverlayToast>
        )}
      </div>
    </>
  );
}

/* -------------------------------------------------------- Tab 2: Single Month Calendar + History */

function CycleCalendarView({
  logs,
  today,
  settings,
  focus: chosen,
  onFocus,
  edit,
}: {
  logs: CycleDayLog[];
  today: Date;
  settings: CycleSettings;
  focus: SymptomFocus;
  onFocus: (focus: CycleSymptom | null) => void;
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

  const rings = useMemo(() => cycleRings(logs, summary, todayKey).slice(0, RING_HISTORY + 1), [logs, summary, todayKey]);
  const range = useMemo(() => nextStartRange(summary, settings, todayKey), [summary, settings, todayKey]);
  const possible = useMemo(() => startRanges(summary, range), [summary, range]);
  const total = ringScale(rings, range);
  const symptoms = useMemo(() => symptomsIn(rings), [rings]);
  const focus = chosen === undefined || (chosen && !symptoms.includes(chosen)) ? (symptoms[0] ?? null) : chosen;

  // Picking a day in the rows turns the calendar to it.
  const [picked, setPicked] = useState<string | null>(null);
  const row = picked ? rings.find((r) => picked >= r.start && picked <= dayKey(addDays(parseYmd(r.start), r.length - 1))) : undefined;
  const rowDay = row && picked ? daysBetweenYmd(row.start, picked) + 1 : null;
  function pickDay(ringStart: string, day: number) {
    const date = addDays(parseYmd(ringStart), day - 1);
    setPicked(dayKey(date));
    setOffset((date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth());
  }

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
            const known = key > todayKey && log ? null : classifyCycleDay(key, logs, summary, settings);
            const maybe = known !== 'loggedPeriod' && !log && key >= todayKey && possible.some((p) => key >= p.from && key <= p.to);
            // The span of possible starts replaces the single estimated date.
            const pred = maybe ? 'predictedPeriod' : known === 'predictedPeriod' ? null : known;
            const description =
              pred === 'predictedPeriod'
                ? t('cycle.possibleStart')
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
                className={`cyc-day-cell ${key === todayKey ? 'today' : ''} ${date.getMonth() !== month.getMonth() ? 'out' : ''} ${pred ? `pred-${pred}` : ''} ${key === picked ? 'picked' : ''}`}
                disabled={key > todayKey && !log}
                aria-current={key === todayKey ? 'date' : undefined}
                aria-label={label}
                title={label}
                onClick={() => {
                  setPicked(key);
                  edit(key);
                }}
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
            {t('cycle.possibleStart')}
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

          {rings.length === 0 ? (
            <p className="muted small">{t('cycle.historyEmpty')}</p>
          ) : (
            <>
              <CycleRows rings={rings} total={total} day={rowDay} row={row?.start ?? null} focus={focus} onPick={pickDay} />
              <p className="muted small">{t('cycle.rowsHint')}</p>
              <SymptomChips symptoms={symptoms} focus={focus} onFocus={onFocus} />
            </>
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
          {(future || existing) && (
            <label className="event-field">
              <span>{t('cycle.correct')}</span>
              <input type="date" max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              {(conflict || future) && <span>{conflict ? t('cycle.occupied') : t('cycle.futureHint')}</span>}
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
