import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import type { DayMarks, Member, Subject, Timetable } from '../types';
import { useStore } from '../store';
import { configStore } from '../lib/config';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { applyTimetableDraft, hasDraftChanges, paintLesson, type TimetableDraft } from './timetableDraft';
import { onTimetableRequest } from '../lib/timetableNav';
import { addDays, dayKey, fmt, startOfDay, startOfWeek, fmtHHMM } from '../lib/dates';
import { useHolidayMarks } from '../lib/holidays';
import { schoolFreeMap, useLocalEvents } from '../lib/localEvents';
import {
  minutes,
  newSubject,
  newTimetable,
  SCHOOL_DAYS,
  SCHOOL_TYPES,
  schoolWeekParity,
  SUBJECT_COLORS,
  subjectMap,
  subjectsFor,
  schoolDayName,
  timetableCellsForDate,
} from '../lib/school';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { contrastInk, type Paint } from '../lib/colors';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { IcsImportModal } from '../components/IcsImportModal';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { parseTimetableIcs } from '../lib/academicIcs';
import {
  isWebUntisAccountReady,
  mapWebUntisToTimetable,
  syncWebUntisChild,
  useWebUntis,
  WebUntisError,
  type WebUntisChildConfig,
} from '../lib/webuntis';
import { proxyOf } from '../lib/events';
import { useMinute, useToday } from '../lib/clock';
import {
  defaultSchoolFeature,
  isSchoolFeatureEnabled,
  teachersForSubject,
  useSchoolExtras,
  useSchoolSettings,
  visibleSchoolFeatures,
  type SchoolDayOverride,
  type SchoolFeatureId,
  type SchoolTeacher,
  type SubjectDisplayMode,
} from '../lib/schoolExtras';
import { SchoolPackPanel, SchoolSuppliesPanel } from './SchoolExtrasPanels';
import { SchoolTasksPanel } from './SchoolTasksPanel';
import { SchoolSubjectsPanel } from './SchoolSubjectsPanel';
import { SCHOOL_LOOKAHEAD, schoolDayText, type schoolDay } from '../lib/schoolDay';
import { useSchoolDays } from '../lib/useSchoolDays';
import { t } from '../i18n';
import './school-day.css';
import './school-extras.css';

/** Breaks of at least this many minutes get their own row. */
const BREAK_MIN = 10;

interface DayInfo {
  date: Date;
  today: boolean;
  /** holiday / school holiday name, the timetable does not apply */
  off?: string;
}

/** The school week to show: this week, from Saturday on the next one. */
function schoolWeek(now: Date, marks: Map<string, DayMarks>): DayInfo[] {
  const today = startOfDay(now);
  let monday = startOfWeek(today, 1);
  if (today.getDay() === 0 || today.getDay() === 6) monday = addDays(monday, 7);
  return SCHOOL_DAYS.map((_, i) => {
    const date = addDays(monday, i);
    const m = marks.get(dayKey(date));
    const off = m?.publicNames[0] ?? m?.schoolNames[0];
    return { date, today: date.getTime() === today.getTime(), off };
  });
}

export function TimetableModule({
  onSettings,
  leaveRef,
}: {
  onSettings: () => void;
  leaveRef?: RefObject<((next: () => void) => void) | null>;
}) {
  const today = useToday();
  const { config, members, school, patchMember, updateSchool, selectedIds, settings, paint: paintColor } = useStore();
  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  const { state: webuntis } = useWebUntis();
  const [webuntisBusy, setWebuntisBusy] = useState(false);
  const [icsOpen, setIcsOpen] = useState<object | null>(null);
  const importToken = useRef<object | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);
  const kids = useMemo(() => members.filter((m) => m.timetable), [members]);
  // chosen children, empty = all; starts with the children picked in the person filter
  const fromFilter = () => kids.filter((k) => selectedIds.has(k.id)).map((k) => k.id);
  const [chosen, setChosen] = useSessionState<string[]>('timetable:chosen', fromFilter);
  const { settings: schoolSettings } = useSchoolSettings();
  const visibleFeatures = useMemo(() => visibleSchoolFeatures(schoolSettings), [schoolSettings]);
  const teachersEnabled = isSchoolFeatureEnabled(schoolSettings, 'teachers');
  const [selectedTab, setSchoolTab] = useSessionTab<SchoolFeatureId>('timetable', defaultSchoolFeature(schoolSettings), visibleFeatures);
  const { teachers, dayOverrides = [], upsertDayOverride, removeDayOverride } = useSchoolExtras();
  const [draft, setDraft] = useState<TimetableDraft | null>(null);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [viewParity, setViewParity] = useState<'A' | 'B' | null>(null);
  const [overrideModal, setOverrideModal] = useState<{ memberId: string; date: string } | null>(null);
  const editing = !!draft;
  const activeTab = editing ? 'timetable' : selectedTab;
  const dirty = !!draft && hasDraftChanges(draft);
  const [brush, setBrush] = useState<string | null>(null);
  const scrollRef = useSessionScroll<HTMLElement>(kids.length === 0 ? null : `timetable:scroll:${activeTab}`);

  const closeImport = useCallback(() => {
    importToken.current = null;
    setIcsOpen(null);
  }, []);
  const leaveEditor = useCallback(
    (next: () => void) => {
      closeImport();
      if (dirty) setPending(() => next);
      else {
        setDraft(null);
        next();
      }
    },
    [closeImport, dirty],
  );
  useImperativeHandle(leaveRef, () => leaveEditor, [leaveEditor]);

  const filterKey = [...selectedIds].sort().join();
  const [seenFilter, setSeenFilter] = useState(filterKey);
  if (seenFilter !== filterKey) {
    setSeenFilter(filterKey);
    setIcsOpen(null);
    if (dirty) setPending((cur) => cur ?? (() => setChosen(fromFilter())));
    else {
      setDraft(null);
      setChosen(fromFilter());
    }
  }
  if (draft && !kids.some((k) => k.id === draft.memberId)) {
    setDraft(null);
    setPending(null);
    setIcsOpen(null);
  }
  useEffect(() => {
    if (!icsOpen) importToken.current = null;
  }, [icsOpen]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // voice command ("zeig den Stundenplan von Jan"): always apply requested children even if filterKey didn't change
  const kidIdsRef = useRef<Set<string>>(new Set(kids.map((k) => k.id)));
  useEffect(() => {
    kidIdsRef.current = new Set(kids.map((k) => k.id));
  }, [kids]);
  useEffect(
    () =>
      onTimetableRequest(({ memberIds, feature = 'timetable' }) => {
        const valid = memberIds.filter((id) => kidIdsRef.current.has(id));
        const target = feature === 'grades' && !visibleFeatures.includes('grades') ? 'teachers' : feature;
        if ((memberIds.length && !valid.length) || !visibleFeatures.includes(target)) {
          setToast({ tone: 'danger', text: t('schoolExtras.unavailable') });
          return;
        }
        leaveEditor(() => {
          setChosen(valid);
          setSchoolTab(target);
        });
      }),
    [leaveEditor, setChosen, setSchoolTab, visibleFeatures],
  );

  // same logic as the person filter elsewhere: tap = only this child (again = all), long press = add / remove
  const chooseOnly = (id: string) => setChosen((cur) => (cur.length === 1 && cur[0] === id ? [] : [id]));
  const toggleChosen = (id: string) => setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const picked = useMemo(() => kids.filter((k) => chosen.includes(k.id)), [kids, chosen]);
  const shown = useMemo(() => (draft ? kids.filter((k) => k.id === draft.memberId) : picked.length ? picked : kids), [draft, kids, picked]);
  // editing needs exactly one timetable
  const active = shown.length === 1 ? shown[0] : null;
  const selectionKey = JSON.stringify(shown.map((k) => k.id));
  const kidIds = useMemo(() => kids.map((k) => k.id), [kids]);
  const chosenSet = useMemo(() => new Set(chosen), [chosen]);

  const { events: localList } = useLocalEvents();
  const monday = startOfWeek(addDays(startOfDay(today), today.getDay() === 6 ? 2 : today.getDay() === 0 ? 1 : 0), 1).getTime();
  const range = useMemo(() => ({ start: new Date(monday), end: addDays(new Date(monday), 7) }), [monday]);
  const lookaheadRange = useMemo(() => ({ start: today, end: addDays(today, SCHOOL_LOOKAHEAD) }), [today]);
  const { marks } = useHolidayMarks(range, settings.holidays);
  const { marks: lookaheadMarks } = useHolidayMarks(lookaheadRange, settings.holidays);
  const { days: schoolDayStatuses } = useSchoolDays(shown, lookaheadMarks, true);
  const schoolDayByKidId = useMemo(() => new Map(schoolDayStatuses.map((d) => [d.kid.id, d])), [schoolDayStatuses]);
  const freeByDay = useMemo(
    () => schoolFreeMap(localList, range, settings.localCalendarEnabled),
    [localList, range, settings.localCalendarEnabled],
  );
  const days = useMemo(() => schoolWeek(today, marks), [today, marks]);
  const currentParity = schoolWeekParity(days[0].date);
  const activeParity = viewParity ?? currentParity;
  const hasAnyBWeek = shown.some((k) => Boolean(k.timetable?.cellsB));
  const draftSchool = draft?.added.length ? { ...school, custom: [...school.custom, ...draft.added] } : school;
  const subjects = subjectMap(draftSchool, paintColor);

  const todayKey = dayKey(today);
  const tomorrowKey = dayKey(addDays(startOfDay(today), 1));
  const shownIds = useMemo(() => new Set(shown.map((k) => k.id)), [shown]);
  const readyWebUntisAccounts = useMemo(
    () => (webuntis.enabled ? webuntis.accounts.filter((a) => shownIds.has(a.memberId) && isWebUntisAccountReady(a)) : []),
    [webuntis.enabled, webuntis.accounts, shownIds],
  );
  const upcomingSubs = useMemo(
    () => (webuntis.enabled ? webuntis.substitutions.filter((s) => shownIds.has(s.memberId) && s.date >= todayKey) : []),
    [webuntis.enabled, webuntis.substitutions, shownIds, todayKey],
  );
  const memberNameById = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);

  const refreshWebUntis = async () => {
    if (!readyWebUntisAccounts.length || webuntisBusy) return;
    setWebuntisBusy(true);
    try {
      const outcome = await runWebUntisRefresh(readyWebUntisAccounts, shown, school, paintColor);
      const latestConfig = configStore.get();
      if (outcome.addedSubjects.length) {
        const existingIds = new Set(latestConfig.school.custom.map((s) => s.id));
        const novel = outcome.addedSubjects.filter((s) => !existingIds.has(s.id));
        if (novel.length) updateSchool({ custom: [...latestConfig.school.custom, ...novel] });
      }
      for (const patch of outcome.cellPatches) {
        const target = configStore.get().members.find((k) => k.id === patch.memberId);
        if (target?.timetable) patchMember(patch.memberId, { timetable: { ...target.timetable, cells: patch.cells } });
      }
      if (outcome.firstError) {
        setToast({ tone: 'danger', text: outcome.firstError });
      } else {
        setToast({ tone: 'ok', text: t('timetable.webuntisSyncedOk', { n: outcome.totalSubs }) });
      }
    } finally {
      setWebuntisBusy(false);
    }
  };

  const saveDraft = () => {
    if (!draft) return;
    if (dirty) {
      const next = applyTimetableDraft(configStore.get(), draft);
      if (!next) {
        setToast({ tone: 'danger', text: t('timetable.draftConflict') });
        return;
      }
      configStore.set(next);
      playSound('eventSaved');
      haptic('tap');
    }
    setDraft(null);
  };

  if (kids.length === 0) {
    return (
      <>
        <ModuleHeader title={t('titles.timetable')} onSettings={onSettings} />
        <main className="tt-empty-screen">
          <div className="tt-empty">
            <div className="tt-empty-orb" aria-hidden>
              🎒
            </div>
            <h3>{t('timetable.none')}</h3>
            <p className="muted">{t('settings.school.studentsNote')}</p>
            {members.length > 0 && (
              <div className="tt-empty-people">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="chip"
                    style={{ borderColor: m.color }}
                    onClick={() => {
                      haptic('tap');
                      playSound('eventSaved');
                      patchMember(m.id, { timetable: newTimetable('grundschule') });
                    }}
                  >
                    <Avatar member={m} size={24} ring={false} />
                    <span>+ {m.name}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="btn primary" onClick={onSettings}>
              ⚙ {t('timetable.openSettings')}
            </button>
          </div>
        </main>
      </>
    );
  }

  const featureLabel = (id: SchoolFeatureId) => {
    switch (id) {
      case 'timetable':
        return t('schoolExtras.tabTimetable');
      case 'teachers':
        return t('schoolExtras.tabTeachers');
      case 'tasks':
        return t('schoolExtras.tabTasks');
      case 'grades':
        return t('schoolExtras.tabGrades');
      case 'supplies':
        return t('schoolExtras.tabSupplies');
      case 'pack':
        return t('schoolExtras.tabPack');
    }
  };

  const tabOptions: ViewTabOption<SchoolFeatureId>[] = visibleFeatures.map((id) => ({
    id,
    label: featureLabel(id),
  }));

  const timetableAction =
    activeTab === 'timetable' && active
      ? editing
        ? {
            label: t('common.save'),
            icon: 'wappCheck' as const,
            onClick: saveDraft,
          }
        : {
            label: t('timetable.edit'),
            icon: 'edit' as const,
            disabled: webuntisBusy,
            onClick: () => {
              setBrush(subjectsFor(active.timetable!.schoolType, school, paintColor)[0]?.id ?? null);
              setChosen([active.id]);
              setDraft({
                memberId: active.id,
                original: active.timetable!,
                cells: active.timetable!.cells,
                cellsB: active.timetable!.cellsB,
                activeWeek: active.timetable!.cellsB && activeParity === 'B' ? 'B' : 'A',
                added: [],
              });
            },
          }
      : null;

  const singleRowAction =
    visibleFeatures.length <= 1 && timetableAction ? (
      <button
        type="button"
        className={`btn tt-editor-action ${editing ? 'primary' : ''}`}
        disabled={timetableAction.disabled}
        onClick={timetableAction.onClick}
      >
        {timetableAction.label}
      </button>
    ) : undefined;

  return (
    <>
      <ModuleHeader
        title={t('titles.timetable')}
        onSettings={() => leaveEditor(onSettings)}
        actions={singleRowAction}
        memberScope={
          kids.length > 1
            ? {
                mode: 'participants',
                allowedIds: kidIds,
                strictParticipants: true,
                selectedIds: chosenSet,
                onSelectOnly: (id) => leaveEditor(() => chooseOnly(id)),
                onToggle: (id) => leaveEditor(() => toggleChosen(id)),
                onShowAll: () => leaveEditor(() => setChosen([])),
                multiSelect: true,
              }
            : undefined
        }
      />
      {visibleFeatures.length > 1 && (
        <WappToolbar
          tabs={tabOptions}
          value={activeTab}
          ariaLabel={t('titles.timetable')}
          onChange={(id) => {
            if (id !== activeTab) leaveEditor(() => setSchoolTab(id));
          }}
          secondary={
            activeTab === 'timetable' && !editing && shown.length > 0 ? (
              <div className="tt-toolbar-extras">
                {hasAnyBWeek && (
                  <OptionGroup<'A' | 'B'>
                    size="small"
                    label={t('timetable.abWeekLabel')}
                    value={activeParity}
                    onChange={setViewParity}
                    options={[
                      { value: 'A', label: t('timetable.weekA') },
                      { value: 'B', label: t('timetable.weekB') },
                    ]}
                  />
                )}
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    const targetKid = active ?? shown[0];
                    const defaultDay = days.find((d) => d.today) ?? days[0];
                    setOverrideModal({ memberId: targetKid.id, date: dayKey(defaultDay.date) });
                  }}
                >
                  {t('timetable.exceptionBtn')}
                </button>
              </div>
            ) : undefined
          }
          primary={timetableAction}
        />
      )}
      {activeTab === 'supplies' ? (
        <main className="sx-supplies-stage" ref={scrollRef} data-vt-section>
          <SchoolSuppliesPanel key={selectionKey} kids={shown} selectedKidId={active?.id} />
        </main>
      ) : activeTab === 'tasks' ? (
        <main className="view sx-view" ref={scrollRef} data-vt-section>
          <SchoolTasksPanel key={selectionKey} kids={shown} selectedKidId={active?.id} />
        </main>
      ) : activeTab === 'grades' || activeTab === 'teachers' ? (
        <main className="view sx-view" ref={scrollRef} data-vt-section>
          <SchoolSubjectsPanel key={selectionKey} kids={shown} />
        </main>
      ) : activeTab === 'pack' ? (
        <main className="view sx-view" ref={scrollRef} data-vt-section>
          <SchoolPackPanel kids={kids} />
        </main>
      ) : (
        <main className={`view tt-view ${shown.length > 1 ? 'multi' : ''}`} ref={scrollRef} data-vt-section>
          {!editing && webuntis.enabled && (upcomingSubs.length > 0 || readyWebUntisAccounts.length > 0) && (
            <section className="tt-webuntis-banner" aria-label={t('timetable.webuntisBannerTitle')}>
              <div className="tt-webuntis-head">
                <div className="tt-webuntis-title-row">
                  <strong>{t('timetable.webuntisBannerTitle')}</strong>
                  {upcomingSubs.length > 0 ? (
                    <span className="tt-webuntis-count">{upcomingSubs.length}</span>
                  ) : (
                    <span className="muted tt-webuntis-quiet">{t('timetable.webuntisNoChanges')}</span>
                  )}
                </div>
                {readyWebUntisAccounts.length > 0 && (
                  <button
                    type="button"
                    className="btn ghost tt-webuntis-refresh"
                    disabled={webuntisBusy}
                    onClick={() => void refreshWebUntis()}
                  >
                    {webuntisBusy ? t('timetable.webuntisSyncing') : `↻ ${t('timetable.webuntisRefreshBtn')}`}
                  </button>
                )}
              </div>
              {upcomingSubs.length > 0 && (
                <ul className="tt-webuntis-list">
                  {upcomingSubs.slice(0, 8).map((sub) => {
                    const dayLabel =
                      sub.date === todayKey
                        ? t('timetable.webuntisToday')
                        : sub.date === tomorrowKey
                          ? t('timetable.webuntisTomorrow')
                          : fmt(new Date(`${sub.date}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'numeric' });
                    const childName = shown.length > 1 ? memberNameById.get(sub.memberId) : undefined;
                    return (
                      <li key={sub.id} className="tt-webuntis-item">
                        <span className={`tt-webuntis-badge ${sub.status}`}>
                          {sub.status === 'cancelled' ? t('timetable.webuntisCancelled') : t('timetable.webuntisIrregular')}
                        </span>
                        <div className="tt-webuntis-body">
                          <span className="tt-webuntis-main">
                            {childName ? <strong>{childName} · </strong> : null}
                            <strong>{sub.subject}</strong>
                            <span className="muted">
                              {' '}
                              · {dayLabel}, {sub.start}–{sub.end}
                            </span>
                          </span>
                          {(sub.room || sub.note) && (
                            <span className="tt-webuntis-meta muted">
                              {[sub.room ? t('timetable.webuntisRoom', { room: sub.room }) : '', sub.note ?? '']
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
          <div className="tt-sheets">
            {shown.map((k) => {
              const ttForGrid = draft
                ? { ...draft.original, cells: draft.activeWeek === 'B' && draft.cellsB ? draft.cellsB : draft.cells }
                : {
                    ...k.timetable!,
                    cells:
                      k.timetable!.cellsB && activeParity === 'B'
                        ? k.timetable!.cellsB
                        : timetableCellsForDate(
                            { ...k.timetable!, cellsB: activeParity === 'B' ? k.timetable!.cellsB : undefined },
                            days[0].date,
                          ),
                  };
              const kidOverrides = dayOverrides.filter((o) => o.memberId === k.id);
              return (
                <TimetableGrid
                  key={k.id}
                  member={k}
                  timetable={ttForGrid}
                  subjects={subjects}
                  teachers={teachersEnabled ? teachers : []}
                  subjectDisplay={schoolSettings.subjectDisplay}
                  days={days.map((d) => ({ ...d, off: d.off ?? freeByDay.get(dayKey(d.date))?.get(k.id) }))}
                  dayOverrides={kidOverrides}
                  dayStatus={!editing ? schoolDayByKidId.get(k.id) : undefined}
                  titled={shown.length > 1}
                  editing={editing && active?.id === k.id}
                  brush={brush}
                  onPaint={(d, p, v) => setDraft((cur) => cur && paintLesson(cur, d, p, v))}
                />
              );
            })}
          </div>
        </main>
      )}
      {toast && (
        <OverlayToast tone={toast.tone} onClose={() => setToast(null)}>
          {toast.text}
        </OverlayToast>
      )}
      {pending && draft && active && (
        <ConfirmDialog
          title={t('timetable.discardTitle')}
          confirmLabel={t('timetable.discard')}
          onClose={() => setPending(null)}
          onConfirm={() => {
            setPending(null);
            setDraft(null);
            pending();
          }}
        >
          {t('timetable.discardBody', { name: active.name })}
        </ConfirmDialog>
      )}
      {icsOpen && !pending && draft && (
        <IcsImportModal
          title={t('timetable.importIcsTitle')}
          hint={t('timetable.importIcsHint')}
          proxy={proxy}
          onClose={closeImport}
          onIcsLoaded={(icsText) => {
            if (importToken.current !== icsOpen) return null;
            const subs = subjectsFor(draft.original.schoolType, draftSchool, paintColor);
            const res = parseTimetableIcs(icsText, { ...draft.original, cells: draft.cells }, subs, today);
            if (!res.matchedLessons) return t('timetable.importIcsEmpty');
            setDraft((cur) => (cur === draft ? { ...cur, cells: res.cells, added: [...cur.added, ...res.newSubjects] } : cur));
            closeImport();
            haptic('tap');
            setToast({ tone: 'ok', text: t('timetable.importIcsDone', { n: res.matchedLessons }) });
            return null;
          }}
        />
      )}
      {draft && active && (
        <Palette
          subjects={subjectsFor(draft.original.schoolType, draftSchool, paintColor)}
          schoolLabel={SCHOOL_TYPES[draft.original.schoolType]}
          nameLabel={active.name}
          hasBWeek={Boolean(draft.cellsB)}
          activeWeek={draft.activeWeek ?? 'A'}
          onToggleBWeek={() =>
            setDraft((cur) => {
              if (!cur) return cur;
              if (cur.cellsB) return { ...cur, cellsB: undefined, activeWeek: 'A' };
              return { ...cur, cellsB: cur.cells.map((r) => [...r]), activeWeek: 'B' };
            })
          }
          onWeekChange={(w) => setDraft((cur) => (cur ? { ...cur, activeWeek: w } : cur))}
          onCancel={() => leaveEditor(() => {})}
          onImport={() => {
            importToken.current = {};
            setIcsOpen(importToken.current);
          }}
          brush={brush}
          onBrush={setBrush}
          onAdd={(s) => {
            setDraft((cur) => cur && { ...cur, added: [...cur.added, s] });
            setBrush(s.id);
          }}
        />
      )}
      {overrideModal && (
        <DayOverrideModal
          kids={shown}
          initialMemberId={overrideModal.memberId}
          initialDate={overrideModal.date}
          overrides={dayOverrides}
          subjects={subjects}
          onSave={(ov) => {
            upsertDayOverride(ov);
            haptic('tap');
            playSound('eventSaved');
            setOverrideModal(null);
          }}
          onRemove={(memberId, date) => {
            removeDayOverride(memberId, date);
            haptic('tap');
            setOverrideModal(null);
          }}
          onClose={() => setOverrideModal(null)}
        />
      )}
    </>
  );
}

type Row = { kind: 'period'; p: number } | { kind: 'break'; label: string };

function TimetableGrid({
  member,
  timetable,
  subjects,
  teachers,
  subjectDisplay,
  days,
  dayOverrides = [],
  dayStatus,
  titled,
  editing,
  brush,
  onPaint,
}: {
  member: Member;
  timetable: Timetable;
  subjects: Map<string, Subject>;
  teachers: readonly SchoolTeacher[];
  subjectDisplay: SubjectDisplayMode;
  days: DayInfo[];
  dayOverrides?: readonly SchoolDayOverride[];
  dayStatus?: ReturnType<typeof schoolDay>;
  titled: boolean;
  editing: boolean;
  brush: string | null;
  onPaint: (day: number, period: number, value: string | null) => void;
}) {
  const now = useMinute();
  const { periods, cells } = timetable;
  const lastUsed = cells.reduce(
    (max, row) =>
      Math.max(
        max,
        row.reduce((m, c, p) => (c ? p : m), -1),
      ),
    -1,
  );
  const count = editing ? periods.length : Math.min(periods.length, Math.max(lastUsed + 1, 6));
  const empty = lastUsed < 0;

  const rows: Row[] = [];
  const rowOf: number[] = [];
  const breakBefore: boolean[] = [];
  for (let p = 0; p < count; p++) {
    const gap = p > 0 ? minutes(periods[p].start) - minutes(periods[p - 1].end) : 0;
    breakBefore[p] = gap >= BREAK_MIN;
    if (breakBefore[p]) rows.push({ kind: 'break', label: t(gap >= 30 ? 'timetable.lunch' : 'timetable.break', { n: gap }) });
    rows.push({ kind: 'period', p });
    rowOf[p] = rows.length + 1; // grid row (row 1 = day header)
  }

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const current = (d: number, p: number) =>
    days[d].today && !days[d].off && nowMin >= minutes(periods[p].start) && nowMin < minutes(periods[p].end);
  const todayIdx = days.findIndex((d) => d.today && !d.off);

  // --- painting: tap or drag across cells
  const stroke = useRef<{ value: string | null; last: string } | null>(null);
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-cell]');
    if (!el || el.dataset.member !== member.id) return null;
    const [d, p] = el.dataset.cell!.split(':').map(Number);
    return { d, p, key: el.dataset.cell! };
  };
  const handlers = editing
    ? {
        onPointerDown: (e: PointerEvent) => {
          if (!e.isPrimary || e.button !== 0) return;
          const c = cellAt(e.clientX, e.clientY);
          if (!c) return;
          (e.target as Element).releasePointerCapture?.(e.pointerId);
          // tapping a cell that already has the chosen subject clears it
          const value = cells[c.d][c.p] === brush ? null : brush;
          stroke.current = { value, last: c.key };
          onPaint(c.d, c.p, value);
        },
        onPointerMove: (e: PointerEvent) => {
          const s = stroke.current;
          if (!s || !e.isPrimary) return;
          const c = cellAt(e.clientX, e.clientY);
          if (!c || c.key === s.last) return;
          s.last = c.key;
          onPaint(c.d, c.p, s.value);
        },
        onPointerUp: () => (stroke.current = null),
        onPointerCancel: () => (stroke.current = null),
        onPointerLeave: () => (stroke.current = null),
      }
    : {};

  const items: ReactElement[] = [];
  const Cell = editing ? 'button' : 'div';
  days.forEach((day, d) => {
    const dayOv = !editing ? dayOverrides.find((o) => o.date === dayKey(day.date)) : undefined;
    const cancelledSet = dayOv?.cancelledPeriods?.length ? new Set(dayOv.cancelledPeriods) : null;
    let p = 0;
    while (p < count) {
      const id = cells[d][p];
      const isCancelled = Boolean(cancelledSet?.has(p));
      let q = p;
      if (!editing && id && !isCancelled) {
        while (q + 1 < count && cells[d][q + 1] === id && !breakBefore[q + 1] && !cancelledSet?.has(q + 1)) q++;
      }
      const s = id ? subjects.get(id) : undefined;
      const cellTeachers = id && !editing ? teachersForSubject(teachers, member.id, id) : [];
      const teacherLabel = cellTeachers.map((x) => x.name).join(' / ');
      const isNow = !editing && Array.from({ length: q - p + 1 }, (_, i) => current(d, p + i)).some(Boolean);
      const startM = minutes(periods[p].start);
      const endM = minutes(periods[q].end);
      const isPast = !editing && day.today && !day.off && !isNow && nowMin >= endM;
      const nowProgress = isNow && endM > startM ? Math.min(1, Math.max(0.04, (nowMin - startM) / (endM - startM))) : 0;
      const span = q - p + 1;
      const period = p;
      items.push(
        <Cell
          key={`${d}-${p}`}
          type={editing ? 'button' : undefined}
          aria-label={
            editing
              ? t('timetable.editCell', {
                  day: fmt(day.date, { weekday: 'long' }),
                  period: period + 1,
                  time: fmtHHMM(periods[period].start),
                  subject: s?.name ?? (id ? '?' : t('timetable.emptyCell')),
                })
              : undefined
          }
          onClick={
            editing
              ? (event) => {
                  // Touch and mouse already paint on pointerdown. Native keyboard and assistive clicks do not.
                  if (event.detail === 0) onPaint(d, period, id === brush ? null : brush);
                }
              : undefined
          }
          className={`tt-cell ${s ? 'filled' : 'free'} ${span > 1 ? 'double' : ''} ${day.today ? 'today' : ''} ${(day.off || isCancelled) && !editing ? 'off' : ''} ${isCancelled ? 'is-cancelled' : ''} ${isNow && !isCancelled ? 'now' : ''} ${isPast ? 'past' : ''}`}
          style={{
            gridColumn: d + 2,
            gridRow: `${rowOf[p]} / ${rowOf[q] + 1}`,
            ...(s ? ({ '--c': s.color, '--c-ink': contrastInk(s.color) } as CSSProperties) : {}),
          }}
          data-cell={`${d}:${p}`}
          data-member={member.id}
          title={teacherLabel ? `${s?.name} · ${teacherLabel}` : undefined}
        >
          {s ? (
            <>
              <span className="tt-cell-top">
                <span className="tt-dot" aria-hidden />
                {span > 1 && <span className="tt-double">×{span}</span>}
              </span>
              {subjectDisplay === 'short' ? (
                <span className="tt-code" title={s.name}>
                  {s.short}
                </span>
              ) : (
                <>
                  <span className="tt-name">{s.name}</span>
                  <span className="tt-short">{s.short}</span>
                </>
              )}
              {teacherLabel && <span className="tt-teacher">{teacherLabel}</span>}
              {isNow && (
                <span className="tt-progress" aria-hidden style={{ '--p': `${Math.round(nowProgress * 100)}%` } as CSSProperties} />
              )}
            </>
          ) : id ? (
            <span className="tt-short">?</span>
          ) : null}
        </Cell>,
      );
      p = q + 1;
    }
  });

  const statusText = useMemo(() => {
    if (!dayStatus) return null;
    const { title, detail } = schoolDayText(dayStatus, subjects);
    const context = [dayStatus.off, dayStatus.overrideNote, detail, dayStatus.packs.join(', ')].filter(Boolean).join(' · ');
    return {
      title: dayStatus.tomorrow ? `${t('common.tomorrow')}: ${title}` : title,
      context,
      end: dayStatus.end,
      live: Boolean(dayStatus.current),
    };
  }, [dayStatus, subjects]);

  const rowMin = editing ? '44px' : '36px';
  const template = ['auto', ...rows.map((r) => (r.kind === 'break' ? '20px' : `minmax(${rowMin}, 1fr)`))].join(' ');

  return (
    <section className={`tt-sheet ${editing ? 'editing' : ''}`} data-subject-display={subjectDisplay}>
      {(titled || statusText) && (
        <header className="tt-sheet-head">
          <div className="tt-sheet-head-main">
            {titled && (
              <h2 className="tt-sheet-title" style={{ margin: 0 }}>
                <Avatar member={member} size={24} ring={false} />
                <span>{member.name}</span>
              </h2>
            )}
            {statusText && (
              <div className={`tt-status-inline ${statusText.live ? 'is-live' : ''}`}>
                <strong className="tt-status-title">{statusText.title}</strong>
                {statusText.end && <span className="tt-status-end">{t('schoolDay.end', { time: fmtHHMM(statusText.end) })}</span>}
                {statusText.context && <span className="tt-status-ctx">{statusText.context}</span>}
              </div>
            )}
          </div>
        </header>
      )}
      <div className="tt-grid" style={{ gridTemplateRows: template }} {...handlers}>
        {todayIdx >= 0 && !editing && (
          <div className="tt-today-col" aria-hidden style={{ gridColumn: todayIdx + 2, gridRow: `1 / ${rows.length + 2}` }} />
        )}
        <div className="tt-corner" style={{ gridRow: 1, gridColumn: 1 }} />
        {days.map((day, d) => (
          <div key={d} className={`tt-day ${day.today ? 'today' : ''} ${day.off ? 'off' : ''}`} style={{ gridRow: 1, gridColumn: d + 2 }}>
            <span className="tt-wd">{schoolDayName(d)}</span>
            <span className="tt-date">{fmt(day.date, { day: 'numeric', month: 'numeric' })}</span>
            {day.off && (
              <span className="tt-off" title={day.off}>
                {day.off}
              </span>
            )}
          </div>
        ))}
        {rows.map((r, i) =>
          r.kind === 'break' ? (
            <div key={`b${i}`} className="tt-break" style={{ gridRow: i + 2, gridColumn: '1 / -1' }}>
              <span className="tt-break-pill">{r.label}</span>
            </div>
          ) : (
            <div key={`t${i}`} className="tt-time" style={{ gridRow: i + 2, gridColumn: 1 }}>
              <span className="tt-pnum">{r.p + 1}</span>
              <small>{fmtHHMM(periods[r.p].start)}</small>
              <small className="tt-time-end">{fmtHHMM(periods[r.p].end)}</small>
            </div>
          ),
        )}
        {items}
      </div>
      {empty && !editing && <p className="tt-hint muted">{t('timetable.emptyHint')}</p>}
    </section>
  );
}

function Palette({
  subjects,
  schoolLabel,
  nameLabel,
  hasBWeek,
  activeWeek,
  onToggleBWeek,
  onWeekChange,
  onCancel,
  onImport,
  brush,
  onBrush,
  onAdd,
}: {
  subjects: Subject[];
  schoolLabel: string;
  nameLabel: string;
  hasBWeek: boolean;
  activeWeek: 'A' | 'B';
  onToggleBWeek: () => void;
  onWeekChange: (w: 'A' | 'B') => void;
  onCancel: () => void;
  onImport: () => void;
  brush: string | null;
  onBrush: (id: string | null) => void;
  onAdd: (s: Subject) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0]);

  return (
    <div className="tt-palette">
      <div className="tt-draft-actions">
        <strong>{t('timetable.draft', { name: nameLabel })}</strong>
        {hasBWeek ? (
          <OptionGroup<'A' | 'B'>
            size="small"
            label={t('timetable.abWeekLabel')}
            value={activeWeek}
            onChange={onWeekChange}
            options={[
              { value: 'A', label: t('timetable.weekA') },
              { value: 'B', label: t('timetable.weekB') },
            ]}
          />
        ) : null}
        <button type="button" className="btn small" onClick={onToggleBWeek}>
          {hasBWeek ? t('timetable.disableBWeek') : t('timetable.enableBWeek')}
        </button>
        <button type="button" className="btn" onClick={onImport}>
          {t('timetable.importIcsBtn')}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
      <p className="tt-palette-hint muted">{t('timetable.paletteHint', { school: schoolLabel })}</p>
      <div className="tt-palette-chips">
        {subjects.map((s) => (
          <button
            key={s.id}
            className={`tt-subject ${brush === s.id ? 'on' : ''}`}
            style={{ '--c': s.color } as CSSProperties}
            aria-pressed={brush === s.id}
            onClick={() => onBrush(s.id)}
          >
            {s.name}
          </button>
        ))}
        <button className={`tt-subject eraser ${brush === null ? 'on' : ''}`} aria-pressed={brush === null} onClick={() => onBrush(null)}>
          {t('timetable.eraser')}
        </button>
        <button className="tt-subject add" onClick={() => setAdding((v) => !v)}>
          {t('timetable.addSubject')}
        </button>
      </div>
      {adding && (
        <div className="tt-add">
          <input
            value={name}
            aria-label={t('timetable.subjectName')}
            placeholder={t('timetable.subjectName')}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <div className="swatches">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                className={`swatch ${color === c ? 'on' : ''}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
                aria-pressed={color === c}
              />
            ))}
          </div>
          <button
            className="btn primary"
            disabled={!name.trim()}
            onClick={() => {
              onAdd(newSubject(name, color));
              setName('');
              setAdding(false);
            }}
          >
            {t('timetable.add')}
          </button>
        </div>
      )}
    </div>
  );
}

async function runWebUntisRefresh(
  accounts: readonly WebUntisChildConfig[],
  kids: readonly Member[],
  school: { colors: Record<string, string>; custom: Subject[] },
  paintColor: Paint,
): Promise<{
  totalSubs: number;
  firstError: string | null;
  addedSubjects: Subject[];
  cellPatches: { memberId: string; cells: (string | null)[][] }[];
}> {
  let totalSubs = 0;
  let firstError: string | null = null;
  const addedSubjects: Subject[] = [];
  const cellPatches: { memberId: string; cells: (string | null)[][] }[] = [];
  let runningCustom = [...school.custom];

  for (const cfg of accounts) {
    try {
      const res = await syncWebUntisChild(cfg);
      totalSubs += res.substitutions.length;
      const kid = kids.find((k) => k.id === cfg.memberId);
      if (cfg.updateTimetable && kid?.timetable) {
        const known = subjectsFor(kid.timetable.schoolType, { colors: school.colors, custom: runningCustom }, paintColor);
        const plan = mapWebUntisToTimetable(res.rawLessons, res.subjectMap, kid.timetable, known);
        if (plan.newSubjects.length) {
          runningCustom = [...runningCustom, ...plan.newSubjects];
          addedSubjects.push(...plan.newSubjects);
        }
        if (plan.matchedLessons > 0) cellPatches.push({ memberId: cfg.memberId, cells: plan.cells });
      }
    } catch (err) {
      if (!firstError) {
        if (err instanceof WebUntisError && err.code === 'cors_blocked') firstError = t('timetable.webuntisErrorCors');
        else if (err instanceof WebUntisError && err.code === 'auth_failed') firstError = t('timetable.webuntisErrorAuth');
        else firstError = t('timetable.webuntisErrorGeneric');
      }
    }
  }
  return { totalSubs, firstError, addedSubjects, cellPatches };
}

function DayOverrideModal({
  kids,
  initialMemberId,
  initialDate,
  overrides,
  subjects,
  onSave,
  onRemove,
  onClose,
}: {
  kids: readonly Member[];
  initialMemberId: string;
  initialDate: string;
  overrides: readonly SchoolDayOverride[];
  subjects: Map<string, Subject>;
  onSave: (override: Omit<SchoolDayOverride, 'id'>) => void;
  onRemove: (memberId: string, date: string) => void;
  onClose: () => void;
}) {
  const [memberId, setMemberId] = useState(initialMemberId);
  const [date, setDate] = useState(initialDate);
  const existing = overrides.find((o) => o.memberId === memberId && o.date === date);
  const [cancelled, setCancelled] = useState<number[]>(() => existing?.cancelledPeriods ?? []);
  const [endTime, setEndTime] = useState(() => existing?.endTime ?? '');
  const [note, setNote] = useState(() => existing?.note ?? '');

  const kid = kids.find((k) => k.id === memberId) ?? kids[0];
  const dayDate = new Date(`${date}T12:00:00`);
  const wdIdx = dayDate.getDay() - 1;
  const cellsForDay = kid?.timetable && wdIdx >= 0 && wdIdx < 5 ? (timetableCellsForDate(kid.timetable, dayDate)[wdIdx] ?? []) : [];

  const selectTarget = (nextMember: string, nextDate: string) => {
    setMemberId(nextMember);
    setDate(nextDate);
    const found = overrides.find((o) => o.memberId === nextMember && o.date === nextDate);
    setCancelled(found?.cancelledPeriods ?? []);
    setEndTime(found?.endTime ?? '');
    setNote(found?.note ?? '');
  };

  const togglePeriod = (p: number) => {
    setCancelled((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p].sort((a, b) => a - b)));
  };

  const canSave = cancelled.length > 0 || Boolean(endTime) || Boolean(note.trim());

  return (
    <Modal onClose={onClose} label={t('timetable.exceptionTitle')}>
      <div className="modal event-editor">
        <div className="event-editor-head">
          <h2>{t('timetable.exceptionTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          {kids.length > 1 && (
            <div className="event-field">
              <span>{t('timetable.kids')}</span>
              <div className="chip-row">
                {kids.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className={`chip ${memberId === k.id ? 'on' : ''}`}
                    onClick={() => selectTarget(k.id, date)}
                  >
                    <Avatar member={k} size={22} ring={false} />
                    {k.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('calendar.local.dateLabel')}</span>
            <input type="date" value={date} onChange={(e) => e.target.value && selectTarget(memberId, e.target.value)} />
          </label>

          {cellsForDay.some(Boolean) && (
            <div className="event-field">
              <span>{t('timetable.exceptionCancelLabel')}</span>
              <div className="chip-row">
                {cellsForDay.map((subId, p) => {
                  if (!subId) return null;
                  const sub = subjects.get(subId);
                  const on = cancelled.includes(p);
                  return (
                    <button key={p} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => togglePeriod(p)}>
                      {p + 1}. {sub?.short ?? subId} {on ? '✕' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('timetable.exceptionEndLabel')}</span>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('timetable.exceptionNoteLabel')}</span>
              <input
                type="text"
                value={note}
                placeholder={t('timetable.exceptionNotePlaceholder')}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="modal-actions">
          {existing && (
            <button type="button" className="btn danger" onClick={() => onRemove(memberId, date)}>
              {t('common.delete')}
            </button>
          )}
          <span className="board-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!canSave}
            onClick={() =>
              onSave({
                memberId,
                date,
                cancelledPeriods: cancelled.length ? cancelled : undefined,
                endTime: endTime || undefined,
                note: note.trim() || undefined,
              })
            }
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
