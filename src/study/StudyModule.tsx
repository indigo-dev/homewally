import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { IcsImportModal } from '../components/IcsImportModal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { parseStudyIcs } from '../lib/academicIcs';
import { useMinute, useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay, startOfWeek } from '../lib/dates';
import { proxyOf } from '../lib/events';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  DEADLINE_META,
  computeLiveCourseStatus,
  computeTermProgress,
  computeWeeklySws,
  courseOccursOnDate,
  defaultStudyFeature,
  filterStudyState,
  isoWeekNumber,
  newCourse,
  newDeadline,
  parseStudyYmd,
  totalCredits,
  upcomingDeadlines,
  useStudy,
  visibleStudyFeatures,
  weeklyStudyMinutes,
  type StudyCourse,
  type StudyDeadline,
  type StudyFeatureId,
  type StudySettings,
} from '../lib/study';
import type { Member } from '../types';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { CourseEditor, DeadlineEditor } from './StudyEditors';
import './study.css';

const FOCUS_PRESETS = [25, 45, 60] as const;
const BREAK_PRESETS = [5, 15] as const;

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseStudyYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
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

function fmtHm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtTermDate(ymd: string): string {
  return fmt(parseStudyYmd(ymd), { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtDurationShort(mins: number): string {
  if (mins < 60) return t('study.inMin', { n: mins });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? t('study.inHoursMin', { h, m }) : t('study.inHours', { h });
}

/**
 * Plan-only view that subscribes narrowly to `useMinute()` so live time,
 * active/next course highlighting, and semester progress stay up to date
 * without re-rendering sibling tabs.
 */
function StudyPlanView({
  courses,
  settings,
  memberById,
  onEditCourse,
  onAddCourseForDay,
}: {
  courses: StudyCourse[];
  settings: StudySettings;
  memberById: Map<string, Member>;
  onEditCourse: (c: StudyCourse) => void;
  onAddCourseForDay: (weekday: number, ymd: string) => void;
}) {
  const now = useMinute();
  const today = useMemo(() => startOfDay(now), [now]);
  const todayYmd = dayKey(today);
  const todayWeekStart = useMemo(() => startOfWeek(today, 1), [today]);

  const termStartWeek = useMemo(() => startOfWeek(parseStudyYmd(settings.termStart), 1), [settings.termStart]);
  const termEndWeek = useMemo(() => startOfWeek(parseStudyYmd(settings.termEnd), 1), [settings.termEnd]);

  const minWeekStart = termStartWeek.getTime() < todayWeekStart.getTime() ? termStartWeek : todayWeekStart;
  const maxWeekStart = termEndWeek.getTime() > todayWeekStart.getTime() ? termEndWeek : todayWeekStart;

  const [weekOffset, setWeekOffset] = useState(0);

  const displayedWeekStart = useMemo(() => {
    const candidate = addDays(todayWeekStart, weekOffset * 7);
    if (candidate.getTime() < minWeekStart.getTime()) return minWeekStart;
    if (candidate.getTime() > maxWeekStart.getTime()) return maxWeekStart;
    return candidate;
  }, [todayWeekStart, weekOffset, minWeekStart, maxWeekStart]);

  const isCurrentWeek = displayedWeekStart.getTime() === todayWeekStart.getTime();
  const canPrev = displayedWeekStart.getTime() > minWeekStart.getTime();
  const canNext = displayedWeekStart.getTime() < maxWeekStart.getTime();

  const bounds = useMemo(() => ({ termStart: settings.termStart, termEnd: settings.termEnd }), [settings.termStart, settings.termEnd]);

  const termProg = useMemo(() => computeTermProgress(settings, today), [settings, today]);
  const ects = useMemo(() => totalCredits(courses), [courses]);
  const weekSws = useMemo(() => computeWeeklySws(courses, displayedWeekStart, bounds), [courses, displayedWeekStart, bounds]);

  // Courses occurring on today's exact calendar date for live status
  const todayCourses = useMemo(
    () => courses.filter((c) => courseOccursOnDate(c, todayYmd, today.getDay(), bounds)).sort((a, b) => a.start.localeCompare(b.start)),
    [courses, todayYmd, today, bounds],
  );
  const live = useMemo(() => computeLiveCourseStatus(todayCourses, now), [todayCourses, now]);

  // Build displayed Mon..Sun days, showing Mon-Fri by default and adding Sat/Sun when needed
  const allWeekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(displayedWeekStart, i);
        const ymd = dayKey(date);
        const wd = date.getDay();
        const items = courses.filter((c) => courseOccursOnDate(c, ymd, wd, bounds)).sort((a, b) => a.start.localeCompare(b.start));
        return { date, ymd, wd, isToday: ymd === todayYmd, items };
      }),
    [displayedWeekStart, courses, bounds, todayYmd],
  );

  const showSat = useMemo(
    () => allWeekDays[5].items.length > 0 || courses.some((c) => c.scheduleMode !== 'dates' && c.weekday === 6),
    [allWeekDays, courses],
  );
  const showSun = useMemo(() => allWeekDays[6].items.length > 0, [allWeekDays]);

  const visibleDays = useMemo(
    () => allWeekDays.filter((_, idx) => idx < 5 || (idx === 5 && showSat) || (idx === 6 && showSun)),
    [allWeekDays, showSat, showSun],
  );

  const ringCirc = 2 * Math.PI * 30;
  const ectsRatio = Math.min(1, settings.targetCredits > 0 ? ects / settings.targetCredits : 0);
  const termRatio = termProg.pct / 100;

  const weekEnd = addDays(displayedWeekStart, visibleDays.length - 1);
  const kw = isoWeekNumber(displayedWeekStart);

  return (
    <>
      {/* Plan-only Info Tiles: Term Progress, ECTS, SWS */}
      <div className="std-cockpit">
        {/* 1. Semester Progress (Start, End & % Ring Chart) */}
        <div className="std-kpi-card std-ring-card">
          <svg className="std-ring" width="74" height="74" viewBox="0 0 74 74" aria-hidden>
            <circle className="std-ring-bg" cx="37" cy="37" r="30" />
            <circle
              className={`std-ring-fg ${termProg.status === 'after' ? 'done' : ''}`}
              cx="37"
              cy="37"
              r="30"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringCirc * (1 - termRatio)}
            />
            <text x="37" y="42" textAnchor="middle" className="std-ring-txt">
              {termProg.pct}%
            </text>
          </svg>
          <div className="std-kpi-meta">
            <span className="std-kicker">{settings.termName}</span>
            <strong className="std-term-dates">
              {fmtTermDate(settings.termStart)} – {fmtTermDate(settings.termEnd)}
            </strong>
            <span className="muted small">
              {termProg.status === 'active'
                ? t('study.termActiveMeta', { week: termProg.currentWeek, total: termProg.totalWeeks, days: termProg.remainingDays })
                : termProg.status === 'before'
                  ? t('study.termBeforeMeta', { days: termProg.daysUntilStart })
                  : t('study.termAfterMeta')}
            </span>
          </div>
        </div>

        {/* 2. ECTS */}
        <div className="std-kpi-card std-ring-card">
          <svg className="std-ring" width="74" height="74" viewBox="0 0 74 74" aria-hidden>
            <circle className="std-ring-bg" cx="37" cy="37" r="30" />
            <circle
              className="std-ring-fg"
              cx="37"
              cy="37"
              r="30"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringCirc * (1 - ectsRatio)}
            />
            <text x="37" y="42" textAnchor="middle" className="std-ring-txt">
              {ects}
            </text>
          </svg>
          <div className="std-kpi-meta">
            <span className="std-kicker">{t(`study.termTypes.${settings.termType}`)}</span>
            <strong>
              {ects} / {settings.targetCredits} ECTS
            </strong>
            <span className="muted small">{t('study.coursesCount', { n: courses.length })}</span>
          </div>
        </div>

        {/* 3. Semesterwochenstunden (SWS) */}
        <div className="std-kpi-card">
          <span className="std-kicker">{t('study.swsTitle')}</span>
          <div className="std-sws-row">
            <strong className="std-kpi-big">{weekSws.sws}</strong>
            <span className="std-sws-unit">SWS</span>
          </div>
          <span className="muted small">
            {t('study.swsWeekSummary', {
              count: weekSws.count,
              hours: (weekSws.minutes / 60).toFixed(1).replace(/\.0$/, ''),
            })}
          </span>
        </div>
      </div>

      {/* Live Now / Next Status Strip */}
      <div className={`std-live-bar ${live.current ? 'is-active' : live.next ? 'is-upcoming' : ''}`}>
        <div className="std-live-clock">
          <span className="std-live-time">🕒 {fmtHm(now)}</span>
          <span className="std-live-date">{fmt(today, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
        </div>

        <div className="std-live-status">
          {live.current ? (
            <>
              <span className="std-live-badge now">● {t('study.nowActive')}</span>
              <strong>{live.current.course.title}</strong>
              <span className="muted small">
                {live.current.course.start}–{live.current.course.end}
                {live.current.course.room ? ` · 📍 ${live.current.course.room}` : ''} ·{' '}
                {t('study.remainingMin', { n: live.current.remainingMin })}
              </span>
            </>
          ) : live.next ? (
            <>
              <span className="std-live-badge next">→ {t('study.upNext')}</span>
              <strong>{live.next.course.title}</strong>
              <span className="muted small">
                {live.next.course.start} ({fmtDurationShort(live.next.startsInMin)})
                {live.next.course.room ? ` · 📍 ${live.next.course.room}` : ''}
              </span>
            </>
          ) : (
            <span className="muted small">{todayCourses.length > 0 ? t('study.doneForToday') : t('study.noClassesToday')}</span>
          )}
        </div>
      </div>

      {/* Week Navigation within Term Bounds */}
      <div className="std-week-nav">
        <button
          type="button"
          className="btn small std-nav-btn"
          disabled={!canPrev}
          aria-label={t('study.prevWeek')}
          onClick={() => {
            haptic('tap');
            setWeekOffset((o) => o - 1);
          }}
        >
          ‹
        </button>

        <div className="std-week-label">
          <strong>
            {t('study.weekShort', { n: kw })} · {fmt(displayedWeekStart, { day: 'numeric', month: 'short' })} –{' '}
            {fmt(weekEnd, { day: 'numeric', month: 'short', year: 'numeric' })}
          </strong>
          {isCurrentWeek && <span className="std-today-pill">{t('study.currentWeek')}</span>}
        </div>

        <div className="std-week-nav-right">
          {!isCurrentWeek && (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                haptic('tap');
                setWeekOffset(0);
              }}
            >
              {t('common.today')}
            </button>
          )}
          <button
            type="button"
            className="btn small std-nav-btn"
            disabled={!canNext}
            aria-label={t('study.nextWeek')}
            onClick={() => {
              haptic('tap');
              setWeekOffset((o) => o + 1);
            }}
          >
            ›
          </button>
        </div>
      </div>

      {/* Central Date-Aware Weekly Plan Grid */}
      <div className={`std-week-grid cols-${visibleDays.length}`}>
        {visibleDays.map((day) => (
          <section key={day.ymd} className={`std-day-col ${day.isToday ? 'today' : ''}`}>
            <header className="std-day-head">
              <div className="std-day-head-left">
                <span className="std-day-wd">{fmt(day.date, { weekday: 'short' })}</span>
                <span className="std-day-date">{fmt(day.date, { day: 'numeric', month: 'short' })}</span>
              </div>
              {day.isToday ? (
                <span className="std-today-pill">{t('common.today')}</span>
              ) : (
                day.items.length > 0 && <span className="muted small">{day.items.length}</span>
              )}
            </header>

            <div className="std-day-list">
              {day.items.length === 0 ? (
                <span className="muted small std-free">{t('study.freeDay')}</span>
              ) : (
                day.items.map((c) => {
                  const member = c.memberId ? memberById.get(c.memberId) : undefined;
                  const isNow = day.isToday && live.current?.course.id === c.id;
                  const isNext = day.isToday && !isNow && live.next?.course.id === c.id;
                  const isPast = day.isToday && live.pastIds.has(c.id);
                  const isDated = c.scheduleMode === 'dates' || Boolean(c.startDate || c.endDate);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`std-course-tile ${isNow ? 'is-now' : ''} ${isNext ? 'is-next' : ''} ${isPast ? 'is-past' : ''}`}
                      style={{ '--c-col': c.color } as CSSProperties}
                      onClick={() => onEditCourse(c)}
                    >
                      <div className="std-course-top">
                        <span className="std-time-pill">
                          {c.start}–{c.end}
                        </span>
                        <div className="std-course-tags">
                          {isNow && <span className="std-live-badge now">● {t('study.nowShort')}</span>}
                          {isNext && <span className="std-live-badge next">{t('study.nextShort')}</span>}
                          {isDated && (
                            <span className="std-dated-ico" title={t('study.datedCourseHint')} aria-hidden>
                              📅
                            </span>
                          )}
                          <span className="std-kind-tag">{t(`study.courseShort.${c.kind}`)}</span>
                        </div>
                      </div>
                      <strong>{c.title}</strong>
                      <div className="std-course-meta">
                        {c.room && <span className="muted small">📍 {c.room}</span>}
                        {c.credits && <span className="muted small">{c.credits} ECTS</span>}
                        {c.lecturer && <span className="muted small std-lecturer">{c.lecturer}</span>}
                        {member && <Avatar member={member} size={18} ring={false} />}
                      </div>
                      {isNow && live.current && (
                        <span className="std-now-prog" aria-hidden>
                          <i style={{ width: `${live.current.progressPct}%` }} />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <button
              type="button"
              className="std-day-add"
              title={t('study.addForDayTitle', { day: fmt(day.date, { weekday: 'short', day: 'numeric', month: 'short' }) })}
              aria-label={t('study.addForDayTitle', { day: fmt(day.date, { weekday: 'short', day: 'numeric', month: 'short' }) })}
              onClick={() => {
                haptic('tap');
                onAddCourseForDay(day.wd, day.ymd);
              }}
            >
              +
            </button>
          </section>
        ))}
      </div>
    </>
  );
}

export function StudyModule() {
  const { state, settings, upsertCourse, removeCourse, upsertDeadline, removeDeadline, stepDeadlineProgress, logSession } = useStudy();
  const { config, memberById, selectedIds } = useStore();
  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  const [icsOpen, setIcsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);
  const miniApps = useMiniApps();
  const today = useToday();

  const visibleTabs = useMemo(() => visibleStudyFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<StudyFeatureId>('study', defaultStudyFeature(settings), visibleTabs);

  const [editingCourse, setEditingCourse] = useState<{ course: StudyCourse; isNew: boolean } | null>(null);
  const [editingDl, setEditingDl] = useState<{ dl: StudyDeadline; isNew: boolean } | null>(null);

  // Optional Pomodoro Focus Timer state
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
  const weekMins = useMemo(() => weeklyStudyMinutes(scoped.sessions, today), [scoped.sessions, today]);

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

  const timerTotal = Math.max(1, focusMinutes * 60);
  const timerCirc = 2 * Math.PI * 86;
  const timerOffset = timerCirc * (1 - remainingSec / timerTotal);

  return (
    <div className="std-mod">
      <WappToolbar
        tabs={visibleTabs.map((tb) => ({ id: tb, label: t(`study.tabs.${tb}`) }))}
        value={activeTab}
        ariaLabel={t('titles.study')}
        onChange={setTab}
        secondary={
          activeTab === 'schedule' || activeTab === 'deadlines' ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setIcsOpen(true);
              }}
            >
              {t('study.importIcsBtn')}
            </button>
          ) : undefined
        }
        primary={
          activeTab === 'schedule'
            ? {
                label: t('study.addCourseBtn'),
                icon: 'wappPlus',
                onClick: () => {
                  haptic('tap');
                  setEditingCourse({
                    course: newCourse(Math.min(5, Math.max(1, today.getDay())), defaultMemberId, dayKey(today)),
                    isNew: true,
                  });
                },
              }
            : activeTab === 'deadlines'
              ? {
                  label: t('study.addDeadlineBtn'),
                  icon: 'wappPlus',
                  onClick: () => {
                    haptic('tap');
                    setEditingDl({ dl: newDeadline(today, defaultMemberId), isNew: true });
                  },
                }
              : null
        }
      />

      {toast && (
        <OverlayToast tone="ok" onClose={() => setToast(null)}>
          {toast}
        </OverlayToast>
      )}

      <div className="std-scroll">
        {/* Tab 1 (Basic): Central Date-Aware Weekly Plan + Term KPIs */}
        {activeTab === 'schedule' && (
          <StudyPlanView
            courses={scoped.courses}
            settings={settings}
            memberById={memberById}
            onEditCourse={(c) => setEditingCourse({ course: c, isNew: false })}
            onAddCourseForDay={(wd, ymd) => setEditingCourse({ course: newCourse(wd === 0 ? 1 : wd, defaultMemberId, ymd), isNew: true })}
          />
        )}

        {/* Tab 2: Exams & Papers */}
        {activeTab === 'deadlines' && (
          <div className="std-dl-wrap">
            {upcoming.length === 0 ? (
              <div className="std-empty">
                <div className="std-empty-orb" aria-hidden>
                  📝
                </div>
                <h3>{t('study.noDeadlines')}</h3>
              </div>
            ) : (
              <div className="std-dl-grid">
                {upcoming.map((dl) => {
                  const date = parseStudyYmd(dl.date);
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

        {/* Tab 3 (Optional, off by default): Pomodoro Focus Timer */}
        {activeTab === 'focus' && (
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
              <div className="muted small">
                {t('study.focusWeek')}: <strong>{fmtMinutes(weekMins)}</strong>
              </div>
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
      </div>

      {icsOpen && (
        <IcsImportModal
          title={t('study.importIcsTitle')}
          hint={t('study.importIcsHint')}
          proxy={proxy}
          onClose={() => setIcsOpen(false)}
          onIcsLoaded={(icsText) => {
            const plan = parseStudyIcs(icsText, state, defaultMemberId, today);
            if (!plan.deadlines.length && !plan.courses.length) return t('study.importIcsEmpty');
            for (const c of plan.courses) upsertCourse(c);
            for (const d of plan.deadlines) upsertDeadline(d);
            setIcsOpen(false);
            playSound('eventSaved');
            haptic('tap');
            setToast(t('study.importIcsDone', { courses: plan.courses.length, deadlines: plan.deadlines.length }));
            return null;
          }}
        />
      )}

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
