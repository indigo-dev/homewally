import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import {
  DEADLINE_META,
  filterStudyState,
  newCourse,
  newDeadline,
  totalCredits,
  upcomingDeadlines,
  useStudy,
  weeklyStudyMinutes,
  type StudyCourse,
  type StudyDeadline,
} from '../lib/study';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { CourseEditor, DeadlineEditor } from './StudyEditors';
import './study.css';

type StudyTab = 'schedule' | 'deadlines' | 'focus' | 'courses';
const SCHEDULE_DAYS = [1, 2, 3, 4, 5] as const;
const FOCUS_PRESETS = [25, 45, 60] as const;
const BREAK_PRESETS = [5, 15] as const;

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

function fmtMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m} min`;
}

function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudyModule() {
  const { state, settings, upsertCourse, removeCourse, upsertDeadline, removeDeadline, stepDeadlineProgress, logSession } = useStudy();
  const { memberById, selectedIds } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();

  const [tab, setTab] = useState<StudyTab>('schedule');
  const [editingCourse, setEditingCourse] = useState<{ course: StudyCourse; isNew: boolean } | null>(null);
  const [editingDl, setEditingDl] = useState<{ dl: StudyDeadline; isNew: boolean } | null>(null);

  // Pomodoro Focus Timer state
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [isBreak, setIsBreak] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [focusCourseId, setFocusCourseId] = useState<string>('');

  const activeMemberIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'study', selectedIds), [miniApps, selectedIds]);
  const defaultMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;
  const scoped = useMemo(() => filterStudyState(state, activeMemberIds), [state, activeMemberIds]);
  const courseById = useMemo(() => new Map(scoped.courses.map((c) => [c.id, c])), [scoped.courses]);

  const upcoming = useMemo(() => upcomingDeadlines(scoped.deadlines, today), [scoped.deadlines, today]);
  const completedDl = useMemo(() => scoped.deadlines.filter((d) => d.done), [scoped.deadlines]);
  const ects = useMemo(() => totalCredits(scoped.courses), [scoped.courses]);
  const weekMins = useMemo(() => weeklyStudyMinutes(scoped.sessions, today), [scoped.sessions, today]);
  const hasSaturday = useMemo(() => scoped.courses.some((c) => c.weekday === 6), [scoped.courses]);
  const visibleDays = hasSaturday ? ([1, 2, 3, 4, 5, 6] as const) : SCHEDULE_DAYS;

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSec((cur) => {
        if (cur <= 1) {
          setRunning(false);
          playSound('eventSaved');
          haptic('tap');
          if (!isBreak) logSession(focusMinutes, focusCourseId || undefined, defaultMemberId, today);
          return 0;
        }
        return cur - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, isBreak, focusMinutes, focusCourseId, defaultMemberId, logSession, today]);

  const selectPreset = (mins: number, breakMode: boolean) => {
    setRunning(false);
    setIsBreak(breakMode);
    setFocusMinutes(mins);
    setRemainingSec(mins * 60);
  };

  const nextDl = upcoming[0] ?? null;
  const ectsRatio = Math.min(1, settings.targetCredits > 0 ? ects / settings.targetCredits : 0);
  const ectsCirc = 2 * Math.PI * 30;
  const timerTotal = Math.max(1, focusMinutes * 60);
  const timerCirc = 2 * Math.PI * 86;
  const timerOffset = timerCirc * (1 - remainingSec / timerTotal);

  return (
    <div className="std-mod">
      <div className="std-toolbar">
        <div className="segmented" role="tablist">
          {(['schedule', 'deadlines', 'focus', 'courses'] as const).map((tb) => (
            <button
              key={tb}
              type="button"
              role="tab"
              aria-selected={tab === tb}
              className={tab === tb ? 'active' : ''}
              onClick={() => setTab(tb)}
            >
              {t(`study.tabs.${tb}`)}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        <button
          type="button"
          className="btn"
          onClick={() => {
            haptic('tap');
            setEditingDl({ dl: newDeadline(today, defaultMemberId), isNew: true });
          }}
        >
          {t('study.addDeadlineBtn')}
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditingCourse({ course: newCourse(Math.min(5, Math.max(1, today.getDay())), defaultMemberId), isNew: true });
          }}
        >
          {t('study.addCourseBtn')}
        </button>
      </div>

      <div className="std-scroll">
        {/* Top Study Cockpit */}
        <div className="std-cockpit">
          <div className="std-kpi-card std-ects-card">
            <svg className="std-ring" width="74" height="74" viewBox="0 0 74 74" aria-hidden>
              <circle className="std-ring-bg" cx="37" cy="37" r="30" />
              <circle
                className="std-ring-fg"
                cx="37"
                cy="37"
                r="30"
                strokeDasharray={ectsCirc}
                strokeDashoffset={ectsCirc * (1 - ectsRatio)}
              />
              <text x="37" y="41" textAnchor="middle" className="std-ring-txt">
                {ects}
              </text>
            </svg>
            <div className="std-kpi-meta">
              <span className="std-kicker">{settings.termName}</span>
              <strong>
                {ects} / {settings.targetCredits} ECTS
              </strong>
              <span className="muted small">{t(`study.termTypes.${settings.termType}`)}</span>
            </div>
          </div>

          <div className="std-kpi-card">
            <span className="std-kicker">{t('study.nextDeadline')}</span>
            {nextDl ? (
              <>
                <strong className="std-kpi-title">
                  {DEADLINE_META[nextDl.kind].icon} {nextDl.title}
                </strong>
                <span className="muted small">
                  {fmt(parseYmd(nextDl.date), { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                  {daysUntil(today, nextDl.date) === 0
                    ? t('common.today')
                    : daysUntil(today, nextDl.date) === 1
                      ? t('common.tomorrow')
                      : t('dashboard.inDays', { n: daysUntil(today, nextDl.date) })}
                </span>
              </>
            ) : (
              <span className="muted small">{t('study.noDeadlines')}</span>
            )}
          </div>

          <div className="std-kpi-card">
            <span className="std-kicker">{t('study.focusWeek')}</span>
            <strong className="std-kpi-big">{fmtMinutes(weekMins)}</strong>
            <button type="button" className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setTab('focus')}>
              ⏱ {t('study.openFocusBtn')}
            </button>
          </div>
        </div>

        {/* Tab 1: Semester / Trimester Schedule */}
        {tab === 'schedule' && (
          <>
            {scoped.courses.length === 0 ? (
              <div className="std-empty">
                <div className="std-empty-orb" aria-hidden>
                  🎓
                </div>
                <h3>{t('study.emptyTitle')}</h3>
                <p className="muted">{t('study.emptyHint')}</p>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setEditingCourse({ course: newCourse(1, defaultMemberId), isNew: true })}
                >
                  {t('study.addCourseBtn')}
                </button>
              </div>
            ) : (
              <div className="std-week-grid">
                {visibleDays.map((wd) => {
                  const dayCourses = scoped.courses.filter((c) => c.weekday === wd).sort((a, b) => a.start.localeCompare(b.start));
                  const isToday = today.getDay() === wd;
                  return (
                    <section key={wd} className={`std-day-col ${isToday ? 'today' : ''}`}>
                      <header className="std-day-head">
                        <span>{t(`meds.weekdays.d${wd}`)}</span>
                        <span className="muted small">{dayCourses.length}</span>
                      </header>
                      <div className="std-day-list">
                        {dayCourses.length === 0 ? (
                          <span className="muted small std-free">{t('study.freeDay')}</span>
                        ) : (
                          dayCourses.map((c) => {
                            const member = c.memberId ? memberById.get(c.memberId) : undefined;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                className="std-course-tile"
                                style={{ '--c-col': c.color } as CSSProperties}
                                onClick={() => setEditingCourse({ course: c, isNew: false })}
                              >
                                <div className="std-course-top">
                                  <span className="std-time-pill">
                                    {c.start}–{c.end}
                                  </span>
                                  <span className="std-kind-tag">{t(`study.courseShort.${c.kind}`)}</span>
                                </div>
                                <strong>{c.title}</strong>
                                <div className="std-course-meta">
                                  {c.room && <span className="muted small">📍 {c.room}</span>}
                                  {c.credits && <span className="muted small">{c.credits} ECTS</span>}
                                  {member && <Avatar member={member} size={18} ring={false} />}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Tab 2: Exams & Papers */}
        {tab === 'deadlines' && (
          <div className="std-dl-wrap">
            {upcoming.length === 0 ? (
              <div className="std-empty">
                <div className="std-empty-orb" aria-hidden>
                  📝
                </div>
                <h3>{t('study.noDeadlines')}</h3>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setEditingDl({ dl: newDeadline(today, defaultMemberId), isNew: true })}
                >
                  {t('study.addDeadlineBtn')}
                </button>
              </div>
            ) : (
              <div className="std-dl-grid">
                {upcoming.map((dl) => {
                  const date = parseYmd(dl.date);
                  const days = daysUntil(today, dl.date);
                  const course = dl.courseId ? courseById.get(dl.courseId) : undefined;
                  const member = dl.memberId ? memberById.get(dl.memberId) : undefined;
                  const meta = DEADLINE_META[dl.kind];
                  const urgent = days <= 5;
                  return (
                    <article
                      key={dl.id}
                      className={`std-dl-card ${urgent ? 'urgent' : ''}`}
                      style={{ '--dl-c': course?.color ?? meta.color } as CSSProperties}
                    >
                      <div className="std-cal-leaf" aria-hidden>
                        <span className="std-cal-mon">{fmt(date, { month: 'short' })}</span>
                        <strong>{date.getDate()}</strong>
                      </div>
                      <div className="std-dl-main">
                        <div className="std-dl-top">
                          <strong>
                            {meta.icon} {dl.title}
                          </strong>
                          <span className={`std-cd-badge ${urgent ? 'urgent' : ''}`}>
                            {days === 0 ? t('common.today') : days === 1 ? t('common.tomorrow') : t('dashboard.inDays', { n: days })}
                          </span>
                        </div>
                        <div className="std-dl-sub">
                          {course && <span className="std-course-pill">{course.short}</span>}
                          {dl.time && <span className="muted small">🕒 {dl.time}</span>}
                          {member && <Avatar member={member} size={18} ring={false} />}
                        </div>
                        <button
                          type="button"
                          className="std-prog-btn"
                          title={t('study.stepProgressHint')}
                          onClick={() => {
                            stepDeadlineProgress(dl.id);
                            playSound('todoDone');
                            haptic('tap');
                          }}
                        >
                          <span className="std-prog-track" aria-hidden>
                            <i style={{ width: `${dl.progress}%` }} />
                          </span>
                          <span>{dl.progress} %</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t('common.edit')}
                        onClick={() => setEditingDl({ dl, isNew: false })}
                      >
                        <GlyphIcon glyph="✎" name="edit" />
                      </button>
                    </article>
                  );
                })}
              </div>
            )}

            {completedDl.length > 0 && (
              <section className="std-card">
                <h3>
                  ✓ {t('study.completedTitle')} ({completedDl.length})
                </h3>
                <div className="std-done-list">
                  {completedDl.map((dl) => (
                    <button key={dl.id} type="button" className="chip small" onClick={() => setEditingDl({ dl, isNew: false })}>
                      ✓ {dl.title}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Tab 3: Pomodoro Focus Timer */}
        {tab === 'focus' && (
          <section className="std-card std-focus-card">
            <div className="std-focus-ring">
              <svg className={`std-timer-svg ${isBreak ? 'break' : ''}`} width="210" height="210" viewBox="0 0 210 210" aria-hidden>
                <circle className="std-ring-bg" cx="105" cy="105" r="86" strokeWidth="10" />
                <circle
                  className="std-ring-fg"
                  cx="105"
                  cy="105"
                  r="86"
                  strokeWidth="10"
                  strokeDasharray={timerCirc}
                  strokeDashoffset={timerOffset}
                />
                <text x="105" y="114" textAnchor="middle" className="std-timer-txt">
                  {fmtClock(remainingSec)}
                </text>
                <text x="105" y="138" textAnchor="middle" className="std-timer-sub">
                  {isBreak ? t('study.breakMode') : t('study.focusMode')}
                </text>
              </svg>
            </div>

            <div className="std-focus-panel">
              <div className="std-focus-presets">
                {FOCUS_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${!isBreak && focusMinutes === m ? 'on' : ''}`}
                    onClick={() => selectPreset(m, false)}
                  >
                    🎯 {m} min
                  </button>
                ))}
                {BREAK_PRESETS.map((m) => (
                  <button
                    key={`b-${m}`}
                    type="button"
                    className={`chip ${isBreak && focusMinutes === m ? 'on' : ''}`}
                    onClick={() => selectPreset(m, true)}
                  >
                    ☕ {m} min
                  </button>
                ))}
              </div>

              {scoped.courses.length > 0 && !isBreak && (
                <div className="std-pill-row std-focus-courses">
                  <button type="button" className={`chip small ${focusCourseId === '' ? 'on' : ''}`} onClick={() => setFocusCourseId('')}>
                    {t('study.focusGeneral')}
                  </button>
                  {scoped.courses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`chip small ${focusCourseId === c.id ? 'on' : ''}`}
                      style={{ borderColor: focusCourseId === c.id ? c.color : undefined }}
                      onClick={() => setFocusCourseId(c.id)}
                    >
                      {c.short}
                    </button>
                  ))}
                </div>
              )}

              <div className="std-focus-actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    if (remainingSec === 0) setRemainingSec(focusMinutes * 60);
                    setRunning((r) => !r);
                    haptic('tap');
                  }}
                >
                  {running ? `⏸ ${t('meds.pause')}` : `▶ ${t('study.startTimer')}`}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setRunning(false);
                    setRemainingSec(focusMinutes * 60);
                  }}
                >
                  ↺ {t('common.reset')}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Tab 4: Courses & ECTS */}
        {tab === 'courses' &&
          (scoped.courses.length === 0 ? (
            <div className="std-empty">
              <div className="std-empty-orb" aria-hidden>
                🎓
              </div>
              <h3>{t('study.emptyTitle')}</h3>
              <p className="muted">{t('study.emptyHint')}</p>
              <button
                type="button"
                className="btn primary"
                onClick={() =>
                  setEditingCourse({ course: newCourse(Math.min(5, Math.max(1, today.getDay())), defaultMemberId), isNew: true })
                }
              >
                {t('study.addCourseBtn')}
              </button>
            </div>
          ) : (
            <div className="std-courses-grid">
              {scoped.courses.map((c) => {
                const member = c.memberId ? memberById.get(c.memberId) : undefined;
                const wdKey = (['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const)[c.weekday] ?? 'd1';
                return (
                  <article key={c.id} className="std-course-card" style={{ '--c-col': c.color } as CSSProperties}>
                    <div className="std-cc-head">
                      <span className="std-cc-badge">{c.short}</span>
                      <div className="std-cc-title">
                        <strong>{c.title}</strong>
                        <span className="muted small">
                          {t(`study.courseKinds.${c.kind}`)} · {t(`meds.weekdays.${wdKey}`)} {c.start}–{c.end}
                        </span>
                      </div>
                      {member && <Avatar member={member} size={26} ring={false} />}
                    </div>
                    <div className="std-cc-meta">
                      {c.room && <span className="std-badge">📍 {c.room}</span>}
                      {c.credits && <span className="std-badge">{c.credits} ECTS</span>}
                      {c.lecturer && <span className="muted small">{c.lecturer}</span>}
                    </div>
                    <div className="std-cc-foot">
                      <button type="button" className="btn small" onClick={() => setEditingCourse({ course: c, isNew: false })}>
                        {t('common.edit')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ))}
      </div>

      {editingCourse && (
        <CourseEditor
          initial={editingCourse.course}
          isNew={editingCourse.isNew}
          onSave={(c) => {
            upsertCourse(c);
            playSound('eventSaved');
            haptic('tap');
            setEditingCourse(null);
          }}
          onDelete={
            editingCourse.isNew
              ? undefined
              : () => {
                  removeCourse(editingCourse.course.id);
                  setEditingCourse(null);
                }
          }
          onClose={() => setEditingCourse(null)}
        />
      )}

      {editingDl && (
        <DeadlineEditor
          initial={editingDl.dl}
          isNew={editingDl.isNew}
          courses={scoped.courses}
          onSave={(d) => {
            upsertDeadline(d);
            playSound('eventSaved');
            haptic('tap');
            setEditingDl(null);
          }}
          onDelete={
            editingDl.isNew
              ? undefined
              : () => {
                  removeDeadline(editingDl.dl.id);
                  setEditingDl(null);
                }
          }
          onClose={() => setEditingDl(null)}
        />
      )}
    </div>
  );
}
