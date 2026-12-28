import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IcsImportModal } from '../components/IcsImportModal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { locale, t } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { proxyOf } from '../lib/events';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import {
  computeLiveCourseStatus,
  computeTermProgress,
  computeWeeklySws,
  defaultStudyFeature,
  finishStudyTerm,
  isOverdue,
  isoWeekNumber,
  newCourse,
  newDeadline,
  openDeadlines,
  parseStudyYmd,
  studyDay,
  studyStore,
  totalCredits,
  useStudy,
  visibleStudyFeatures,
  visibleStudyState,
  weeklyStudyMinutes,
  type StudyCourse,
  type StudyDeadline,
  type StudyFeatureId,
} from '../lib/study';
import { onStudyRequest } from '../lib/studyNav';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { CourseEditor, DeadlineEditor } from './StudyEditors';
import { StudyImport } from './StudyImport';
import { StudyFocusPanel } from './StudyFocusPanel';
import './study.css';

type Entry = StudyCourse | StudyDeadline;
const shortDate = (date: Date) => fmt(date, { day: 'numeric', month: 'short' });

export function StudyModule() {
  const { state, settings, upsertCourse, removeCourse, upsertDeadline, removeDeadline } = useStudy();
  const { config, members, memberById, selectedIds, paint } = useStore();
  const allowed = useMiniApps().builtInMembers?.study;
  const now = useMinute();
  const today = dayKey(now);
  const tabs = useMemo(() => visibleStudyFeatures(settings), [settings]);
  const [tab, setTab] = useSessionTab<StudyFeatureId>('study', defaultStudyFeature(settings), tabs);
  const [chosen, setChosen] = useSessionState<string | undefined>('study:chosen', undefined);
  const scrollRef = useSessionScroll<HTMLDivElement>(`study:scroll:${tab}`);
  const [editor, setEditor] = useState<{ item: Entry; fresh: boolean }>();
  const [importing, setImporting] = useState(false);
  const [confirmFinishTerm, setConfirmFinishTerm] = useState(false);
  const [ics, setIcs] = useState<string>();
  const [toast, setToast] = useState<{ text: string; undo?: StudyDeadline; warn?: boolean }>();
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();
  const people = members.filter((m) => (!allowed?.length || allowed.includes(m.id)) && (!selectedIds.size || selectedIds.has(m.id)));
  const defaultId = people.length === 1 ? people[0].id : undefined;
  const scoped = useMemo(() => visibleStudyState(state, settings, allowed, selectedIds), [state, settings, allowed, selectedIds]);
  const date = chosen ?? today;
  const week = useMemo(() => {
    const start = startOfWeek(parseStudyYmd(date), 1);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { date: d, key: dayKey(d), ...studyDay(scoped, d, settings) };
    });
  }, [date, scoped, settings]);
  const day = week.find((d) => d.key === date)!;
  const live = computeLiveCourseStatus(day.courses, now);
  const next = date === today ? (live.current?.course ?? live.next?.course) : undefined;
  const pending = useMemo(() => openDeadlines(scoped.deadlines), [scoped.deadlines]);
  const overdue = pending.filter((d) => isOverdue(d, now));
  const later = pending.filter((d) => d.date > today);
  const in7Days = dayKey(addDays(now, 7));
  const in14Days = dayKey(addDays(now, 14));
  const thisWeekDeadlines = later.filter((d) => d.date <= in7Days);
  const nextWeekDeadlines = later.filter((d) => d.date > in7Days && d.date <= in14Days);
  const farLaterDeadlines = later.filter((d) => d.date > in14Days);
  const completedDeadlines = scoped.deadlines.filter((d) => d.done);
  const finishScopeIds = useMemo(() => {
    const ids = new Set<string>();
    if (selectedIds.size) {
      for (const id of selectedIds) if (!allowed?.length || allowed.includes(id)) ids.add(id);
      return ids;
    }
    if (allowed?.length) {
      for (const id of allowed) ids.add(id);
      return ids;
    }
    return undefined;
  }, [allowed, selectedIds]);
  const past = day.courses.filter((c) => date === today && live.pastIds.has(c.id));
  const agenda = day.entries.filter((e) => e !== next && ('start' in e ? !past.includes(e) : date !== today || !isOverdue(e, now)));
  const term = computeTermProgress(settings, now);
  const sws = computeWeeklySws(scoped.courses, week[0].date, settings);
  const person = (e: Entry) => (e.memberId ? memberById.get(e.memberId)?.name : t('training.personNone'));
  const edit = (item: Entry) => setEditor({ item, fresh: false });
  const changed = () => setToast({ text: t('study.changed'), warn: true });
  const pick = (d: Date) => setChosen(dayKey(d) === today ? undefined : dayKey(d));
  const canWrite = people.length > 0 || (!allowed?.length && !selectedIds.size);

  useEffect(
    () =>
      onStudyRequest(({ view, id }) => {
        if (!tabs.includes(view)) {
          changed();
          return;
        }
        setTab(view);
        setChosen(undefined);
        if (id) {
          const item = view === 'deadlines' ? scoped.deadlines.find((d) => d.id === id) : scoped.courses.find((c) => c.id === id);
          if (item) edit(item);
          else changed();
        }
      }),
    [tabs, setChosen, setTab, scoped],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function toggle(dl: StudyDeadline) {
    if (!studyStore.get().deadlines.includes(dl) || !scoped.deadlines.includes(dl)) {
      changed();
      return;
    }
    if (!dl.done) {
      triggerCheckOff(dl.id, () => {
        upsertDeadline({ ...dl, done: true });
        const saved = studyStore.get().deadlines.find((d) => d.id === dl.id);
        setToast({ text: `${dl.title} · ${t('study.completedTitle')}`, undo: saved });
      });
      return;
    }
    haptic('tap');
    playSound('shopPop');
    upsertDeadline({ ...dl, done: false });
    const saved = studyStore.get().deadlines.find((d) => d.id === dl.id);
    setToast({ text: `${dl.title} · ${t('study.reopen')}`, undo: saved });
  }
  function row(item: Entry, showDate = false, conflict = false) {
    const course = 'start' in item;
    const time = course ? item.start : item.time;
    const linked = !course && scoped.courses.find((c) => c.id === item.courseId);
    return (
      <button type="button" className="std-entry" key={item.id} onClick={() => edit(item)}>
        <strong>{showDate && !course ? shortDate(parseStudyYmd(item.date)) : (time ?? t('common.allDay'))}</strong>
        <span>
          <b>
            {course && <i aria-hidden className="std-course-dot" style={{ background: paint(item.color) }} />}
            {item.title}
          </b>
          <small>
            {[
              person(item),
              course ? `${item.start}–${item.end}` : showDate ? time : undefined,
              course && item.intervalWeeks === 2 ? t('study.scheduleModes.biweekly') : undefined,
              course ? item.room : t(`study.deadlineKinds.${item.kind}`),
              linked && linked.short,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {conflict && <b className="std-alert">{t('study.conflict')}</b>}
        </span>
        <span>{!course && `${item.progress} % `}›</span>
      </button>
    );
  }
  function group(title: string, items: StudyDeadline[], urgent = false) {
    return (
      items.length > 0 && (
        <section className="std-card">
          <h3 className={urgent ? 'std-alert' : ''}>
            {title} · {items.length}
          </h3>
          {items.map((dl) => {
            const completing = isCompleting(dl.id);
            return (
              <div className={`std-task ${completing ? 'hw-completing' : ''}`} key={dl.id}>
                {row(dl, true)}
                <button type="button" className="btn" disabled={completing} onClick={() => toggle(dl)}>
                  {completing ? '✓' : t(dl.done ? 'study.reopen' : 'study.complete')}
                </button>
              </div>
            );
          })}
        </section>
      )
    );
  }
  const addCourse = () => setEditor({ item: newCourse(day.date.getDay(), defaultId, date), fresh: true });
  const addDeadline = () => setEditor({ item: newDeadline(now, defaultId), fresh: true });
  const item = editor?.item;
  const stale =
    editor && !editor.fresh && ('start' in editor.item ? !scoped.courses.includes(editor.item) : !scoped.deadlines.includes(editor.item));
  const close = () => setEditor(undefined);
  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  return (
    <div className="std-mod">
      <WappToolbar
        tabs={tabs.map((id) => ({ id, label: t(`study.tabs.${id}`) }))}
        value={tab}
        ariaLabel={t('titles.study')}
        onChange={setTab}
        secondary={
          tab !== 'focus' && canWrite ? (
            <button type="button" className="btn" onClick={() => setImporting(true)}>
              {t('study.importIcsBtn')}
            </button>
          ) : undefined
        }
        primary={
          tab === 'focus' || !canWrite
            ? null
            : {
                label: t(tab === 'schedule' ? 'study.addCourseBtn' : 'study.addDeadlineBtn'),
                icon: 'wappPlus',
                onClick: tab === 'schedule' ? addCourse : addDeadline,
              }
        }
      />
      <div className="std-scroll" ref={scrollRef} key={`${tab}:${date}`}>
        {!canWrite ? (
          <p className="std-card">{t('study.unavailable')}</p>
        ) : tab === 'schedule' ? (
          <div className="std-plan">
            <div className="std-stack">
              {next && (
                <button type="button" className="std-card std-next" onClick={() => edit(next)}>
                  <b>
                    {live.current ? t('study.nowActive') : t('study.inMin', { n: live.next!.startsInMin })} · {person(next)}
                  </b>
                  <strong>{next.title}</strong>
                  <span>
                    {next.start}–{next.end} {next.room && `· ${next.room}`} · {t('study.openCourse')} ›
                  </span>
                  {day.conflicts.has(next.id) && <b className="std-alert">{t('study.conflict')}</b>}
                </button>
              )}
              {!!overdue.length && (
                <section className="std-card">
                  <div className="std-between">
                    <h3 className="std-alert">
                      {t('study.overdue')} · {overdue.length}
                    </h3>
                    <button className="chip" onClick={() => setTab('deadlines')}>
                      {t('study.allDeadlines')} ›
                    </button>
                  </div>
                  {overdue.slice(0, 2).map((d) => row(d, true))}
                </section>
              )}
              <section className="std-card">
                <div className="std-between">
                  <h3>
                    {date === today && `${t('common.today')} · `}
                    {fmt(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </h3>
                  <button className="btn" aria-label={t('study.addForDayTitle', { day: shortDate(day.date) })} onClick={addCourse}>
                    +
                  </button>
                </div>
                {!scoped.courses.length && !pending.length ? (
                  <>
                    <h3>{t('study.emptyTitle')}</h3>
                    <span>{t('study.emptyHint')}</span>
                    <button className="btn primary" onClick={addCourse}>
                      {t('study.addCourseBtn')}
                    </button>
                  </>
                ) : (
                  !agenda.length && !next && <span>{t('study.freeDay')}</span>
                )}
                {agenda.map((e) => row(e, false, day.conflicts.has(e.id)))}
                {!!past.length && (
                  <details>
                    <summary>
                      {t('study.past')} · {past.length}
                    </summary>
                    {past.map((c) => row(c))}
                  </details>
                )}
              </section>
              {!!later.length && !week.some((d) => d.key === later[0].date) && (
                <section className="std-card">
                  <h3>{t('study.nextDeadline')}</h3>
                  {row(later[0], true)}
                </section>
              )}
            </div>
            <aside className="std-stack">
              <section className="std-card">
                <div className="std-between">
                  <button className="btn" aria-label={t('study.prevWeek')} onClick={() => pick(addDays(day.date, -7))}>
                    ‹
                  </button>
                  <h3>
                    {t('study.weekShort', { n: isoWeekNumber(week[0].date) })} · {shortDate(week[0].date)} – {shortDate(week[6].date)}
                  </h3>
                  <button className="btn" aria-label={t('study.nextWeek')} onClick={() => pick(addDays(day.date, 7))}>
                    ›
                  </button>
                </div>
                <div className="std-days">
                  {week.map((d) => (
                    <button key={d.key} aria-pressed={d === day} onClick={() => pick(d.date)}>
                      {fmt(d.date, { weekday: 'short' })}
                      <strong>{d.date.getDate()}</strong>
                    </button>
                  ))}
                </div>
                {date !== today && (
                  <button className="chip" onClick={() => setChosen(undefined)}>
                    {t('common.today')}
                  </button>
                )}
                {week
                  .filter((d) => d !== day && (date !== today || d.key > today) && d.entries.length > 0)
                  .map((d) => (
                    <div key={d.key} className="std-preview">
                      <b>{fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</b>
                      {d.entries.map((e) => row(e, false, d.conflicts.has(e.id)))}
                    </div>
                  ))}
              </section>
              <section className="std-card">
                <h3>{settings.termName}</h3>
                <small>
                  {term.status === 'active'
                    ? t('study.termActiveMeta', { week: term.currentWeek, total: term.totalWeeks, days: term.remainingDays })
                    : term.status === 'before'
                      ? t('study.termBeforeMeta', { days: term.daysUntilStart })
                      : t('study.termAfterMeta')}
                </small>
                <progress value={term.pct} max={100} aria-label={settings.termName} />
                {[...new Set(scoped.courses.map((c) => c.memberId))].map((id) => (
                  <span key={id ?? ''}>
                    {id ? memberById.get(id)?.name : t('training.personNone')} ·{' '}
                    {t('study.planned', {
                      n: totalCredits(scoped.courses.filter((c) => c.memberId === id)),
                      target: settings.targetCredits,
                    })}
                  </span>
                ))}
                <small>
                  {sws.sws.toLocaleString(locale())} SWS ·{' '}
                  {t('study.swsWeekSummary', { count: sws.count, hours: (Math.round(sws.minutes / 6) / 10).toLocaleString(locale()) })}
                </small>
                {tabs.includes('focus') && (
                  <button className="chip" onClick={() => setTab('focus')}>
                    {t('study.focusWeek')} · {weeklyStudyMinutes(scoped.sessions, now)} min ›
                  </button>
                )}
                {(scoped.courses.length > 0 || completedDeadlines.length > 0) && (
                  <button type="button" className="btn small" onClick={() => setConfirmFinishTerm(true)}>
                    {t('study.finishTermBtn')}
                  </button>
                )}
              </section>
            </aside>
          </div>
        ) : tab === 'deadlines' ? (
          <div className="std-stack">
            {!pending.length && <p className="std-card">{t('study.noDeadlines')}</p>}
            {group(t('study.overdue'), overdue, true)}
            {group(
              t('common.today'),
              pending.filter((d) => d.date === today && !isOverdue(d, now)),
            )}
            {group(t('study.horizonThisWeek'), thisWeekDeadlines)}
            {group(t('study.horizonNextWeek'), nextWeekDeadlines)}
            {group(t('study.later'), farLaterDeadlines)}
            {group(t('study.completedTitle'), completedDeadlines)}
          </div>
        ) : (
          <StudyFocusPanel people={people} state={scoped} now={now} />
        )}
      </div>
      {toast && (
        <OverlayToast
          tone={toast.warn ? 'warn' : 'ok'}
          onClose={() => setToast(undefined)}
          action={
            toast.undo && (
              <button
                className="btn"
                onClick={() => {
                  if (toast.undo && scoped.deadlines.includes(toast.undo)) {
                    upsertDeadline({ ...toast.undo, done: !toast.undo.done });
                    setToast(undefined);
                  } else changed();
                }}
              >
                {t('common.undo')}
              </button>
            )
          }
        >
          {toast.text}
        </OverlayToast>
      )}
      {importing && canWrite && (
        <IcsImportModal
          title={t('study.importIcsTitle')}
          hint={t('study.importIcsHint')}
          proxy={proxy}
          onClose={() => setImporting(false)}
          onIcsLoaded={(text) => {
            setImporting(false);
            setIcs(text);
            return null;
          }}
        />
      )}
      {ics !== undefined && canWrite && (
        <StudyImport
          text={ics}
          people={people}
          state={state}
          settings={settings}
          onClose={() => setIcs(undefined)}
          onSaved={(text) => {
            setIcs(undefined);
            setToast({ text });
          }}
        />
      )}
      {stale && (
        <OverlayToast tone="warn" onClose={close}>
          {t('study.changed')}
        </OverlayToast>
      )}
      {confirmFinishTerm && (
        <ConfirmDialog
          title={t('study.finishTermTitle')}
          confirmLabel={t('study.finishTermConfirmBtn')}
          onConfirm={() => {
            const res = finishStudyTerm(finishScopeIds);
            setConfirmFinishTerm(false);
            haptic('tap');
            setToast({ text: t('study.finishTermDone', { courses: res.removedCourses, deadlines: res.removedDeadlines }) });
          }}
          onClose={() => setConfirmFinishTerm(false)}
        >
          <p>{t('study.finishTermConfirm', { courses: scoped.courses.length, deadlines: completedDeadlines.length })}</p>
        </ConfirmDialog>
      )}
      {editor &&
        item &&
        !stale &&
        canWrite &&
        ('start' in item ? (
          <CourseEditor
            initial={item}
            isNew={editor.fresh}
            onSave={(c) => {
              upsertCourse(c);
              close();
            }}
            onClose={close}
            onDelete={() => {
              removeCourse(item.id);
              close();
            }}
          />
        ) : (
          <DeadlineEditor
            initial={item}
            courses={scoped.courses}
            isNew={editor.fresh}
            onSave={(d) => {
              upsertDeadline(d);
              close();
            }}
            onClose={close}
            onDelete={() => {
              removeDeadline(item.id);
              close();
            }}
          />
        ))}
    </div>
  );
}
