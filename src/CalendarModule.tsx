import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { softly } from './lib/transition';
import type { CalEvent, ViewMode } from './types';
import { useStore } from './store';
import {
  anchorForView,
  dominantMonth,
  fmt,
  fmtTime,
  rollingFetchRange,
  rollingRange,
  rollingTitle,
  compactRollingTitle,
  startOfDay,
  stepAnchor,
} from './lib/dates';
import { filterCalendarEvents, useEvents } from './lib/events';
import { proxyOf } from './lib/icsFetch';
import {
  addLocalEventException,
  newLocalEvent,
  occurrenceDraft,
  saveOccurrence,
  toYmd,
  useLocalEvents,
  type LocalEvent,
} from './lib/localEvents';
import { playSound } from './lib/sounds';
import { useHolidayMarks } from './lib/holidays';
import { clampDays, idleResetApplies } from './lib/config';
import { isSameDay } from './lib/dates';
import { useIsPhone, useSessionState, useSessionTab, useSwipe } from './lib/hooks';
import { Modal } from './components/Modal';
import { Header } from './components/Header';
import { EventDetail } from './components/EventDetail';
import { EventEditor } from './components/EventEditor';
import { TimeGridView } from './views/TimeGridView';
import { MonthView } from './views/MonthView';
import { YearView } from './views/YearView';
import { AgendaView } from './views/AgendaView';
import { WeekAgendaView } from './views/WeekAgendaView';
import { onMinute, useToday } from './lib/clock';
import { onCalendarRequest } from './lib/calendarNav';
import { t } from './i18n';

interface Props {
  /** changes when the settings panel closes -> reload calendars */
  reloadKey: number;
  settingsOpen: boolean;
  onSettings: () => void;
  onOpenTimetable?: (memberId: string) => void;
  onOpenModule?: (moduleId: string) => void;
}

export function CalendarModule({ reloadKey, settingsOpen, onSettings, onOpenTimetable, onOpenModule }: Props) {
  const { settings, updateSettings, members, calendars, selectedIds, memberById, deviceMemberId } = useStore();
  const { events: localList, upsert: upsertLocal, remove: removeLocal } = useLocalEvents();
  const [liveDays, setLiveDays] = useState<number | null>(null);
  const nDays = liveDays ?? settings.multiDays;
  const phone = useIsPhone();
  /** Seven columns are unreadable on portrait tablets: the week becomes a day strip with an agenda. */
  const narrow = useIsPhone(900);
  const [view, setView] = useSessionTab<ViewMode>('calendar', settings.defaultView);
  const activeView: ViewMode = phone && view === 'week' ? 'agenda' : view;
  const [date, setDate] = useSessionState('calendar:date', () => anchorForView(activeView, new Date(), settings.weekStartsOn));
  const [picked, setPicked] = useSessionState<Date | null>('calendar:picked', null);
  const [dayList, setDayList] = useState<{ date: Date; schoolIds: string[] } | null>(null);
  const pickYearCols = () => {
    if (typeof window === 'undefined') return 4;
    const w = window.innerWidth;
    if (w <= 420) return 1;
    if (w <= 640) return 2;
    if (w <= 960) return 3;
    return 4;
  };
  const [yearCols, setYearCols] = useState(pickYearCols);

  useEffect(() => {
    const sync = () => setYearCols(pickYearCols());
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);
  const [selected, setSelected] = useState<CalEvent | null>(null);
  const [editingLocal, setEditingLocal] = useState<{ ev: LocalEvent; isNew: boolean; source?: LocalEvent; occurrence?: string } | null>(
    null,
  );
  const [nonce, setNonce] = useState(0);
  const [jumpNonce, setJumpNonce] = useState(0);
  const [banner, setBanner] = useState<string | undefined>();
  const [mountedAt] = useState(Date.now);
  const lastInteraction = useRef(mountedAt);

  const firstReload = useRef(true);
  useEffect(() => {
    if (firstReload.current) firstReload.current = false;
    else setNonce((n) => n + 1);
  }, [reloadKey]);

  const range = useMemo(() => rollingFetchRange(activeView, date, nDays, yearCols), [activeView, date, nDays, yearCols]);
  const [liveAnchor, setLiveAnchor] = useState<Date | null>(null);
  const anchor = liveAnchor ?? date;
  const visibleRange = useMemo(() => rollingRange(activeView, anchor, nDays), [activeView, anchor, nDays]);
  const { events, loading, status, lastUpdated } = useEvents(range, members, calendars, proxyOf(settings), nonce);
  const { marks } = useHolidayMarks(range, settings.holidays);

  // calendar problems shown at the person: memberId -> message
  const memberIssues = useMemo(() => {
    const out: Record<string, string> = {};
    for (const c of calendars) {
      const st = status[c.id];
      if (!st || st.state === 'ok') continue;
      for (const id of c.memberIds) out[id] = (out[id] ? out[id] + '\n' : '') + `${c.name}: ${st.message}`;
    }
    return out;
  }, [calendars, status]);

  // periodic refresh + refresh when the app comes back to the foreground
  useEffect(() => {
    const t = setInterval(() => setNonce((n) => n + 1), settings.refreshMinutes * 60_000);
    const onVis = () => document.visibilityState === 'visible' && setNonce((n) => n + 1);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [settings.refreshMinutes]);

  // after inactivity jump back to the default view / today (wall display mode)
  useEffect(() => {
    const mark = () => (lastInteraction.current = Date.now());
    window.addEventListener('pointerdown', mark, { passive: true });
    window.addEventListener('keydown', mark);
    return () => {
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);
  useEffect(
    () =>
      onMinute(() => {
        if (!settings.idleResetMinutes || settingsOpen) return;
        // A phone keeps its place, but starts at today again on a new day.
        if (!idleResetApplies(settings, phone) && isSameDay(new Date(lastInteraction.current), new Date())) return;
        if (Date.now() - lastInteraction.current < settings.idleResetMinutes * 60_000) return;
        setSelected(null);
        setPicked(null);
        setDayList(null);
        const resetView: ViewMode = phone && settings.defaultView === 'week' ? 'agenda' : settings.defaultView;
        setView(resetView);
        setDate(anchorForView(resetView, new Date(), settings.weekStartsOn));
      }),
    [settings, settings.defaultView, settings.weekStartsOn, settingsOpen, setDate, setPicked, setView, phone],
  );

  // the voice control: "geh in die Wochenansicht", "zeig mir den nächsten Monat"
  useEffect(
    () =>
      onCalendarRequest((r) => {
        lastInteraction.current = Date.now();
        softly(() => {
          setSelected(r.event ?? null);
          const requestedView = r.view ?? activeView;
          const nextView: ViewMode = phone && requestedView === 'week' ? 'agenda' : requestedView;
          if (r.view) setView(nextView);
          const targetDate = r.date ?? r.event?.start;
          setPicked(targetDate ? startOfDay(targetDate) : null);
          setDayList(null);
          if (targetDate) setDate(anchorForView(nextView, targetDate, settings.weekStartsOn));
          else if (r.view) setDate((d) => anchorForView(nextView, d, settings.weekStartsOn));
        });
      }),
    [activeView, phone, settings.weekStartsOn, setDate, setPicked, setView],
  );

  // date rollover at midnight: keep "today" current if the user is looking at today
  const today = useToday();
  const prevDay = useRef(today.getTime());
  useEffect(() => {
    if (today.getTime() === prevDay.current) return;
    setDate((d) => (d.getTime() === prevDay.current ? anchorForView(activeView, today, settings.weekStartsOn) : d));
    prevDay.current = today.getTime();
    setNonce((n) => n + 1);
  }, [today, activeView, settings.weekStartsOn, setDate]);
  // only re-render the calendar frame at midnight; the current-time line in TimeGridView ticks by itself
  const step = useCallback(
    (dir: 1 | -1) => {
      setPicked(null);
      setDate(stepAnchor(activeView, anchor, dir, settings.weekStartsOn, nDays));
      setJumpNonce((n) => n + 1);
    },
    [activeView, anchor, settings.weekStartsOn, nDays, setDate, setPicked],
  );
  const swipe = useSwipe(step);
  const open = useCallback(
    (v: ViewMode, d: Date) => {
      const nextView: ViewMode = phone && v === 'week' ? 'agenda' : v;
      softly(() => {
        setPicked(nextView === 'day' ? d : null);
        setView(nextView);
        setDate(anchorForView(nextView, d, settings.weekStartsOn));
      });
    },
    [phone, settings.weekStartsOn, setDate, setPicked, setView],
  );

  const visible = useMemo(() => filterCalendarEvents(events, selectedIds, memberById), [events, selectedIds, memberById]);

  /** Pinch / stepper: 1 day = day view, 2–6 = N-days view, 7 = week view (desktop/tablet); `commit = false` previews without saving mid-gesture. */
  const setDayCount = useCallback(
    (n: number, start?: Date, commit = true) => {
      const clamped = clampDays(n);
      if (start) setDate(startOfDay(start));
      if (n <= 1) {
        setLiveDays(null);
        setView('day');
      } else if (n >= 7 && !narrow) {
        setLiveDays(null);
        setView('week');
      } else {
        setView('days');
        if (commit) {
          setLiveDays(null);
          if (clamped !== settings.multiDays) updateSettings({ multiDays: clamped });
        } else {
          setLiveDays(clamped);
        }
      }
    },
    [narrow, settings.multiDays, updateSettings, setDate, setView],
  );

  // is today currently visible on screen?
  const month = activeView === 'month' ? dominantMonth(anchor) : null;
  const inPeriod = (d: Date) =>
    month ? d.getFullYear() === month.year && d.getMonth() === month.month : d >= visibleRange.start && d < visibleRange.end;
  const showsToday = inPeriod(today);
  const target = picked && inPeriod(picked) ? picked : showsToday ? today : month ? new Date(month.year, month.month, 1) : anchor;

  const createEvent = useCallback(
    (d: Date, startTime?: string, endTime?: string) => {
      if (settings.localCalendarEnabled && members.length > 0) {
        const who = selectedIds.size > 0 ? [...selectedIds] : deviceMemberId ? [deviceMemberId] : members.map((m) => m.id);
        const base = newLocalEvent(who, toYmd(d));
        const ev: LocalEvent = startTime
          ? { ...base, allDay: false, startTime, endTime: endTime && endTime > startTime ? endTime : startTime }
          : base;
        setEditingLocal({ ev, isNew: true });
      }
    },
    [settings.localCalendarEnabled, members, selectedIds, deviceMemberId],
  );

  const viewProps = useMemo(
    () => ({
      date,
      now: today,
      events: visible,
      onEvent: setSelected,
      onOpen: open,
      onDayList: (date: Date, schoolIds: string[] = []) => setDayList({ date, schoolIds }),
      marks,
      onAnchorChange: setDate,
      onLiveDate: setLiveAnchor,
      onCreateEvent: settings.localCalendarEnabled && members.length > 0 ? createEvent : undefined,
    }),
    [date, today, visible, open, marks, setDate, settings.localCalendarEnabled, members.length, createEvent],
  );

  return (
    <>
      <Header
        title={rollingTitle(activeView, anchor, settings.weekStartsOn, nDays)}
        compactTitle={compactRollingTitle(activeView, anchor, settings.weekStartsOn, nDays)}
        view={activeView}
        multiDays={nDays}
        onMultiDays={(n) => setDayCount(n)}
        onStep={step}
        loading={loading}
        onView={(v) => {
          if (v === activeView) return;
          softly(() => {
            setView(v);
            setDate(anchorForView(v, target, settings.weekStartsOn));
          });
        }}
        onToday={() => {
          setPicked(null);
          setDate(anchorForView(activeView, new Date(), settings.weekStartsOn));
          setJumpNonce((n) => n + 1);
        }}
        onRefresh={() => setNonce((n) => n + 1)}
        onSettings={onSettings}
        onCreateEvent={settings.localCalendarEnabled && members.length > 0 ? () => createEvent(target) : undefined}
        memberIssues={memberIssues}
        onMemberIssue={setBanner}
        away={!showsToday}
      />
      {banner && (
        <div className="banner error" onClick={() => setBanner(undefined)}>
          {banner} <span className="muted">{t('common.tapToClose')}</span>
        </div>
      )}
      <main className="view" data-vt-section {...(activeView === 'agenda' || (narrow && activeView === 'week') ? swipe : {})}>
        {/* one slot for all time-grid views so a pinch gesture survives switching between them */}
        {(activeView === 'day' || activeView === 'days' || (activeView === 'week' && !narrow)) && (
          <TimeGridView
            {...viewProps}
            days={activeView === 'day' ? 1 : activeView === 'week' ? 7 : nDays}
            jumpNonce={jumpNonce}
            onDayCount={setDayCount}
            onOpenTimetable={onOpenTimetable}
          />
        )}
        {activeView === 'week' && narrow && <WeekAgendaView {...viewProps} jumpNonce={jumpNonce} />}
        {activeView === 'month' && <MonthView key={jumpNonce} {...viewProps} />}
        {activeView === 'year' && <YearView key={jumpNonce} {...viewProps} yearCols={yearCols} />}
        {activeView === 'agenda' && <AgendaView {...viewProps} />}
      </main>
      {dayList && (
        <Modal label={fmt(dayList.date, { dateStyle: 'long' })} onClose={() => setDayList(null)}>
          <div className="modal cal-day-list">
            <AgendaView
              {...viewProps}
              date={dayList.date}
              singleDay
              onCreateEvent={undefined}
              onOpen={(v, d) => {
                setDayList(null);
                open(v, d);
              }}
              onEvent={(e) => {
                setDayList(null);
                setSelected(e);
              }}
            />
            {onOpenTimetable &&
              dayList.schoolIds.map((id) => {
                const member = memberById.get(id);
                return (
                  member && (
                    <button
                      key={id}
                      className="btn"
                      onClick={() => {
                        setDayList(null);
                        onOpenTimetable(id);
                      }}
                    >
                      {t('titles.timetable')} · {member.name}
                    </button>
                  )
                );
              })}
            {viewProps.onCreateEvent && (
              <button
                className="btn primary"
                onClick={() => {
                  setDayList(null);
                  createEvent(dayList.date);
                }}
              >
                {t('calendar.local.addBtn')}
              </button>
            )}
            <button className="btn" onClick={() => setDayList(null)}>
              {t('common.close')}
            </button>
          </div>
        </Modal>
      )}
      {lastUpdated && <div className="statusline muted">{t('calendar.updated', { time: fmtTime(lastUpdated) })}</div>}
      {selected && (
        <EventDetail
          key={selected.key}
          event={selected}
          onClose={() => setSelected(null)}
          onEdit={(id, occurrence) => {
            const found = localList.find((x) => x.id === id);
            setSelected(null);
            if (found)
              setEditingLocal({ ev: occurrence ? occurrenceDraft(found, occurrence) : found, isNew: false, source: found, occurrence });
          }}
          onDelete={(id, occurrence) => {
            if (occurrence) addLocalEventException(id, occurrence);
            else removeLocal(id);
            setSelected(null);
          }}
          onOpenModule={
            onOpenModule
              ? (modId) => {
                  setSelected(null);
                  onOpenModule(modId);
                }
              : undefined
          }
        />
      )}
      {editingLocal && (
        <EventEditor
          initial={editingLocal.ev}
          occurrence={!!editingLocal.occurrence}
          stale={!editingLocal.isNew && localList.find((e) => e.id === editingLocal.ev.id) !== editingLocal.source}
          initialDate={editingLocal.ev.date ? new Date(`${editingLocal.ev.date}T00:00:00`) : date}
          isNew={editingLocal.isNew}
          onSave={(ev) => {
            if (editingLocal.occurrence && editingLocal.source) saveOccurrence(editingLocal.source, editingLocal.occurrence, ev);
            else upsertLocal(ev);
            playSound('eventSaved');
            setEditingLocal(null);
          }}
          onDelete={
            editingLocal.isNew
              ? undefined
              : () => {
                  if (editingLocal.occurrence) addLocalEventException(editingLocal.ev.id, editingLocal.occurrence);
                  else removeLocal(editingLocal.ev.id);
                  setEditingLocal(null);
                }
          }
          onClose={() => setEditingLocal(null)}
        />
      )}
    </>
  );
}
