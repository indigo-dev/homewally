import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { MoreDots } from '../components/Icon';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useLifeSign } from '../lib/useLifeSign';
import { useStore } from '../store';
import { FavoriteDialog } from './FavoriteDialog';
import { TimeDisc, type DiscState } from './TimeDisc';
import { useCountdown } from './useCountdown';
import {
  adjustActiveTimer,
  busyTimer,
  clearTimer,
  clearTimerSessions,
  fmtTimeOfDay,
  fmtTimerClock,
  recentTimers,
  remainingSecondsOf,
  renameTimer,
  restoreActiveTimer,
  restoreTimerSessions,
  setActiveTimerDuration,
  startTimer,
  toggleTimer,
  useTimer,
  useTimerSettings,
  type StartTimerInput,
} from './store';
import { TIMER_CATEGORIES, TIMER_TAB_IDS, type ActiveTimer, type TimerFavorite, type TimerSession, type TimerTabId } from './types';
import './timer.css';

const PLAIN_ICON = '⏱️';
const LAST_SECONDS = 10;
const TAB_ICONS: Record<TimerTabId, string> = { kitchen: '🍳', focus: '🎯', family: '🏠', own: '⭐' };

/** Things in the middle of the disc that sometimes come alive. */
const LIVELY: Record<string, 'wobble' | 'steam'> = { '🥚': 'wobble', '🫖': 'steam', '☕': 'steam', '🍝': 'steam' };

type Undo = { kind: 'timer'; timer: ActiveTimer } | { kind: 'recent'; entries: TimerSession[] };

interface QuickStart extends StartTimerInput {
  key: string;
  icon: string;
  favorite?: TimerFavorite;
}

export function TimerModule({ onSettings }: { onSettings: () => void }) {
  useLanguage();
  const { activeTimers, sessions, favorites } = useTimer();
  const { defaultCategory } = useTimerSettings();
  const { surprises } = useStore().settings;
  const active = activeTimers[0] ?? null;
  const now = useCountdown(active);

  const [tab, setTab] = useSessionTab<TimerTabId>('timer', defaultCategory, TIMER_TAB_IDS);
  const [minutes, setMinutes] = useSessionState('timer.minutes', 15);
  const [label, setLabel] = useState('');
  const [pull, setPull] = useState<number | null>(null);
  const [replaceWith, setReplaceWith] = useState<StartTimerInput | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [editing, setEditing] = useState<TimerFavorite | 'new' | null>(null);

  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), 6000);
    return () => window.clearTimeout(id);
  }, [undo]);

  const state: DiscState = !active ? 'idle' : active.done ? 'done' : active.paused ? 'paused' : 'running';
  const left = active ? remainingSecondsOf(active, now) : minutes * 60;
  const seconds = pull !== null ? pull * 60 : left;
  const last = state === 'running' && pull === null && Math.ceil(left) <= LAST_SECONDS;
  const icon = active?.icon ?? PLAIN_ICON;
  const lively = LIVELY[icon];
  const sign = useLifeSign(state === 'running' && !last && Boolean(lively), () => true);
  const wobble = lively === 'wobble' && surprises && state === 'running' && left < 45 && !last;
  const life = sign || wobble ? lively : undefined;

  const begin = (input: StartTimerInput) => {
    startTimer(input);
    setLabel('');
    setReplaceWith(null);
    setUndo(null);
    playSound('shopPop');
    haptic('match');
  };
  /** A timer that still counts is never replaced without asking. */
  const request = (input: StartTimerInput) => (busyTimer() ? setReplaceWith(input) : begin(input));

  const release = (value: number) => {
    if (active) return setActiveTimerDuration(active.id, value);
    setMinutes(value);
    begin({ label, icon: PLAIN_ICON, minutes: value });
  };
  const onPull = (value: number | null) => {
    setPull(value);
    if (value !== null && !active) setMinutes(value);
  };
  const again = (timer: ActiveTimer, mins: number) =>
    begin({
      label: timer.label,
      icon: timer.icon,
      category: timer.category,
      memberId: timer.memberId,
      minutes: mins,
      pomodoro: timer.pomodoro,
    });
  const cancel = (timer: ActiveTimer) => {
    setUndo({ kind: 'timer', timer: { ...timer, remainingSec: remainingSecondsOf(timer) } });
    clearTimer(timer.id);
    playSound('shopPop');
  };
  const hub = () => {
    haptic('tap');
    if (!active) begin({ label, icon: PLAIN_ICON, minutes });
    else if (active.done) clearTimer(active.id);
    else toggleTimer(active.id);
  };

  const quick = useMemo((): QuickStart[] => {
    if (tab === 'own') return favorites.map((f) => ({ key: f.id, label: f.label, icon: f.icon, minutes: f.minutes, favorite: f }));
    const category = TIMER_CATEGORIES.find((c) => c.id === tab) ?? TIMER_CATEGORIES[0];
    return category.presets.map((p) => ({
      key: p.id,
      label: t(`timer.presets.${p.id}`),
      icon: p.icon,
      minutes: p.min,
      category: category.id,
      pomodoro: p.pomodoro,
    }));
  }, [tab, favorites]);
  const recent = useMemo(() => recentTimers(sessions, 4), [sessions]);

  // The disc grows and moves to its new place when a timer starts or ends.
  const discBox = useRef<HTMLDivElement>(null);
  const before = useRef<DOMRect | null>(null);
  const stage = state === 'idle' ? 'idle' : 'live';
  useLayoutEffect(() => {
    const el = discBox.current;
    if (!el) return;
    const from = before.current;
    const to = el.getBoundingClientRect();
    if (from && to.width && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const dx = from.left + from.width / 2 - to.left - to.width / 2;
      const dy = from.top + from.height / 2 - to.top - to.height / 2;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: 'none' }], {
        duration: 460,
        easing: 'cubic-bezier(0.2, 1.2, 0.35, 1)',
      });
    }
    return () => {
      before.current = el.getBoundingClientRect();
    };
  }, [stage]);

  const name = active?.label ?? label;
  const hubText =
    pull !== null && !active
      ? t('timer.letGo')
      : state === 'idle'
        ? `▶ ${t('timer.start')}`
        : state === 'done'
          ? t('timer.done')
          : state === 'paused'
            ? t('timer.paused')
            : t('timer.until', { time: fmtTimeOfDay(active?.endsAt ?? now) });
  const overdue = active?.done && active.endsAt !== null ? Math.max(0, (now - active.endsAt) / 1000) : 0;
  const clock = state === 'done' ? `+${fmtTimerClock(Math.floor(overdue))}` : last ? String(Math.ceil(left)) : fmtTimerClock(seconds);
  const hubLabel =
    state === 'idle' ? t('timer.start') : state === 'done' ? t('timer.dismiss') : state === 'paused' ? t('timer.resume') : t('timer.pause');

  const quickButton = (q: QuickStart) => (
    <button key={q.key} type="button" className="tm-quick" onClick={() => request(q)}>
      <span className="tm-quick-ico" aria-hidden>
        {q.icon}
      </span>
      <span className="tm-quick-name">{q.label}</span>
      <span className="tm-quick-min">
        {q.minutes} {t('timer.minShort')}
      </span>
    </button>
  );

  return (
    <>
      <ModuleHeader title={t('titles.timer')} onSettings={onSettings} />
      <div className="tm-mod">
        <div className={`tm-page is-${state} at-${stage}`}>
          <section className="tm-stage" aria-label={name || t('titles.timer')}>
            <label className="tm-name">
              <input
                key={active?.id ?? 'new'}
                type="text"
                maxLength={40}
                aria-label={t('timer.customPlaceholder')}
                placeholder={t('timer.customPlaceholder')}
                autoComplete="off"
                enterKeyHint="done"
                defaultValue={name}
                onChange={(e) => !active && setLabel(e.target.value)}
                onBlur={(e) => active && renameTimer(active.id, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
            <div className="tm-disc-room">
              <div className="tm-disc-size" ref={discBox}>
                <TimeDisc seconds={seconds} state={state} onPull={onPull} onRelease={release}>
                  <button type="button" className={`tm-hub ${last ? 'is-last' : ''}`} aria-label={hubLabel} onClick={hub}>
                    <span className={`tm-hub-ico ${life ? `does-${life}` : ''}`} aria-hidden>
                      {icon}
                    </span>
                    <span
                      key={last ? clock : 'clock'}
                      className={`tm-clock ${clock.length > 5 ? 'long' : ''}`}
                      role="timer"
                      aria-live="off"
                    >
                      {clock}
                    </span>
                    <span className="tm-hub-sub">{hubText}</span>
                  </button>
                </TimeDisc>
              </div>
            </div>
            {state === 'idle' && <p className="tm-hint">{t('timer.dialHint')}</p>}
          </section>

          {active ? (
            <div className="tm-controls">
              {active.done ? (
                <>
                  <button type="button" className="btn primary tm-main" onClick={() => clearTimer(active.id)}>
                    ✓ {t('timer.dismiss')}
                  </button>
                  <button type="button" className="btn" onClick={() => again(active, 5)}>
                    {t('timer.fiveMore')}
                  </button>
                  <button type="button" className="btn" onClick={() => again(active, Math.round(active.totalSec / 60))}>
                    ↻ {t('timer.repeat')}
                  </button>
                  {active.pomodoro && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => begin({ label: t('timer.presets.shortBreak'), icon: '☕', category: 'focus', minutes: 5 })}
                    >
                      ☕ {t('timer.break5m')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button type="button" className="btn primary tm-main" onClick={() => toggleTimer(active.id)}>
                    {active.paused ? `▶ ${t('timer.resume')}` : `⏸ ${t('timer.pause')}`}
                  </button>
                  <button type="button" className="btn" aria-label={t('timer.plusOne')} onClick={() => adjustActiveTimer(active.id, 60)}>
                    +1
                  </button>
                  <button type="button" className="btn" aria-label={t('timer.plusFive')} onClick={() => adjustActiveTimer(active.id, 300)}>
                    +5
                  </button>
                  <button type="button" className="btn tm-cancel" onClick={() => cancel(active)}>
                    ✕ {t('common.cancel')}
                  </button>
                </>
              )}
            </div>
          ) : null}

          <section className="tm-side" aria-label={t('timer.categoriesLabel')}>
            {!active && (
              <ViewTabs<TimerTabId>
                options={TIMER_TAB_IDS.map((id) => ({ id, label: `${TAB_ICONS[id]} ${t(`timer.categories.${id}`)}` }))}
                value={tab}
                ariaLabel={t('timer.categoriesLabel')}
                onChange={setTab}
              />
            )}
            <div className="tm-quicks">
              {quick.map((q) =>
                q.favorite && !active ? (
                  <div key={q.key} className="tm-quick-own">
                    {quickButton(q)}
                    <button
                      type="button"
                      className="tm-quick-edit"
                      aria-label={t('timer.ownEditNamed', { label: q.label })}
                      onClick={() => setEditing(q.favorite!)}
                    >
                      <MoreDots />
                    </button>
                  </div>
                ) : (
                  quickButton(q)
                ),
              )}
              {tab === 'own' && !active && (
                <button type="button" className="tm-quick is-new" onClick={() => setEditing('new')}>
                  <span className="tm-quick-ico" aria-hidden>
                    +
                  </span>
                  <span className="tm-quick-name">{t('timer.ownAdd')}</span>
                </button>
              )}
            </div>
            {!active && recent.length > 0 && (
              <div className="tm-recent">
                <div className="tm-recent-head">
                  <h2>{t('timer.recent')}</h2>
                  <button
                    type="button"
                    className="btn tm-recent-clear"
                    onClick={() => setUndo({ kind: 'recent', entries: clearTimerSessions() })}
                  >
                    {t('timer.recentClear')}
                  </button>
                </div>
                <div className="tm-recent-row">
                  {recent.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="tm-chip"
                      onClick={() => request({ label: s.subject, icon: s.icon, category: s.category, minutes: s.minutes })}
                    >
                      <span aria-hidden>{s.icon}</span> {s.subject} <small>{s.minutes}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {undo && !replaceWith && !editing && (
          <OverlayToast
            tone="info"
            onClose={() => setUndo(null)}
            action={
              <button
                className="btn"
                onClick={() => {
                  if (undo.kind === 'timer') restoreActiveTimer(undo.timer);
                  else restoreTimerSessions(undo.entries);
                  setUndo(null);
                }}
              >
                {t('dashboard.undo')}
              </button>
            }
          >
            {undo.kind === 'timer' ? t('timer.cancelledToast', { label: undo.timer.label }) : t('timer.recentCleared')}
          </OverlayToast>
        )}
        {replaceWith && active && (
          <ConfirmDialog
            title={t('timer.replaceTitle')}
            confirmLabel={t('timer.replaceConfirm')}
            onConfirm={() => begin(replaceWith)}
            onClose={() => setReplaceWith(null)}
          >
            <p>{t('timer.replaceBody', { current: active.label, next: replaceWith.label || t('timer.defaultLabel') })}</p>
          </ConfirmDialog>
        )}
        {editing && <FavoriteDialog favorite={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      </div>
    </>
  );
}
