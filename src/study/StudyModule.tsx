import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IcsImportModal } from '../components/IcsImportModal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { proxyOf } from '../lib/icsFetch';
import { haptic } from '../lib/haptics';
import { useIsPhone, useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import {
  computeLiveCourseStatus,
  computeTermProgress,
  deadlineWeeks,
  previewStudyTerm,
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

/** "in 8 Std. 47 Min." – plain minutes stop being readable after an hour. */
const startsIn = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? t('study.inMin', { n: m }) : m === 0 ? t('study.inHours', { h }) : t('study.inHoursMin', { h, m });
};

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
  const [editor, setEditor] = useState<{ item: Entry; fresh: boolean; occurrence?: string }>();
  const phone = useIsPhone(540);
  const [importing, setImporting] = useState(false);
  const [closing, setClosing] = useState<ReturnType<typeof previewStudyTerm>>();
  const [ics, setIcs] = useState<string>();
  const [toast, setToast] = useState<{ text: string; undo?: StudyDeadline; warn?: boolean }>();
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();
  const people = members.filter((m) => (!allowed || allowed.includes(m.id)) && (!selectedIds.size || selectedIds.has(m.id)));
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
  const weeks = useMemo(() => deadlineWeeks(pending, parseStudyYmd(today)), [pending, today]);
  const monday = startOfWeek(now, 1);
  const completedDeadlines = scoped.deadlines.filter((d) => d.done);
  const preview = useMemo(() => (defaultId ? previewStudyTerm(state, settings, defaultId) : undefined), [state, settings, defaultId]);
  const staleTerm = closing && (preview?.memberId !== closing.memberId || state !== closing.state || settings !== closing.settings);
  const past = day.courses.filter((c) => date === today && live.pastIds.has(c.id));
  const agenda = day.entries.filter((e) => e !== next && ('start' in e ? !past.includes(e) : date !== today || !isOverdue(e, now)));
  const term = computeTermProgress(settings, now);
  const person = (e: Entry) => (e.memberId ? memberById.get(e.memberId)?.name : t('training.personNone'));
  const edit = (item: Entry, occurrence?: string) => {
    const source = 'start' in item ? scoped.courses.find((c) => c.id === item.id) : item;
    if (source) setEditor({ item: source, fresh: false, occurrence });
  };
  const changed = () => setToast({ text: t('study.changed'), warn: true });
  const pick = (d: Date) => setChosen(dayKey(d) === today ? undefined : dayKey(d));
  const canWrite = people.length > 0 || (!allowed && !selectedIds.size);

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
          if (item) setEditor({ item, fresh: false, occurrence: today });
          else changed();
        }
      }),
    [tabs, setChosen, setTab, scoped, today],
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
        if (!studyStore.get().deadlines.includes(dl)) {
          changed();
          return;
        }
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
  function row(item: Entry, showDate = false, conflict = false, occurrence = date) {
    const course = 'start' in item;
    const time = course ? item.start : item.time;
    const linked = !course && scoped.courses.find((c) => c.id === item.courseId);
    return (
      <button type="button" className="std-entry" key={item.id} onClick={() => edit(item, occurrence)}>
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
              linked ? linked.short : !course && item.formerCourse,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {conflict && <b className="std-alert">{t('study.conflict')}</b>}
        </span>
        <span aria-hidden>›</span>
      </button>
    );
  }
  function group(title: string, items: StudyDeadline[], urgent = false, summary?: string) {
    return (
      items.length > 0 && (
        <section key={items[0].date + title} className="std-card">
          <h3 className={urgent ? 'std-alert' : ''}>
            {title}
            {!summary && ` · ${items.length}`}
          </h3>
          {summary && <b className="std-summary">{summary}</b>}
          {items.map((dl) => {
            const completing = isCompleting(dl.id);
            return (
              <div className={`std-task ${completing ? 'hw-completing' : ''}`} key={dl.id}>
                {row(dl, true)}
                <button
                  type="button"
                  className="btn"
                  aria-label={t(dl.done ? 'study.reopen' : 'study.complete') + ' · ' + dl.title}
                  disabled={completing}
                  onClick={() => toggle(dl)}
                >
                  {phone || completing ? (dl.done ? '↶' : '✓') : dl.done ? t('study.reopen') : '✓ ' + t('study.mark')}
                </button>
              </div>
            );
          })}
        </section>
      )
    );
  }
  const addCourse = () =>
    setEditor({
      item: {
        ...newCourse(day.date.getDay(), defaultId, date),
        startDate: date,
        endDate: date <= settings.termEnd ? settings.termEnd : undefined,
      },
      fresh: true,
    });
  const addDeadline = () => setEditor({ item: newDeadline(now, defaultId), fresh: true });
  const item = editor?.item;
  const stale =
    editor && !editor.fresh && ('start' in editor.item ? !scoped.courses.includes(editor.item) : !scoped.deadlines.includes(editor.item));
  const close = () => setEditor(undefined);
  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  return (
    <div className="std-mod">
      <WappToolbar
        forceExtrasMenu={phone}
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
                <button type="button" className="std-card std-next" onClick={() => edit(next, date)}>
                  <b>
                    {live.current ? t('study.nowActive') : startsIn(live.next!.startsInMin)} · {person(next)}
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
                      {d.entries.map((e) => row(e, false, d.conflicts.has(e.id), d.key))}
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
                <small>
                  {shortDate(parseStudyYmd(settings.termStart))} – {shortDate(parseStudyYmd(settings.termEnd))}
                </small>
                {scoped.courses.length > 0 && (
                  <details>
                    <summary>{t('study.manageCourses')}</summary>
                    {scoped.courses.map((c) => (
                      <button type="button" className="btn" key={c.id} onClick={() => edit(c)}>
                        {c.title} · {person(c)}
                      </button>
                    ))}
                  </details>
                )}
                {tabs.includes('focus') && (
                  <button className="chip" onClick={() => setTab('focus')}>
                    {t('study.focusWeek')} · {weeklyStudyMinutes(scoped.sessions, now)} min ›
                  </button>
                )}
                {!defaultId && people.length > 1 && <small>{t('study.pickTermPerson')}</small>}
                {preview && (preview.courses.length > 0 || preview.deadlines.length > 0) && (
                  <button type="button" className="btn small" onClick={() => setClosing(preview)}>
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
            {weeks.map(({ key, items, exams }) => {
              const start = parseStudyYmd(key);
              const label =
                key === dayKey(monday) ? t('study.horizonThisWeek') : key === dayKey(addDays(monday, 7)) ? t('study.horizonNextWeek') : '';
              const end = addDays(start, 6);
              const range =
                shortDate(start) + ' – ' + shortDate(end) + (end.getFullYear() !== now.getFullYear() ? ' ' + end.getFullYear() : '');
              const n = items.length - exams;
              const summary = [
                n ? t(n === 1 ? 'study.oneSubmission' : 'study.submissions', { n }) : '',
                exams ? t(exams === 1 ? 'study.oneExam' : 'study.exams', { n: exams }) : '',
              ]
                .filter(Boolean)
                .join(' ' + t('study.and') + ' ');
              return group([label, range].filter(Boolean).join(' · '), items, false, summary);
            })}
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
      {closing && (
        <ConfirmDialog
          title={t('study.finishTermTitle')}
          confirmLabel={t('study.finishTermConfirmBtn')}
          confirmDisabled={staleTerm}
          onConfirm={() => {
            const res = !staleTerm ? finishStudyTerm(closing) : null;
            setClosing(undefined);
            if (!res) {
              changed();
              return;
            }
            haptic('tap');
            setToast({ text: t('study.finishTermDone', { courses: res.removedCourses, deadlines: res.removedDeadlines }) });
          }}
          onClose={() => setClosing(undefined)}
        >
          {staleTerm ? (
            <p>{t('study.changed')}</p>
          ) : (
            <>
              <strong>
                {memberById.get(closing.memberId)?.name} · {settings.termName}
              </strong>
              <p>
                {fmt(parseStudyYmd(settings.termStart), { dateStyle: 'medium' })} –{' '}
                {fmt(parseStudyYmd(settings.termEnd), { dateStyle: 'medium' })}
              </p>
              <p>{t('study.finishTermConfirm', { courses: closing.courses.length, deadlines: closing.deadlines.length })}</p>
              <ul className="std-close-list">
                {[...closing.courses, ...closing.deadlines].map((e) => (
                  <li key={e.id}>
                    {e.title}
                    {'date' in e ? ' · ' + e.date : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
        </ConfirmDialog>
      )}
      {editor &&
        item &&
        !stale &&
        canWrite &&
        ('start' in item ? (
          <CourseEditor
            occurrence={editor.occurrence}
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
