import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { softly } from './lib/transition';
import type { CalEvent, ViewMode } from './types';
import { useStore } from './store';
import { anchorForView, dominantMonth, fmtTime, rollingFetchRange, rollingRange, rollingTitle, startOfDay, stepAnchor } from './lib/dates';
import { proxyOf, useEvents } from './lib/events';
import { newLocalEvent, toYmd, useLocalEvents, type LocalEvent } from './lib/localEvents';
import { playSound } from './lib/sounds';
import { useHolidayMarks } from './lib/holidays';
import { clampDays } from './lib/config';
import { useSwipe } from './lib/hooks';
import { Header, MemberFilter } from './components/Header';
import { EventDetail } from './components/EventDetail';
import { EventEditor } from './components/EventEditor';
import { TimeGridView } from './views/TimeGridView';
import { MonthView } from './views/MonthView';
import { YearView } from './views/YearView';
import { AgendaView } from './views/AgendaView';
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
  const { settings, updateSettings, members, calendars, selectedIds, memberById } = useStore();
  const { events: localList, upsert: upsertLocal, remove: removeLocal } = useLocalEvents();
  const [liveDays, setLiveDays] = useState<number | null>(null);
  const nDays = liveDays ?? settings.multiDays;
  const [view, setView] = useState<ViewMode>(settings.defaultView);
  const [date, setDate] = useState(() => anchorForView(settings.defaultView, new Date(), settings.weekStartsOn));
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
  const [editingLocal, setEditingLocal] = useState<{ ev: LocalEvent; isNew: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [jumpNonce, setJumpNonce] = useState(0);
  const [banner, setBanner] = useState<string | undefined>();
  const [viewNotice, setViewNotice] = useState<string | undefined>();
  const [mountedAt] = useState(Date.now);

  useEffect(() => {
    if (!viewNotice) return;
    const id = window.setTimeout(() => setViewNotice(undefined), 2800);
    return () => window.clearTimeout(id);
  }, [viewNotice]);
  const lastInteraction = useRef(mountedAt);

  const firstReload = useRef(true);
  useEffect(() => {
    if (firstReload.current) firstReload.current = false;
    else setNonce((n) => n + 1);
  }, [reloadKey]);

  const range = useMemo(() => rollingFetchRange(view, date, nDays, yearCols), [view, date, nDays, yearCols]);
  const visibleRange = useMemo(() => rollingRange(view, date, nDays), [view, date, nDays]);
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
        if (Date.now() - lastInteraction.current < settings.idleResetMinutes * 60_000) return;
        setSelected(null);
        setView(settings.defaultView);
        setDate(anchorForView(settings.defaultView, new Date(), settings.weekStartsOn));
      }),
    [settings.idleResetMinutes, settings.defaultView, settings.weekStartsOn, settingsOpen],
  );

  // the voice control: "geh in die Wochenansicht", "zeig mir den nächsten Monat"
  useEffect(
    () =>
      onCalendarRequest((r) => {
        lastInteraction.current = Date.now();
        softly(() => {
          setSelected(r.event ?? null);
          const nextView = r.view ?? view;
          if (r.view) setView(r.view);
          const targetDate = r.date ?? r.event?.start;
          if (targetDate) setDate(anchorForView(nextView, targetDate, settings.weekStartsOn));
          else if (r.view) setDate((d) => anchorForView(r.view!, d, settings.weekStartsOn));
        });
      }),
    [view, settings.weekStartsOn],
  );

  // date rollover at midnight: keep "today" current if the user is looking at today
  const today = useToday();
  const prevDay = useRef(today.getTime());
  useEffect(() => {
    if (today.getTime() === prevDay.current) return;
    setDate((d) => (d.getTime() === prevDay.current ? anchorForView(view, today, settings.weekStartsOn) : d));
    prevDay.current = today.getTime();
    setNonce((n) => n + 1);
  }, [today, view, settings.weekStartsOn]);
  // only re-render the calendar frame at midnight; the current-time line in TimeGridView ticks by itself
  const step = useCallback(
    (dir: 1 | -1) => setDate((d) => stepAnchor(view, d, dir, settings.weekStartsOn, nDays)),
    [view, settings.weekStartsOn, nDays],
  );
  const swipe = useSwipe(step);
  const open = useCallback(
    (v: ViewMode, d: Date) => {
      softly(() => {
        setView(v);
        setDate(anchorForView(v, d, settings.weekStartsOn));
      });
    },
    [settings.weekStartsOn],
  );

  const visible = useMemo(
    () =>
      events
        .map((e) => ({ ...e, memberIds: e.memberIds.filter((id) => memberById.has(id)) }))
        .filter(
          (e) =>
            Boolean((e.sourceModuleId && !e.calendarMemberScoped) || e.birthdayId) ||
            (selectedIds.size > 0 ? e.memberIds.some((id) => selectedIds.has(id)) : e.memberIds.length > 0),
        ),
    [events, selectedIds, memberById],
  );

  /** Pinch / stepper: 1 day = day view, 2–6 = N-days view, 7 = week view; `commit = false` previews without saving mid-gesture. */
  const setDayCount = useCallback(
    (n: number, start?: Date, commit = true) => {
      const clamped = clampDays(n);
      if (start) setDate(startOfDay(start));
      if (n <= 1) {
        setLiveDays(null);
        setView('day');
      } else if (n >= 7) {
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
    [settings.multiDays, updateSettings],
  );

  // is today currently visible on screen?
  const showsToday = today >= visibleRange.start && today < visibleRange.end;

  const liveTitleSubs = useRef(new Set<(text: string | null) => void>());
  const subscribeLiveTitle = useCallback((fn: (text: string | null) => void) => {
    liveTitleSubs.current.add(fn);
    return () => {
      liveTitleSubs.current.delete(fn);
    };
  }, []);
  const onLiveDate = useCallback(
    (d: Date | null) => {
      const next = d ? rollingTitle(view, d, settings.weekStartsOn, nDays) : null;
      for (const fn of liveTitleSubs.current) fn(next);
    },
    [view, settings.weekStartsOn, nDays],
  );

  const createEvent = useCallback(
    (d: Date, startTime?: string, endTime?: string) => {
      if (settings.localCalendarEnabled && members.length > 0) {
        const who = selectedIds.size > 0 ? [...selectedIds] : members.map((m) => m.id);
        const base = newLocalEvent(who, toYmd(d));
        const ev: LocalEvent = startTime
          ? { ...base, allDay: false, startTime, endTime: endTime && endTime > startTime ? endTime : startTime }
          : base;
        setEditingLocal({ ev, isNew: true });
      }
    },
    [settings.localCalendarEnabled, members, selectedIds],
  );

  const viewProps = useMemo(
    () => ({
      date,
      now: today,
      events: visible,
      onEvent: setSelected,
      onOpen: open,
      marks,
      onAnchorChange: setDate,
      onLiveDate,
      onCreateEvent: settings.localCalendarEnabled && members.length > 0 ? createEvent : undefined,
    }),
    [date, today, visible, open, marks, onLiveDate, settings.localCalendarEnabled, members.length, createEvent],
  );

  return (
    <>
      <Header
        title={rollingTitle(view, date, settings.weekStartsOn, nDays)}
        subscribeLiveTitle={subscribeLiveTitle}
        view={view}
        defaultView={settings.defaultView}
        multiDays={nDays}
        onMultiDays={(n) => setDayCount(n)}
        loading={loading}
        onView={(v) => {
          if (v === view) return;
          softly(() => {
            const base = showsToday ? today : view === 'month' ? new Date(dominantMonth(date).year, dominantMonth(date).month, 1) : date;
            setView(v);
            setDate(anchorForView(v, base, settings.weekStartsOn));
          });
        }}
        onSetDefaultView={(v, label) => {
          updateSettings({ defaultView: v });
          if (v !== view) {
            softly(() => {
              const base = showsToday ? today : view === 'month' ? new Date(dominantMonth(date).year, dominantMonth(date).month, 1) : date;
              setView(v);
              setDate(anchorForView(v, base, settings.weekStartsOn));
            });
          }
          setViewNotice(t('common.defaultViewSaved', { view: label }));
        }}
        onToday={() => {
          setDate(anchorForView(view, new Date(), settings.weekStartsOn));
          setJumpNonce((n) => n + 1);
        }}
        onRefresh={() => setNonce((n) => n + 1)}
        onSettings={onSettings}
        filter={<MemberFilter issues={memberIssues} onIssue={setBanner} />}
        away={!showsToday}
      />
      {banner && (
        <div className="banner error" onClick={() => setBanner(undefined)}>
          {banner} <span className="muted">{t('common.tapToClose')}</span>
        </div>
      )}
      {viewNotice && (
        <div className="banner" role="status" onClick={() => setViewNotice(undefined)}>
          {viewNotice}
        </div>
      )}{' '}
      <main className="view" data-vt-section {...(view === 'agenda' ? swipe : {})}>
        {/* one slot for all time-grid views so a pinch gesture survives switching between them */}
        {(view === 'day' || view === 'days' || view === 'week') && (
          <TimeGridView
            {...viewProps}
            days={view === 'day' ? 1 : view === 'week' ? 7 : nDays}
            jumpNonce={jumpNonce}
            onDayCount={setDayCount}
            onOpenTimetable={onOpenTimetable}
          />
        )}
        {view === 'month' && <MonthView {...viewProps} />}
        {view === 'year' && <YearView {...viewProps} yearCols={yearCols} />}
        {view === 'agenda' && <AgendaView {...viewProps} />}
      </main>
      {lastUpdated && <div className="statusline muted">{t('calendar.updated', { time: fmtTime(lastUpdated) })}</div>}
      {selected && (
        <EventDetail
          event={selected}
          onClose={() => setSelected(null)}
          onEdit={(id) => {
            const found = localList.find((x) => x.id === id);
            setSelected(null);
            if (found) setEditingLocal({ ev: found, isNew: false });
          }}
          onDelete={(id) => {
            removeLocal(id);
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
          initialDate={editingLocal.ev.date ? new Date(`${editingLocal.ev.date}T00:00:00`) : date}
          isNew={editingLocal.isNew}
          onSave={(ev) => {
            upsertLocal(ev);
            playSound('eventSaved');
            setEditingLocal(null);
          }}
          onDelete={
            editingLocal.isNew
              ? undefined
              : () => {
                  removeLocal(editingLocal.ev.id);
                  setEditingLocal(null);
                }
          }
          onClose={() => setEditingLocal(null)}
        />
      )}
    </>
  );
}
