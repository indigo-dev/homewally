import { dropUnboundJournals } from './familyJournals';
import { publicDemo } from '../lib/publicDemo';
import type { Member } from '../types';
import { configStore, demoMembers } from './config';
import { pinboardFacts, pinboardNotes, type PinboardFact, type PinboardNote } from './pinboard';
import { myDayStore, type MyDayTask } from './myday';
import { shopping, type ListEntry } from './shopping';
import { birthdays, type Birthday } from './birthdays';
import { allowancePeriod, financeStore, type FinancePerson } from './finance';
import { defaultEmergencyPlan, preppingStore } from './prepping';
import {
  CLEANING_ICON_COLORS,
  cleaningStore,
  frequencyDays,
  type CleaningFrequency,
  type CleaningIconId,
  type CleaningLog,
  type CleaningTask,
} from './cleaning';
import { noticeDeadline, REMINDER_KIND_COLORS, remindersStore } from './reminders';
import { deletePetDocsDatabase } from './petDocs';
import { buildDemoPets, petsStore, trimPetLogs } from './pets';
import { buildDemoHealth, healthStore } from './health';
import { flatshareStore } from './flatshare';
import { presenceStore } from './presence';
import { medsStore } from './meds';
import { wasteStore } from './waste';
import { cycleStore, type CycleDayLog, type CycleSymptom, type FlowLevel } from './cycle';
import { mealsStore, planKey } from './meals';
import { trainingSettingsStore, trainingStore, type WorkoutLog } from './training';
import { studyStore } from './study';
import { timerStore } from '../timer/store';
import { departuresStore } from './departures';
import { buildStudyPlan, schoolExtrasStore, schoolTermForDate } from './schoolExtras';
import { gamesRecordsStore, monthKey } from '../games/store';
import { removePlace, weatherSettings, type Place } from './weather';
import { addDemoPhotos, deletePhotoDatabase, removeDemoPhotos, usePhotos } from './frame';
import { demoId, isDemoId } from './id';
import { timetableCellsForDate } from './school';
import { addDays, dayKey, startOfDay, startOfWeek } from './dates';
import { isRecord, persisted, storage, usePersisted } from './persisted';
import { getLanguage, t, type Messages } from '../i18n';
import { deleteMiniAppsDatabase } from '../modules/miniAppsStore';

/*
 * The demo family fills every module: people with timetables (config), sample events (generated in
 * demo.ts from the people's `demo` flag), notes on the to-do board, a shopping list, a weather place,
 * a holiday region and photos for the frame. Demo records carry ids with the demo prefix (list entries a
 * `demo` flag), so "remove demo data" deletes exactly them and keeps everything the family added.
 * Shared settings the demo changed (holiday region, purchase counts) are noted in `fc.demo`.
 */

type PinboardText = keyof Messages['demo']['pinboard'];

/** [text, member indices, due in days from today (none = no date), done] */
const DEMO_PINBOARD: [PinboardText, number[], number | null, boolean?][] = [
  ['tax', [0], 5],
  ['present', [1], 2],
  ['talk', [2], 1],
  ['room', [3], 0],
  ['holiday', [0, 1], null],
  ['trip', [0, 1, 2, 3], null],
  ['sportsKit', [2], 0, true],
  ['bike', [3, 0], null],
  ['dentist', [1], 3],
];

/** [built-in item id, quantity] */
const DEMO_LIST: [string, number][] = [
  ['milk', 2],
  ['bread', 1],
  ['bananas', 1],
  ['apples', 1],
  ['eggs', 1],
  ['tomatoes', 1],
  ['pasta', 2],
  ['coffee', 1],
  ['toiletpaper', 1],
];

/** purchase counts for the "frequent" row of the pantry */
const DEMO_BOUGHT: Record<string, number> = { milk: 6, bread: 5, bananas: 4, eggs: 3, coffee: 3, butter: 2, yogurt: 2 };

const DEMO_PLACE: Omit<Place, 'id'> = { name: 'Berlin', region: 'Berlin', lat: 52.52, lon: 13.41 };
const DEMO_REGION = 'DE-BE';

/** landscape motifs of picsum.photos (free licence), downloaded once like the motifs in the frame module */
export const DEMO_MOTIFS = ['10', '1015', '1016', '1018', '1036', '1039'];

/** what the demo changed in shared settings */
interface DemoMarks {
  /** holiday region set by the demo (only reset if it is still the same) */
  region?: string;
  /** purchase counts added by the demo */
  bought?: Record<string, number>;
  /** meal plan keys added by the demo */
  mealKeys?: string[];
  /** whether the demo populated an empty prepping emergency plan */
  preppingPlanDemo?: boolean;
  /** packing hints added by the demo (only removed while unchanged) */
  packHints?: Record<string, string>;
}

/** Next date from `from` on which this child has the subject, so that demo entries hang on a real lesson. */
function nextLesson(kid: Member, subjectId: string, from: Date): string {
  for (let i = 0; i < 14; i++) {
    const day = addDays(from, i);
    if (kid.timetable && timetableCellsForDate(kid.timetable, day)[day.getDay() - 1]?.includes(subjectId)) return dayKey(day);
  }
  return dayKey(from);
}

const marks = persisted<DemoMarks>('fc.demo', (raw) => {
  if (!isRecord(raw)) return {};
  const bought: Record<string, number> = {};
  if (isRecord(raw.bought)) for (const [k, v] of Object.entries(raw.bought)) if (typeof v === 'number') bought[k] = v;
  const mealKeys = Array.isArray(raw.mealKeys) ? raw.mealKeys.filter((x): x is string => typeof x === 'string') : [];
  const packHints: Record<string, string> = {};
  if (isRecord(raw.packHints)) for (const [k, v] of Object.entries(raw.packHints)) if (typeof v === 'string') packHints[k] = v;
  return {
    packHints: Object.keys(packHints).length ? packHints : undefined,
    region: typeof raw.region === 'string' ? raw.region : undefined,
    bought: Object.keys(bought).length ? bought : undefined,
    mealKeys: mealKeys.length ? mealKeys : undefined,
    preppingPlanDemo: raw.preppingPlanDemo === true ? true : undefined,
  };
});

function demoPinboardNotes(members: Member[], today: Date): PinboardNote[] {
  const now = Date.now();
  return DEMO_PINBOARD.map(([text, who, due, done], i) => ({
    id: demoId(),
    text: t(`demo.pinboard.${text}`),
    memberIds: who.map((n) => members[n].id),
    due: due === null ? undefined : dayKey(addDays(today, due)),
    done: !!done,
    doneAt: done ? now : undefined,
    // oldest first, like notes written over the last days
    createdAt: now - (DEMO_PINBOARD.length - i) * 3_600_000,
  }));
}

function demoPinboardFacts(members: Member[]): PinboardFact[] {
  const isDe = getLanguage() === 'de';
  const now = Date.now();
  const [p1, p2, k1] = members;
  return [
    {
      id: demoId(),
      category: 'sizes',
      title: isDe ? 'Sitzknochenabstand' : 'Sit-bone width',
      value: '13 cm',
      note: isDe ? 'Empfohlene Sattelbreite: 15 cm' : 'Recommended saddle width: 15 cm',
      memberIds: p1 ? [p1.id] : [],
      createdAt: now - 600_000,
    },
    {
      id: demoId(),
      category: 'sizes',
      title: isDe ? 'Nike Laufschuhe' : 'Nike running shoes',
      value: isDe ? 'EU 43' : 'UK 9 / EU 43',
      note: isDe ? 'Fällt eine halbe Nummer kleiner aus' : 'Runs half a size small',
      memberIds: p2 ? [p2.id] : [],
      createdAt: now - 500_000,
    },
    {
      id: demoId(),
      category: 'sizes',
      title: isDe ? 'Schuhgröße' : 'Shoe size',
      value: isDe ? 'EU 35' : 'UK 2.5 / EU 35',
      memberIds: k1 ? [k1.id] : [],
      createdAt: now - 400_000,
    },
    {
      id: demoId(),
      category: 'codes',
      title: isDe ? 'Fahrradschloss Keller' : 'Basement bike lock',
      value: '4829',
      note: isDe ? 'Abus Zahlenschloss am hinteren Ständer' : 'Abus combination lock on rear rack',
      memberIds: [],
      masked: true,
      createdAt: now - 300_000,
    },
    {
      id: demoId(),
      category: 'home',
      title: isDe ? 'Wandfarbe Wohnzimmer' : 'Living room wall paint',
      value: isDe ? 'RAL 9010 Reinweiß' : 'RAL 9010 Pure White',
      note: isDe ? 'Seidenmatt, Mischcode 412' : 'Eggshell finish, tint code 412',
      memberIds: [],
      createdAt: now - 200_000,
    },
    {
      id: demoId(),
      category: 'home',
      title: isDe ? 'Druckerpatrone' : 'Printer cartridge',
      value: 'Brother LC-421',
      note: isDe ? 'Schwarz + 3 Farben' : 'Black + 3 colours',
      memberIds: [],
      createdAt: now - 150_000,
    },
    {
      id: demoId(),
      category: 'misc',
      title: isDe ? 'Rahmenhöhe E-Bike' : 'E-bike frame size',
      value: '54 cm (M)',
      note: isDe ? 'Sattelhöhe 74 cm ab Tretlager' : 'Saddle height 74 cm from bottom bracket',
      memberIds: p1 ? [p1.id] : [],
      createdAt: now - 100_000,
    },
  ];
}

/**
 * Loads the demo family next to the existing people and fills the other modules with sample content.
 * Settings the family already chose (holiday region, weather places) are left alone. The photos are
 * downloaded in the background – the returned promise resolves with how many were added.
 */
/** Six complete cycles of different length and the current one on day 13. */
function demoCycleLogs(today: Date, memberId: string): CycleDayLog[] {
  const cycles: { length: number; flow: FlowLevel[]; headache?: number[]; cramps?: number[]; tired?: number }[] = [
    { length: 31, flow: ['medium', 'heavy', 'medium', 'medium', 'light', 'light'], headache: [26, 27], cramps: [1, 2, 3] },
    { length: 26, flow: ['medium', 'heavy', 'medium', 'light'], headache: [24], cramps: [1, 2] },
    { length: 29, flow: ['light', 'medium', 'heavy', 'medium', 'light'], headache: [14], cramps: [2], tired: 27 },
    { length: 27, flow: ['medium', 'heavy', 'medium', 'light', 'light'], headache: [24, 25], cramps: [1, 2] },
    { length: 30, flow: ['medium', 'medium', 'light', 'light'], headache: [26, 27], cramps: [1], tired: 25 },
    { length: 28, flow: ['medium', 'heavy', 'medium', 'medium', 'light'], headache: [25, 26], cramps: [1, 2] },
    { length: 12, flow: ['medium', 'heavy', 'medium', 'light', 'light'], cramps: [1, 2] },
  ];
  let start = addDays(today, -cycles.reduce((sum, c) => sum + c.length, 0));
  const logs: CycleDayLog[] = [];
  for (const c of cycles) {
    for (let day = 1; day <= c.length; day++) {
      const symptoms: CycleSymptom[] = [
        ...(c.cramps?.includes(day) ? (['cramps'] as const) : []),
        ...(c.headache?.includes(day) ? (['headache'] as const) : []),
        ...(c.tired === day ? (['fatigue'] as const) : []),
      ];
      const flow = c.flow[day - 1];
      if (flow || symptoms.length) {
        logs.push({
          date: dayKey(addDays(start, day - 1)),
          memberId,
          ...(flow && { flow }),
          ...(symptoms.length > 0 && { symptoms }),
          ...(day === 1 && { mood: 'calm' as const }),
        });
      }
    }
    start = addDays(start, c.length);
  }
  return logs;
}

export function loadDemo(today = new Date()): { members: Member[]; photos: Promise<number> } {
  const members = demoMembers();
  const setRegion = !configStore.get().settings.holidays.region;
  configStore.set((c) => ({
    ...c,
    members: [...c.members.filter((m) => !isDemoId(m.id)), ...members],
    settings: setRegion ? { ...c.settings, holidays: { ...c.settings.holidays, region: DEMO_REGION } } : c.settings,
  }));
  if (setRegion) marks.set((m) => ({ ...m, region: DEMO_REGION }));

  pinboardNotes.set((cur) => [...cur.filter((x) => !isDemoId(x.id)), ...demoPinboardNotes(members, startOfDay(today))]);
  pinboardFacts.set((cur) => [...cur.filter((x) => !isDemoId(x.id)), ...demoPinboardFacts(members)]);

  const addBought = !marks.get().bought;
  shopping.set((s) => {
    const onList = new Set(s.list.map((e) => e.itemId));
    const now = Date.now();
    const added: ListEntry[] = DEMO_LIST.filter(([id]) => !onList.has(id)).map(([itemId, qty], i) => ({
      itemId,
      qty,
      addedAt: now + i,
      demo: true,
    }));
    const bought = { ...s.bought };
    if (addBought) for (const [k, n] of Object.entries(DEMO_BOUGHT)) bought[k] = (bought[k] ?? 0) + n;
    return { ...s, list: [...s.list, ...added], bought };
  });
  if (addBought) marks.set((m) => ({ ...m, bought: { ...DEMO_BOUGHT } }));

  if (weatherSettings.get().places.length === 0) {
    const place: Place = { ...DEMO_PLACE, id: demoId() };
    weatherSettings.set({ places: [place], activeId: place.id });
  }

  if (birthdays.get().filter((b) => isDemoId(b.id)).length === 0) {
    const b1 = addDays(today, 5);
    const b2 = addDays(today, 19);
    const b3 = addDays(today, 48);
    const isDe = getLanguage() === 'de';
    const demoBdays: Birthday[] = [
      {
        id: demoId(),
        name: members[2]?.name ?? 'Mia',
        memberId: members[2]?.id,
        month: b1.getMonth() + 1,
        day: b1.getDate(),
        year: today.getFullYear() - 8,
        group: 'family',
        notes: isDe ? 'Lieblingskuchen: Schokokuchen' : 'Favourite cake: chocolate cake',
        gifts: [{ id: demoId(), title: isDe ? 'Lego-Set' : 'Lego set', price: '35 €', status: 'idea' }],
        pastGifts: (isDe
          ? ['Inliner', 'Malset', 'Schulranzen', 'Fahrrad', 'Puppenhaus']
          : ['Inline skates', 'Paint set', 'School bag', 'Bicycle', 'Doll’s house']
        ).map((title, i) => ({ year: b1.getFullYear() - 1 - i, title })),
        celebration: {
          date: dayKey(addDays(b1, 2)),
          startTime: '15:00',
          endTime: '18:00',
          location: isDe ? 'Zuhause' : 'At home',
          showInCalendar: true,
        },
        demo: true,
        createdAt: Date.now(),
      },
      {
        id: demoId(),
        name: isDe ? 'Oma Helga' : 'Grandma Helen',
        month: b2.getMonth() + 1,
        day: b2.getDate(),
        year: today.getFullYear() - 70,
        group: 'family',
        demo: true,
        createdAt: Date.now() + 1,
      },
      {
        id: demoId(),
        name: isDe ? 'Lukas (Schule)' : 'Luke (School)',
        month: b3.getMonth() + 1,
        day: b3.getDate(),
        year: today.getFullYear() - 10,
        group: 'school',
        demo: true,
        createdAt: Date.now() + 2,
      },
    ];
    // More people over the year, so that the year view has something to roll through.
    const others: [name: string, inDays: number, age: number, memberId?: string][] = [
      [members[1]?.name ?? 'Papa', 86, 41, members[1]?.id],
      [isDe ? 'Opa Karl' : 'Grandpa Carl', 131, 73],
      [members[0]?.name ?? 'Mama', 188, 39, members[0]?.id],
      [isDe ? 'Tante Jule' : 'Aunt Julie', 243, 35],
    ];
    others.forEach(([name, inDays, age, memberId], i) => {
      const date = addDays(today, inDays);
      demoBdays.push({
        id: demoId(),
        name,
        memberId,
        month: date.getMonth() + 1,
        day: date.getDate(),
        year: date.getFullYear() - age,
        group: 'family',
        demo: true,
        createdAt: Date.now() + 3 + i,
      });
    });
    birthdays.set((cur) => [...cur, ...demoBdays]);
  }

  // Demo finance data: allowance plans for the two kids (with paid past period for the timeline), starter chores + bonus & household expenses
  const kid1 = members[2];
  const kid2 = members[3];
  const parent1 = members[0];
  const parent2 = members[1];
  const child1 = members[2];
  const isDe = getLanguage() === 'de';
  const todayStart = startOfDay(today);
  const todayStr = dayKey(todayStart);

  if (kid1 && kid2 && !financeStore.get().plans.some((p) => isDemoId(p.memberId))) {
    const d1First = dayKey(addDays(today, -26));
    const d2First = dayKey(addDays(today, -24));
    const lastPaid1 = addDays(today, -5);
    const lastPaid2 = addDays(today, -10);
    const chore1Id = demoId();
    const chore2Id = demoId();
    const chore3Id = demoId();
    const tripId = demoId();
    const person = (m: (typeof members)[number]) => ({ id: m.id, memberId: m.id, name: m.name });
    const spent = (group: string, title: string, daysAgo: number, cents: number, payer: FinancePerson, participants: FinancePerson[]) => ({
      id: demoId(),
      group,
      title,
      date: dayKey(addDays(today, -daysAgo)),
      cents,
      payer,
      participants,
      settlement: false,
    });
    const saved = (memberId: string, daysAgo: number, cents: number, kind: 'credit' | 'payout', note: string) => ({
      id: demoId(),
      memberId,
      date: dayKey(addDays(today, -daysAgo)),
      cents,
      kind,
      note,
      createdAt: addDays(today, -daysAgo).getTime(),
    });
    financeStore.set((cur) => ({
      ...cur,
      plans: [
        ...cur.plans,
        { memberId: kid1.id, cents: 800, firstDate: d1First, frequency: 'weekly' },
        { memberId: kid2.id, cents: 500, firstDate: d2First, frequency: 'weekly' },
      ],
      paid: [
        ...cur.paid,
        { memberId: kid1.id, cents: 800, date: dayKey(lastPaid1), period: allowancePeriod(lastPaid1, 'weekly'), paidOn: dayKey(lastPaid1) },
        { memberId: kid2.id, cents: 500, date: dayKey(lastPaid2), period: allowancePeriod(lastPaid2, 'weekly'), paidOn: dayKey(lastPaid2) },
      ],
      chores: [
        ...cur.chores,
        { id: chore1Id, title: isDe ? 'Müll rausbringen' : 'Take out trash', cents: 100, icon: '🗑️' },
        { id: chore2Id, title: isDe ? 'Spülmaschine ausräumen' : 'Empty dishwasher', cents: 150, icon: '🍽️' },
        { id: chore3Id, title: isDe ? 'Zimmer aufräumen' : 'Tidy up room', cents: 200, icon: '🧹' },
      ],
      choreLogs: [
        {
          id: demoId(),
          choreId: chore1Id,
          title: isDe ? 'Müll rausbringen' : 'Take out trash',
          icon: '🗑️',
          memberId: kid1.id,
          cents: 100,
          date: dayKey(addDays(today, -1)),
        },
        {
          id: demoId(),
          choreId: chore2Id,
          title: isDe ? 'Spülmaschine ausräumen' : 'Empty dishwasher',
          icon: '🍽️',
          memberId: kid2.id,
          cents: 150,
          date: dayKey(today),
        },
        ...cur.choreLogs,
      ],
      allowanceTxs: [
        saved(kid1.id, 3, 550, 'payout', isDe ? 'Comic' : 'Comic book'),
        saved(kid1.id, 9, 2000, 'credit', isDe ? 'Geld von Oma' : 'Money from Grandma'),
        saved(kid2.id, 6, 1250, 'credit', isDe ? 'Flohmarkt' : 'Flea market'),
        ...(cur.allowanceTxs ?? []),
      ],
      groups: [
        ...(cur.groups ?? []),
        ...(parent1 && parent2
          ? [
              { id: demoId(), name: isDe ? 'Haushalt' : 'Household', icon: '🏠', memberIds: [parent1.id, parent2.id] },
              { id: tripId, groupId: tripId, name: isDe ? 'Ostsee' : 'Seaside', icon: '🏕️', memberIds: [parent1.id, parent2.id] },
            ]
          : []),
      ],
      expenses: [
        ...cur.expenses,
        ...(parent1 && parent2
          ? (() => {
              const [a, b, gran] = [person(parent1), person(parent2), { id: demoId(), name: isDe ? 'Oma' : 'Grandma' }];
              const home = isDe ? 'Haushalt' : 'Household';
              const trip = isDe ? 'Ostsee' : 'Seaside';
              return [
                spent(home, isDe ? 'Tanken' : 'Fuel', 12, 6200, b, [a, b]),
                spent(home, isDe ? 'Drogerie' : 'Drugstore', 9, 2340, a, [a, b]),
                spent(home, isDe ? 'Kino' : 'Cinema', 6, 3600, b, [a, b]),
                spent(home, isDe ? 'Wocheneinkauf' : 'Weekly groceries', 2, 7850, a, [a, b]),
                spent(home, isDe ? 'Eisdiele' : 'Ice cream', 1, 1800, b, [a, b]),
                ...[
                  spent(trip, isDe ? 'Ferienhaus' : 'Holiday home', 30, 42000, a, [a, b, gran]),
                  spent(trip, isDe ? 'Fähre' : 'Ferry', 28, 9600, gran, [a, b, gran]),
                  spent(trip, isDe ? 'Fischbrötchen' : 'Fish and chips', 27, 2750, b, [a, b, gran]),
                  spent(trip, isDe ? 'Leihräder' : 'Bike hire', 26, 7200, gran, [a, b, gran]),
                ].map((entry) => ({ ...entry, groupId: tripId })),
              ];
            })()
          : []),
      ],
    }));
  }

  // Demo meds
  if (parent1 && parent2 && !medsStore.get().medications.some((x) => isDemoId(x.id))) {
    const med1Id = demoId();
    const med2Id = demoId();
    medsStore.set((cur) => ({
      ...cur,
      medications: [
        ...cur.medications,
        {
          id: med1Id,
          name: 'Vitamin D3',
          dosage: isDe ? '1 Kapsel' : '1 capsule',
          icon: 'capsule-soft',
          color: '#f59e0b',
          memberId: parent1.id,
          active: true,
          schedule: { kind: 'daily', slots: ['morning'] },
          stock: { remaining: 24, perDose: 1, lowThreshold: 7 },
          createdAt: Date.now(),
        },
        {
          id: med2Id,
          name: 'Magnesium',
          dosage: '300 mg',
          icon: 'effervescent',
          color: '#0ea5e9',
          memberId: parent2.id,
          active: true,
          schedule: { kind: 'daily', slots: ['evening'] },
          stock: { remaining: 6, perDose: 1, lowThreshold: 7 },
          createdAt: Date.now() + 1,
        },
        {
          id: demoId(),
          name: isDe ? 'Hustensaft' : 'Cough syrup',
          dosage: '5 ml',
          icon: 'syrup',
          color: '#8b5cf6',
          active: true,
          schedule: { kind: 'prn', slots: [] },
          stock: { unit: 'ml', packSize: 100, remaining: 160, perDose: 5, lowThreshold: 15 },
          createdAt: Date.now() + 2,
        },
      ],
      logs: [
        ...cur.logs,
        {
          id: demoId(),
          medId: med1Id,
          date: todayStr,
          slot: 'morning',
          takenAt: new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate(), 8, 10).getTime(),
        },
      ],
    }));
  }

  // Demo waste bins
  if (!wasteStore.get().bins.some((b) => isDemoId(b.id))) {
    wasteStore.set((cur) => ({
      ...cur,
      bins: [
        ...cur.bins,
        {
          id: demoId(),
          kind: 'paper',
          name: isDe ? 'Papier' : 'Paper',
          color: '#2563eb',
          active: true,
          memberId: parent1?.id,
          schedule: { kind: 'dates', customDates: [dayKey(addDays(todayStart, 1)), dayKey(addDays(todayStart, 29))] },
        },
        {
          id: demoId(),
          kind: 'plastic',
          name: isDe ? 'Gelbe Tonne' : 'Recycling',
          color: '#eab308',
          binStyle: 'lid-dark',
          active: true,
          memberId: parent2?.id,
          schedule: { kind: 'dates', customDates: [dayKey(addDays(todayStart, 3)), dayKey(addDays(todayStart, 17))] },
        },
        {
          id: demoId(),
          kind: 'bio',
          name: isDe ? 'Biomüll' : 'Organic',
          color: '#16a34a',
          active: true,
          memberId: parent1?.id,
          schedule: { kind: 'dates', customDates: [dayKey(addDays(todayStart, 5)), dayKey(addDays(todayStart, 12))] },
        },
      ],
    }));
  }

  // Demo cycle logs (scoped to demo parent2)
  if (parent2 && !cycleStore.get().logs.some((l) => l.memberId && isDemoId(l.memberId))) {
    cycleStore.set((cur) => ({
      ...cur,
      logs: [...cur.logs, ...demoCycleLogs(todayStart, parent2.id)],
    }));
  }

  // Demo meal plan (only fills empty slots and records keys in marks)
  if (!marks.get().mealKeys) {
    const entries: [string, { recipeId: string; cookMemberId?: string }][] = [
      [planKey(todayStr, 'lunch'), { recipeId: 'cat-pesto-pasta', cookMemberId: parent2?.id }],
      [planKey(todayStr, 'dinner'), { recipeId: 'cat-curry', cookMemberId: parent1?.id }],
      [planKey(dayKey(addDays(todayStart, 1)), 'dinner'), { recipeId: 'cat-pizza', cookMemberId: parent1?.id }],
    ];
    const addedKeys: string[] = [];
    mealsStore.set((cur) => {
      const plan = { ...cur.plan };
      for (const [k, meal] of entries) {
        if (!plan[k]) {
          plan[k] = meal;
          addedKeys.push(k);
        }
      }
      return { ...cur, plan };
    });
    if (addedKeys.length) marks.set((m) => ({ ...m, mealKeys: addedKeys }));
  }

  // Demo training: exercises today, a run in two days, and a rhythm that had a break
  if (parent1 && !trainingStore.get().plan.some((p) => isDemoId(p.id))) {
    const back = demoId();
    const run = demoId();
    const football = demoId();
    const entry = (planId: string, title: string, ago: number, more: Partial<WorkoutLog>): WorkoutLog => ({
      id: demoId(),
      planId,
      title,
      date: dayKey(addDays(todayStart, -ago)),
      category: 'mobility',
      durationMin: 10,
      loggedAt: Date.now() - ago * 86_400_000,
      ...more,
    });
    const backTitle = isDe ? 'Rückenübungen' : 'Back exercises';
    const runTitle = isDe ? 'Laufen' : 'Running';
    const footballTitle = isDe ? 'Fußball' : 'Soccer';
    const weekday = (days: number) => (todayStart.getDay() + days + 7) % 7;
    trainingStore.set((cur) => ({
      ...cur,
      plan: [
        ...cur.plan,
        {
          id: back,
          title: backTitle,
          notes: isDe ? 'Matte steht im Flur' : 'The mat is in the hallway',
          category: 'mobility',
          weekday: weekday(0),
          perWeek: 3,
          durationMin: 10,
          active: true,
          memberId: parent1.id,
        },
        {
          id: run,
          title: runTitle,
          category: 'cardio',
          weekday: weekday(2),
          durationMin: 30,
          active: true,
          memberId: parent1.id,
        },
        ...(child1
          ? [
              {
                id: football,
                title: footballTitle,
                category: 'sport' as const,
                weekday: weekday(4),
                durationMin: 60,
                active: true,
                memberId: child1.id,
              },
            ]
          : []),
      ],
      logs: [
        ...cur.logs,
        // two weeks without exercises lie between day 38 and day 24
        ...[2, 7, 9, 14, 17, 21, 24, 38, 41, 43].map((ago) => entry(back, backTitle, ago, { memberId: parent1.id })),
        entry(run, runTitle, 5, {
          memberId: parent1.id,
          category: 'cardio',
          durationMin: 34,
          distanceKm: 5.2,
          notes: isDe ? 'Lockeres Tempo im Park' : 'Easy pace in the park',
        }),
        entry(run, runTitle, 12, { memberId: parent1.id, category: 'cardio', durationMin: 31, distanceKm: 4.8, feeling: 'good' }),
        ...(child1
          ? [3, 10, 17, 24, 31].map((ago) =>
              entry(football, footballTitle, ago, { memberId: child1.id, category: 'sport', durationMin: 60 }),
            )
          : []),
      ],
    }));
  }

  // Demo study courses (weekly + sporadic block date), deadline & session
  if (kid1 && !studyStore.get().courses.some((c) => isDemoId(c.id))) {
    const [aud, ana, sta, dat, eth] = Array.from({ length: 5 }, () => demoId());
    const weekMon = startOfWeek(todayStart, 1);
    const day = (n: number) => dayKey(addDays(weekMon, n));
    const weekly = { kind: 'lecture', scheduleMode: 'weekly', memberId: kid1.id } as const;
    // Two things soon and a tight fortnight later on: that is what the outlook is for.
    const due = (title: string, kind: 'exam' | 'paper' | 'project', courseId: string, date: string, time: string, more = {}) => ({
      id: demoId(),
      title,
      kind,
      courseId,
      date,
      time,
      progress: 0,
      done: false,
      memberId: kid1.id,
      ...more,
    });
    studyStore.set((cur) => ({
      ...cur,
      courses: [
        ...cur.courses,
        {
          ...weekly,
          id: aud,
          title: isDe ? 'Algorithmen & Datenstrukturen' : 'Algorithms & Data Structures',
          short: 'AuD',
          color: '#2563eb',
          weekday: Math.min(5, Math.max(1, todayStart.getDay())),
          start: '10:00',
          end: '11:30',
          room: 'H14',
        },
        {
          ...weekly,
          id: ana,
          title: isDe ? 'Analysis II' : 'Calculus II',
          short: 'Ana',
          color: '#7c3aed',
          weekday: 1,
          start: '08:15',
          end: '09:45',
          room: 'H2',
        },
        {
          ...weekly,
          id: sta,
          title: isDe ? 'Statistik' : 'Statistics',
          short: 'Stat',
          color: '#ea580c',
          weekday: 3,
          start: '12:15',
          end: '13:45',
          room: 'H7',
        },
        {
          ...weekly,
          id: dat,
          title: isDe ? 'Datenbanken' : 'Databases',
          short: 'DB',
          kind: 'exercise',
          color: '#db2777',
          weekday: 5,
          start: '12:15',
          end: '13:45',
          room: 'Lab 3',
        },
        {
          id: eth,
          title: isDe ? 'Blockseminar KI-Ethik' : 'AI Ethics Block Seminar',
          short: 'KI',
          kind: 'seminar',
          color: '#0d9488',
          scheduleMode: 'dates',
          weekday: 4,
          dates: [day(3), day(17)],
          start: '14:00',
          end: '16:30',
          room: 'S04',
          memberId: kid1.id,
        },
      ],
      deadlines: [
        ...cur.deadlines,
        due(isDe ? 'Übungsblatt 6' : 'Problem set 6', 'paper', aud, todayStr, '16:00', { progress: 25 }),
        due(isDe ? 'Laborbericht' : 'Lab report', 'paper', dat, day(8), '18:00'),
        due(isDe ? 'Klausur Algorithmen' : 'Algorithms Exam', 'exam', aud, day(45), '09:00'),
        due(isDe ? 'Projekt Datenbanken' : 'Database Project', 'project', dat, day(46), '23:59'),
        due(isDe ? 'Klausur Analysis II' : 'Calculus II Exam', 'exam', ana, day(50), '12:00', { startOn: day(16) }),
        due(isDe ? 'Klausur Statistik' : 'Statistics Exam', 'exam', sta, day(52), '10:00'),
        due(isDe ? 'Hausarbeit KI-Ethik' : 'AI Ethics Essay', 'paper', eth, day(76), '18:00', { startOn: day(42) }),
        due(isDe ? 'Übungsblatt 5' : 'Problem set 5', 'paper', aud, day(-3), '16:00', { progress: 100, done: true }),
      ],
      sessions: [...cur.sessions, { id: demoId(), date: todayStr, minutes: 50, courseId: aud, memberId: kid1.id }],
    }));
  }

  // Demo departure stop & car commute route
  if (!departuresStore.get().stops.some((s) => isDemoId(s.id))) {
    departuresStore.set((cur) => ({
      ...cur,
      stops: [
        ...cur.stops,
        {
          id: demoId(),
          // A real station, so the demo shows live rides.
          stopId: 'de-VBB_de:11000:900003201',
          name: isDe ? 'Berlin Hauptbahnhof' : 'Berlin Central Station',
          label: isDe ? 'Hauptbahnhof' : 'Central Station',
          walkMin: 6,
          products: ['suburban', 'subway', 'tram', 'bus'],
          memberIds: parent1 ? [parent1.id] : [],
        },
      ],
      routes: cur.routes.some((r) => isDemoId(r.id))
        ? cur.routes
        : [
            ...cur.routes,
            {
              id: demoId(),
              label: isDe ? 'Arbeit' : 'Work',
              icon: '🏢',
              mode: 'car',
              from: { name: isDe ? 'Zuhause (Mitte)' : 'Home (Mitte)', lat: 52.52, lon: 13.405 },
              to: { name: isDe ? 'Potsdamer Platz' : 'Potsdamer Platz', lat: 52.5096, lon: 13.3761 },
              arriveBy: '08:30',
              memberIds: parent1 ? [parent1.id] : [],
            },
          ],
    }));
  }

  // Demo games records (keyed by demo member IDs so removeDemo cleans them cleanly)
  if (kid1 && kid2 && parent1) {
    const parent = parent2 ?? parent1;
    const month = `@${monthKey(today)}`;
    const scores: Record<string, Record<string, number>> = {
      gems2: { [kid1.id]: 1420, [kid2.id]: 1180, [parent1.id]: 940 },
      'mines:easy': { [parent1.id]: 34, [kid1.id]: 48 },
      'tiles2:easy': { [kid2.id]: 29, [kid1.id]: 35, [parent.id]: 41 },
      'minigolf2:3': { [parent.id]: 9, [parent1.id]: 11, [kid2.id]: 14 },
      paddle: { [kid2.id]: 7, [parent1.id]: 5 },
      flappy2: { [parent.id]: 31, [kid1.id]: 24, [kid2.id]: 19 },
      // this month: fewer rounds so far, and other people in front
      [`gems2${month}`]: { [kid2.id]: 1180, [kid1.id]: 1060, [parent1.id]: 940 },
      [`tiles2:easy${month}`]: { [kid1.id]: 35, [parent.id]: 41 },
      [`minigolf2:3${month}`]: { [parent.id]: 9, [parent1.id]: 11, [kid2.id]: 14 },
      [`paddle${month}`]: { [parent1.id]: 3, [kid2.id]: 2 },
      [`flappy2${month}`]: { [kid1.id]: 24, [kid2.id]: 19 },
    };
    gamesRecordsStore.set((cur) => ({
      ...cur,
      ...Object.fromEntries(Object.entries(scores).map(([key, board]) => [key, { ...cur[key], ...board }])),
    }));
  }

  // Demo school extras (supplies, exams + study plan, presentation, homework, teachers, grades & report card)
  if (kid1 && kid2 && !schoolExtrasStore.get().supplies.some((s) => isDemoId(s.id))) {
    const examDate = nextLesson(kid1, 'ma', addDays(todayStart, 5));
    const presDate = nextLesson(kid1, 'bi', addDays(todayStart, 9));
    const tomorrow = addDays(todayStart, 1);
    const hints: Record<string, string> = isDe
      ? { ma: 'Geodreieck', sp: 'Hallenschuhe', sw: 'Schwimmsachen', ku: 'Wasserfarben' }
      : { ma: 'Set square', sp: 'Gym shoes', sw: 'Swimming things', ku: 'Watercolours' };
    const added = Object.fromEntries(Object.entries(hints).filter(([id]) => !schoolExtrasStore.get().packHints[id]));
    marks.set((cur) => ({ ...cur, packHints: added }));
    schoolExtrasStore.set((cur) => ({
      ...cur,
      packHints: { ...cur.packHints, ...added },
      supplies: [
        ...cur.supplies,
        {
          id: demoId(),
          name: isDe ? 'Kariertes Heft A4' : 'Squared notebook A4',
          detail: isDe ? 'Blauer Umschlag' : 'Blue cover',
          memberId: kid1.id,
          subjectId: 'ma',
          status: 'needed',
          createdAt: Date.now(),
        },
        {
          id: demoId(),
          name: isDe ? 'Zeichenblock A3' : 'Drawing pad A3',
          memberId: kid2.id,
          subjectId: 'ku',
          status: 'have',
          createdAt: Date.now() + 1,
        },
      ],
      exams: [
        ...cur.exams,
        {
          id: demoId(),
          title: isDe ? 'Mathe: Bruchrechnen' : 'Maths: Fractions',
          date: examDate,
          kind: 'exam',
          memberId: kid1.id,
          subjectId: 'ma',
          notes: isDe ? 'Buch S. 34–48 wiederholen' : 'Review book pp. 34–48',
          studyPlan: buildStudyPlan(examDate, 5, 3, 30, '16:00', todayStart),
          createdAt: Date.now(),
        },
        {
          id: demoId(),
          title: isDe ? 'Bio: Ökosystem Wald' : 'Biology: Forest ecosystem',
          date: presDate,
          kind: 'presentation',
          memberId: kid1.id,
          subjectId: 'bi',
          presentationSteps: { topic: true, research: true, slides: false, practiced: false },
          createdAt: Date.now() + 1,
        },
      ],
      homework: [
        ...cur.homework,
        {
          id: demoId(),
          title: isDe ? 'Arbeitsblatt S. 24 Nr. 1–4' : 'Worksheet p. 24 ex. 1–4',
          dueDate: nextLesson(kid1, 'ma', tomorrow),
          memberId: kid1.id,
          subjectId: 'ma',
          done: false,
          showInCalendar: true,
          createdAt: Date.now(),
        },
        {
          id: demoId(),
          title: isDe ? 'Englisch Vokabeln Unit 3 lernen' : 'Study English vocab Unit 3',
          dueDate: nextLesson(kid1, 'en', addDays(todayStart, 2)),
          memberId: kid1.id,
          subjectId: 'en',
          done: false,
          showInCalendar: false,
          createdAt: Date.now() + 1,
        },
        {
          id: demoId(),
          title: isDe ? 'Lesetagebuch Kapitel 3' : 'Reading journal chapter 3',
          dueDate: nextLesson(kid2, 'de', tomorrow),
          memberId: kid2.id,
          subjectId: 'de',
          done: false,
          showInCalendar: false,
          createdAt: Date.now() + 2,
        },
      ],
      teachers: [
        ...cur.teachers,
        {
          id: demoId(),
          memberId: kid1.id,
          name: isDe ? 'Frau Weber' : 'Ms. Weber',
          subjectIds: ['ma', 'ph'],
          isClassTeacher: true,
          room: 'R 204',
          note: isDe ? 'Sprechstunde Di 14:00' : 'Office hours Tue 2pm',
        },
        {
          id: demoId(),
          memberId: kid1.id,
          name: isDe ? 'Herr Brandt' : 'Mr. Brandt',
          subjectIds: ['de', 'ge'],
          isClassTeacher: true,
          room: 'R 108',
        },
        {
          id: demoId(),
          memberId: kid1.id,
          name: isDe ? 'Frau Klein' : 'Ms. Klein',
          subjectIds: ['en'],
          isClassTeacher: false,
          room: 'R 302',
        },
      ],
      reportCards: [
        ...cur.reportCards,
        {
          id: demoId(),
          memberId: kid1.id,
          title: isDe ? 'Halbjahreszeugnis' : 'Midyear report',
          term: schoolTermForDate(dayKey(addDays(todayStart, -183))),
          date: dayKey(addDays(todayStart, -183)),
          grades: { ma: 2, de: 2, en: 3, bi: 2, sp: 1 },
        },
      ],
      grades: [
        ...cur.grades,
        {
          id: demoId(),
          memberId: kid1.id,
          subjectId: 'ma',
          value: 1.7,
          kind: 'written',
          title: isDe ? '1. Klassenarbeit' : '1st exam',
          term: schoolTermForDate(dayKey(addDays(todayStart, -20))),
          date: dayKey(addDays(todayStart, -20)),
        },
        {
          id: demoId(),
          memberId: kid1.id,
          subjectId: 'ma',
          value: 1.3,
          kind: 'oral',
          title: isDe ? 'Mitarbeit' : 'Participation',
          term: schoolTermForDate(dayKey(addDays(todayStart, -10))),
          date: dayKey(addDays(todayStart, -10)),
        },
        {
          id: demoId(),
          memberId: kid1.id,
          subjectId: 'en',
          value: 2.0,
          kind: 'test',
          title: isDe ? 'Vokabeltest Unit 2' : 'Vocab quiz Unit 2',
          term: schoolTermForDate(dayKey(addDays(todayStart, -14))),
          date: dayKey(addDays(todayStart, -14)),
        },
        {
          id: demoId(),
          memberId: kid1.id,
          subjectId: 'de',
          value: 2.0,
          kind: 'written',
          title: isDe ? 'Aufsatz' : 'Essay',
          term: schoolTermForDate(dayKey(addDays(todayStart, -18))),
          date: dayKey(addDays(todayStart, -18)),
        },
      ],
    }));
  }

  // Demo prepping supplies, checklist progress & offline emergency plan
  if (!preppingStore.get().items.some((x) => isDemoId(x.id))) {
    const plan = preppingStore.get().plan;
    const planEmpty = !plan.meetingPointNear && !plan.waterShutoff && plan.contacts.length === 0;
    if (planEmpty) marks.set((cur) => ({ ...cur, preppingPlanDemo: true }));
    preppingStore.set((cur) => ({
      ...cur,
      items: [
        ...cur.items,
        {
          id: demoId(),
          slotId: 'chk-water-store',
          name: isDe ? 'Trinkwasser (Kanister & Kisten)' : 'Drinking water (jugs & cases)',
          category: 'water',
          quantity: 56,
          target: 80,
          unit: 'L',
          location: 'cellar',
          expiresAt: dayKey(addDays(todayStart, 210)),
          notes: isDe ? 'Richtwert: 2 L pro Person & Tag' : 'Guideline: 2 L per person & day',
          createdAt: Date.now(),
        },
        {
          id: demoId(),
          slotId: 'chk-food-milk',
          name: isDe ? 'H-Milch & Haferdrink' : 'UHT milk & oat drink',
          category: 'food',
          quantity: 6,
          target: 8,
          unit: 'L',
          location: 'pantry',
          expiresAt: dayKey(addDays(todayStart, 14)),
          createdAt: Date.now() + 1,
        },
        {
          id: demoId(),
          slotId: 'chk-food-veg',
          name: isDe ? 'Bohnen, Erbsen und Mais' : 'Beans, peas and sweetcorn',
          category: 'food',
          quantity: 28,
          target: 32,
          unit: isDe ? 'Dosen' : 'cans',
          packGrams: 400,
          location: 'pantry',
          expiresAt: dayKey(addDays(todayStart, 420)),
          createdAt: Date.now() + 2,
        },
        {
          id: demoId(),
          slotId: 'chk-food-grain',
          name: isDe ? 'Nudeln und Reis' : 'Pasta and rice',
          category: 'food',
          quantity: 20,
          target: 20,
          unit: isDe ? 'Pack' : 'packs',
          packGrams: 500,
          location: 'pantry',
          expiresAt: dayKey(addDays(todayStart, 500)),
          createdAt: Date.now() + 6,
        },
        {
          id: demoId(),
          slotId: 'chk-food-meals',
          name: isDe ? 'Linseneintopf' : 'Lentil stew',
          category: 'food',
          quantity: 10,
          target: 10,
          unit: isDe ? 'Dosen' : 'cans',
          packGrams: 800,
          location: 'pantry',
          expiresAt: dayKey(addDays(todayStart, 620)),
          createdAt: Date.now() + 7,
        },
        {
          id: demoId(),
          slotId: 'chk-radio-crank',
          name: isDe ? 'Kurbel- & Solar-Notfallradio (UKW/DAB+)' : 'Hand-crank & solar emergency radio',
          category: 'radio',
          quantity: 1,
          target: 1,
          unit: '×',
          location: 'backpack',
          createdAt: Date.now() + 3,
        },
        {
          id: demoId(),
          slotId: 'chk-light-led',
          name: isDe ? 'LED-Taschenlampe & Stirnlampe' : 'LED flashlight & headlamp',
          category: 'light',
          quantity: 2,
          target: 2,
          unit: '×',
          location: 'kitchen',
          expiresAt: dayKey(addDays(todayStart, 600)),
          createdAt: Date.now() + 4,
        },
        {
          id: demoId(),
          slotId: 'chk-firstaid-kit',
          name: isDe ? 'Erste-Hilfe-Set' : 'First-aid kit',
          category: 'firstAid',
          quantity: 1,
          target: 1,
          unit: 'Set',
          location: 'backpack',
          expiresAt: dayKey(addDays(todayStart, 365)),
          createdAt: Date.now() + 5,
        },
      ],
      checkedIds:
        cur.checkedIds.length > 0
          ? cur.checkedIds
          : [
              'chk-radio-apps',
              'chk-docs-folder',
              'chk-food-fat',
              'chk-fire-safety:smoke',
              ...['pain', 'fever', 'thermometer', 'wound', 'plaster', 'tweezers', 'scissors'].map((id) => `chk-firstaid-kit:${id}`),
              ...['teeth', 'soap', 'bags', 'paper', 'towels'].map((id) => `chk-hygiene-kit:${id}`),
            ],
      customChecklist: [
        ...cur.customChecklist,
        {
          id: demoId(),
          title: isDe ? 'Powerbanks auf 100 % prüfen' : 'Top up power banks to 100%',
          category: 'power',
          kind: 'check',
          done: false,
        },
      ],
      plan: planEmpty
        ? {
            ...cur.plan,
            meetingPointNear: isDe ? 'Spielplatz am Parkeingang' : 'Playground at the park entrance',
            meetingPointFar: isDe ? 'Bei Oma & Opa (Hauptstr. 12)' : 'Grandma & Grandpa (12 Main St)',
            radioStation: 'UKW 94,3 MHz / DAB+',
            waterShutoff: isDe ? 'Keller links neben der Waschmaschine' : 'Basement left next to the washer',
            fuseBox: isDe ? 'Flur EG im Schrank' : 'Hallway cabinet, ground floor',
            documentsLocation: isDe ? 'Roter Notfallordner im Arbeitszimmer' : 'Red emergency binder in the study',
          }
        : cur.plan,
    }));
  }

  // Demo cleaning schedule (Putzplan): what is due, what somebody noticed, and three months of done work
  if (!cleaningStore.get().tasks.some((x) => isDemoId(x.id))) {
    const who = [parent1, parent2, kid1].filter((m): m is Member => Boolean(m)).map((m) => m.id);
    const nowTs = Date.now();
    const tasks: CleaningTask[] = [];
    const logs: CleaningLog[] = [];
    /** `done` = days ago, `by` = whose turn, as positions in `who` */
    const chore = (
      icon: CleaningIconId,
      title: string,
      frequency: CleaningFrequency,
      done: number[],
      by: number[],
      more: Partial<CleaningTask> = {},
    ) => {
      const id = demoId();
      const color = CLEANING_ICON_COLORS[icon];
      const last = Math.min(...done);
      tasks.push({
        id,
        title,
        icon,
        color,
        points: 2,
        frequency,
        dueDate: dayKey(addDays(todayStart, (frequencyDays(frequency) || last) - last)),
        taskAssign: 'open',
        rotationOrder: [],
        steps: [],
        stepsDone: [],
        active: true,
        createdAt: nowTs + tasks.length,
        ...more,
      });
      done.forEach((days, i) => {
        const memberId = who[by[i % by.length] % Math.max(1, who.length)];
        if (!memberId) return;
        const date = addDays(todayStart, -days);
        logs.push({
          id: demoId(),
          taskId: id,
          taskTitle: title,
          icon,
          color,
          memberId,
          points: 2,
          date: dayKey(date),
          completedAt: days === 0 ? nowTs - 60_000 * (logs.length + 1) : date.getTime() + (17 * 60 + i) * 60_000,
          thanked: (days + i) % 5 === 0 ? true : undefined,
        });
      });
    };
    const every = (step: number, first: number, until = 90) => {
      const out: number[] = [];
      for (let d = first, i = 0; d <= until; d += step + (i++ % 3 === 1 ? 1 : 0)) out.push(d);
      return out;
    };
    chore('vacuum', isDe ? 'Staubsaugen' : 'Vacuum', 'demand', every(4, 3), [0, 1, 0, 2], {
      dueDate: dayKey(todayStart),
      noticedAt: nowTs - 5 * 60_000,
    });
    chore('bed', isDe ? 'Betten beziehen' : 'Change the beds', 'biweekly', every(16, 19), [1, 1, 0]);
    chore('bath', isDe ? 'Bad & WC putzen' : 'Clean bathroom & WC', 'weekly', every(7, 7), [1, 0, 1], {
      substituteId: who[0],
      steps: isDe
        ? ['Waschbecken & Spiegel', 'Dusche & Armaturen', 'WC reinigen', 'Boden wischen']
        : ['Sink & mirror', 'Shower & taps', 'Clean toilet', 'Mop floor'],
      stepsDone: [0],
    });
    chore('trash', isDe ? 'Müll rausbringen' : 'Take out the trash', 'every3days', every(2, 0), [2, 0, 2, 1]);
    chore('kitchen', isDe ? 'Küche wischen' : 'Mop the kitchen', 'weekly', every(5, 1), [1, 1, 0]);
    chore('fridge', isDe ? 'Kühlschrank auswischen' : 'Wipe out the fridge', 'monthly', [16, 58], [1, 0]);
    chore('window', isDe ? 'Fenster putzen' : 'Clean the windows', 'quarterly', [26], [0]);
    cleaningStore.set((cur) => ({ ...cur, tasks: [...cur.tasks, ...tasks], logs: [...cur.logs, ...logs] }));
  }

  // Demo long-term reminders (entities: caravan, car, documents, contracts, insurance — health checkups live in Health)
  if (!remindersStore.get().entities.some((x) => isDemoId(x.id))) {
    const eCaravan = demoId();
    const eCar = demoId();
    const eDocuments = demoId();
    const eContracts = demoId();
    const eInsurance = demoId();
    const nowTs = Date.now();
    const r0 = parent1?.id;
    const r1 = parent2?.id ?? r0;
    const powerEnd = dayKey(addDays(todayStart, 75));
    remindersStore.set((cur) => ({
      entities: [
        ...cur.entities,
        { id: eCaravan, kind: 'caravan', name: isDe ? 'Wohnwagen' : 'Caravan', color: REMINDER_KIND_COLORS.caravan, createdAt: nowTs },
        { id: eCar, kind: 'car', name: isDe ? 'Familienauto' : 'Family car', color: REMINDER_KIND_COLORS.car, createdAt: nowTs + 1 },
        {
          id: eDocuments,
          kind: 'documents',
          name: isDe ? 'Ausweise & Dokumente' : 'IDs & documents',
          color: REMINDER_KIND_COLORS.documents,
          memberId: r0,
          createdAt: nowTs + 2,
        },
        {
          id: eContracts,
          kind: 'contracts',
          name: isDe ? 'Haus-Verträge' : 'Household contracts',
          color: REMINDER_KIND_COLORS.contracts,
          createdAt: nowTs + 3,
        },
        {
          id: eInsurance,
          kind: 'insurance',
          name: isDe ? 'Versicherungen' : 'Insurances',
          color: REMINDER_KIND_COLORS.insurance,
          createdAt: nowTs + 4,
        },
      ],
      items: [
        ...cur.items,
        {
          id: demoId(),
          entityId: eCaravan,
          title: isDe ? 'Gasprüfung (G 607)' : 'Gas safety inspection',
          dueDate: dayKey(addDays(todayStart, 18)),
          interval: '2y',
          leadDays: 60,
          task: 'appointment',
          otherwise: isDe ? 'Ohne gültige Prüfung lässt uns kein Campingplatz rein.' : 'Without a valid inspection no campsite lets us in.',
          location: isDe ? 'Bordmappe im Wohnwagen' : 'Folder in the caravan',
          active: true,
          createdAt: nowTs,
        },
        {
          id: demoId(),
          entityId: eCaravan,
          title: isDe ? 'TÜV / Hauptuntersuchung' : 'Technical inspection (TÜV)',
          dueDate: dayKey(addDays(todayStart, 140)),
          interval: '2y',
          leadDays: 60,
          task: 'appointment',
          active: true,
          createdAt: nowTs + 1,
        },
        {
          id: demoId(),
          entityId: eDocuments,
          title: isDe ? 'Personalausweis verlängern' : 'Renew national ID card',
          dueDate: dayKey(addDays(todayStart, 25)),
          interval: '10y',
          leadDays: 90,
          memberId: r0,
          task: 'renew',
          provider: isDe ? 'Bürgeramt' : 'City hall',
          appointment: dayKey(addDays(todayStart, 9)),
          appointmentTime: '10:30',
          active: true,
          createdAt: nowTs + 2,
        },
        {
          id: demoId(),
          entityId: eCar,
          title: isDe ? 'TÜV / HU & AU' : 'MOT / Technical inspection',
          dueDate: dayKey(addDays(todayStart, 220)),
          interval: '2y',
          leadDays: 60,
          task: 'appointment',
          location: isDe ? 'Handschuhfach' : 'Glove box',
          active: true,
          createdAt: nowTs + 3,
        },
        {
          id: demoId(),
          entityId: eContracts,
          title: isDe ? 'Stromvertrag prüfen' : 'Electricity contract review',
          dueDate: noticeDeadline(powerEnd, '1m'),
          termEnd: powerEnd,
          notice: '1m',
          task: 'compare',
          otherwise: isDe ? 'Sonst gilt der neue, teurere Tarif.' : 'Otherwise the new, higher rate applies.',
          provider: isDe ? 'Stadtstrom' : 'City Power',
          contractNo: 'ST-77310',
          location: isDe ? 'Ordner Verträge' : 'Contracts folder',
          interval: '1y',
          leadDays: 60,
          costCents: 11500,
          costCycle: 'monthly',
          active: true,
          createdAt: nowTs + 4,
        },
        {
          id: demoId(),
          entityId: eInsurance,
          title: isDe ? 'KFZ-Versicherung prüfen' : 'Car insurance check',
          dueDate: dayKey(addDays(todayStart, 75)),
          interval: '1y',
          leadDays: 60,
          memberId: r1,
          task: 'compare',
          provider: isDe ? 'Nordlicht' : 'Northern Light',
          contractNo: 'KF-90871',
          location: isDe ? 'Ordner Versicherungen' : 'Insurance folder',
          costCents: 64000,
          costCycle: 'yearly',
          active: true,
          createdAt: nowTs + 5,
        },
      ],
      logs: [
        ...cur.logs,
        {
          id: demoId(),
          itemId: demoId(),
          entityName: isDe ? 'Familienauto' : 'Family car',
          entityKind: 'car',
          title: isDe ? 'Inspektion & Ölwechsel' : 'Service & oil change',
          color: REMINDER_KIND_COLORS.car,
          date: dayKey(addDays(todayStart, -32)),
          completedAt: nowTs - 32 * 86_400_000,
        },
      ],
    }));
  }

  // Demo pets (a dog and two budgies)
  if (!petsStore.get().pets.some((x) => isDemoId(x.id))) {
    const petMemberIds = [parent1, parent2, kid1].filter((m): m is Member => Boolean(m)).map((m) => m.id);
    const demoPets = buildDemoPets(petMemberIds, isDe ? 'de' : 'en', todayStart);
    petsStore.set((cur) => ({
      pets: [...cur.pets, ...demoPets.pets],
      tasks: [...cur.tasks, ...demoPets.tasks],
      logs: trimPetLogs([...demoPets.logs, ...cur.logs]),
      supplies: [...cur.supplies, ...demoPets.supplies],
    }));
  }

  // Demo health (blood type profiles, vaccines, allergies, chronic condition, checkups & doctor appointment)
  if (!healthStore.get().vaccines.some((x) => isDemoId(x.id))) {
    const healthMemberIds = [parent1, kid1, parent2, kid2].filter((m): m is Member => Boolean(m)).map((m) => m.id);
    const demoHealth = buildDemoHealth(healthMemberIds, isDe ? 'de' : 'en', todayStart);
    healthStore.set((cur) => ({
      profiles: { ...demoHealth.profiles, ...cur.profiles },
      vaccines: [...cur.vaccines, ...demoHealth.vaccines],
      allergies: [...cur.allergies, ...demoHealth.allergies],
      conditions: [...cur.conditions, ...demoHealth.conditions],
      checkups: [...cur.checkups, ...demoHealth.checkups],
      appointments: [...cur.appointments, ...demoHealth.appointments],
    }));
  }

  // Who is at home. Nobody has asked the last one yet.
  presenceStore.set((cur) => ({
    ...(parent1 ? { [parent1.id]: { status: 'home' as const, since: Date.now() - 2 * 3600_000 } } : {}),
    ...(parent2 ? { [parent2.id]: { status: 'work' as const, since: Date.now() - 5 * 3600_000 } } : {}),
    ...(kid1 ? { [kid1.id]: { status: 'focus' as const, since: Date.now() - 3600_000 } } : {}),
    ...cur,
  }));

  // Demo flatshare (WG-Tafel): shared basics, rules, post-it notes
  if (!flatshareStore.get().supplies.some((x) => isDemoId(x.id))) {
    const wgMembers = [parent1, parent2, kid1].filter((m): m is Member => Boolean(m));
    const wgIds = wgMembers.map((m) => m.id);
    const r0 = wgIds[0];
    const r1 = wgIds[1] ?? r0;
    const r2 = wgIds[2] ?? r0;
    const nowTs = Date.now();
    // a quiet evening and a party, both still to come whenever the demo is opened
    const evening = (inDays: number, hour: number) => {
      const d = addDays(new Date(nowTs), inDays);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour).getTime();
    };
    const quietDay = new Date(nowTs).getHours() < 18 ? 0 : 1;
    const partyNote = demoId();
    flatshareStore.set((cur) => ({
      ...cur,
      supplies: [
        ...cur.supplies,
        { id: demoId(), name: isDe ? 'Toilettenpapier' : 'Toilet paper', emoji: '🧻', status: 'low' as const },
        { id: demoId(), name: isDe ? 'Spülmittel & Schwämme' : 'Dish soap & sponges', emoji: '🧴', status: 'ok' as const },
        { id: demoId(), name: isDe ? 'Spülmaschinen-Tabs' : 'Dishwasher tabs', emoji: '🫧', status: 'ok' as const },
        { id: demoId(), name: isDe ? 'Müllbeutel (Rest & Bio)' : 'Trash & compost bags', emoji: '🗑️', status: 'low' as const },
      ],
      rules: [
        ...cur.rules,
        {
          id: demoId(),
          emoji: '🍽️',
          title: isDe ? 'Küche abends frei' : 'Clean sink by night',
          body: isDe
            ? 'Geschirr direkt spülen oder in die Maschine räumen, damit morgens Platz ist.'
            : 'Rinse or load dishes right away so the kitchen is ready every morning.',
        },
        {
          id: demoId(),
          emoji: '🎧',
          title: isDe ? 'Ruhezeiten & Klausurenphase' : 'Quiet hours & exam focus',
          body: isDe
            ? 'Ab 22 Uhr Zimmerlautstärke unter der Woche – einfach kurz Bescheid geben bei Besuch.'
            : 'Keep volume low after 10 pm on weekdays — just give a heads-up when guests come over.',
          quiet: { from: '22:00', to: '07:00', weekdays: true },
        },
      ],
      notes: [
        ...cur.notes,
        {
          id: demoId(),
          text: isDe ? 'Paket für Zimmer 2 liegt im Flur beim Schuhregal 📦' : 'Parcel for Room 2 is by the hallway shoe rack 📦',
          color: 'amber' as const,
          authorId: r0,
          pinned: true,
          createdAt: nowTs - 1800_000,
        },
        {
          id: demoId(),
          text: isDe ? 'Freitag Pasta-Abend in der WG – wer kocht mit? 🍝' : 'Friday pasta night in the flat — who is joining? 🍝',
          color: 'sky' as const,
          authorId: r1,
          pinned: false,
          createdAt: nowTs - 7200_000,
        },
        {
          id: demoId(),
          text: isDe ? 'Prüfung am nächsten Tag' : 'Exam the next day',
          color: 'violet' as const,
          authorId: r2,
          createdAt: nowTs - 5400_000,
          from: evening(quietDay, 19),
          to: evening(quietDay, 22),
          level: 'quiet' as const,
        },
        {
          id: partyNote,
          text: isDe ? 'Freunde da, es wird gekocht' : 'Friends over for dinner',
          color: 'amber' as const,
          authorId: r0,
          createdAt: nowTs - 3600_000,
          from: evening(quietDay + 1, 19),
          to: evening(quietDay + 1, 23),
          level: 'loud' as const,
        },
      ],
      replies: r1 && r1 !== r0 ? { ...cur.replies, [partyNote]: { [r1]: 'join' as const } } : cur.replies,
    }));
  }

  // Demo timers: a paused kitchen timer, an own quick start and 3 finished timers
  if (!timerStore.get().activeTimers.some((x) => isDemoId(x.id)) && !timerStore.get().sessions.some((x) => isDemoId(x.id))) {
    const nowMs = today.getTime();
    timerStore.set((cur) => ({
      activeTimers: cur.activeTimers.length
        ? cur.activeTimers
        : [
            {
              id: demoId(),
              label: isDe ? 'Nudeln' : 'Pasta',
              icon: '🍝',
              category: 'kitchen',
              memberId: members[0]?.id ?? '',
              totalSec: 600,
              remainingSec: 440,
              endsAt: null,
              paused: true,
              done: false,
            },
          ],
      sessions: [
        ...cur.sessions,
        {
          id: demoId(),
          subject: isDe ? 'Hausaufgaben' : 'Homework',
          icon: '📖',
          category: 'focus',
          memberId: kid1?.id ?? '',
          who: kid1?.name,
          minutes: 25,
          at: nowMs - 2 * 3_600_000,
        },
        {
          id: demoId(),
          subject: isDe ? 'Lesezeit' : 'Reading time',
          icon: '📚',
          category: 'family',
          memberId: kid2?.id ?? '',
          who: kid2?.name,
          minutes: 15,
          at: nowMs - 4 * 3_600_000,
        },
        {
          id: demoId(),
          subject: isDe ? 'Kuchen' : 'Cake',
          icon: '🍰',
          category: 'kitchen',
          memberId: members[0]?.id ?? '',
          who: members[0]?.name,
          minutes: 45,
          at: nowMs - 6 * 3_600_000,
        },
      ],
      favorites: [...cur.favorites, { id: demoId(), label: isDe ? 'Stoßlüften' : 'Airing', icon: '🪟', minutes: 8 }],
    }));
  }

  if (!myDayStore.get().tasks.some((x) => isDemoId(x.id))) {
    const nowMs = today.getTime();
    const todayKey = dayKey(today);
    const tomorrowKey = dayKey(addDays(today, 1));
    const yesterdayKey = dayKey(addDays(today, -1));
    const [p1, p2, k1] = members;
    const seedTasks: MyDayTask[] = [
      {
        id: demoId(),
        text: isDe ? 'Steuerbelege für Q4 sortieren' : 'Sort Q4 tax receipts',
        memberIds: p1 ? [p1.id] : [],
        due: todayKey,
        bucket: 'morning',
        done: true,
        createdAt: nowMs - 6 * 3_600_000,
        doneAt: nowMs - 2 * 3_600_000,
      },
      {
        id: demoId(),
        text: isDe ? 'Paket an der Packstation abholen' : 'Pick up parcel from locker',
        memberIds: p2 ? [p2.id] : [],
        due: todayKey,
        bucket: 'day',
        done: false,
        createdAt: nowMs - 5 * 3_600_000,
      },
      {
        id: demoId(),
        text: isDe ? 'Turnbeutel für morgen packen' : 'Pack gym bag for tomorrow',
        memberIds: k1 ? [k1.id] : [],
        due: todayKey,
        bucket: 'evening',
        done: false,
        createdAt: nowMs - 4 * 3_600_000,
      },
      {
        id: demoId(),
        text: isDe ? 'Zählerstand Heizung ablesen' : 'Read heating meter',
        memberIds: p1 && p2 ? [p1.id, p2.id] : [],
        due: yesterdayKey,
        bucket: 'anytime',
        done: false,
        createdAt: nowMs - 30 * 3_600_000,
      },
      {
        id: demoId(),
        text: isDe ? 'Bücher in der Bibliothek verlängern' : 'Renew library books',
        memberIds: [],
        due: tomorrowKey,
        bucket: 'anytime',
        done: false,
        createdAt: nowMs - 3 * 3_600_000,
      },
      {
        id: demoId(),
        text: isDe ? 'Sommerurlaub-Checkliste anlegen' : 'Draft summer holiday checklist',
        memberIds: p1 && p2 ? [p1.id, p2.id] : [],
        bucket: 'anytime',
        done: false,
        createdAt: nowMs - 2 * 3_600_000,
      },
    ];
    myDayStore.set((cur) => ({ ...cur, tasks: [...cur.tasks, ...seedTasks] }));
  }

  return { members, photos: publicDemo ? Promise.resolve(0) : addDemoPhotos(DEMO_MOTIFS).catch(() => 0) };
}

/** How many demo records there are, per area (to say what "remove demo data" deletes). */
export interface DemoSummary {
  members: number;
  pinboard: number;
  shopping: number;
  places: number;
  photos: number;
  /** demo records across birthdays, finance, meds, waste, cycle, meals, training, study, departures, schoolExtras, games */
  other: number;
  /** holiday region or purchase counts changed by the demo */
  settings: boolean;
}

export function demoSummary(photoIds: string[] = []): DemoSummary {
  const m = marks.get();
  const fin = financeStore.get();
  const meds = medsStore.get();
  const waste = wasteStore.get();
  const cycle = cycleStore.get();
  const trn = trainingStore.get();
  const std = studyStore.get();
  const tm = timerStore.get();
  const dep = departuresStore.get();
  const sx = schoolExtrasStore.get();
  const prep = preppingStore.get();
  const cl = cleaningStore.get();
  const rm = remindersStore.get();
  const pt = petsStore.get();
  const hl = healthStore.get();
  const wg = flatshareStore.get();
  const games = gamesRecordsStore.get();
  const gameCount = Object.values(games).reduce((n, board) => n + Object.keys(board).filter(isDemoId).length, 0);
  const other =
    birthdays.get().filter((x) => isDemoId(x.id)).length +
    fin.plans.filter((x) => isDemoId(x.memberId)).length +
    fin.chores.filter((x) => isDemoId(x.id)).length +
    fin.expenses.filter((x) => isDemoId(x.id)).length +
    meds.medications.filter((x) => isDemoId(x.id)).length +
    waste.bins.filter((x) => isDemoId(x.id)).length +
    cycle.logs.filter((x) => Boolean(x.memberId && isDemoId(x.memberId))).length +
    (m.mealKeys?.length ?? 0) +
    trn.plan.filter((x) => isDemoId(x.id)).length +
    std.courses.filter((x) => isDemoId(x.id)).length +
    tm.activeTimers.filter((x) => isDemoId(x.id)).length +
    tm.sessions.filter((x) => isDemoId(x.id)).length +
    tm.favorites.filter((x) => isDemoId(x.id)).length +
    dep.stops.filter((x) => isDemoId(x.id)).length +
    sx.supplies.filter((x) => isDemoId(x.id)).length +
    sx.exams.filter((x) => isDemoId(x.id)).length +
    sx.homework.filter((x) => isDemoId(x.id)).length +
    sx.teachers.filter((x) => isDemoId(x.id)).length +
    sx.grades.filter((x) => isDemoId(x.id)).length +
    sx.reportCards.filter((x) => isDemoId(x.id)).length +
    prep.items.filter((x) => isDemoId(x.id)).length +
    prep.customChecklist.filter((x) => isDemoId(x.id)).length +
    prep.plan.contacts.filter((x) => isDemoId(x.id)).length +
    cl.tasks.filter((x) => isDemoId(x.id)).length +
    cl.logs.filter((x) => isDemoId(x.id)).length +
    rm.entities.filter((x) => isDemoId(x.id)).length +
    rm.items.filter((x) => isDemoId(x.id)).length +
    rm.logs.filter((x) => isDemoId(x.id)).length +
    pt.pets.filter((x) => isDemoId(x.id)).length +
    pt.tasks.filter((x) => isDemoId(x.id)).length +
    pt.logs.filter((x) => isDemoId(x.id)).length +
    hl.vaccines.filter((x) => isDemoId(x.id)).length +
    hl.allergies.filter((x) => isDemoId(x.id)).length +
    hl.conditions.filter((x) => isDemoId(x.id)).length +
    hl.checkups.filter((x) => isDemoId(x.id)).length +
    hl.appointments.filter((x) => isDemoId(x.id)).length +
    wg.supplies.filter((x) => isDemoId(x.id)).length +
    wg.rules.filter((x) => isDemoId(x.id)).length +
    wg.notes.filter((x) => isDemoId(x.id)).length +
    pinboardFacts.get().filter((x) => isDemoId(x.id)).length +
    myDayStore.get().tasks.filter((x) => isDemoId(x.id)).length +
    gameCount;
  return {
    members: configStore.get().members.filter((x) => isDemoId(x.id)).length,
    pinboard: pinboardNotes.get().filter((x) => isDemoId(x.id)).length,
    shopping: shopping.get().list.filter((e) => e.demo).length,
    places: weatherSettings.get().places.filter((p) => isDemoId(p.id)).length,
    photos: photoIds.filter(isDemoId).length,
    other,
    settings: !!(m.region || m.bought || m.preppingPlanDemo),
  };
}

export const hasDemoData = (s: DemoSummary) => s.members + s.pinboard + s.shopping + s.places + s.photos + s.other > 0 || s.settings;

/** The demo summary, updated when any of the stores change. */
export function useDemoSummary(): DemoSummary {
  usePersisted(configStore);
  usePersisted(pinboardNotes);
  usePersisted(pinboardFacts);
  usePersisted(myDayStore);
  usePersisted(shopping);
  usePersisted(weatherSettings);
  usePersisted(birthdays);
  usePersisted(financeStore);
  usePersisted(medsStore);
  usePersisted(wasteStore);
  usePersisted(cycleStore);
  usePersisted(mealsStore);
  usePersisted(trainingStore);
  usePersisted(studyStore);
  usePersisted(timerStore);
  usePersisted(departuresStore);
  usePersisted(schoolExtrasStore);
  usePersisted(preppingStore);
  usePersisted(cleaningStore);
  usePersisted(remindersStore);
  usePersisted(petsStore);
  usePersisted(healthStore);
  usePersisted(flatshareStore);
  usePersisted(gamesRecordsStore);
  usePersisted(marks);
  const photos = usePhotos();
  return demoSummary(photos?.map((p) => p.id));
}

/**
 * Removes everything the demo added and keeps the family's own data: demo people (and their calendar
 * assignments), demo notes, demo list entries, the demo weather place and photos, and the holiday region
 * and purchase counts the demo set. Own people stop showing sample events.
 */
export async function removeDemo(): Promise<void> {
  const m = marks.get();
  configStore.set((c) => {
    const members = c.members.filter((x) => !isDemoId(x.id)).map((x) => (x.demo ? { ...x, demo: undefined } : x));
    const ids = new Set(members.map((x) => x.id));
    const holidays = m.region && c.settings.holidays.region === m.region ? { ...c.settings.holidays, region: '' } : c.settings.holidays;
    return {
      ...c,
      members,
      calendars: c.calendars.map((cal) => ({ ...cal, memberIds: cal.memberIds.filter((id) => ids.has(id)) })),
      settings: { ...c.settings, holidays },
    };
  });

  pinboardNotes.set((cur) => cur.filter((x) => !isDemoId(x.id)));
  pinboardFacts.set((cur) => cur.filter((x) => !isDemoId(x.id)));
  birthdays.set((cur) => cur.filter((x) => !isDemoId(x.id)));
  financeStore.set((cur) => ({
    ...cur,
    plans: cur.plans.filter((p) => !isDemoId(p.memberId)),
    paid: cur.paid.filter((p) => !isDemoId(p.memberId)),
    groups: (cur.groups ?? []).filter((g) => !isDemoId(g.id)),
    chores: cur.chores.filter((c) => !isDemoId(c.id)),
    choreLogs: cur.choreLogs.filter((l) => !isDemoId(l.id) && !isDemoId(l.memberId)),
    expenses: cur.expenses.filter((e) => !isDemoId(e.id)),
    allowanceTxs: (cur.allowanceTxs ?? []).filter((tx) => !isDemoId(tx.id) && !isDemoId(tx.memberId)),
  }));
  medsStore.set((cur) => ({
    ...cur,
    medications: cur.medications.filter((x) => !isDemoId(x.id)),
    logs: cur.logs.filter((x) => !isDemoId(x.id) && !isDemoId(x.medId)),
  }));
  wasteStore.set((cur) => ({
    ...cur,
    bins: cur.bins.filter((b) => !isDemoId(b.id)),
    putOut: Object.fromEntries(Object.entries(cur.putOut).filter(([k]) => !isDemoId(k.split(':')[0]))),
  }));
  cycleStore.set((cur) => ({
    ...cur,
    logs: cur.logs.filter((l) => !l.memberId || !isDemoId(l.memberId)),
  }));
  mealsStore.set((cur) => {
    const removeKeys = new Set(m.mealKeys ?? []);
    const plan: typeof cur.plan = {};
    for (const [k, meal] of Object.entries(cur.plan)) {
      if (removeKeys.has(k)) continue;
      plan[k] = meal.cookMemberId && isDemoId(meal.cookMemberId) ? { ...meal, cookMemberId: undefined } : meal;
    }
    return { ...cur, plan };
  });
  trainingStore.set((cur) => ({
    ...cur,
    plan: cur.plan.filter((p) => !isDemoId(p.id)),
    logs: cur.logs.filter((l) => !isDemoId(l.id)),
  }));
  trainingSettingsStore.set((cur) =>
    cur.pausedMembers
      ? { ...cur, pausedMembers: Object.fromEntries(Object.entries(cur.pausedMembers).filter(([id]) => !isDemoId(id))) }
      : cur,
  );
  studyStore.set((cur) => ({
    ...cur,
    courses: cur.courses.filter((c) => !isDemoId(c.id)),
    deadlines: cur.deadlines.filter((d) => !isDemoId(d.id)),
    sessions: cur.sessions.filter((s) => !isDemoId(s.id)),
  }));
  timerStore.set((cur) => ({
    favorites: cur.favorites.filter((x) => !isDemoId(x.id)),
    activeTimers: cur.activeTimers
      .filter((x) => !isDemoId(x.id))
      .map((x) => (x.memberId && isDemoId(x.memberId) ? { ...x, memberId: '' } : x)),
    sessions: cur.sessions.filter((x) => !isDemoId(x.id)).map((x) => (x.memberId && isDemoId(x.memberId) ? { ...x, memberId: '' } : x)),
  }));
  departuresStore.set((cur) => ({
    ...cur,
    stops: cur.stops.filter((s) => !isDemoId(s.id)),
    routes: cur.routes.filter((r) => !isDemoId(r.id)),
  }));
  schoolExtrasStore.set((cur) => ({
    ...cur,
    packHints: Object.fromEntries(Object.entries(cur.packHints).filter(([id, hint]) => m.packHints?.[id] !== hint)),
    supplies: cur.supplies.filter((s) => !isDemoId(s.id)),
    exams: cur.exams.filter((e) => !isDemoId(e.id)),
    homework: cur.homework.filter((h) => !isDemoId(h.id)),
    teachers: cur.teachers.filter((x) => !isDemoId(x.id)),
    grades: cur.grades.filter((g) => !isDemoId(g.id)),
    reportCards: cur.reportCards.filter((r) => !isDemoId(r.id)),
  }));
  preppingStore.set((cur) => {
    const hadDemoContacts = cur.plan.contacts.some((c) => isDemoId(c.id));
    const keptContacts = cur.plan.contacts.filter((c) => !isDemoId(c.id));
    return {
      ...cur,
      items: cur.items.filter((i) => !isDemoId(i.id)),
      customChecklist: cur.customChecklist.filter((c) => !isDemoId(c.id)),
      plan:
        (Boolean(m.preppingPlanDemo) || hadDemoContacts) && keptContacts.length === 0
          ? defaultEmergencyPlan()
          : { ...cur.plan, contacts: keptContacts },
    };
  });
  cleaningStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks
      .filter((task) => !isDemoId(task.id))
      .map((task) => ({
        ...task,
        assigneeId: task.assigneeId && isDemoId(task.assigneeId) ? undefined : task.assigneeId,
        substituteId: task.substituteId && isDemoId(task.substituteId) ? undefined : task.substituteId,
        rotationOrder: task.rotationOrder.filter((id) => !isDemoId(id)),
      })),
    logs: cur.logs.filter((log) => !isDemoId(log.id) && !isDemoId(log.memberId)),
  }));
  remindersStore.set((cur) => ({
    entities: cur.entities
      .filter((e) => !isDemoId(e.id))
      .map((e) => (e.memberId && isDemoId(e.memberId) ? { ...e, memberId: undefined } : e)),
    items: cur.items
      .filter((i) => !isDemoId(i.id) && !isDemoId(i.entityId))
      .map((i) => (i.memberId && isDemoId(i.memberId) ? { ...i, memberId: undefined } : i)),
    logs: cur.logs.filter((l) => !isDemoId(l.id)),
  }));
  petsStore.set((cur) => ({
    pets: cur.pets.filter((p) => !isDemoId(p.id)).map((p) => (p.memberId && isDemoId(p.memberId) ? { ...p, memberId: undefined } : p)),
    tasks: cur.tasks
      .filter((t) => !isDemoId(t.id) && !isDemoId(t.petId))
      .map((t) => (t.memberId && isDemoId(t.memberId) ? { ...t, memberId: undefined } : t)),
    logs: cur.logs.filter((l) => !isDemoId(l.id)),
    supplies: cur.supplies.filter((x) => !isDemoId(x.id) && !isDemoId(x.petId)),
  }));
  healthStore.set((cur) => {
    const profiles: typeof cur.profiles = {};
    for (const [mid, p] of Object.entries(cur.profiles)) {
      if (!isDemoId(mid)) profiles[mid] = p;
    }
    return {
      profiles,
      vaccines: cur.vaccines.filter((v) => !isDemoId(v.id) && !isDemoId(v.memberId)),
      allergies: cur.allergies.filter((a) => !isDemoId(a.id) && !isDemoId(a.memberId)),
      conditions: cur.conditions.filter((c) => !isDemoId(c.id) && !isDemoId(c.memberId)),
      checkups: cur.checkups.filter((c) => !isDemoId(c.id) && !isDemoId(c.memberId)),
      appointments: cur.appointments.filter((a) => !isDemoId(a.id) && !isDemoId(a.memberId)),
    };
  });
  myDayStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks
      .filter((task) => !isDemoId(task.id))
      .map((task) => ({ ...task, memberIds: task.memberIds.filter((id) => !isDemoId(id)) })),
  }));
  presenceStore.set((cur) => Object.fromEntries(Object.entries(cur).filter(([mid]) => !isDemoId(mid))));
  flatshareStore.set((cur) => {
    return {
      ...cur,
      supplies: cur.supplies
        .filter((s) => !isDemoId(s.id))
        .map((s) => (s.lastBuyerId && isDemoId(s.lastBuyerId) ? { ...s, lastBuyerId: undefined } : s))
        .map((s) => (s.claimedBy && isDemoId(s.claimedBy) ? { ...s, claimedBy: undefined } : s)),
      rules: cur.rules.filter((r) => !isDemoId(r.id)),
      notes: cur.notes.filter((n) => !isDemoId(n.id)).map((n) => (n.authorId && isDemoId(n.authorId) ? { ...n, authorId: undefined } : n)),
      replies: Object.fromEntries(
        Object.entries(cur.replies)
          .filter(([noteId]) => !isDemoId(noteId))
          .map(([noteId, answers]) => [noteId, Object.fromEntries(Object.entries(answers).filter(([mid]) => !isDemoId(mid)))]),
      ),
    };
  });
  gamesRecordsStore.set((cur) => {
    const next: typeof cur = {};
    for (const [boardKey, board] of Object.entries(cur)) {
      const kept = Object.fromEntries(Object.entries(board).filter(([pid]) => !isDemoId(pid)));
      if (Object.keys(kept).length > 0) next[boardKey] = kept;
    }
    return next;
  });

  shopping.set((s) => {
    const bought = { ...s.bought };
    for (const [k, n] of Object.entries(m.bought ?? {})) {
      const left = (bought[k] ?? 0) - n;
      if (left > 0) bought[k] = left;
      else delete bought[k];
    }
    return { ...s, list: s.list.filter((e) => !e.demo), bought };
  });

  weatherSettings
    .get()
    .places.filter((p) => isDemoId(p.id))
    .forEach((p) => removePlace(p.id));

  marks.set({});
  await removeDemoPhotos().catch(() => {});
}

/** localStorage keys of this app (msal.* / login.*: leftovers of the former sign-in on older installs) */
const isAppKey = (k: string) =>
  k.startsWith('fc.') || k.startsWith('msal.') || k.includes('login.windows.net') || k.includes('login.microsoftonline');

/**
 * Factory reset of this device: deletes every stored value (people, calendars, settings, to-dos,
 * shopping, weather, dashboard layout, module order, voice settings, caches) and the photo database.
 * The page must be reloaded afterwards so every store starts from its defaults.
 */
export async function resetApp(): Promise<void> {
  if (storage.keys().includes('fc.family.pilot.binding')) {
    const { pilot, pilotEnabled } = await import('./familyPilot');
    if (!pilotEnabled) throw Error('Family session unavailable');
    await pilot('reset');
    if (storage.keys().includes('fc.family.pilot.binding')) throw Error('Family reset pending');
  }
  storage.keys().filter(isAppKey).forEach(storage.remove);
  await Promise.all([
    deletePhotoDatabase().catch(() => {}),
    deletePetDocsDatabase().catch(() => {}),
    deleteMiniAppsDatabase().catch(() => {}),
    dropUnboundJournals(),
  ]);
}
