import { useCallback, useEffect, useMemo, useState } from 'react';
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
  freeStudyColor,
  previewStudyTerm,
  defaultStudyFeature,
  finishStudyTerm,
  isoWeekNumber,
  newCourse,
  newDeadline,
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
import { weekForPick } from '../lib/studyHorizon';
import { onStudyRequest } from '../lib/studyNav';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { CourseEditor, DeadlineEditor } from './StudyEditors';
import { StudyImport } from './StudyImport';
import { StudyFocusPanel } from './StudyFocusPanel';
import { StudyOutlook } from './StudyOutlook';
import { WeekPlan } from './WeekPlan';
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
  const [editor, setEditor] = useState<{ item: Entry; fresh: boolean; occurrence?: string }>();
  const phone = useIsPhone(540);
  const narrow = useIsPhone(760);
  const [importing, setImporting] = useState(false);
  const [closing, setClosing] = useState<ReturnType<typeof previewStudyTerm>>();
  const [ics, setIcs] = useState<string>();
  const [toast, setToast] = useState<{ text: string; undo?: { now: StudyDeadline; before: StudyDeadline }; warn?: boolean }>();
  const [picked, setPicked] = useState<string>();
  const [openWeek, setOpenWeek] = useState<string>();
  const [hat, setHat] = useState<number>();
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
  const preview = useMemo(() => (defaultId ? previewStudyTerm(state, settings, defaultId) : undefined), [state, settings, defaultId]);
  const staleTerm = closing && (preview?.memberId !== closing.memberId || state !== closing.state || settings !== closing.settings);
  const past = date === today ? computeLiveCourseStatus(day.courses, now).pastIds : new Set<string>();
  const term = computeTermProgress(settings, now);
  const person = (e: Entry) => (e.memberId ? memberById.get(e.memberId)?.name : t('training.personNone'));
  const edit = (item: Entry, occurrence?: string) => {
    const source = 'start' in item ? scoped.courses.find((c) => c.id === item.id) : item;
    if (source) setEditor({ item: source, fresh: false, occurrence });
  };
  const changed = () => setToast({ text: t('study.changed'), warn: true });
  const pick = (d: Date) => setChosen(dayKey(d) === today ? undefined : dayKey(d));
  const several = new Set(scoped.courses.map((c) => c.memberId)).size > 1;
  const hatGone = useCallback(() => setHat(undefined), []);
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
        if (!id) return;
        if (view === 'deadlines') {
          const dl = scoped.deadlines.find((d) => d.id === id);
          setPicked(dl?.id);
          setOpenWeek(dl && weekForPick(dl, new Date()));
          if (!dl) changed();
          return;
        }
        const item = scoped.courses.find((c) => c.id === id);
        if (item) setEditor({ item, fresh: false, occurrence: today });
        else changed();
      }),
    [tabs, setChosen, setTab, scoped, today],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const saved = (id: string) => studyStore.get().deadlines.find((d) => d.id === id);
  function toggle(dl: StudyDeadline) {
    if (!studyStore.get().deadlines.includes(dl) || !scoped.deadlines.includes(dl)) {
      changed();
      return;
    }
    if (!dl.done) {
      triggerCheckOff(dl.id, () => {
        const cur = studyStore.get().deadlines;
        if (!cur.includes(dl)) {
          changed();
          return;
        }
        upsertDeadline({ ...dl, done: true });
        setPicked((id) => (id === dl.id ? undefined : id));
        // The last exam of a person: rare enough for a hat in the air.
        const last = dl.kind === 'exam' && !cur.some((d) => d !== dl && d.kind === 'exam' && !d.done && d.memberId === dl.memberId);
        if (last && tab === 'deadlines') setHat(Date.now());
        const after = saved(dl.id);
        setToast({
          text: last ? t('study.lastExam') : `${dl.title} · ${t('study.completedTitle')}`,
          undo: after && { now: after, before: dl },
        });
      });
      return;
    }
    haptic('tap');
    playSound('shopPop');
    upsertDeadline({ ...dl, done: false });
    const after = saved(dl.id);
    setToast({ text: `${dl.title} · ${t('study.reopen')}`, undo: after && { now: after, before: dl } });
  }
  function startOn(id: string, startOn: string) {
    const dl = scoped.deadlines.find((d) => d.id === id);
    if (!dl || dl.startOn === startOn) return;
    upsertDeadline({ ...dl, startOn });
    const after = saved(id);
    setToast({
      text: t('study.startMoved', { title: dl.title, day: shortDate(parseStudyYmd(startOn)) }),
      undo: after && { now: after, before: dl },
    });
  }
  function row(item: Entry, conflict = false) {
    const course = 'start' in item;
    const linked = !course && scoped.courses.find((c) => c.id === item.courseId);
    return (
      <button type="button" className={`std-entry ${past.has(item.id) ? 'is-past' : ''}`} key={item.id} onClick={() => edit(item, date)}>
        <strong>{(course ? item.start : item.time) ?? t('common.allDay')}</strong>
        <span>
          <b>
            {course && <i aria-hidden className="std-course-dot" style={{ background: paint(item.color) }} />}
            {item.title}
          </b>
          <small>
            {[
              several ? person(item) : undefined,
              course ? `${item.start}–${item.end}` : undefined,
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
  const addCourse = (on: Date = day.date) => {
    const from = dayKey(on);
    setEditor({
      item: {
        ...newCourse(on.getDay(), defaultId, from),
        color: freeStudyColor(state.courses),
        startDate: from,
        endDate: from <= settings.termEnd ? settings.termEnd : undefined,
      },
      fresh: true,
    });
  };
  const addDeadline = () => {
    const fresh = newDeadline(now, defaultId);
    // Looking at a later week, the new entry belongs there: its Friday.
    const friday = tab === 'deadlines' && openWeek && dayKey(addDays(parseStudyYmd(openWeek), 4));
    setEditor({ item: friday && friday > today ? { ...fresh, date: friday } : fresh, fresh: true });
  };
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
                onClick: tab === 'schedule' ? () => addCourse() : addDeadline,
              }
        }
      />
      <div className="std-scroll" ref={scrollRef} key={`${tab}:${date}`}>
        {!canWrite ? (
          <p className="std-card">{t('study.unavailable')}</p>
        ) : tab === 'schedule' ? (
          <div className="std-stack">
            <section className="std-card">
              <div className="std-between">
                <button type="button" className="btn" aria-label={t('study.prevWeek')} onClick={() => pick(addDays(day.date, -7))}>
                  ‹
                </button>
                <h3>
                  {shortDate(week[0].date)} – {shortDate(week[6].date)}
                  <small>{t('study.weekShort', { n: isoWeekNumber(week[0].date) })}</small>
                </h3>
                {date !== today && (
                  <button type="button" className="btn" onClick={() => setChosen(undefined)}>
                    {t('common.today')}
                  </button>
                )}
                <button type="button" className="btn" aria-label={t('study.nextWeek')} onClick={() => pick(addDays(day.date, 7))}>
                  ›
                </button>
              </div>
              {narrow ? (
                <>
                  <div className="std-days">
                    {week.map((d) => (
                      <button key={d.key} type="button" aria-pressed={d === day} onClick={() => pick(d.date)}>
                        {fmt(d.date, { weekday: 'short' })}
                        <strong>{d.date.getDate()}</strong>
                        <i aria-hidden>
                          {d.courses.slice(0, 4).map((c) => (
                            <u key={c.id} style={{ background: paint(c.color) }} />
                          ))}
                        </i>
                      </button>
                    ))}
                  </div>
                  <div>
                    {day.entries.map((e) => row(e, day.conflicts.has(e.id)))}
                    {!day.entries.length && <p className="std-quiet">{t('study.freeDay')}</p>}
                  </div>
                </>
              ) : (
                <WeekPlan week={week} today={today} now={now} several={several} onOpen={edit} onAdd={addCourse} />
              )}
            </section>
            <section className="std-card std-term">
              <div>
                <h3>{settings.termName}</h3>
                <small>
                  {term.status === 'active'
                    ? t('study.termActiveMeta', { week: term.currentWeek, total: term.totalWeeks, days: term.remainingDays })
                    : term.status === 'before'
                      ? t('study.termBeforeMeta', { days: term.daysUntilStart })
                      : t('study.termAfterMeta')}
                </small>
              </div>
              {tabs.includes('focus') && (
                <button type="button" className="btn" onClick={() => setTab('focus')}>
                  {t('study.focusWeek')} · {weeklyStudyMinutes(scoped.sessions, now)} min ›
                </button>
              )}
              {preview && (preview.courses.length > 0 || preview.deadlines.length > 0) && (
                <button type="button" className="btn" onClick={() => setClosing(preview)}>
                  {t('study.finishTermBtn')}
                </button>
              )}
              {!defaultId && people.length > 1 && <small>{t('study.pickTermPerson')}</small>}
              {scoped.courses.length > 0 && (
                <details>
                  <summary>{t('study.manageCourses')}</summary>
                  {scoped.courses.map((c) => (
                    <button type="button" className="btn" key={c.id} onClick={() => edit(c)}>
                      {c.title}
                      {several && ` · ${person(c)}`}
                    </button>
                  ))}
                </details>
              )}
            </section>
          </div>
        ) : tab === 'deadlines' ? (
          <StudyOutlook
            state={scoped}
            settings={settings}
            people={people}
            picked={picked}
            setPicked={setPicked}
            monday={openWeek}
            setMonday={setOpenWeek}
            busy={!!editor || importing || ics !== undefined}
            isCompleting={isCompleting}
            hat={hat}
            onHatGone={hatGone}
            onToggle={toggle}
            onEdit={edit}
            onStart={startOn}
            onCourse={(id, on) => {
              const course = scoped.courses.find((c) => c.id === id);
              if (course) edit(course, on);
            }}
            onAddCourse={() => addCourse()}
            onAddDeadline={addDeadline}
            onImport={() => setImporting(true)}
            onSchedule={() => setTab('schedule')}
          />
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
                  if (toast.undo && scoped.deadlines.includes(toast.undo.now)) {
                    upsertDeadline(toast.undo.before);
                    setHat(undefined);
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
