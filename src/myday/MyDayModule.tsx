import { useCheckOff, reportCheckFailure } from '../lib/useCheckOff';
import '../modules/registerDayProviders';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventDetail } from '../components/EventDetail';
import { GlyphIcon } from '../components/Icon';
import { OverlayToast } from '../components/OverlayToast';
import { SourceIcon } from '../components/SourceIcon';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import type { ModuleId } from '../components/ModuleNav';
import { useStore } from '../store';
import { useMinute, useToday } from '../lib/clock';
import { addDays, dayKey, fmt, fmtTime, overlaps, rangeFor, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound, withSoundMuted } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useSourceData } from '../modules/dataSources';
import '../modules/registerDataSources';
import { DAY_SOURCE_IDS, DAY_TIME_BUCKETS, useDayTaskItems, type DaySourceId, type DayTaskItem } from '../modules/dayProviders';
import {
  dayCardOf,
  dayPartOf,
  defaultMyDayFeature,
  isSourceEnabledForSelection,
  laterScopeKey,
  markSwipeKnown,
  myDayScopeKey,
  newMyDayTask,
  shouldGroupMedsForSelection,
  useMyDay,
  visibleMyDayFeatures,
  type MyDayFeatureId,
  type MyDayGroupMode,
  type MyDayTask,
} from '../lib/myday';
import type { CalEvent, Member } from '../types';
import { DayLine } from './DayLine';
import { DayStack, type StackCard } from './DayStack';
import { PersonPiles } from './PersonPiles';
import { TaskRow } from './TaskRow';
import { MyDayTaskEditor } from './MyDayTaskEditor';
import { t, useLanguage } from '../i18n';
import './myday.css';

const CHECKABLE_CAL_SOURCES = new Set<string>(DAY_SOURCE_IDS);

interface Fact {
  key: string;
  icon: ReactNode;
  text: string;
  open?: () => void;
}

/** First or last card of the day: a few facts, nothing to tick off. */
function OpenerFace({ title, text, facts }: { title: string; text: string; facts: Fact[] }) {
  return (
    <div className="myday-card-body is-opener">
      <strong className="myday-card-title">{title}</strong>
      <span className="muted">{text}</span>
      {facts.length > 0 && (
        <ul className="myday-facts">
          {facts.map((fact) => (
            <li key={fact.key}>
              {fact.icon}
              <span>{fact.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MyDayModule({ onOpenModule }: { onOpenModule: (id: ModuleId) => void }) {
  const today = useToday();
  const nowMinute = useMinute();
  useLanguage();
  const { members, memberById, selectedIds, deviceMemberId, selectMembers, settings: device } = useStore();
  const {
    state,
    settings,
    upsertTask,
    addQuickTask,
    removeTask,
    setTaskDone,
    clearDone,
    clearSnoozed,
    snoozeItem,
    unsnoozeItem,
    recordCheckin,
  } = useMyDay();
  const [quickText, setQuickText] = useState('');

  const features = useMemo(() => visibleMyDayFeatures(settings), [settings]);
  const [rawTab, setTab] = useSessionTab<MyDayFeatureId>('myday', defaultMyDayFeature(settings));
  const tab: MyDayFeatureId = features.includes(rawTab) ? rawTab : (features[0] ?? 'today');

  const [dayOffset, setDayOffset] = useSessionState<-1 | 0 | 1>('myday:dayOffset', 0);
  const groupMode: MyDayGroupMode = settings.defaultGroupMode;
  const [showDone, setShowDone] = useSessionState('myday:showDone', false);
  const scrollRef = useSessionScroll<HTMLElement>(`myday:scroll:${tab}`);
  const [editingTask, setEditingTask] = useState<MyDayTask | null>(null);
  /** whose first card has been dealt with since this view was opened */
  const [taught, setTaught] = useState<string | null>(null);
  /** on their way from the stack to the line: they must not show up in the list meanwhile */
  const [sent, setSent] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(null);
  const [confirmClearDone, setConfirmClearDone] = useState(false);
  const { completing: completingIds, trigger } = useCheckOff();
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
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

  // Alone at home there is nobody to tell apart: the stack is always one's own.
  const solo = singleMember ?? (members.length === 1 ? members[0] : undefined);
  const shared = !solo && members.length > 0;
  const who = solo?.id ?? 'all';

  const actorMemberId = singleMember?.id ?? deviceMemberId ?? undefined;
  const defaultNewMemberIds = useMemo(() => {
    if (selectedIds.size > 0) return [...selectedIds];
    if (deviceMemberId && memberById.has(deviceMemberId)) return [deviceMemberId];
    return members.length === 1 ? [members[0].id] : [];
  }, [selectedIds, deviceMemberId, memberById, members]);

  const isSourceEnabled = useCallback(
    (source: DaySourceId) => isSourceEnabledForSelection(settings, selectedIds, source),
    [settings, selectedIds],
  );
  const groupMeds = useMemo(() => shouldGroupMedsForSelection(settings, selectedIds), [settings, selectedIds]);

  const collected = useDayTaskItems({
    date: viewedDate,
    today,
    allMemberIds,
    selectedMemberIds: selectedIds,
    isSourceEnabled,
    groupMeds,
  });

  // Where everybody looks, a medicine has no name (same switch as on the dashboard).
  const rawItems = useMemo(
    () =>
      shared && device.wallDiscreet
        ? collected.map((item) => (item.source === 'meds' ? { ...item, title: t('meds.discreetDose'), subtitle: undefined } : item))
        : collected,
    [collected, shared, device.wallDiscreet],
  );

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
  const asideItems = useMemo(() => rawItems.filter((item) => !item.done && snoozedSet.has(item.id)), [rawItems, snoozedSet]);

  const dayPart = dayPartOf(settings, nowMinute);
  // "Later" ends in the evening: from then on everything is back on the stack.
  const laterKey = laterScopeKey(scopeKey);
  const laterSet = useMemo(
    () => new Set(dayOffset === 0 && dayPart !== 'evening' ? (state.snoozed[laterKey] ?? []) : []),
    [state.snoozed, laterKey, dayOffset, dayPart],
  );
  const laterItems = useMemo(() => openItems.filter((x) => laterSet.has(x.id)), [openItems, laterSet]);
  const readyItems = useMemo(() => openItems.filter((x) => !laterSet.has(x.id)), [openItems, laterSet]);
  const stackItems = useMemo(
    () => (dayOffset === 0 && !shared ? readyItems.filter((x) => !completingIds.has(x.id)) : []),
    [dayOffset, shared, readyItems, completingIds],
  );
  const topId = stackItems[0]?.id;

  // Today's & tomorrow's calendar events for calm context
  const eventsFrom = useMemo(() => startOfDay(addDays(today, -1)), [today]);
  const { data: allEvents, feed: eventsFeed } = useSourceData('events', { from: eventsFrom, days: 3 });

  const eventsForDay = useCallback(
    (d: Date) => {
      const r = rangeFor('day', d, 1);
      return (allEvents ?? [])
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
  const tomorrowEvents = useMemo(
    () => (settings.showContextEvents ? eventsForDay(tomorrowDate) : []),
    [settings.showContextEvents, eventsForDay, tomorrowDate],
  );

  // Weather context
  const { data: weather, feed: weatherFeed } = useSourceData('weather');
  let weatherSummary: string | undefined;
  if (settings.showContextWeather && weather) {
    if (dayOffset === 0) {
      if (weather.now) weatherSummary = `${Math.round(weather.now.temp)}°`;
    } else {
      const day = weather.days.find((d) => d.date === viewedYmd);
      if (day) weatherSummary = `${Math.round(day.min)}° / ${Math.round(day.max)}°`;
    }
  }

  // Meals and birthdays context
  const { data: dishes, feed: mealsFeed } = useSourceData('meals', { date: viewedYmd });
  const mealSummary = (settings.showContextMeals && dishes?.join(' · ')) || undefined;
  const { data: celebrating, feed: birthdaysFeed } = useSourceData('birthdays', { date: viewedYmd });
  const birthdaySummary = (settings.showContextBirthdays && celebrating?.join(', ')) || undefined;

  const notify = useCallback((text: string, undo?: () => void) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 4800);
  }, []);

  const handleComplete = useCallback(
    (item: DayTaskItem) => {
      if (item.review) {
        item.review();
        onOpenModule(item.moduleId);
        return;
      }
      setTaught(who);
      trigger(item.id, () => {
        const undo = item.complete(actorMemberId);
        if (undo === false) return reportCheckFailure();
        if (openItems.length === 1 && dayOffset === 0) haptic('combo');
        notify(t('myday.doneToast', { title: item.title }), () => {
          playSound('shopPop');
          softly(() => withSoundMuted(undo), { items: true });
        });
      });
    },
    [trigger, actorMemberId, notify, openItems.length, dayOffset, onOpenModule, who],
  );

  const setAside = useCallback(
    (item: DayTaskItem, how: 'later' | 'tomorrow') => {
      setTaught(who);
      haptic('tap');
      playSound('shopPop');
      const back = (undo: () => void) => () => {
        playSound('shopPop');
        softly(undo, { items: true });
      };
      if (how === 'later') {
        snoozeItem(laterKey, item.id, today);
        notify(
          t('myday.laterToast', { title: item.title }),
          back(() => unsnoozeItem(laterKey, item.id)),
        );
      } else if (item.canMoveDate && item.moveToDate && item.dueDate) {
        const before = item.dueDate;
        item.moveToDate(dayKey(tomorrowDate));
        notify(
          t('myday.tomorrowToast', { title: item.title }),
          back(() => item.moveToDate?.(before)),
        );
      } else {
        snoozeItem(scopeKey, item.id, today);
        notify(
          t('myday.notTodayToast', { title: item.title }),
          back(() => unsnoozeItem(scopeKey, item.id)),
        );
      }
    },
    [who, snoozeItem, unsnoozeItem, laterKey, scopeKey, today, tomorrowDate, notify],
  );
  /** what "to the left" means now, or nothing on other days */
  const leftLabelOf = (item: DayTaskItem) =>
    dayOffset !== 0 ? undefined : dayPart !== 'evening' ? t('myday.later') : item.canMoveDate ? t('common.tomorrow') : t('myday.notToday');
  const putOff = (item: DayTaskItem) => setAside(item, dayPart === 'evening' ? 'tomorrow' : 'later');
  const rightLabelOf = (item: DayTaskItem) => (item.review ? t('myday.look') : t('myday.did'));
  const knowsSwipe = settings.swipeKnown.includes(who);
  const teach = !knowsSwipe && taught !== who && dayOffset === 0;
  const swiped = () => markSwipeKnown(who);

  const handleCompleteInternal = useCallback(
    (task: MyDayTask) => {
      trigger('task:' + task.id, () => {
        if (!setTaskDone(task.id, true)) return reportCheckFailure();
        notify(t('myday.doneToast', { title: task.text }), () => {
          playSound('shopPop');
          softly(() => withSoundMuted(() => setTaskDone(task.id, false)), { items: true });
        });
      });
    },
    [trigger, setTaskDone, notify],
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
    // The top card of the stack is right next to the list. No need to show it twice.
    const regular = readyItems.filter((x) => x.id !== topId && !(sent.has(x.id) && completingIds.has(x.id)));
    const sections: { key: string; label: string; items: DayTaskItem[] }[] = [];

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
  }, [readyItems, topId, sent, completingIds, groupMode]);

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

  const headline =
    dayOffset === -1
      ? t('myday.lineDone', { n: doneItems.length })
      : openItems.length > 0
        ? t('myday.left', { n: openItems.length })
        : doneItems.length === 0
          ? t('myday.nothing')
          : t(shared ? 'myday.restOurs' : 'myday.restYours');

  const colorOf = (ids: readonly string[]) => {
    const member = solo ?? (ids.length === 1 ? memberById.get(ids[0]) : undefined);
    return member ? member.color : 'var(--accent)';
  };
  const tabOptions: ViewTabOption<MyDayFeatureId>[] = features.map((id) => ({
    id,
    label: id === 'today' ? t('myday.tabs.today') : t('myday.tabs.tasks', { n: internalTasks.open.length }),
  }));

  const membersOf = (ids: readonly string[]) => ids.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));
  const timedEvents = dayEvents.filter((ev) => !ev.allDay);
  const eventFact = (ev: CalEvent | undefined): Fact[] =>
    ev
      ? [
          {
            key: 'event',
            icon: <GlyphIcon glyph="📅" name="calendar" />,
            text: ev.allDay ? ev.title : `${fmtTime(ev.start)} ${ev.title}`,
            open: () => setSelectedEvent(ev),
          },
        ]
      : [];
  const facts: Fact[] = [];
  if (weatherSummary) {
    const icon = dayOffset === 0 ? weather?.now?.icon : weather?.days.find((d) => d.date === viewedYmd)?.icon;
    facts.push({
      key: 'weather',
      icon: icon ? <SourceIcon icon={icon} /> : <GlyphIcon glyph="⛅" name="weather" />,
      text: weatherSummary,
      open: () => onOpenModule('weather'),
    });
  }
  if (mealSummary)
    facts.push({ key: 'meal', icon: <GlyphIcon glyph="🍽️" name="meals" />, text: mealSummary, open: () => onOpenModule('meals') });
  if (birthdaySummary)
    facts.push({
      key: 'birthday',
      icon: <GlyphIcon glyph="🎂" name="birthdays" />,
      text: birthdaySummary,
      open: () => onOpenModule('birthdays'),
    });
  // Timed events stand on the line, the others have no place there.
  const chips: Fact[] = [
    ...dayEvents.filter((ev) => ev.allDay).flatMap((ev) => eventFact(ev).map((fact) => ({ ...fact, key: ev.key }))),
    ...facts,
  ];

  const cardFace = (item: DayTaskItem, next?: DayTaskItem) => (
    <>
      <button type="button" className="myday-card-body" onClick={() => handleOpenItem(item)}>
        <span className="myday-card-head">
          <span className="myday-tile" aria-hidden="true">
            <GlyphIcon glyph={item.emoji} name={item.iconName} />
          </span>
          <span className="myday-card-copy">
            <span className="myday-card-title">{item.title}</span>
            <span className="muted">{metaOf(item)}</span>
          </span>
        </span>
      </button>
      <div className="myday-card-foot">
        <span className="muted small">{next ? t('myday.then', { title: next.title }) : t('myday.lastOne')}</span>
        {item.canMoveDate && dayPart !== 'evening' && (
          <button type="button" className="myday-card-tomorrow" onClick={() => setAside(item, 'tomorrow')}>
            {t('myday.toTomorrow')}
          </button>
        )}
      </div>
    </>
  );

  const dayCard = dayOffset === 0 && !shared ? dayCardOf(settings, checkinRecord, openItems.length, nowMinute) : null;
  const cards: StackCard[] = stackItems.map((item, i) => ({
    key: item.id,
    face: cardFace(item, stackItems[i + 1]),
    left: { label: leftLabelOf(item) ?? t('myday.later'), run: () => putOff(item) },
    right: {
      label: rightLabelOf(item),
      run: () => {
        if (!item.review) setSent((cur) => new Set(cur).add(item.id));
        handleComplete(item);
      },
      opens: Boolean(item.review),
    },
  }));
  if (dayCard === 'morning') {
    const first = dayEvents.find((ev) => ev.allDay || ev.end.getTime() >= nowMinute.getTime());
    cards.unshift({
      key: 'morning',
      opener: t('myday.morningGo'),
      face: (
        <OpenerFace
          title={solo ? t('myday.greeting.morningNamed', { name: solo.name }) : t('myday.greeting.morningAll')}
          text={openItems.length > 0 ? t('myday.morningText', { n: openItems.length }) : t('myday.nothing')}
          facts={[...facts.slice(0, 1), ...eventFact(first), ...facts.slice(1)]}
        />
      ),
      right: { label: t('myday.morningGo'), run: () => recordCheckin(todayScopeKey, 'morning', today) },
    });
  } else if (dayCard === 'evening') {
    const next = settings.showContextWeather ? weather?.days.find((d) => d.date === dayKey(tomorrowDate)) : undefined;
    const tasks = tomorrowItems.filter((x) => !x.done).length;
    cards.push({
      key: 'evening',
      opener: t('myday.eveningGo'),
      face: (
        <OpenerFace
          title={t('myday.eveningTitle')}
          text={tasks > 0 ? t('myday.eveningText', { n: tasks }) : t('myday.eveningFree')}
          facts={[
            ...(next
              ? [{ key: 'weather', icon: <SourceIcon icon={next.icon} />, text: `${Math.round(next.min)}° / ${Math.round(next.max)}°` }]
              : []),
            ...eventFact(tomorrowEvents[0]),
          ]}
        />
      ),
      right: { label: t('myday.eveningGo'), run: () => recordCheckin(todayScopeKey, 'evening', today) },
    });
  }

  const dayLabel = dayOffset === 0 ? t('common.today') : dayOffset === -1 ? t('myday.yesterday') : t('common.tomorrow');

  function formatTaskDate(ymd?: string) {
    if (!ymd) return '';
    if (ymd === todayYmd) return t('common.today');
    if (ymd === dayKey(addDays(today, 1))) return t('common.tomorrow');
    if (ymd === dayKey(addDays(today, -1))) return t('myday.yesterday');
    return fmt(new Date(`${ymd}T12:00:00`), { day: 'numeric', month: 'short' });
  }
  function sinceOf(ymd: string) {
    return ymd === dayKey(addDays(today, -1)) ? t('myday.sinceYesterday') : t('myday.since', { day: formatTaskDate(ymd) });
  }

  function metaOf(item: DayTaskItem) {
    const source = t(`myday.sources.${item.source}`);
    const waiting = item.overdue && item.dueDate && item.dueDate < viewedYmd ? sinceOf(item.dueDate) : '';
    return [item.subtitle || source, item.time, waiting].filter(Boolean).join(' · ');
  }

  const rowProps = (item: DayTaskItem) => ({
    item,
    meta: metaOf(item),
    who: selectedIds.size !== 1 ? membersOf(item.memberIds) : [],
    rightLabel: rightLabelOf(item),
    canSwipe: dayOffset === 0,
    canCheck: !(item.source === 'training' && dayOffset > 0),
    completing: completingIds.has(item.id),
    onDone: handleComplete,
    onLeft: putOff,
    onSwiped: swiped,
    onOpen: handleOpenItem,
  });

  return (
    <>
      {eventsFeed}
      {settings.showContextWeather && weatherFeed}
      {settings.showContextMeals && mealsFeed}
      {settings.showContextBirthdays && birthdaysFeed}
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
              <div className="myday-hero-card" style={{ ['--ring-color' as string]: colorOf([]) }}>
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
                    <span className="myday-day-when">
                      {dayLabel} · {fmt(viewedDate, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                    <span className="myday-head">
                      {solo && <Avatar member={solo} size={34} ring={false} />}
                      <strong>{headline}</strong>
                    </span>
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

                <DayLine
                  day={viewedDate}
                  now={dayOffset === 0 ? nowMinute : undefined}
                  past={dayOffset < 0}
                  events={timedEvents}
                  done={doneItems}
                  complete={dayOffset === 0 && openItems.length === 0 && doneItems.length > 0}
                  colorOf={colorOf}
                  onEvent={setSelectedEvent}
                />

                {shared ? (
                  <PersonPiles
                    members={selectedIds.size > 0 ? members.filter((m) => selectedIds.has(m.id)) : members}
                    items={openItems}
                    onOpen={(id) => {
                      haptic('tap');
                      softly(() => selectMembers([id]));
                    }}
                  />
                ) : cards.length > 0 ? (
                  <DayStack cards={cards} teach={teach && !dayCard} onSwiped={swiped} />
                ) : (
                  dayOffset === 0 && (
                    <div className="myday-rest">
                      <span className="myday-tile is-big" aria-hidden="true">
                        {dayPart === 'evening' ? <GlyphIcon glyph="☾" name="moon" /> : <GlyphIcon glyph="☀" name="dawn" />}
                      </span>
                      {laterItems.length > 0 ? (
                        <>
                          <p>{t('myday.waiting', { n: laterItems.length })}</p>
                          <button type="button" className="btn" onClick={() => clearSnoozed(laterKey)}>
                            {t('myday.showNow')}
                          </button>
                        </>
                      ) : (
                        <p className="muted">
                          {doneItems.length > 0 ? t('myday.lineDone', { n: doneItems.length }) : t('myday.emptyHint')}
                        </p>
                      )}
                    </div>
                  )
                )}
              </div>

              {chips.length > 0 && (
                <div className="myday-context-chips">
                  {chips.map((chip) => (
                    <button key={chip.key} type="button" className="myday-context-chip" onClick={chip.open}>
                      {chip.icon}
                      <span>{chip.text}</span>
                    </button>
                  ))}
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
              {openItems.length + doneItems.length + asideItems.length === 0 ? (
                <div className="myday-empty">
                  <div className="myday-empty-orb" aria-hidden="true">
                    <GlyphIcon glyph="⭕" name="myday" />
                  </div>
                  <strong>{t('myday.emptyTitle')}</strong>
                  <p className="muted">{t('myday.emptyHint')}</p>
                </div>
              ) : (
                <div className="myday-groups">
                  {groupedOpen.map((group, g) => (
                    <div key={group.key} className="myday-group">
                      <div className="myday-group-head">
                        <span>{group.label}</span>
                        <span className="myday-group-count">{group.items.length}</span>
                      </div>
                      <div className="myday-list">
                        {group.items.map((item, i) => (
                          <TaskRow
                            key={item.id}
                            {...rowProps(item)}
                            leftLabel={leftLabelOf(item)}
                            teach={shared && teach && g === 0 && i === 0}
                          />
                        ))}
                      </div>
                    </div>
                  ))}

                  {(
                    [
                      ['later', t('myday.forLater'), laterItems, laterKey],
                      ['aside', t('myday.notTodayAnymore'), asideItems, scopeKey],
                    ] as const
                  )
                    .filter(([, , list]) => list.length > 0)
                    .map(([key, label, list, scope]) => (
                      <div key={key} className="myday-group">
                        <div className="myday-group-head">
                          <span>{label}</span>
                          <button
                            type="button"
                            className="myday-group-back"
                            onClick={() => softly(() => clearSnoozed(scope), { items: true })}
                          >
                            {t('myday.showNow')}
                          </button>
                        </div>
                        <div className="myday-list">
                          {list.map((item) => (
                            <TaskRow key={item.id} {...rowProps(item)} aside />
                          ))}
                        </div>
                      </div>
                    ))}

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
                      ['overdue', t('myday.tasksWaiting'), internalTasks.overdue, true],
                      ['scheduled', t('myday.tasksScheduled'), internalTasks.scheduled, false],
                      ['timeless', t('myday.tasksTimeless'), internalTasks.timeless, false],
                    ] as const
                  )
                    .filter(([, , list]) => list.length > 0)
                    .map(([key, label, list, late]) => (
                      <div key={key} className="myday-group">
                        <div className="myday-group-head">
                          <span>{label}</span>
                          <span className="myday-group-count">{list.length}</span>
                        </div>
                        <div className="myday-list">
                          {list.map((task) => {
                            const completing = completingIds.has(`task:${task.id}`);
                            return (
                              <div key={task.id} className={`myday-row ${completing ? 'is-completing' : ''}`}>
                                {selectedIds.size !== 1 && task.memberIds.length > 0 && (
                                  <div className="myday-row-avatars">
                                    <AvatarStack members={membersOf(task.memberIds)} size={26} />
                                  </div>
                                )}
                                <button type="button" className="myday-row-body" onClick={() => setEditingTask(task)}>
                                  <span className="myday-row-title">{task.text}</span>
                                  <span className="myday-row-meta">
                                    {task.due && <span className="myday-badge">{late ? sinceOf(task.due) : formatTaskDate(task.due)}</span>}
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
