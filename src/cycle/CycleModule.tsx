import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import {
  CYCLE_MOODS,
  CYCLE_SYMPTOMS,
  FLOW_LEVELS,
  analyzeCycle,
  classifyCycleDay,
  filterCycleLogs,
  parseYmd,
  useCycle,
  type CycleDayLog,
  type CycleSettings,
} from '../lib/cycle';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useIsPhone } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import './cycle.css';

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
        actions={
          member && (
            <button
              type="button"
              className="btn primary wapp-primary-btn"
              aria-label={t('cycle.checkInTitle')}
              onClick={() => edit(todayKey)}
            >
              <Icon name="wappPlus" className="wapp-primary-icon" />
              <span className="wapp-primary-label">{t('cycle.checkInTitle')}</span>
            </button>
          )
        }
      />
      <div className="cyc-mod">
        <div className="cyc-scroll" key={selected}>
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
          ) : (
            <Timeline member={member} logs={memberLogs} today={today} settings={settings} edit={edit} close={() => choose(null)} />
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

function Timeline({
  member,
  logs,
  today,
  settings,
  edit,
  close,
}: {
  member: Member;
  logs: CycleDayLog[];
  today: Date;
  settings: CycleSettings;
  edit: (date: string) => void;
  close: () => void;
}) {
  const phone = useIsPhone();
  const [expanded, setExpanded] = useState(false);
  const [offset, setOffset] = useState(0);
  const todayKey = dayKey(today);
  const summary = useMemo(() => analyzeCycle(logs, settings, today), [logs, settings, today]);
  const byDate = useMemo(() => new Map(logs.map((l) => [l.date, l])), [logs]);
  const current = byDate.get(todayKey);
  const last = summary.periods.at(-1);
  const late = (summary.daysUntilNextPeriod ?? 0) < 0;
  const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const start = startOfWeek(month, 1);
  const count = Math.ceil((((month.getDay() + 6) % 7) + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7;
  const future = logs.filter((l) => l.date > todayKey);
  const showFertile = !!summary.ovulationDate;

  function grid(first: Date, n: number) {
    return (
      <div className="cyc-month-grid">
        {weekdays.map((d) => (
          <span key={d} className="muted small">
            {t(`meds.weekdays.d${d}`)}
          </span>
        ))}
        {Array.from({ length: n }, (_, i) => {
          const date = addDays(first, i);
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
              className={`cyc-day-cell ${key === todayKey ? 'today' : ''} ${n > 7 && date.getMonth() !== month.getMonth() ? 'out' : ''} ${pred ? `pred-${pred}` : ''}`}
              disabled={key > todayKey && !log}
              aria-current={key === todayKey ? 'date' : undefined}
              aria-label={label}
              title={label}
              onClick={() => edit(key)}
            >
              {date.getDate()}
              <span aria-hidden>{log ? (key > todayKey ? '!' : '•') : pred === 'ovulation' ? '◇' : pred === 'fertile' ? '·' : ''}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="cyc-unified">
      <div className="cyc-row cyc-profile">
        <Avatar member={member} size={32} ring={false} />
        <strong>{member.name}</strong>
        <button className="btn" type="button" onClick={close}>
          {t('cycle.closeProfile')}
        </button>
      </div>
      <div className="cyc-column">
        <section className="cyc-card cyc-today">
          <h2>
            {t('common.today')} · {shortDate(todayKey)}
          </h2>
          {last ? (
            <span className="muted">
              {t('cycle.cycleDayLabel')} {summary.currentDay} · {t('cycle.start')} {fullDate(last.start)}
            </span>
          ) : (
            <span>{t('cycle.noStart')}</span>
          )}
          {grid(startOfWeek(today, 1), 7)}
          <div className="cyc-row cyc-entry">
            <strong>{current ? describeLog(current) : t('cycle.noEntry')}</strong>
            <button className="btn" type="button" onClick={() => edit(todayKey)}>
              {current ? t('common.edit') : t('cycle.logDay')}
            </button>
          </div>
        </section>
        {future.length > 0 && (
          <section className="cyc-card">
            <h3>{t('cycle.futureTitle')}</h3>
            <p>{t('cycle.futureHint')}</p>
            {future.map((l) => (
              <button key={l.date} className="btn" type="button" onClick={() => edit(l.date)}>
                {fullDate(l.date)} · {t('cycle.correct')}
              </button>
            ))}
          </section>
        )}
        {summary.nextPeriodStart && (
          <section className="cyc-card cyc-forecast">
            <h3>{t('cycle.estimate')}</h3>
            <div className="cyc-stat-tile">
              <strong>
                {late ? t('cycle.pastEstimate') : t('cycle.predictedPeriod')} · {fullDate(summary.nextPeriodStart)}
              </strong>
              <span className="muted small">
                {summary.cycleLengths.length
                  ? t('cycle.basis', { n: Math.min(6, summary.cycleLengths.length), days: summary.avgCycleLength })
                  : t('cycle.fallback', { days: summary.avgCycleLength })}
              </span>
            </div>
            {late && <p>{t('cycle.uncertain')}</p>}
            {summary.ovulationDate && summary.fertileStart && summary.fertileEnd && (
              <div>
                <strong>
                  {t('cycle.ovulationLabel')} · {shortDate(summary.ovulationDate)}
                </strong>
                <p>
                  {t('cycle.fertile')}: {shortDate(summary.fertileStart)} – {shortDate(summary.fertileEnd)}
                </p>
                <p className="muted small">{t('cycle.estimateHint')}</p>
              </div>
            )}
          </section>
        )}
      </div>
      <section className="cyc-card cyc-month-wrap">
        {phone && (
          <button className="btn" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('cycle.closeMonth') : t('cycle.openMonth')}
          </button>
        )}
        {(!phone || expanded) && (
          <>
            <div className="cyc-row cyc-month-head">
              <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setOffset((n) => n - 1)}>
                ‹
              </button>
              <h3 aria-live="polite">{fmt(month, { month: 'long', year: 'numeric' })}</h3>
              <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setOffset((n) => n + 1)}>
                ›
              </button>
            </div>
            {grid(start, count)}
            <div className="cyc-legend muted small">
              <span>• {t('cycle.recorded')}</span>
              <span className="pred-loggedPeriod">{t('cycle.flowLabel')}</span>
              <span className="pred-predictedPeriod">{t('cycle.predictedPeriod')}</span>
              {showFertile && (
                <>
                  <span>· {t('cycle.fertile')}</span>
                  <span>◇ {t('cycle.ovulationLabel')}</span>
                </>
              )}
            </div>
            {offset !== 0 && (
              <button className="btn" type="button" onClick={() => setOffset(0)}>
                {t('common.today')}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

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
            ✕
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
                    className={`cyc-flow-btn chip ${on ? 'on' : ''}`}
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
          {initial.notes && <p>{initial.notes}</p>}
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
