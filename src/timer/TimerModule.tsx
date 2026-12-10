import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { scopedMiniAppMembers, useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import {
  addTimer,
  cancelTimer,
  checkTimerCompletions,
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
  const { members } = useStore();
  const miniApps = useMiniApps();
  const scopedMembers = useMemo(() => scopedMiniAppMembers(miniApps, 'timer', members), [members, miniApps]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const { activeTimers, sessions } = useTimer();
  const settings = useTimerSettings();

  const [activeCategory, setActiveCategory] = useState<TimerCategoryId>(settings.defaultCategory);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [filterMemberId, setFilterMemberId] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [customMinutes, setCustomMinutes] = useState(15);
  const [now, setNow] = useState(() => Date.now());

  const hasRunning = activeTimers.some((item) => !item.done && !item.paused);

  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      checkTimerCompletions(ts, (mId) => memberById.get(mId)?.name);
    }, 500);
    return () => window.clearInterval(id);
  }, [hasRunning, memberById]);

  const currentCategory = useMemo(() => TIMER_CATEGORIES.find((c) => c.id === activeCategory) ?? TIMER_CATEGORIES[0], [activeCategory]);

  const todayKey = localYmdOf(now);
  const todaySessions = useMemo(() => sessions.filter((s) => localYmdOf(s.at) === todayKey), [sessions, todayKey]);
  const todayMinutes = useMemo(() => todaySessions.reduce((sum, s) => sum + s.minutes, 0), [todaySessions]);

  const minsByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of todaySessions) {
      if (!s.memberId) continue;
      map.set(s.memberId, (map.get(s.memberId) ?? 0) + s.minutes);
    }
    return map;
  }, [todaySessions]);

  const filteredSessions = useMemo(
    () => (filterMemberId ? sessions.filter((s) => s.memberId === filterMemberId) : sessions),
    [sessions, filterMemberId],
  );

  const handleCustomSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    const label = customLabel.trim() || `${t(`timer.categories.${currentCategory.id}`)}-${t('timer.defaultLabel')}`;
    addTimer({
      label,
      icon: currentCategory.icon,
      category: currentCategory.id,
      memberId: selectedMemberId,
      minutes: customMinutes,
      pomodoro: currentCategory.id === 'focus',
    });
    playSound('shopPop');
    haptic('tap');
    setCustomLabel('');
  };

  return (
    <div className="tm-mod">
      <div className="tm-shell">
        <section className="tm-main">
          {/* Running / ready / finished timers stage */}
          <div className={`tm-stage ${activeTimers.length === 0 ? 'is-empty' : activeTimers.length === 1 ? 'is-single' : ''}`}>
            {activeTimers.length === 0 ? (
              <div className="tm-hero-empty">
                <span className="tm-hero-orb" aria-hidden>
                  ⏱️
                </span>
                <div>
                  <h2>{t('timer.emptyTitle')}</h2>
                  <p>{t('timer.emptyHint')}</p>
                </div>
              </div>
            ) : (
              activeTimers.map((timer) => {
                const member = timer.memberId ? memberById.get(timer.memberId) : undefined;
                const rem = remainingSecondsOf(timer, now);
                const frac = timer.totalSec > 0 ? Math.max(0, Math.min(1, rem / timer.totalSec)) : 0;
                const offset = timer.done ? 0 : RING_C * (1 - frac);
                return (
                  <article
                    key={timer.id}
                    className={`tm-card tm-timer-card ${timer.done ? 'is-done' : ''}`}
                    style={member ? ({ '--t-color': member.color } as CSSProperties) : undefined}
                  >
                    <div className="tm-timer-top">
                      <div className="tm-timer-title">
                        <span aria-hidden>{timer.icon}</span>
                        <span>{timer.label}</span>
                      </div>
                      {member && (
                        <span className="tm-who-tag">
                          <Avatar member={member} size={20} ring={false} />
                          <span>{member.name}</span>
                        </span>
                      )}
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
                                  memberId: timer.memberId,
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
                              finishTimer(timer.id, member?.name);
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
          </div>

          {/* Quick-Start Builder */}
          <section className="tm-card tm-builder">
            <div className="tm-builder-head">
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

              {scopedMembers.length > 0 && (
                <div className="tm-who">
                  <button
                    type="button"
                    className={`chip tm-who-chip ${selectedMemberId === '' ? 'on' : ''}`}
                    onClick={() => {
                      setSelectedMemberId('');
                      playSound('shopPop');
                    }}
                  >
                    <span aria-hidden>👨‍👩‍👧</span>
                    <span>{t('timer.family')}</span>
                  </button>
                  {scopedMembers.map((mem) => (
                    <button
                      key={mem.id}
                      type="button"
                      className={`chip tm-who-chip ${selectedMemberId === mem.id ? 'on' : ''}`}
                      style={{ '--m-color': mem.color } as CSSProperties}
                      onClick={() => {
                        setSelectedMemberId((cur) => (cur === mem.id ? '' : mem.id));
                        playSound('shopPop');
                      }}
                    >
                      <Avatar member={mem} size={22} ring={false} />
                      <span>{mem.name}</span>
                    </button>
                  ))}
                </div>
              )}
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
                      memberId: selectedMemberId,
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
        </section>

        {/* Family Stats & History */}
        <aside className="tm-card tm-side">
          <div className="tm-side-head">
            <div>
              <h2>{t('timer.historyTitle')}</h2>
              <p className="tm-sub">{t('timer.completedToday')}</p>
            </div>
            <span className="tm-badge">
              {todayMinutes} {t('timer.minShort')}
            </span>
          </div>

          {minsByMember.size > 0 && (
            <div className="tm-member-stats">
              {scopedMembers.map((mem) => {
                const mins = minsByMember.get(mem.id);
                if (!mins) return null;
                return (
                  <span key={mem.id} className="tm-stat-pill" style={{ '--m-color': mem.color } as CSSProperties}>
                    <Avatar member={mem} size={20} ring={false} />
                    <span>
                      {mem.name} · {mins}m
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {scopedMembers.length > 0 && sessions.length > 0 && (
            <div className="tm-filter">
              <button type="button" className={`chip ${filterMemberId === '' ? 'on' : ''}`} onClick={() => setFilterMemberId('')}>
                {t('common.all')}
              </button>
              {scopedMembers
                .filter((mem) => sessions.some((s) => s.memberId === mem.id))
                .map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    className={`chip tm-who-chip ${filterMemberId === mem.id ? 'on' : ''}`}
                    style={{ '--m-color': mem.color } as CSSProperties}
                    onClick={() => setFilterMemberId((cur) => (cur === mem.id ? '' : mem.id))}
                  >
                    <Avatar member={mem} size={20} ring={false} />
                    <span>{mem.name}</span>
                  </button>
                ))}
            </div>
          )}

          {filteredSessions.length === 0 ? (
            <div className="tm-list-empty">{t('timer.historyEmpty')}</div>
          ) : (
            <ul className="tm-list">
              {filteredSessions.slice(0, 25).map((s) => {
                const mem = s.memberId ? memberById.get(s.memberId) : undefined;
                return (
                  <li key={s.id} className="tm-row" style={mem ? ({ '--m-color': mem.color } as CSSProperties) : undefined}>
                    <span className="tm-row-ico" aria-hidden>
                      {s.icon || '⏱️'}
                    </span>
                    <div className="tm-row-main">
                      <div className="tm-row-title">{s.subject}</div>
                      <div className="tm-meta">
                        {mem ? (
                          <>
                            <Avatar member={mem} size={18} ring={false} />
                            <span>{mem.name} ·</span>
                          </>
                        ) : s.who ? (
                          <span>{s.who} ·</span>
                        ) : null}
                        <span>
                          {s.minutes} {t('timer.minShort')} · {fmtTimeOfDay(s.at)}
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
                          addTimer({
                            label: s.subject,
                            icon: s.icon || '⏱️',
                            category: s.category,
                            memberId: s.memberId,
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
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
