import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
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

const RING_R = 66;
const RING_C = 2 * Math.PI * RING_R;

export function TimerModule() {
  useLanguage();
  const { activeTimers, sessions } = useTimer();
  const settings = useTimerSettings();

  const [activeCategory, setActiveCategory] = useState<TimerCategoryId>(settings.defaultCategory);
  const [customLabel, setCustomLabel] = useState('');
  const [customMinutes, setCustomMinutes] = useState(15);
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
    });
    playSound('shopPop');
    haptic('tap');
    setCustomLabel('');
  };

  return (
    <div className="tm-mod">
      <div className="tm-scroll">
        <div className="tm-stack">
          {/* 1. Centered Timer Spotlight */}
          <section className={`tm-stage ${activeTimers.length === 0 ? 'is-empty' : activeTimers.length === 1 ? 'is-single' : ''}`}>
            {activeTimers.length === 0 ? (
              <div className="tm-hero-empty">
                <span className="tm-hero-orb" aria-hidden>
                  ⏱️
                </span>
                <h2>{t('timer.emptyTitle')}</h2>
                <p>{t('timer.emptyHint')}</p>
              </div>
            ) : (
              activeTimers.map((timer) => {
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

                    <div className="tm-ring-wrap">
                      <svg className="tm-ring" viewBox="0 0 160 160" aria-hidden>
                        <circle className="tm-ring-bg" cx="80" cy="80" r={RING_R} />
                        <circle className="tm-ring-fg" cx="80" cy="80" r={RING_R} strokeDasharray={RING_C} strokeDashoffset={offset} />
                      </svg>
                      <div className="tm-ring-center">
                        <div className="tm-clock">{timer.done ? '✓' : fmtTimerClock(rem)}</div>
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
                            {timer.paused ? (timer.started ? `▶ ${t('timer.resume')}` : `▶ ${t('timer.start')}`) : `⏸ ${t('timer.pause')}`}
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
                  </article>
                );
              })
            )}
          </section>

          {/* 2. Categories & Quick-Start Builder */}
          <section className="tm-card tm-builder">
            <div className="tm-cats" role="tablist" aria-label={t('timer.categoriesLabel')}>
              {TIMER_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat.id}
                  className={`chip ${activeCategory === cat.id ? 'on' : ''}`}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    playSound('shopPop');
                  }}
                >
                  <span aria-hidden>{cat.icon}</span>
                  <span>{t(`timer.categories.${cat.id}`)}</span>
                </button>
              ))}
            </div>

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
                    });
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

            <form className="tm-custom" onSubmit={handleCustomSubmit}>
              <input
                className="tm-custom-input"
                type="text"
                maxLength={40}
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder={t('timer.customPlaceholder')}
                autoComplete="off"
              />
              <div className="tm-min-box">
                <button type="button" className="tm-step" aria-label="-5" onClick={() => setCustomMinutes((v) => Math.max(1, v - 5))}>
                  −
                </button>
                <input
                  className="tm-num"
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                />
                <span className="tm-unit">{t('timer.minShort')}</span>
                <button type="button" className="tm-step" aria-label="+5" onClick={() => setCustomMinutes((v) => Math.min(180, v + 5))}>
                  +
                </button>
              </div>
              <button type="submit" className="btn primary">
                {t('common.add')}
              </button>
            </form>
          </section>

          {/* 3. History & Statistics */}
          <section className="tm-card tm-history">
            <div className="tm-history-head">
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
                <span className="tm-badge">
                  {todayMinutes} {t('timer.minShort')}
                </span>
                {sessions.length > 0 && (
                  <button type="button" className="btn tm-clear-btn" onClick={() => setConfirmClear(true)}>
                    {t('timer.clearHistoryBtn')}
                  </button>
                )}
              </div>
            </div>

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
                          });
                          playSound('shopPop');
                          haptic('tap');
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
          </section>
        </div>
      </div>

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
  );
}
