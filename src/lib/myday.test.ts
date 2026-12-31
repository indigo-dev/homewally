import { beforeEach, describe, expect, it } from 'vitest';
import '../modules/registerDayProviders';
import {
  addQuickMyDayTask,
  collectOwnMyDayItems,
  defaultMyDaySettings,
  isSourceEnabledForMember,
  isSourceEnabledForSelection,
  moveMyDayTaskDate,
  myDayScopeKey,
  myDaySettingsStore,
  myDayStore,
  pruneMyDayMember,
  recordDayCheckin,
  routineOccursOnDay,
  setMemberSourcePref,
  setMyDayRoutineDone,
  setMyDayTaskDone,
  snoozeDayItem,
  clearSnoozedForScope,
  dayCardOf,
  dayPartOf,
  laterScopeKey,
  markSwipeKnown,
  parseMyDaySettings,
  unsnoozeDayItem,
  upsertMyDayTask,
} from './myday';
import { collectDayTaskItems } from '../modules/dayProviders';
import { pinboardNotes } from './pinboard';
import { healthStore } from './health';
import { cleaningStore } from './cleaning';
import { wasteStore } from './waste';
import { miniAppsStore } from '../modules/miniAppsStore';
import { addDays, dayKey } from './dates';

const today = new Date(2026, 11, 25, 10, 0); // 2026-12-25
const todayYmd = dayKey(today);
const tomorrowYmd = dayKey(addDays(today, 1));
const yesterdayYmd = dayKey(addDays(today, -1));

describe('myday store & dayProviders', () => {
  beforeEach(() => {
    localStorage.clear();
    myDayStore.restore({ tasks: [], snoozed: {}, checkins: {} });
    myDaySettingsStore.restore(defaultMyDaySettings());
    pinboardNotes.restore([]);
    healthStore.restore({ profiles: {}, vaccines: [], allergies: [], conditions: [], checkups: [], appointments: [] });
    wasteStore.restore({ bins: [], putOut: {} });
    miniAppsStore.restore({ builtInEnabled: { pinboard: true, waste: true, health: true }, installed: [] });
  });

  it('shows a chore from earlier days without calling it late', () => {
    miniAppsStore.restore({ builtInEnabled: { cleaning: true }, installed: [] });
    cleaningStore.restore({
      tasks: [
        {
          id: 'beds',
          title: 'Betten beziehen',
          icon: 'other',
          color: '#327ac7',
          points: 1,
          frequency: 'weekly',
          dueDate: yesterdayYmd,
          taskAssign: 'open',
          rotationOrder: [],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 1,
        },
      ],
      logs: [],
    });
    const items = collectDayTaskItems({ date: today, today, allMemberIds: ['m1'], selectedMemberIds: new Set() });
    expect(items.filter((x) => x.source === 'cleaning').map((x) => [x.title, x.overdue])).toEqual([['Betten beziehen', false]]);
    cleaningStore.restore({ tasks: [], logs: [] });
  });

  it('creates, completes, undoes and moves internal My Day tasks', () => {
    const task = addQuickMyDayTask('Steuerbeleg sortieren', {
      memberIds: ['m1'],
      due: todayYmd,
      bucket: 'morning',
    });
    expect(task).not.toBeNull();

    const items = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1', 'm2'],
      selectedMemberIds: new Set(['m1']),
    });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Steuerbeleg sortieren');
    expect(items[0].done).toBe(false);

    const undo = items[0].complete('m1');
    expect(typeof undo).toBe('function');
    expect(myDayStore.get().tasks[0].done).toBe(true);

    if (typeof undo === 'function') undo();
    expect(myDayStore.get().tasks[0].done).toBe(false);

    moveMyDayTaskDate(task!.id, tomorrowYmd);
    const todayAfterMove = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1', 'm2'],
      selectedMemberIds: new Set(['m1']),
    });
    expect(todayAfterMove).toHaveLength(0);
  });

  it('includes only due pinboard sticky notes and excludes timeless notes', () => {
    pinboardNotes.restore([
      { id: 'n-due', text: 'Fälliger Zettel', memberIds: ['m1'], due: todayYmd, done: false, createdAt: 1 },
      { id: 'n-timeless', text: 'Zeitlose Notiz', memberIds: ['m1'], done: false, createdAt: 2 },
      { id: 'n-future', text: 'Späterer Zettel', memberIds: ['m1'], due: tomorrowYmd, done: false, createdAt: 3 },
    ]);

    const items = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1'],
      selectedMemberIds: new Set(['m1']),
    });
    expect(items.map((x) => x.title)).toEqual(['Fälliger Zettel']);
    expect(items[0].canMoveDate).toBe(true);

    items[0].moveToDate?.(tomorrowYmd);
    expect(pinboardNotes.get().find((x) => x.id === 'n-due')?.due).toBe(tomorrowYmd);
  });

  it('surfaces tomorrow waste collections as evening put-out tasks with real bin color', () => {
    wasteStore.restore({
      bins: [
        {
          id: 'bin-bio',
          kind: 'bio',
          name: 'Biomüll',
          color: '#65a30d',
          schedule: { kind: 'dates', customDates: [tomorrowYmd] },
          active: true,
        },
      ],
      putOut: {},
    });

    const items = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1'],
      selectedMemberIds: new Set(),
    });
    const wasteItem = items.find((x) => x.source === 'waste');
    expect(wasteItem).toBeDefined();
    expect(wasteItem?.bucket).toBe('evening');
    expect(wasteItem?.objectColor).toBe('#65a30d');

    const undo = wasteItem!.complete();
    expect(typeof undo).toBe('function');
    expect(Object.keys(wasteStore.get().putOut)).toHaveLength(1);
    if (typeof undo === 'function') undo();
    expect(Object.keys(wasteStore.get().putOut)).toHaveLength(0);
  });

  it('strictly hides confidential health items under All even when enabled for a person', () => {
    healthStore.restore({
      profiles: {},
      vaccines: [],
      allergies: [],
      conditions: [],
      checkups: [],
      appointments: [
        {
          id: 'apt-1',
          memberId: 'm1',
          title: 'Zahnarzt',
          specialty: 'dentist',
          date: todayYmd,
          time: '14:00',
          done: false,
          createdAt: 1,
        },
      ],
    });
    setMemberSourcePref('m1', 'health', true);

    const underAll = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1', 'm2'],
      selectedMemberIds: new Set(),
      isSourceEnabled: () => true,
    });
    expect(underAll.some((x) => x.source === 'health')).toBe(false);

    const forM1 = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1', 'm2'],
      selectedMemberIds: new Set(['m1']),
      isSourceEnabled: (s) => isSourceEnabledForSelection(myDaySettingsStore.get(), new Set(['m1']), s),
    });
    expect(forM1.some((x) => x.source === 'health' && x.title === 'Zahnarzt')).toBe(true);

    // Selecting multiple people must never leak confidential health data (neither opted-in nor unconsented)
    const forBoth = collectDayTaskItems({
      date: today,
      today,
      allMemberIds: ['m1', 'm2'],
      selectedMemberIds: new Set(['m1', 'm2']),
      isSourceEnabled: (s) => isSourceEnabledForSelection(myDaySettingsStore.get(), new Set(['m1', 'm2']), s),
    });
    expect(isSourceEnabledForSelection(myDaySettingsStore.get(), new Set(['m1', 'm2']), 'health')).toBe(false);
    expect(forBoth.some((x) => x.source === 'health')).toBe(false);
  });

  it('opens and closes the day with a card, once each', () => {
    const settings = defaultMyDaySettings();
    const key = myDayScopeKey(new Set(['m1']), todayYmd);
    const at = (h: number, m = 0) => new Date(2026, 11, 25, h, m);
    const card = (left: number, now: Date) => dayCardOf(settings, myDayStore.get().checkins[key], left, now);

    expect([at(8), at(14), at(19, 30)].map((now) => dayPartOf(settings, now))).toEqual(['morning', 'day', 'evening']);
    expect(card(3, at(8, 30))).toBe('morning');
    recordDayCheckin(key, 'morning', today);
    expect(card(3, at(9))).toBeNull();
    expect(card(0, at(14))).toBeNull();
    // the look at tomorrow comes after the last thing of today
    expect(card(2, at(19, 30))).toBeNull();
    expect(card(0, at(19, 30))).toBe('evening');
    recordDayCheckin(key, 'evening', today);
    expect(card(0, at(20))).toBeNull();
    expect(dayCardOf({ ...settings, eveningCheckEnabled: false }, undefined, 0, at(20))).toBeNull();
  });

  it('keeps "later" apart from "not today" and remembers who can swipe', () => {
    const key = myDayScopeKey(new Set(['m1']), todayYmd);
    snoozeDayItem(laterScopeKey(key), 'meds:1', today);
    snoozeDayItem(key, 'waste:1', today);
    // the dashboard reads only what is off for today, so a medicine put off stays visible there
    expect(myDayStore.get().snoozed[key]).toEqual(['waste:1']);
    clearSnoozedForScope(laterScopeKey(key));
    expect(myDayStore.get().snoozed).toEqual({ [key]: ['waste:1'] });

    markSwipeKnown('m1');
    markSwipeKnown('m1');
    expect(parseMyDaySettings(JSON.parse(JSON.stringify(myDaySettingsStore.get()))).swipeKnown).toEqual(['m1']);
    expect(parseMyDaySettings({ swipeKnown: 'x' }).swipeKnown).toEqual([]);
    pruneMyDayMember('m1');
    expect(myDaySettingsStore.get().swipeKnown).toEqual([]);
  });

  it('supports snoozing, unsnoozing, per-person prefs and member pruning', () => {
    const t1 = addQuickMyDayTask('Altlast', { memberIds: ['m1', 'm2'], due: yesterdayYmd });
    expect(t1).not.toBeNull();
    setMemberSourcePref('m1', 'waste', false);
    expect(isSourceEnabledForMember(myDaySettingsStore.get(), 'm1', 'waste')).toBe(false);
    expect(isSourceEnabledForMember(myDaySettingsStore.get(), 'm2', 'waste')).toBe(true);

    const key = myDayScopeKey(new Set(['m1']), todayYmd);
    snoozeDayItem(key, 'waste:bin1', today);
    expect(myDayStore.get().snoozed[key]).toContain('waste:bin1');
    unsnoozeDayItem(key, 'waste:bin1');
    expect(myDayStore.get().snoozed[key]).toBeUndefined();

    setMyDayTaskDone(t1!.id, true);
    expect(myDayStore.get().tasks[0].done).toBe(true);

    pruneMyDayMember('m1');
    expect(myDayStore.get().tasks[0].memberIds).toEqual(['m2']);
    expect(myDaySettingsStore.get().memberPrefs.m1).toBeUndefined();
  });

  it('supports recurring weekday/weekend/daily routines with per-day check-off and undo', () => {
    expect(routineOccursOnDay('weekdays', '2026-12-25')).toBe(true);
    expect(routineOccursOnDay('weekdays', '2026-12-26')).toBe(false);
    expect(routineOccursOnDay('weekends', '2026-12-26')).toBe(true);

    upsertMyDayTask({
      id: 'rt1',
      text: 'Brotdose einpacken',
      memberIds: ['m1'],
      recurrence: 'weekdays',
      bucket: 'morning',
      done: false,
      createdAt: 1,
    });
    const friItems = collectOwnMyDayItems(myDayStore.get(), '2026-12-25', '2026-12-25');
    expect(friItems).toHaveLength(1);
    expect(friItems[0].done).toBe(false);
    expect(collectOwnMyDayItems(myDayStore.get(), '2026-12-26', '2026-12-26')).toHaveLength(0);

    expect(setMyDayRoutineDone('rt1', '2026-12-25', true)).toBe(true);
    expect(collectOwnMyDayItems(myDayStore.get(), '2026-12-25', '2026-12-25')[0].done).toBe(true);
    expect(setMyDayRoutineDone('rt1', '2026-12-25', false)).toBe(true);
    expect(collectOwnMyDayItems(myDayStore.get(), '2026-12-25', '2026-12-25')[0].done).toBe(false);
  });
});
