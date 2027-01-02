import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { softly } from './lib/transition';
import type { CalEvent, ViewMode } from './types';
import { useStore } from './store';
import {
  addDays,
  anchorForView,
  fmt,
  fmtTime,
  rollingFetchRange,
  rollingRange,
  rollingTitle,
  compactRollingTitle,
  startOfDay,
  startOfWeek,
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
import { Header } from './components/Header';
import { EventDetail } from './components/EventDetail';
import { EventEditor } from './components/EventEditor';
import { TimeGridView } from './views/TimeGridView';
import { YearView } from './views/YearView';
import { AgendaView } from './views/AgendaView';
import { OverviewView } from './views/OverviewView';
import { OverviewPhone } from './views/OverviewPhone';
import { openInSight, overviewAt, overviewMonth, type OverviewOpen } from './lib/calendarWeek';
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
  const phone = useIsPhone();
  /** Seven columns are unreadable on portrait tablets: the overview becomes a small month with the week as a list. */
  const narrow = useIsPhone(900);
  const maxDays = narrow ? 6 : 7;
  const nDays = Math.min(maxDays, liveDays ?? settings.multiDays);
  const [view, setView] = useSessionTab<ViewMode>('calendar', settings.defaultView);
  const activeView: ViewMode = view === 'week' ? 'month' : view;
  const overview = activeView === 'month';
  const [openAt, setOpenAt] = useSessionState<OverviewOpen>('calendar:open', () => overviewAt(new Date(), settings.weekStartsOn).open);
  const [date, setDate] = useSessionState('calendar:date', () =>
    overview ? overviewAt(new Date(), settings.weekStartsOn).anchor : anchorForView(activeView, new Date(), settings.weekStartsOn),
  );
  /** set by the overview: call it before a change that should be seen moving */
  const beforeMove = useRef<(() => void) | null>(null);
  const [picked, setPicked] = useSessionState<Date | null>('calendar:picked', null);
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
  const { events, loading, status, lastUpdated, outdated } = useEvents(range, members, calendars, proxyOf(settings), nonce);
  const { marks } = useHolidayMarks(range, settings.holidays);

  /** Goes to a view and a day. 'week' is the overview with that week open, 'month' the whole month. */
  const goTo = useCallback(
    (v: ViewMode, d: Date, day: Date | null = null) => {
      const inOverview = v === 'week' || v === 'month';
      setView(v === 'week' ? 'month' : v);
      setLiveAnchor(null);
      if (inOverview) {
        const at = overviewAt(v === 'month' ? new Date(d.getFullYear(), d.getMonth(), 1) : d, settings.weekStartsOn, day);
        // the narrow overview always shows one week as a list
        const whole = v === 'month' && !narrow;
        setOpenAt(whole ? { week: null, day: null } : at.open);
        setDate(whole ? anchorForView('month', d, settings.weekStartsOn) : at.anchor);
      } else setDate(anchorForView(v, d, settings.weekStartsOn));
      setJumpNonce((n) => n + 1);
    },
    [narrow, settings.weekStartsOn, setDate, setOpenAt, setView],
  );
  /** the day the screen is about right now */
  const shownDay = useRef(new Date(mountedAt));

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
        goTo(settings.defaultView, new Date());
      }),
    [settings, settingsOpen, setPicked, goTo, phone],
  );

  // the voice control: "geh in die Wochenansicht", "zeig mir den nächsten Monat"
  useEffect(
    () =>
      onCalendarRequest((r) => {
        lastInteraction.current = Date.now();
        softly(() => {
          setSelected(r.event ?? null);
          const targetDate = r.date ?? r.event?.start;
          setPicked(targetDate ? startOfDay(targetDate) : null);
          // a day or an event while the overview is open: unfold that day
          if (overview && targetDate && !r.view) goTo('week', targetDate, startOfDay(targetDate));
          else if (targetDate || r.view) goTo(r.view ?? activeView, targetDate ?? shownDay.current);
        });
      }),
    [activeView, overview, setPicked, goTo],
  );

  // date rollover at midnight: keep "today" current if the user is looking at today
  const today = useToday();
  const prevDay = useRef(today.getTime());
  useEffect(() => {
    if (today.getTime() === prevDay.current) return;
    const before = startOfWeek(new Date(prevDay.current), settings.weekStartsOn).getTime();
    if (overview) {
      if (openAt.week?.getTime() === before && startOfWeek(today, settings.weekStartsOn).getTime() !== before) goTo('week', today);
    } else setDate((d) => (d.getTime() === prevDay.current ? anchorForView(activeView, today, settings.weekStartsOn) : d));
    prevDay.current = today.getTime();
    setNonce((n) => n + 1);
  }, [today, activeView, overview, openAt.week, settings.weekStartsOn, setDate, goTo]);
  // only re-render the calendar frame at midnight; the current-time line in TimeGridView ticks by itself
  const step = useCallback(
    (dir: 1 | -1) => {
      setPicked(null);
      if (overview && openAt.week) {
        // the next week unfolds, the rest of the month stays where it is
        const from = openInSight(openAt, anchor) ? openAt.week : addDays(anchor, 7);
        const { open: next, anchor: top } = overviewAt(addDays(from, dir * 7), settings.weekStartsOn);
        beforeMove.current?.();
        setOpenAt(next);
        if (!narrow) return;
        setLiveAnchor(null);
        setDate(top);
      } else setDate(stepAnchor(activeView, anchor, dir, settings.weekStartsOn, nDays));
      setJumpNonce((n) => n + 1);
    },
    [activeView, overview, narrow, openAt, setOpenAt, anchor, settings.weekStartsOn, nDays, setDate, setPicked],
  );
  const swipe = useSwipe(step);
  const open = useCallback(
    (v: ViewMode, d: Date) => {
      softly(() => {
        setPicked(v === 'day' ? d : null);
        goTo(v, d);
      });
    },
    [goTo, setPicked],
  );

  const visible = useMemo(() => filterCalendarEvents(events, selectedIds, memberById), [events, selectedIds, memberById]);

  /** Pinch / stepper: 1 day = day view, from 2 on N-days view; `commit = false` previews without saving mid-gesture. */
  const setDayCount = useCallback(
    (n: number, start?: Date, commit = true) => {
      const clamped = Math.min(maxDays, clampDays(n));
      if (start) setDate(startOfDay(start));
      if (n <= 1) {
        setLiveDays(null);
        setView('day');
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
    [maxDays, settings.multiDays, updateSettings, setDate, setView],
  );

  // is today currently visible on screen?
  const month = overview ? overviewMonth(openAt, anchor, today) : null;
  const openWeek = overview && openInSight(openAt, anchor) ? openAt.week : null;
  const inPeriod = (d: Date) => {
    if (openWeek) return d >= openWeek && d < addDays(openWeek, 7);
    if (month) return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
    return d >= visibleRange.start && d < visibleRange.end;
  };
  const showsToday = inPeriod(today);
  const target =
    openWeek && openAt.day ? openAt.day : picked && inPeriod(picked) ? picked : showsToday ? today : (openWeek ?? month ?? anchor);
  useEffect(() => {
    shownDay.current = target;
  });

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
      onDay: (d: Date) => {
        softly(() => goTo('week', d, startOfDay(d)));
      },
      marks,
      onAnchorChange: setDate,
      onLiveDate: setLiveAnchor,
      onCreateEvent: settings.localCalendarEnabled && members.length > 0 ? createEvent : undefined,
    }),
    [date, today, visible, open, goTo, marks, setDate, settings.localCalendarEnabled, members.length, createEvent],
  );

  const Overview = narrow ? OverviewPhone : OverviewView;
  return (
    <>
      <Header
        title={month ? fmt(month, { month: 'long', year: 'numeric' }) : rollingTitle(activeView, anchor, settings.weekStartsOn, nDays)}
        compactTitle={
          month ? fmt(month, { month: 'long', year: 'numeric' }) : compactRollingTitle(activeView, anchor, settings.weekStartsOn, nDays)
        }
        view={activeView}
        multiDays={nDays}
        maxDays={maxDays}
        onMultiDays={(n) => setDayCount(n)}
        onStep={step}
        loading={loading}
        onView={(v) => {
          if (v === activeView) return;
          softly(() => {
            // the overview comes back as it was left: with a week open or as the whole month
            goTo(v === 'month' && openAt.week ? 'week' : v, target);
          });
        }}
        onToday={() => {
          setPicked(null);
          beforeMove.current?.();
          goTo(overview ? 'week' : activeView, new Date());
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
      <main className="view" data-vt-section {...(activeView === 'agenda' ? swipe : {})}>
        {/* one slot for all time-grid views so a pinch gesture survives switching between them */}
        {(activeView === 'day' || activeView === 'days') && (
          <TimeGridView
            {...viewProps}
            days={activeView === 'day' ? 1 : nDays}
            jumpNonce={jumpNonce}
            onDayCount={setDayCount}
            onOpenTimetable={onOpenTimetable}
          />
        )}
        {overview && (
          <Overview
            {...viewProps}
            open={openAt}
            onOpenChange={setOpenAt}
            jumpNonce={jumpNonce}
            prepareRef={beforeMove}
            onOpenTimetable={onOpenTimetable}
          />
        )}
        {activeView === 'year' && <YearView key={jumpNonce} {...viewProps} yearCols={yearCols} />}
        {activeView === 'agenda' && <AgendaView {...viewProps} />}
      </main>
      {lastUpdated && (
        <div className="statusline muted">
          {t('calendar.updated', { time: fmtTime(lastUpdated) })}
          {!!outdated?.length && ` · ${t('calendar.outdated', { names: outdated.join(', ') })}`}
        </div>
      )}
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
