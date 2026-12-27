import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playDialTick, playSound } from '../lib/sounds';
import {
  adjustActiveTimer,
  cancelTimer,
  clearTimerSessions,
  deleteTimerSession,
  dismissTimer,
  finishTimer,
  fmtTimeOfDay,
  fmtTimerClock,
  localYmdOf,
  orderedTimers,
  remainingSecondsOf,
  restoreActiveTimer,
  restoreTimerSession,
  setActiveTimerDuration,
  setSingleTimer,
  toggleTimer,
  type AddTimerInput,
  useTimer,
  useTimerSettings,
} from './store';
import { TIMER_CATEGORIES, type ActiveTimer, type TimerCategoryId, type TimerSession } from './types';
import './timer.css';

const DIAL_CENTER = 120;
const DIAL_R = 92;
const DIAL_C = 2 * Math.PI * DIAL_R;
const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const inner = major ? 78 : 83;
  const outer = 88;
  return {
    i,
    major,
    x1: DIAL_CENTER + Math.cos(angle) * inner,
    y1: DIAL_CENTER + Math.sin(angle) * inner,
    x2: DIAL_CENTER + Math.cos(angle) * outer,
    y2: DIAL_CENTER + Math.sin(angle) * outer,
  };
});

type DialState = 'idle' | 'ready' | 'running' | 'paused' | 'done';

/**
 * Tactile mechanical rotary time dial (DESIGN_SYSTEM §8):
 * Turning the dial sets or adjusts the timer directly with mechanical ratchet click detents,
 * and once started the exact same dial smoothly unwinds back toward zero.
 */
function TimerDial({
  minutes,
  displaySec,
  subtitle,
  state,
  onChange,
}: {
  minutes: number;
  displaySec: number;
  subtitle: string;
  state: DialState;
  onChange?: (next: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const lastMin = useRef(minutes);
  const lastPosRef = useRef(0);
  const accMinRef = useRef(minutes);

  const clampedSec = state === 'done' ? 3600 : displaySec <= 0 ? 0 : ((displaySec - 1) % 3600) + 1;
  const completedLaps = state === 'done' ? 0 : Math.floor(Math.max(0, displaySec - 1) / 3600);
  const frac = Math.max(0, Math.min(1, clampedSec / 3600));
  const angleRad = frac * Math.PI * 2 - Math.PI / 2;
  const knobX = DIAL_CENTER + Math.cos(angleRad) * DIAL_R;
  const knobY = DIAL_CENTER + Math.sin(angleRad) * DIAL_R;
  const dashOffset = DIAL_C * (1 - frac);
  const interactive = Boolean(onChange) && state !== 'done';

  const commitMinute = (next: number) => {
    const clamped = Math.max(1, Math.min(180, next));
    if (clamped !== lastMin.current) {
      lastMin.current = clamped;
      playDialTick(clamped % 5 === 0);
      haptic('tap');
      onChange?.(clamped);
    }
  };

  const pointerPos = (clientX: number, clientY: number): number | null => {
    const svg = svgRef.current;
    if (!svg || !interactive) return null;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    return ((deg / 360) * 60) % 60;
  };

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (!interactive || e.button !== 0) return;
    const pos = pointerPos(e.clientX, e.clientY);
    if (pos === null) return;
    dragging.current = true;
    lastMin.current = minutes;
    lastPosRef.current = pos;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    // Grab near the current knob → adjust smoothly from current value (allows crossing 12 o'clock into hour 2/3).
    // Direct tap elsewhere on the ring → jump to that minute within the current hour lap.
    const curPos = minutes % 60;
    let delta = pos - curPos;
    if (delta > 30) delta -= 60;
    if (delta < -30) delta += 60;
    if (Math.abs(delta) <= 6) {
      accMinRef.current = Math.max(1, Math.min(180, minutes + delta));
    } else {
      const baseHour = Math.floor((Math.max(1, minutes) - 1) / 60) * 60;
      const raw = Math.round(pos);
      accMinRef.current = Math.max(1, Math.min(180, baseHour + (raw === 0 ? 60 : raw)));
    }
    commitMinute(Math.round(accMinRef.current));
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const pos = pointerPos(e.clientX, e.clientY);
    if (pos === null) return;
    let delta = pos - lastPosRef.current;
    if (delta > 30) delta -= 60;
    if (delta < -30) delta += 60;
    lastPosRef.current = pos;
    accMinRef.current = Math.max(1, Math.min(180, accMinRef.current + delta));
    commitMinute(Math.round(accMinRef.current));
  };

  const onPointerEnd = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!interactive) return;
    lastMin.current = minutes;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitMinute(minutes + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitMinute(minutes - 1);
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      commitMinute(minutes + 5);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      commitMinute(minutes - 5);
    }
  };

  const isLong = state !== 'done' && Math.ceil(displaySec) >= 3600;

  return (
    <div className={`tm-dial-wrap is-${state}`}>
      <svg
        ref={svgRef}
        className={`tm-dial-svg ${interactive ? '' : 'readonly'}`}
        viewBox="0 0 240 240"
        role="slider"
        tabIndex={interactive ? 0 : -1}
        aria-label={t('timer.dialLabel')}
        aria-valuemin={1}
        aria-valuemax={180}
        aria-valuenow={minutes}
        aria-valuetext={state === 'done' ? t('timer.done') : fmtTimerClock(displaySec)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        <circle className="tm-dial-plate" cx={DIAL_CENTER} cy={DIAL_CENTER} r={108} />
        <g className="tm-dial-ticks" aria-hidden>
          {DIAL_TICKS.map((tk) => (
            <line key={tk.i} className={tk.major ? 'major' : ''} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2} />
          ))}
        </g>
        <circle className="tm-dial-track" cx={DIAL_CENTER} cy={DIAL_CENTER} r={DIAL_R} />
        {completedLaps > 0 && <circle className="tm-dial-lap" cx={DIAL_CENTER} cy={DIAL_CENTER} r={DIAL_R} />}
        <circle
          className="tm-dial-arc"
          cx={DIAL_CENTER}
          cy={DIAL_CENTER}
          r={DIAL_R}
          strokeDasharray={DIAL_C}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
        />
        {state !== 'done' && (
          <g className="tm-dial-knob-group" transform={`translate(${knobX}, ${knobY})`}>
            <circle className="tm-dial-knob" r={13} />
            <circle className="tm-dial-knob-dot" r={4} />
          </g>
        )}
      </svg>
      <div className="tm-dial-readout" aria-hidden>
        <span className={`tm-clock tm-dial-clock ${isLong ? 'long' : ''}`}>{state === 'done' ? '✓' : fmtTimerClock(displaySec)}</span>
        <span className="tm-dial-unit">{subtitle}</span>
      </div>
    </div>
  );
}

export function TimerModule({ onSettings }: { onSettings: () => void }) {
  const language = useLanguage();
  const { activeTimers, sessions } = useTimer();
  const settings = useTimerSettings();

  const [activeCategory, setActiveCategory] = useSessionTab<TimerCategoryId>('timer', settings.defaultCategory);
  const [customLabel, setCustomLabel] = useState('');
  const [customMinutes, setCustomMinutes] = useState(15);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingReplace, setPendingReplace] = useState<AddTimerInput | null>(null);
  const [cancelledTimer, setCancelledTimer] = useState<ActiveTimer | null>(null);
  const [notice, setNotice] = useState<TimerSession | null>(null);
  const [historyRoot, setHistoryRoot] = useState<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const active = useMemo(() => orderedTimers(activeTimers)[0] ?? null, [activeTimers]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!cancelledTimer) return;
    const id = window.setTimeout(() => setCancelledTimer(null), 6000);
    return () => window.clearTimeout(id);
  }, [cancelledTimer]);

  const [now, setNow] = useState(() => Date.now());
  const isRunning = Boolean(active && !active.done && !active.paused);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const currentCategory = useMemo(() => TIMER_CATEGORIES.find((c) => c.id === activeCategory) ?? TIMER_CATEGORIES[0], [activeCategory]);

  const todayKey = localYmdOf(useToday().getTime());
  const todaySessions = useMemo(() => sessions.filter((s) => localYmdOf(s.at) === todayKey), [sessions, todayKey]);
  const todayMinutes = useMemo(() => todaySessions.reduce((sum, s) => sum + s.minutes, 0), [todaySessions]);
  const totalMinutes = useMemo(() => sessions.reduce((sum, s) => sum + s.minutes, 0), [sessions]);

  const commitTimer = (input: AddTimerInput) => {
    setSingleTimer(input);
    setCustomMinutes(Math.max(1, Math.min(180, Math.round(input.minutes || 15))));
    setNotice(null);
    setCancelledTimer(null);
    setNow(Date.now());
    setShowHistory(false);
    playSound('shopPop');
    haptic('tap');
    requestAnimationFrame(() => scrollRef.current?.scrollTo(0, 0));
  };

  const loadTimer = (input: AddTimerInput) => {
    if (active && !active.done && active.started) {
      setPendingReplace(input);
      return;
    }
    commitTimer(input);
  };

  const handleCustomSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    const label = customLabel.trim() || t('timer.defaultLabel');
    loadTimer({
      label,
      icon: '⏱️',
      minutes: customMinutes,
      autoStart: true,
    });
    setCustomLabel('');
  };

  const activeRemSec = active ? remainingSecondsOf(active, now) : customMinutes * 60;
  const activeMinutes = active ? Math.max(1, Math.min(180, Math.ceil(activeRemSec / 60))) : customMinutes;

  const dialState: DialState = !active ? 'idle' : active.done ? 'done' : active.paused ? (active.started ? 'paused' : 'ready') : 'running';

  const dialSubtitle = !active
    ? `${customMinutes} ${t('timer.minShort')}`
    : active.done
      ? t('timer.done')
      : active.paused
        ? active.started
          ? t('timer.paused')
          : t('timer.ready')
        : t('timer.until', { time: fmtTimeOfDay(active.endsAt ?? now) });

  const handleDialChange = (nextMin: number) => {
    const clamped = Math.max(1, Math.min(180, nextMin));
    setCustomMinutes(clamped);
    if (active && !active.done) {
      setActiveTimerDuration(active.id, clamped);
      setNow(Date.now());
    }
  };

  const handleStep = (deltaMin: number) => {
    if (active && !active.done) {
      const nextMin = Math.max(1, Math.min(180, Math.ceil((activeRemSec + deltaMin * 60) / 60)));
      adjustActiveTimer(active.id, deltaMin * 60);
      setCustomMinutes(nextMin);
      setNow(Date.now());
      playDialTick(nextMin % 5 === 0);
      haptic('tap');
    } else {
      const next = Math.max(1, Math.min(180, customMinutes + deltaMin));
      if (next !== customMinutes) {
        setCustomMinutes(next);
        playDialTick(next % 5 === 0);
        haptic('tap');
      }
    }
  };

  return (
    <>
      <ModuleHeader
        title={t('titles.timer')}
        onSettings={onSettings}
        actions={
          <button
            type="button"
            className="btn tm-history-trigger"
            onClick={() => {
              haptic('tap');
              setShowHistory(true);
            }}
          >
            <span aria-hidden>📜</span>
            <span>{t('timer.historyBtn')}</span>
            {todayMinutes > 0 && (
              <span className="tm-badge">
                {todayMinutes} {t('timer.minShort')}
              </span>
            )}
          </button>
        }
      />

      <div className="tm-mod">
        <div className="tm-scroll" ref={scrollRef}>
          <div className="tm-split">
            {/* Left: Single Signature Rotary Dial Timer (setup + live countdown in one) */}
            <section className={`tm-card tm-dial-card is-${dialState}`} aria-label={active ? active.label : t('titles.timer')}>
              <div className="tm-dial-header">
                <div className="tm-timer-title">
                  <span aria-hidden>{active ? active.icon : '⏱️'}</span>
                  <span>{active ? active.label : customLabel.trim() || t('timer.defaultLabel')}</span>
                </div>
                <span className="tm-cat-tag">{active ? dialSubtitle : t('timer.statusNew')}</span>
              </div>

              <TimerDial
                minutes={activeMinutes}
                displaySec={activeRemSec}
                subtitle={dialSubtitle}
                state={dialState}
                onChange={active?.done ? undefined : handleDialChange}
              />

              {!active && <small className="tm-hint">{t('timer.dialHint')}</small>}

              {!active?.done && (
                <div className="tm-dial-steps" role="group" aria-label={t('timer.dialLabel')}>
                  <button type="button" className="btn tm-step-pill" onClick={() => handleStep(-5)}>
                    −5
                  </button>
                  <button type="button" className="btn tm-step-pill" onClick={() => handleStep(-1)}>
                    −1
                  </button>
                  <input
                    className="tm-num-field"
                    type="number"
                    min={1}
                    max={180}
                    aria-label={t('timer.minShort')}
                    value={activeMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(180, Math.round(Number(e.target.value)) || 1));
                      handleDialChange(val);
                    }}
                  />
                  <button type="button" className="btn tm-step-pill" onClick={() => handleStep(1)}>
                    +1
                  </button>
                  <button type="button" className="btn tm-step-pill" onClick={() => handleStep(5)}>
                    +5
                  </button>
                </div>
              )}

              {!active ? (
                <form className="tm-dial-form" onSubmit={handleCustomSubmit}>
                  <input
                    className="tm-custom-input"
                    type="text"
                    maxLength={40}
                    aria-label={t('timer.customPlaceholder')}
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder={t('timer.customPlaceholder')}
                    autoComplete="off"
                  />
                  <button type="submit" className="btn primary tm-start-btn">
                    ▶ {t('timer.startTimerBtn')}
                  </button>
                </form>
              ) : active.done ? (
                <div className="tm-dial-controls">
                  <button
                    type="button"
                    className="btn primary tm-start-btn ok"
                    onClick={() => {
                      dismissTimer(active.id);
                      playSound('shopPop');
                      haptic('tap');
                    }}
                  >
                    ✓ {t('timer.dismiss')}
                  </button>
                  <div className="tm-dial-subactions">
                    {active.pomodoro && (
                      <button
                        type="button"
                        className="btn tm-ctrl-btn"
                        onClick={() => {
                          loadTimer({
                            label: t('timer.presets.shortBreak'),
                            icon: '☕',
                            category: 'focus',
                            minutes: 5,
                            autoStart: true,
                          });
                        }}
                      >
                        ☕ {t('timer.break5m')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn tm-ctrl-btn"
                      onClick={() => {
                        loadTimer({
                          label: active.label,
                          icon: active.icon,
                          category: active.category,
                          minutes: Math.max(1, Math.round(active.totalSec / 60)),
                          pomodoro: active.pomodoro,
                          autoStart: true,
                        });
                      }}
                    >
                      ↻ {t('timer.repeat')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="tm-dial-controls">
                  <button
                    type="button"
                    className="btn primary tm-start-btn"
                    onClick={() => {
                      toggleTimer(active.id);
                      setNow(Date.now());
                      playSound('shopPop');
                      haptic('tap');
                    }}
                  >
                    {active.paused ? (active.started ? `▶ ${t('timer.resume')}` : `▶ ${t('timer.start')}`) : `⏸ ${t('timer.pause')}`}
                  </button>
                  <div className="tm-dial-subactions">
                    {active.started && (
                      <button
                        type="button"
                        className="btn tm-ctrl-btn tm-finish-btn"
                        onClick={() => {
                          finishTimer(active.id);
                          playSound('todoDone');
                          haptic('match');
                        }}
                      >
                        ✓ {t('timer.finishNow')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn tm-ctrl-btn"
                      onClick={() => {
                        if (active.started) {
                          setCancelledTimer({ ...active, remainingSec: remainingSecondsOf(active, Date.now()) });
                        }
                        cancelTimer(active.id);
                        playSound('shopPop');
                        haptic('tap');
                      }}
                    >
                      ✕ {t('timer.cancelTimer')}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Contextual Quick Presets */}
            <section className="tm-card tm-builder">
              <ViewTabs<TimerCategoryId>
                options={TIMER_CATEGORIES.map((cat) => ({
                  id: cat.id,
                  label: `${cat.icon} ${t(`timer.categories.${cat.id}`)}`,
                }))}
                value={activeCategory}
                ariaLabel={t('timer.categoriesLabel')}
                onChange={(cat) => {
                  setActiveCategory(cat);
                  playSound('shopPop');
                }}
              />

              <div className="tm-presets">
                {currentCategory.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="tm-preset"
                    onClick={() => {
                      loadTimer({
                        label: t(`timer.presets.${preset.id}`),
                        icon: preset.icon,
                        category: currentCategory.id,
                        minutes: preset.min,
                        pomodoro: preset.pomodoro,
                      });
                    }}
                  >
                    <div className="tm-preset-top">
                      <span className="tm-preset-ico" aria-hidden>
                        {preset.icon}
                      </span>
                      <span className="tm-preset-min">
                        {preset.min} {t('timer.minShort')}
                      </span>
                    </div>
                    <span className="tm-preset-name">{t(`timer.presets.${preset.id}`)}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>

        {cancelledTimer && !pendingReplace && !confirmClear && (
          <OverlayToast
            tone="info"
            onClose={() => setCancelledTimer(null)}
            action={
              <button
                className="btn"
                onClick={() => {
                  restoreActiveTimer(cancelledTimer);
                  setNow(Date.now());
                  setCancelledTimer(null);
                  playSound('shopPop');
                  haptic('tap');
                }}
              >
                {t('dashboard.undo')}
              </button>
            }
          >
            {t('timer.cancelledToast', { label: cancelledTimer.label })}
          </OverlayToast>
        )}
        {pendingReplace && active && (
          <ConfirmDialog
            title={t('timer.replaceTitle')}
            confirmLabel={t('timer.replaceConfirm')}
            onConfirm={() => {
              const next = pendingReplace;
              setPendingReplace(null);
              commitTimer(next);
            }}
            onClose={() => setPendingReplace(null)}
          >
            <p>{t('timer.replaceBody', { current: active.label, next: pendingReplace.label })}</p>
          </ConfirmDialog>
        )}
        {notice && !confirmClear && (
          <OverlayToast
            tone="info"
            portalTarget={historyRoot}
            onClose={() => setNotice(null)}
            action={
              <button
                className="btn"
                onClick={() => {
                  restoreTimerSession(notice);
                  setNotice(null);
                }}
              >
                {t('dashboard.undo')}
              </button>
            }
          >
            {t('timer.deleted')}
          </OverlayToast>
        )}
        {/* History on demand (DESIGN_SYSTEM §3 & §4: stays behind "Verlauf" button in a padded opaque dialog) */}
        {showHistory && !confirmClear && (
          <Modal label={t('timer.historyTitle')} onClose={() => setShowHistory(false)}>
            <div className="modal tm-history-modal" ref={setHistoryRoot}>
              <div className="tm-history-modal-head">
                <div>
                  <h2>{t('timer.historyTitle')}</h2>
                  <p className="tm-sub">
                    {t('timer.completedToday')}: {todayMinutes} {t('timer.minShort')}
                    {sessions.length > 0 && (
                      <>
                        {' · '}
                        {t('timer.totalStats', { count: sessions.length, minutes: totalMinutes })}
                      </>
                    )}
                  </p>
                </div>
                <div className="tm-history-actions">
                  {sessions.length > 0 && (
                    <button type="button" className="btn danger tm-clear-btn" onClick={() => setConfirmClear(true)}>
                      {t('timer.clearHistoryBtn')}
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setShowHistory(false)}>
                    <GlyphIcon glyph="✕" name="wappClose" />
                  </button>
                </div>
              </div>

              <div className="tm-history-modal-body">
                {sessions.length === 0 ? (
                  <div className="tm-list-empty">{t('timer.historyEmpty')}</div>
                ) : (
                  <ul className="tm-list">
                    {sessions.map((s) => (
                      <li key={s.id} className="tm-row">
                        <span className="tm-row-ico" aria-hidden>
                          {s.icon || '⏱️'}
                        </span>
                        <div className="tm-row-main">
                          <div className="tm-row-title">{s.subject}</div>
                          <div className="tm-meta">
                            {s.category && (
                              <>
                                <span>{t(`timer.categories.${s.category}`)}</span>
                                <span aria-hidden>·</span>
                              </>
                            )}
                            <span>
                              {s.minutes} {t('timer.minShort')}
                            </span>
                            <span aria-hidden>·</span>
                            <span>
                              {new Date(s.at).toLocaleDateString(language)} · {fmtTimeOfDay(s.at)}
                            </span>
                          </div>
                        </div>
                        <div className="tm-row-actions">
                          <button
                            type="button"
                            className="btn tm-row-btn"
                            title={t('timer.repeat')}
                            aria-label={t('timer.repeat')}
                            onClick={() => {
                              loadTimer({
                                label: s.subject,
                                icon: s.icon || '⏱️',
                                category: s.category,
                                minutes: s.minutes,
                              });
                            }}
                          >
                            ↻
                          </button>
                          <button
                            type="button"
                            className="btn tm-row-btn"
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                            onClick={() => {
                              deleteTimerSession(s.id);
                              setNotice(s);
                              haptic('tap');
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Modal>
        )}

        {confirmClear && (
          <ConfirmDialog
            title={t('timer.clearHistoryTitle')}
            confirmLabel={t('timer.clearHistoryBtn')}
            onConfirm={() => {
              clearTimerSessions();
              setNotice(null);
              haptic('tap');
              setConfirmClear(false);
              setShowHistory(false);
            }}
            onClose={() => setConfirmClear(false)}
          >
            <p>{t('timer.clearHistoryConfirm', { n: sessions.length })}</p>
          </ConfirmDialog>
        )}
      </div>
    </>
  );
}
