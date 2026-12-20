import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { ViewTabs } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  addTimer,
  cancelTimer,
  checkTimerCompletions,
  clearTimerSessions,
  deleteTimerSession,
  dismissTimer,
  extendTimer,
  finishTimer,
  fmtTimeOfDay,
  fmtTimerClock,
  localYmdOf,
  remainingSecondsOf,
  toggleTimer,
  useTimer,
  useTimerSettings,
} from './store';
import { TIMER_CATEGORIES, type TimerCategoryId } from './types';
import './timer.css';

const RING_R = 54;
const RING_C = 2 * Math.PI * RING_R;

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

/**
 * Tactile rotary time dial (DESIGN_SYSTEM §8):
 * Dragging around the dial updates the large time readout immediately with subtle minute detents;
 * keyboard arrows, ±1/±5 buttons, and direct numeric input offer accessible precision alternatives.
 */
function TimerDial({ minutes, onChange }: { minutes: number; onChange: (next: number) => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const lastMin = useRef(minutes);

  const clampedDial = Math.max(1, Math.min(60, minutes));
  const frac = clampedDial / 60;
  const angleRad = frac * Math.PI * 2 - Math.PI / 2;
  const knobX = DIAL_CENTER + Math.cos(angleRad) * DIAL_R;
  const knobY = DIAL_CENTER + Math.sin(angleRad) * DIAL_R;
  const dashOffset = DIAL_C * (1 - frac);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    const raw = Math.round((deg / 360) * 60);
    const next = raw === 0 ? 60 : Math.max(1, Math.min(60, raw));
    if (next !== lastMin.current) {
      lastMin.current = next;
      haptic('tap');
      onChange(next);
    }
  };

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    lastMin.current = minutes;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const onPointerEnd = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(180, minutes + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(1, minutes - 1));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      onChange(Math.min(180, minutes + 5));
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      onChange(Math.max(1, minutes - 5));
    }
  };

  return (
    <div className="tm-dial-wrap">
      <svg
        ref={svgRef}
        className="tm-dial-svg"
        viewBox="0 0 240 240"
        role="slider"
        tabIndex={0}
        aria-label={t('timer.dialLabel')}
        aria-valuemin={1}
        aria-valuemax={180}
        aria-valuenow={minutes}
        aria-valuetext={`${minutes} ${t('timer.minShort')}`}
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
        <circle
          className="tm-dial-arc"
          cx={DIAL_CENTER}
          cy={DIAL_CENTER}
          r={DIAL_R}
          strokeDasharray={DIAL_C}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
        />
        <g className="tm-dial-knob-group" transform={`translate(${knobX}, ${knobY})`}>
          <circle className="tm-dial-knob" r={13} />
          <circle className="tm-dial-knob-dot" r={4} />
        </g>
      </svg>
      <div className="tm-dial-readout" aria-hidden>
        <span className="tm-clock tm-dial-clock">{fmtTimerClock(minutes * 60)}</span>
        <span className="tm-dial-unit">
          {minutes} {t('timer.minShort')}
        </span>
      </div>
    </div>
  );
}

export function TimerModule({ onSettings }: { onSettings: () => void }) {
  useLanguage();
  const { activeTimers, sessions } = useTimer();
  const settings = useTimerSettings();

  const [activeCategory, setActiveCategory] = useSessionTab<TimerCategoryId>('timer', settings.defaultCategory);
  const [customLabel, setCustomLabel] = useState('');
  const [customMinutes, setCustomMinutes] = useState(15);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const hasRunning = activeTimers.some((item) => !item.done && !item.paused);

  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      checkTimerCompletions(ts);
    }, 500);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  const currentCategory = useMemo(() => TIMER_CATEGORIES.find((c) => c.id === activeCategory) ?? TIMER_CATEGORIES[0], [activeCategory]);

  const todayKey = localYmdOf(now);
  const todaySessions = useMemo(() => sessions.filter((s) => localYmdOf(s.at) === todayKey), [sessions, todayKey]);
  const todayMinutes = useMemo(() => todaySessions.reduce((sum, s) => sum + s.minutes, 0), [todaySessions]);
  const totalMinutes = useMemo(() => sessions.reduce((sum, s) => sum + s.minutes, 0), [sessions]);

  const handleCustomSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    const label = customLabel.trim() || `${t(`timer.categories.${currentCategory.id}`)}-${t('timer.defaultLabel')}`;
    addTimer({
      label,
      icon: currentCategory.icon,
      category: currentCategory.id,
      minutes: customMinutes,
      pomodoro: currentCategory.id === 'focus',
      autoStart: true,
    });
    setNow(Date.now());
    playSound('shopPop');
    haptic('tap');
    setCustomLabel('');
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
        <div className="tm-scroll">
          <div className="tm-split">
            {/* Left: Signature Rotary Time Dial + Precise Controls + Immediate Start */}
            <section className="tm-card tm-dial-card">
              <TimerDial minutes={customMinutes} onChange={setCustomMinutes} />

              <div className="tm-dial-steps" role="group" aria-label={t('timer.dialLabel')}>
                <button
                  type="button"
                  className="btn tm-step-pill"
                  onClick={() => {
                    haptic('tap');
                    setCustomMinutes((v) => Math.max(1, v - 5));
                  }}
                >
                  −5
                </button>
                <button
                  type="button"
                  className="btn tm-step-pill"
                  onClick={() => {
                    haptic('tap');
                    setCustomMinutes((v) => Math.max(1, v - 1));
                  }}
                >
                  −1
                </button>
                <input
                  className="tm-num-field"
                  type="number"
                  min={1}
                  max={180}
                  aria-label={t('timer.minShort')}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                />
                <button
                  type="button"
                  className="btn tm-step-pill"
                  onClick={() => {
                    haptic('tap');
                    setCustomMinutes((v) => Math.min(180, v + 1));
                  }}
                >
                  +1
                </button>
                <button
                  type="button"
                  className="btn tm-step-pill"
                  onClick={() => {
                    haptic('tap');
                    setCustomMinutes((v) => Math.min(180, v + 5));
                  }}
                >
                  +5
                </button>
              </div>

              <form className="tm-dial-form" onSubmit={handleCustomSubmit}>
                <input
                  className="tm-custom-input"
                  type="text"
                  maxLength={40}
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder={t('timer.customPlaceholder')}
                  autoComplete="off"
                />
                <button type="submit" className="btn primary tm-start-btn">
                  ▶ {t('timer.startTimerBtn')}
                </button>
              </form>
            </section>

            {/* Right: Running Countdowns + Contextual Frequent Presets */}
            <div className="tm-right-col">
              {activeTimers.length > 0 && (
                <section className={`tm-stage ${activeTimers.length === 1 ? 'is-single' : ''}`}>
                  {activeTimers.map((timer) => {
                    const rem = remainingSecondsOf(timer, now);
                    const frac = timer.totalSec > 0 ? Math.max(0, Math.min(1, rem / timer.totalSec)) : 0;
                    const offset = timer.done ? 0 : RING_C * (1 - frac);
                    return (
                      <article key={timer.id} className={`tm-card tm-timer-card ${timer.done ? 'is-done' : ''}`}>
                        <div className="tm-timer-top">
                          <div className="tm-timer-title">
                            <span aria-hidden>{timer.icon}</span>
                            <span>{timer.label}</span>
                          </div>
                          <span className="tm-cat-tag">{t(`timer.categories.${timer.category}`)}</span>
                        </div>

                        <div className="tm-active-body">
                          <div className="tm-ring-wrap compact">
                            <svg className="tm-ring" viewBox="0 0 132 132" aria-hidden>
                              <circle className="tm-ring-bg" cx="66" cy="66" r={RING_R} />
                              <circle
                                className="tm-ring-fg"
                                cx="66"
                                cy="66"
                                r={RING_R}
                                strokeDasharray={RING_C}
                                strokeDashoffset={offset}
                              />
                            </svg>
                            <div className="tm-ring-center">
                              <div className="tm-clock sm">{timer.done ? '✓' : fmtTimerClock(rem)}</div>
                              <div className="tm-ends">
                                {timer.done
                                  ? t('timer.done')
                                  : timer.paused
                                    ? timer.started
                                      ? t('timer.paused')
                                      : t('timer.ready')
                                    : t('timer.until', { time: fmtTimeOfDay(timer.endsAt ?? now) })}
                              </div>
                            </div>
                          </div>

                          <div className="tm-controls">
                            {timer.done ? (
                              <>
                                {timer.pomodoro && (
                                  <button
                                    type="button"
                                    className="btn primary tm-ctrl-btn"
                                    onClick={() => {
                                      dismissTimer(timer.id);
                                      addTimer({
                                        label: t('timer.presets.shortBreak'),
                                        icon: '☕',
                                        category: 'focus',
                                        minutes: 5,
                                        autoStart: true,
                                      });
                                      playSound('shopPop');
                                      haptic('tap');
                                    }}
                                  >
                                    ☕ {t('timer.break5m')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn tm-ctrl-btn ok"
                                  onClick={() => {
                                    dismissTimer(timer.id);
                                    playSound('shopPop');
                                    haptic('tap');
                                  }}
                                >
                                  {t('timer.dismiss')}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={`btn tm-ctrl-btn ${timer.paused ? 'primary' : ''}`}
                                  onClick={() => {
                                    toggleTimer(timer.id);
                                    setNow(Date.now());
                                    playSound('shopPop');
                                    haptic('tap');
                                  }}
                                >
                                  {timer.paused
                                    ? timer.started
                                      ? `▶ ${t('timer.resume')}`
                                      : `▶ ${t('timer.start')}`
                                    : `⏸ ${t('timer.pause')}`}
                                </button>
                                <button
                                  type="button"
                                  className="btn tm-ctrl-btn"
                                  onClick={() => {
                                    extendTimer(timer.id, 300);
                                    setNow(Date.now());
                                    playSound('shopPop');
                                    haptic('tap');
                                  }}
                                >
                                  +5m
                                </button>
                                <button
                                  type="button"
                                  className="btn tm-ctrl-btn"
                                  title={t('timer.finishNow')}
                                  aria-label={t('timer.finishNow')}
                                  onClick={() => {
                                    finishTimer(timer.id);
                                    playSound('todoDone');
                                    haptic('match');
                                  }}
                                >
                                  ✓
                                </button>
                                <button
                                  type="button"
                                  className="btn tm-ctrl-btn"
                                  title={t('common.cancel')}
                                  aria-label={t('common.cancel')}
                                  onClick={() => {
                                    cancelTimer(timer.id);
                                    haptic('tap');
                                  }}
                                >
                                  ×
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}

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
                        addTimer({
                          label: t(`timer.presets.${preset.id}`),
                          icon: preset.icon,
                          category: currentCategory.id,
                          minutes: preset.min,
                          pomodoro: preset.pomodoro,
                          autoStart: true,
                        });
                        setNow(Date.now());
                        playSound('shopPop');
                        haptic('tap');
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
        </div>

        {/* History on demand (DESIGN_SYSTEM §3 & §4: stays behind "Verlauf" button in a padded opaque dialog) */}
        {showHistory && (
          <Modal label={t('timer.historyTitle')} onClose={() => setShowHistory(false)}>
            <div className="modal tm-history-modal">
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
                    {sessions.slice(0, 30).map((s) => (
                      <li key={s.id} className="tm-row">
                        <span className="tm-row-ico" aria-hidden>
                          {s.icon || '⏱️'}
                        </span>
                        <div className="tm-row-main">
                          <div className="tm-row-title">{s.subject}</div>
                          <div className="tm-meta">
                            <span>{t(`timer.categories.${s.category}`)}</span>
                            <span aria-hidden>·</span>
                            <span>
                              {s.minutes} {t('timer.minShort')}
                            </span>
                            <span aria-hidden>·</span>
                            <span>{fmtTimeOfDay(s.at)}</span>
                          </div>
                        </div>
                        <div className="tm-row-actions">
                          <button
                            type="button"
                            className="btn tm-row-btn"
                            title={t('timer.repeat')}
                            aria-label={t('timer.repeat')}
                            onClick={() => {
                              addTimer({
                                label: s.subject,
                                icon: s.icon || '⏱️',
                                category: s.category,
                                minutes: s.minutes,
                                autoStart: true,
                              });
                              setNow(Date.now());
                              playSound('shopPop');
                              haptic('tap');
                              setShowHistory(false);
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
              haptic('tap');
              setConfirmClear(false);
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
