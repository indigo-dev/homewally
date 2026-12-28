import '../modules/registerDayProviders';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventDetail } from '../components/EventDetail';
import { GlyphIcon } from '../components/Icon';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import type { ModuleId } from '../components/ModuleNav';
import { useStore } from '../store';
import { useMinute, useToday } from '../lib/clock';
import { addDays, dayKey, fmt, fmtTime, overlaps, rangeFor, startOfDay } from '../lib/dates';
import { proxyOf, useEvents } from '../lib/events';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound, withSoundMuted } from '../lib/sounds';
import { softly, vtItem } from '../lib/transition';
import { useHomeWeather } from '../lib/weather';
import { findRecipe, mealSlots, planKey, useMeals } from '../lib/meals';
import { useBirthdays } from '../lib/birthdays';
import { isBuiltInMiniAppEnabled, useMiniApps } from '../modules/miniAppsStore';
import { DAY_SOURCE_IDS, DAY_TIME_BUCKETS, useDayTaskItems, type DaySourceId, type DayTaskItem } from '../modules/dayProviders';
import {
  defaultMyDayFeature,
  isSourceEnabledForSelection,
  myDayScopeKey,
  newMyDayTask,
  shouldGroupMedsForSelection,
  suggestedCheckinMode,
  useMyDay,
  visibleMyDayFeatures,
  type DayCheckinMode,
  type MyDayFeatureId,
  type MyDayGroupMode,
  type MyDayTask,
} from '../lib/myday';
import type { CalEvent, Member } from '../types';
import { DayRing } from './DayRing';
import { MyDayTaskEditor } from './MyDayTaskEditor';
import { DayCheckinModal } from './DayCheckinModal';
import { t, useLanguage } from '../i18n';
import './myday.css';

const CHECKABLE_CAL_SOURCES = new Set<string>(DAY_SOURCE_IDS);

function timePhaseOf(now: Date): 'morning' | 'day' | 'evening' {
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 18) return 'day';
  return 'evening';
}

export function MyDayModule({ onOpenModule }: { onOpenModule: (id: ModuleId) => void }) {
  const today = useToday();
  const nowMinute = useMinute();
  const lang = useLanguage();
  const { settings: appSettings, members, memberById, calendars, selectedIds, deviceMemberId, paint } = useStore();
  const miniApps = useMiniApps();
  const { state, settings, upsertTask, addQuickTask, removeTask, setTaskDone, clearDone, clearSnoozed } = useMyDay();
  const [quickText, setQuickText] = useState('');

  const features = useMemo(() => visibleMyDayFeatures(settings), [settings]);
  const [rawTab, setTab] = useSessionTab<MyDayFeatureId>('myday', defaultMyDayFeature(settings));
  const tab: MyDayFeatureId = features.includes(rawTab) ? rawTab : (features[0] ?? 'today');

  const [dayOffset, setDayOffset] = useSessionState<-1 | 0 | 1>('myday:dayOffset', 0);
  const groupMode: MyDayGroupMode = settings.defaultGroupMode;
  const [showDone, setShowDone] = useSessionState('myday:showDone', false);
  const scrollRef = useSessionScroll<HTMLElement>(`myday:scroll:${tab}`);
  const [editingTask, setEditingTask] = useState<MyDayTask | null>(null);
  const [checkinMode, setCheckinMode] = useState<DayCheckinMode | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(null);
  const [confirmClearDone, setConfirmClearDone] = useState(false);
  const [completingIds, setCompletingIds] = useState<ReadonlySet<string>>(() => new Set());
  const completingTimers = useRef<Map<string, number>>(new Map());
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
      for (const timer of completingTimers.current.values()) window.clearTimeout(timer);
      completingTimers.current.clear();
    },
    [],
  );

  const viewedDate = useMemo(() => addDays(startOfDay(today), dayOffset), [today, dayOffset]);
  const viewedYmd = useMemo(() => dayKey(viewedDate), [viewedDate]);
  const todayYmd = useMemo(() => dayKey(today), [today]);
  const tomorrowDate = useMemo(() => addDays(startOfDay(today), 1), [today]);

  const allMemberIds = useMemo(() => members.map((m) => m.id), [members]);
  const singleMember = useMemo(() => {
    if (selectedIds.size !== 1) return undefined;
    const [only] = selectedIds;
    return memberById.get(only);
  }, [selectedIds, memberById]);

  const actorMemberId = singleMember?.id ?? deviceMemberId ?? undefined;
  const defaultNewMemberIds = useMemo(() => {
    if (selectedIds.size > 0) return [...selectedIds];
    if (deviceMemberId && memberById.has(deviceMemberId)) return [deviceMemberId];
    return members.length === 1 ? [members[0].id] : [];
  }, [selectedIds, deviceMemberId, memberById, members]);

  const ringColor = useMemo(() => {
    if (singleMember) return paint(singleMember.color);
    return 'var(--accent)';
  }, [singleMember, paint]);

  const isSourceEnabled = useCallback(
    (source: DaySourceId) => isSourceEnabledForSelection(settings, selectedIds, source),
    [settings, selectedIds],
  );
  const groupMeds = useMemo(() => shouldGroupMedsForSelection(settings, selectedIds), [settings, selectedIds]);

  const rawItems = useDayTaskItems({
    date: viewedDate,
    today,
    allMemberIds,
    selectedMemberIds: selectedIds,
    isSourceEnabled,
    groupMeds,
  });

  const tomorrowItems = useDayTaskItems({
    date: tomorrowDate,
    today,
    allMemberIds,
    selectedMemberIds: selectedIds,
    isSourceEnabled,
    groupMeds,
  });

  const scopeKey = useMemo(() => myDayScopeKey(selectedIds, viewedYmd), [selectedIds, viewedYmd]);
  const todayScopeKey = useMemo(() => myDayScopeKey(selectedIds, todayYmd), [selectedIds, todayYmd]);
  const snoozedSet = useMemo(() => new Set(state.snoozed[scopeKey] ?? []), [state.snoozed, scopeKey]);
  const checkinRecord = state.checkins[todayScopeKey];

  const visibleItems = useMemo(() => rawItems.filter((item) => item.done || !snoozedSet.has(item.id)), [rawItems, snoozedSet]);
  const openItems = useMemo(() => visibleItems.filter((x) => !x.done), [visibleItems]);
  const doneItems = useMemo(() => visibleItems.filter((x) => x.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)), [visibleItems]);
  const snoozedCount = useMemo(() => rawItems.filter((item) => !item.done && snoozedSet.has(item.id)).length, [rawItems, snoozedSet]);

  // Today's & tomorrow's calendar events for calm context
  const eventsRange = useMemo(() => ({ start: startOfDay(addDays(today, -1)), end: startOfDay(addDays(today, 2)) }), [today]);
  const { events: allEvents } = useEvents(eventsRange, members, calendars, proxyOf(appSettings), 0);

  const eventsForDay = useCallback(
    (d: Date) => {
      const r = rangeFor('day', d, 1);
      return allEvents
        .filter((ev) => {
          if (!overlaps(ev.start, ev.end, r.start, r.end)) return false;
          // Exclude checkable Wapp events already surfaced as actionable items in My Day
          if (ev.sourceModuleId && CHECKABLE_CAL_SOURCES.has(ev.sourceModuleId)) return false;
          if (ev.sourceModuleId === 'meals' || ev.birthdayId) return false;
          if (selectedIds.size > 0 && ev.memberIds.length > 0 && !ev.memberIds.some((id) => selectedIds.has(id))) {
            return false;
          }
          return true;
        })
        .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
    },
    [allEvents, selectedIds],
  );

  const dayEvents = useMemo(
    () => (settings.showContextEvents ? eventsForDay(viewedDate) : []),
    [settings.showContextEvents, eventsForDay, viewedDate],
  );
  const tomorrowEvents = useMemo(() => eventsForDay(tomorrowDate), [eventsForDay, tomorrowDate]);

  // Weather context
  const { data: weatherData } = useHomeWeather();
  const weatherEnabled = settings.showContextWeather && isBuiltInMiniAppEnabled('weather', miniApps, appSettings.schoolEnabled, true);
  let weatherSummary: string | undefined;
  if (weatherEnabled && weatherData) {
    if (dayOffset === 0) {
      weatherSummary = `${Math.round(weatherData.current.temp)}°`;
    } else {
      const day = weatherData.days.find((d) => d.date === viewedYmd);
      if (day) weatherSummary = `${Math.round(day.min)}° / ${Math.round(day.max)}°`;
    }
  }

  // Meals context
  const meals = useMeals();
  const mealsEnabled = settings.showContextMeals && isBuiltInMiniAppEnabled('meals', miniApps, appSettings.schoolEnabled, true);
  const mealSummary = useMemo(() => {
    if (!mealsEnabled) return undefined;
    const slots = mealSlots(meals.settings);
    const names: string[] = [];
    for (const slot of slots) {
      const planned = meals.state.plan[planKey(viewedYmd, slot)];
      if (!planned) continue;
      const recipe = findRecipe(meals.state, planned.recipeId, lang);
      const title = recipe?.name ?? planned.customTitle;
      if (title) names.push(title);
    }
    return names.length > 0 ? names.join(' · ') : undefined;
  }, [mealsEnabled, meals.settings, meals.state, viewedYmd, lang]);

  // Birthdays context
  const { birthdays } = useBirthdays();
  const birthdaysEnabled = settings.showContextBirthdays && isBuiltInMiniAppEnabled('birthdays', miniApps, appSettings.schoolEnabled, true);
  const birthdaySummary = useMemo(() => {
    if (!birthdaysEnabled) return undefined;
    const m = viewedDate.getMonth() + 1;
    const d = viewedDate.getDate();
    const names = birthdays.filter((b) => b.month === m && b.day === d).map((b) => b.name);
    return names.length > 0 ? names.join(', ') : undefined;
  }, [birthdaysEnabled, birthdays, viewedDate]);

  const notify = useCallback((text: string, undo?: () => void) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 4800);
  }, []);

  const handleComplete = useCallback(
    (item: DayTaskItem) => {
      if (completingTimers.current.has(item.id)) return;
      haptic('match');
      playSound('todoDone');
      const commit = () => {
        completingTimers.current.delete(item.id);
        setCompletingIds((cur) => {
          if (!cur.has(item.id)) return cur;
          const next = new Set(cur);
          next.delete(item.id);
          return next;
        });
        softly(
          () => {
            const undo = withSoundMuted(() => item.complete(actorMemberId));
            if (undo === false) return;
            if (openItems.length === 1 && dayOffset === 0) {
              haptic('combo');
            }
            notify(t('myday.doneToast', { title: item.title }), () => {
              playSound('shopPop');
              softly(() => withSoundMuted(undo), { items: true });
            });
          },
          { items: true },
        );
      };
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        commit();
        return;
      }
      setCompletingIds((cur) => {
        const next = new Set(cur);
        next.add(item.id);
        return next;
      });
      const timer = window.setTimeout(commit, 460);
      completingTimers.current.set(item.id, timer);
    },
    [actorMemberId, notify, openItems.length, dayOffset],
  );

  const handleCompleteInternal = useCallback(
    (task: MyDayTask) => {
      const key = `task:${task.id}`;
      if (completingTimers.current.has(key)) return;
      haptic('match');
      playSound('todoDone');
      const commit = () => {
        completingTimers.current.delete(key);
        setCompletingIds((cur) => {
          if (!cur.has(key)) return cur;
          const next = new Set(cur);
          next.delete(key);
          return next;
        });
        softly(
          () => {
            if (withSoundMuted(() => setTaskDone(task.id, true))) {
              notify(t('myday.doneToast', { title: task.text }), () => {
                playSound('shopPop');
                softly(() => withSoundMuted(() => setTaskDone(task.id, false)), { items: true });
              });
            }
          },
          { items: true },
        );
      };
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        commit();
        return;
      }
      setCompletingIds((cur) => {
        const next = new Set(cur);
        next.add(key);
        return next;
      });
      const timer = window.setTimeout(commit, 460);
      completingTimers.current.set(key, timer);
    },
    [setTaskDone, notify],
  );

  const handleUndoDone = useCallback(
    (item: DayTaskItem) => {
      if (!item.undo) return;
      haptic('tap');
      playSound('shopPop');
      softly(
        () => {
          withSoundMuted(() => item.undo?.());
          notify(t('myday.reopenToast', { title: item.title }));
        },
        { items: true },
      );
    },
    [notify],
  );

  const handleOpenItem = useCallback(
    (item: DayTaskItem) => {
      if (item.internalTaskId) {
        const found = state.tasks.find((x) => x.id === item.internalTaskId);
        if (found) {
          setEditingTask(found);
          return;
        }
      }
      if (item.moduleId !== 'myday') {
        onOpenModule(item.moduleId);
      }
    },
    [state.tasks, onOpenModule],
  );

  const startNewTask = () => {
    const due = tab === 'today' ? viewedYmd : undefined;
    setEditingTask(newMyDayTask(defaultNewMemberIds, due, 'anytime'));
  };

  // Grouping open items for "Today" view
  const groupedOpen = useMemo(() => {
    const overdue = openItems.filter((x) => x.overdue);
    const regular = openItems.filter((x) => !x.overdue);
    const sections: { key: string; label: string; tone?: 'late'; items: DayTaskItem[] }[] = [];

    if (overdue.length > 0) {
      sections.push({ key: 'overdue', label: t('myday.overdue'), tone: 'late', items: overdue });
    }

    if (groupMode === 'time') {
      for (const bucket of DAY_TIME_BUCKETS) {
        const list = regular.filter((x) => x.bucket === bucket);
        if (list.length > 0) {
          sections.push({ key: `bucket:${bucket}`, label: t(`myday.buckets.${bucket}`), items: list });
        }
      }
    } else {
      for (const src of DAY_SOURCE_IDS) {
        const list = regular.filter((x) => x.source === src);
        if (list.length > 0) {
          sections.push({ key: `src:${src}`, label: t(`myday.sources.${src}`), items: list });
        }
      }
    }
    return sections;
  }, [openItems, groupMode]);

  // All internal tasks for the "Tasks" tab
  const internalTasks = useMemo(() => {
    const filtered = state.tasks.filter(
      (task) => selectedIds.size === 0 || task.memberIds.length === 0 || task.memberIds.some((id) => selectedIds.has(id)),
    );
    const open = filtered.filter((x) => !x.done);
    const done = filtered.filter((x) => x.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
    const overdue = open.filter((x) => x.due && x.due < todayYmd).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
    const scheduled = open.filter((x) => x.due && x.due >= todayYmd).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
    const timeless = open.filter((x) => !x.due).sort((a, b) => b.createdAt - a.createdAt);
    return { open, done, overdue, scheduled, timeless };
  }, [state.tasks, selectedIds, todayYmd]);

  const timePhase = timePhaseOf(nowMinute);
  const greetingText = singleMember
    ? t(`myday.greeting.${timePhase}Named`, { name: singleMember.name })
    : t(`myday.greeting.${timePhase}All`);
  const activeCheckinMode = suggestedCheckinMode(settings, checkinRecord, nowMinute);
  const eveningDoneToday = Boolean(checkinRecord?.eveningAt);

  const tabOptions: ViewTabOption<MyDayFeatureId>[] = features.map((id) => ({
    id,
    label: id === 'today' ? t('myday.tabs.today') : t('myday.tabs.tasks', { n: internalTasks.open.length }),
  }));

  const membersOf = (ids: readonly string[]) => ids.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));
  const hasContext = Boolean(dayEvents.length > 0 || weatherSummary || mealSummary || birthdaySummary);

  const dayLabel = dayOffset === 0 ? t('common.today') : dayOffset === -1 ? t('myday.yesterday') : t('common.tomorrow');

  const formatTaskDate = (ymd?: string) => {
    if (!ymd) return '';
    if (ymd === todayYmd) return t('common.today');
    if (ymd === dayKey(addDays(today, 1))) return t('common.tomorrow');
    if (ymd === dayKey(addDays(today, -1))) return t('myday.yesterday');
    return fmt(new Date(`${ymd}T12:00:00`), { day: 'numeric', month: 'short' });
  };

  return (
    <>
      <WappToolbar
        tabs={tabOptions}
        value={tab}
        ariaLabel={t('titles.myday')}
        onChange={(next) => {
          const dir = features.indexOf(next) >= features.indexOf(tab) ? 1 : -1;
          softly(() => setTab(next), { dir, axis: 'x' });
        }}
        primary={{
          label: t('myday.addTask'),
          ariaLabel: t('myday.editor.newTitle'),
          icon: 'wappPlus',
          onClick: startNewTask,
        }}
      />

      {toast && (
        <OverlayToast
          tone="ok"
          action={
            toast.undo ? (
              <button
                type="button"
                className="link"
                onClick={() => {
                  window.clearTimeout(toastTimer.current);
                  toast.undo?.();
                  setToast(null);
                }}
              >
                {t('dashboard.undo')}
              </button>
            ) : undefined
          }
        >
          {toast.text}
        </OverlayToast>
      )}

      <main className="view myday-view" ref={scrollRef} data-vt-section>
        {tab === 'today' ? (
          <div className="myday-grid">
            {/* Left column: Living Day Ring + Ritual CTA + Calm Context */}
            <section className="myday-rail" aria-label={t('myday.overviewAria')}>
              <div className="myday-hero-card">
                <div className="myday-day-nav" role="group" aria-label={t('myday.dayNavAria')}>
                  <button
                    type="button"
                    className="myday-day-btn"
                    disabled={dayOffset <= -1}
                    aria-label={t('myday.prevDay')}
                    onClick={() => {
                      haptic('tap');
                      setDayOffset((d) => (d > -1 ? ((d - 1) as -1 | 0 | 1) : d));
                    }}
                  >
                    <GlyphIcon glyph="‹" name="back" />
                  </button>
                  <button
                    type="button"
                    className={`myday-day-pill ${dayOffset === 0 ? 'is-today' : ''}`}
                    onClick={() => {
                      if (dayOffset !== 0) {
                        haptic('tap');
                        setDayOffset(0);
                      }
                    }}
                  >
                    <strong>{dayLabel}</strong>
                    <span className="muted small">{fmt(viewedDate, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  </button>
                  <button
                    type="button"
                    className="myday-day-btn"
                    disabled={dayOffset >= 1}
                    aria-label={t('myday.nextDay')}
                    onClick={() => {
                      haptic('tap');
                      setDayOffset((d) => (d < 1 ? ((d + 1) as -1 | 0 | 1) : d));
                    }}
                  >
                    <GlyphIcon glyph="›" name="forward" />
                  </button>
                </div>

                <div className="myday-hero-ring-wrap">
                  <DayRing
                    done={doneItems.length}
                    total={visibleItems.length}
                    color={ringColor}
                    size={136}
                    strokeWidth={10}
                    celebrate={dayOffset === 0}
                  />
                  <div className="myday-hero-copy">
                    <h2 className="myday-greeting">{greetingText}</h2>
                    <p className="muted myday-status-line">
                      {visibleItems.length === 0
                        ? t('myday.statusEmpty')
                        : openItems.length === 0
                          ? t('myday.statusAllDone')
                          : eveningDoneToday && dayOffset === 0
                            ? t('myday.statusWrapped', { n: openItems.length })
                            : t('myday.statusOpen', { n: openItems.length })}
                    </p>
                  </div>
                </div>

                {dayOffset === 0 && (
                  <button
                    type="button"
                    className={`btn primary myday-checkin-cta ${eveningDoneToday && openItems.length === 0 ? 'is-calm' : ''}`}
                    onClick={() => {
                      haptic('tap');
                      setCheckinMode(activeCheckinMode);
                    }}
                  >
                    <GlyphIcon
                      glyph={activeCheckinMode === 'morning' ? '☀' : activeCheckinMode === 'evening' ? '☾' : '◎'}
                      name={activeCheckinMode === 'morning' ? 'dawn' : activeCheckinMode === 'evening' ? 'moon' : 'myday'}
                    />
                    <span>{t(`myday.checkin.cta.${activeCheckinMode}`)}</span>
                    {openItems.length > 0 && <span className="myday-cta-count">{openItems.length}</span>}
                  </button>
                )}
              </div>

              {hasContext && (
                <div className="myday-context-card">
                  {(weatherSummary || mealSummary || birthdaySummary) && (
                    <div className="myday-context-chips">
                      {weatherSummary && (
                        <button type="button" className="myday-context-chip" onClick={() => onOpenModule('weather')}>
                          <GlyphIcon glyph="⛅" name="weather" />
                          <span>{weatherSummary}</span>
                        </button>
                      )}
                      {mealSummary && (
                        <button type="button" className="myday-context-chip" onClick={() => onOpenModule('meals')}>
                          <GlyphIcon glyph="🍽️" name="meals" />
                          <span>{mealSummary}</span>
                        </button>
                      )}
                      {birthdaySummary && (
                        <button type="button" className="myday-context-chip" onClick={() => onOpenModule('birthdays')}>
                          <GlyphIcon glyph="🎂" name="birthdays" />
                          <span>{birthdaySummary}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {dayEvents.length > 0 && (
                    <div className="myday-events-block">
                      <div className="myday-section-label muted small">{t('myday.appointmentsTitle')}</div>
                      <div className="myday-events-list">
                        {dayEvents.slice(0, 6).map((ev) => {
                          const isPast = dayOffset === 0 && !ev.allDay && ev.end.getTime() < nowMinute.getTime();
                          return (
                            <button
                              key={ev.key}
                              type="button"
                              className={`myday-event-row ${isPast ? 'is-past' : ''}`}
                              onClick={() => setSelectedEvent(ev)}
                            >
                              <span className="myday-event-time">{ev.allDay ? t('common.allDay') : fmtTime(ev.start)}</span>
                              <span className="myday-event-title">{ev.title}</span>
                              {selectedIds.size !== 1 && ev.memberIds.length > 0 && (
                                <AvatarStack members={membersOf(ev.memberIds)} size={20} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Right column: Active Actionable Feed */}
            <section className="myday-feed" aria-label={t('myday.feedAria')}>
              <form
                className="myday-quick-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const added = addQuickTask(quickText, { memberIds: defaultNewMemberIds, due: viewedYmd, bucket: 'anytime' });
                  if (added) {
                    setQuickText('');
                    haptic('tap');
                    playSound('eventSaved');
                  }
                }}
              >
                <input
                  type="text"
                  maxLength={160}
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder={t('myday.quickAddPlaceholder')}
                  aria-label={t('myday.quickAddPlaceholder')}
                />
                <button type="submit" className="btn primary" disabled={!quickText.trim()} aria-label={t('myday.addTask')}>
                  <GlyphIcon glyph="+" name="wappPlus" />
                </button>
              </form>
              {snoozedCount > 0 && (
                <div className="myday-feed-controls">
                  <button
                    type="button"
                    className="btn myday-snoozed-reset"
                    onClick={() => {
                      haptic('tap');
                      clearSnoozed(scopeKey);
                    }}
                  >
                    {t('myday.showSnoozed', { n: snoozedCount })}
                  </button>
                </div>
              )}

              {openItems.length === 0 && doneItems.length === 0 ? (
                <div className="myday-empty">
                  <div className="myday-empty-orb" aria-hidden="true">
                    <GlyphIcon glyph="⭕" name="myday" />
                  </div>
                  <strong>{t('myday.emptyTitle')}</strong>
                  <p className="muted">{t('myday.emptyHint')}</p>
                </div>
              ) : (
                <div className="myday-groups">
                  {groupedOpen.map((group) => (
                    <div key={group.key} className={`myday-group ${group.tone === 'late' ? 'is-late' : ''}`}>
                      <div className="myday-group-head">
                        <span>{group.label}</span>
                        <span className="myday-group-count">{group.items.length}</span>
                      </div>
                      <div className="myday-list">
                        {group.items.map((item) => {
                          const canCheck = !(item.source === 'training' && dayOffset > 0);
                          const completing = completingIds.has(item.id);
                          return (
                            <div
                              key={item.id}
                              className={`myday-row vt-item ${item.overdue ? 'is-overdue' : ''} ${item.source === 'pinboard' ? 'is-sticky' : ''} ${completing ? 'is-completing' : ''}`}
                              style={vtItem(`md-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`)}
                            >
                              {selectedIds.size !== 1 && item.memberIds.length > 0 && (
                                <div className="myday-row-avatars">
                                  <AvatarStack members={membersOf(item.memberIds)} size={26} />
                                </div>
                              )}

                              <button type="button" className="myday-row-body" onClick={() => handleOpenItem(item)}>
                                <span className="myday-row-title">{item.title}</span>
                                <span className="myday-row-meta">
                                  <span className="myday-source-tag">
                                    <GlyphIcon glyph={item.emoji} name={item.iconName} />
                                    <span>{t(`myday.sources.${item.source}`)}</span>
                                  </span>
                                  {item.subtitle && item.subtitle !== t(`myday.sources.${item.source}`) && (
                                    <span className="myday-row-sub">{item.subtitle}</span>
                                  )}
                                  {item.time && <span className="myday-row-time">{item.time}</span>}
                                  {item.overdue && item.dueDate && <span className="myday-badge late">{formatTaskDate(item.dueDate)}</span>}
                                </span>
                              </button>

                              <button
                                type="button"
                                className={`myday-check ${completing ? 'is-completing is-checked' : ''}`}
                                disabled={!canCheck || completing}
                                style={item.objectColor && !completing ? { borderColor: item.objectColor } : undefined}
                                aria-label={t('myday.completeAria', { title: item.title })}
                                onClick={() => handleComplete(item)}
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="M6 12.5l4 4 8-9" />
                                </svg>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {openItems.length === 0 && doneItems.length > 0 && (
                    <div className="myday-all-done-banner">
                      <span className="myday-all-done-icon" aria-hidden="true">
                        ✓
                      </span>
                      <div>
                        <strong>{t('myday.allDoneBannerTitle')}</strong>
                        <p className="muted small">{t('myday.allDoneBannerHint')}</p>
                      </div>
                    </div>
                  )}

                  {doneItems.length > 0 && (
                    <div className="myday-done-section">
                      <button type="button" className="myday-done-toggle" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
                        <GlyphIcon glyph={showDone ? '▾' : '▸'} name={showDone ? 'wappDown' : 'wappRight'} />
                        <span>{t('myday.doneToday', { n: doneItems.length })}</span>
                      </button>

                      {showDone && (
                        <div className="myday-list is-done">
                          {doneItems.map((item) => (
                            <div key={item.id} className="myday-row is-done">
                              {selectedIds.size !== 1 && item.memberIds.length > 0 && (
                                <div className="myday-row-avatars">
                                  <AvatarStack members={membersOf(item.memberIds)} size={24} />
                                </div>
                              )}
                              <button type="button" className="myday-row-body" onClick={() => handleOpenItem(item)}>
                                <span className="myday-row-title">{item.title}</span>
                                <span className="myday-row-meta">
                                  <span className="myday-source-tag">
                                    <GlyphIcon glyph={item.emoji} name={item.iconName} />
                                    <span>{t(`myday.sources.${item.source}`)}</span>
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="myday-check is-checked"
                                disabled={!item.undo}
                                aria-label={t('myday.undoAria', { title: item.title })}
                                onClick={() => handleUndoDone(item)}
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="M6 12.5l4 4 8-9" />
                                </svg>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* Tasks Tab: All own internal tasks (overdue, scheduled, timeless, done) */
          <div className="myday-tasks-tab">
            <div className="myday-tasks-inner">
              {internalTasks.open.length === 0 && internalTasks.done.length === 0 ? (
                <div className="myday-empty">
                  <div className="myday-empty-orb" aria-hidden="true">
                    <GlyphIcon glyph="⭕" name="myday" />
                  </div>
                  <strong>{t('myday.tasksEmptyTitle')}</strong>
                  <p className="muted">{t('myday.tasksEmptyHint')}</p>
                </div>
              ) : (
                <>
                  {(
                    [
                      ['overdue', t('myday.overdue'), internalTasks.overdue, true],
                      ['scheduled', t('myday.tasksScheduled'), internalTasks.scheduled, false],
                      ['timeless', t('myday.tasksTimeless'), internalTasks.timeless, false],
                    ] as const
                  )
                    .filter(([, , list]) => list.length > 0)
                    .map(([key, label, list, late]) => (
                      <div key={key} className={`myday-group ${late ? 'is-late' : ''}`}>
                        <div className="myday-group-head">
                          <span>{label}</span>
                          <span className="myday-group-count">{list.length}</span>
                        </div>
                        <div className="myday-list">
                          {list.map((task) => {
                            const completing = completingIds.has(`task:${task.id}`);
                            return (
                              <div key={task.id} className={`myday-row ${late ? 'is-overdue' : ''} ${completing ? 'is-completing' : ''}`}>
                                {selectedIds.size !== 1 && task.memberIds.length > 0 && (
                                  <div className="myday-row-avatars">
                                    <AvatarStack members={membersOf(task.memberIds)} size={26} />
                                  </div>
                                )}
                                <button type="button" className="myday-row-body" onClick={() => setEditingTask(task)}>
                                  <span className="myday-row-title">{task.text}</span>
                                  <span className="myday-row-meta">
                                    {task.due && <span className={`myday-badge ${late ? 'late' : ''}`}>{formatTaskDate(task.due)}</span>}
                                    {task.bucket !== 'anytime' && (
                                      <span className="myday-row-sub">{t(`myday.buckets.${task.bucket}`)}</span>
                                    )}
                                    {task.note && <span className="myday-row-sub">{task.note}</span>}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className={`myday-check ${completing ? 'is-completing is-checked' : ''}`}
                                  disabled={completing}
                                  aria-label={t('myday.completeAria', { title: task.text })}
                                  onClick={() => handleCompleteInternal(task)}
                                >
                                  <svg viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M6 12.5l4 4 8-9" />
                                  </svg>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                  {internalTasks.done.length > 0 && (
                    <div className="myday-done-section">
                      <div className="myday-done-bar">
                        <span className="muted small">{t('myday.tasksDoneCount', { n: internalTasks.done.length })}</span>
                        <button type="button" className="btn danger small" onClick={() => setConfirmClearDone(true)}>
                          {t('myday.clearDone')}
                        </button>
                      </div>
                      <div className="myday-list is-done">
                        {internalTasks.done.map((task) => (
                          <div key={task.id} className="myday-row is-done">
                            {selectedIds.size !== 1 && task.memberIds.length > 0 && (
                              <div className="myday-row-avatars">
                                <AvatarStack members={membersOf(task.memberIds)} size={24} />
                              </div>
                            )}
                            <button type="button" className="myday-row-body" onClick={() => setEditingTask(task)}>
                              <span className="myday-row-title">{task.text}</span>
                            </button>
                            <button
                              type="button"
                              className="myday-check is-checked"
                              aria-label={t('myday.undoAria', { title: task.text })}
                              onClick={() => {
                                haptic('tap');
                                softly(() => setTaskDone(task.id, false), { items: true });
                              }}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M6 12.5l4 4 8-9" />
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {editingTask && (
        <MyDayTaskEditor
          task={editingTask}
          isNew={!state.tasks.some((x) => x.id === editingTask.id)}
          today={today}
          onSave={(saved) => {
            upsertTask(saved);
            setEditingTask(null);
            playSound('eventSaved');
          }}
          onDelete={() => {
            softly(() => removeTask(editingTask.id), { items: true });
            setEditingTask(null);
          }}
          onClose={() => setEditingTask(null)}
        />
      )}

      {checkinMode && (
        <DayCheckinModal
          initialMode={checkinMode}
          today={today}
          scopeKey={todayScopeKey}
          personName={singleMember?.name}
          ringColor={ringColor}
          openItems={openItems}
          doneItems={doneItems}
          tomorrowTaskCount={tomorrowItems.filter((x) => !x.done).length}
          tomorrowFirstEvent={tomorrowEvents[0]}
          todayFirstEvent={dayEvents.find((ev) => ev.allDay || ev.end.getTime() >= nowMinute.getTime()) ?? dayEvents[0]}
          weatherText={weatherSummary}
          mealText={mealSummary}
          birthdayText={birthdaySummary}
          actorMemberId={actorMemberId}
          defaultNewMemberIds={defaultNewMemberIds}
          memberById={memberById}
          onClose={() => setCheckinMode(null)}
        />
      )}

      {selectedEvent && (
        <EventDetail
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onOpenModule={(id) => {
            setSelectedEvent(null);
            onOpenModule(id as ModuleId);
          }}
        />
      )}

      {confirmClearDone && (
        <ConfirmDialog
          title={t('myday.clearDone')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            softly(() => clearDone(new Set(internalTasks.done.map((x) => x.id))), { items: true });
            setConfirmClearDone(false);
          }}
          onClose={() => setConfirmClearDone(false)}
        >
          <p>{t('myday.clearDoneConfirm')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
