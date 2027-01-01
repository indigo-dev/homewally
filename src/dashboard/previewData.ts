import { addDays, dayKey, startOfDay } from '../lib/dates';
import type { Holiday } from '../lib/holidays';
import type { Birthday } from '../lib/birthdays';
import type { MedLog, Medication } from '../lib/meds';
import type { WasteState } from '../lib/waste';
import { monthKey } from '../games/store';
import { defaultMealsSettings, planKey, type MealsSettings, type MealsState } from '../lib/meals';
import type { TrainingState } from '../lib/training';
import type { StudyState } from '../lib/study';
import type { DepartureStop, LiveDeparture, SavedRoute } from '../lib/departures';
import type { LiveRoadRoute } from '../lib/roadRouting';
import { allowancePeriod, type FinanceData } from '../lib/finance';
import { defaultPreppingSettings, defaultPreppingState, type PreppingSettings, type PreppingState } from '../lib/prepping';
import {
  CLEANING_ICON_COLORS,
  defaultCleaningSettings,
  defaultCleaningState,
  type CleaningSettings,
  type CleaningState,
} from '../lib/cleaning';
import { defaultRemindersState, REMINDER_KIND_COLORS, type RemindersState } from '../lib/reminders';
import { buildDemoPets, type PetsState } from '../lib/pets';
import { buildDemoHealth, type HealthState } from '../lib/health';
import { defaultFlatshareState, type FlatshareState } from '../lib/flatshare';
import type { BatterySample, BatteryStatus } from '../lib/battery';
import type { Day, Hour, Place, PollenDay, Quarter, WeatherData } from '../lib/weatherTypes';
import type { CalEvent, Member } from '../types';
import type { DashData } from './widgets/shared';

const noop = () => {};

function isoHour(baseDay: Date, hourOffset: number): string {
  const d = new Date(baseDay.getTime() + hourOffset * 3600_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:00`;
}

function isoMinute(base: Date, minOffset: number): string {
  const d = new Date(base.getTime() + minOffset * 60_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

export function buildPreviewWeather(now: Date, lang: string): { place: Place; data: WeatherData } {
  const place: Place = { id: 'preview-place', name: lang === 'de' ? 'Zuhause' : 'Home', lat: 48.14, lon: 11.58 };
  const todayStart = startOfDay(now);
  const currentHourStart = new Date(todayStart.getTime() + now.getHours() * 3600_000);

  const hourPattern = [
    { temp: 21, code: 2, rain: 0, prob: 10, wind: 14, gusts: 24, dir: 245, uv: 5.8, hum: 54, pres: 1018 },
    { temp: 22, code: 1, rain: 0, prob: 10, wind: 15, gusts: 26, dir: 250, uv: 5.2, hum: 50, pres: 1018 },
    { temp: 23, code: 2, rain: 0, prob: 20, wind: 17, gusts: 29, dir: 255, uv: 4.1, hum: 52, pres: 1017 },
    { temp: 21, code: 80, rain: 0.9, prob: 65, wind: 20, gusts: 34, dir: 265, uv: 2.3, hum: 68, pres: 1016 },
    { temp: 19, code: 61, rain: 1.4, prob: 75, wind: 18, gusts: 31, dir: 270, uv: 1.4, hum: 74, pres: 1016 },
    { temp: 18, code: 2, rain: 0.2, prob: 30, wind: 13, gusts: 22, dir: 260, uv: 0.6, hum: 70, pres: 1017 },
    { temp: 17, code: 1, rain: 0, prob: 10, wind: 10, gusts: 18, dir: 245, uv: 0.1, hum: 68, pres: 1018 },
    { temp: 15, code: 0, rain: 0, prob: 5, wind: 8, gusts: 15, dir: 235, uv: 0, hum: 72, pres: 1019 },
    { temp: 14, code: 0, rain: 0, prob: 5, wind: 7, gusts: 13, dir: 230, uv: 0, hum: 76, pres: 1019 },
    { temp: 13, code: 1, rain: 0, prob: 5, wind: 7, gusts: 12, dir: 225, uv: 0, hum: 79, pres: 1020 },
    { temp: 12, code: 1, rain: 0, prob: 5, wind: 6, gusts: 11, dir: 220, uv: 0, hum: 81, pres: 1020 },
    { temp: 11, code: 2, rain: 0, prob: 10, wind: 6, gusts: 11, dir: 220, uv: 0, hum: 82, pres: 1020 },
  ];

  const hours: Hour[] = Array.from({ length: 24 }, (_, i) => {
    const p = hourPattern[i % hourPattern.length];
    const t = isoHour(currentHourStart, i);
    const hh = Number(t.slice(11, 13));
    const isDay = hh >= 6 && hh < 20;
    return {
      time: t,
      temp: p.temp,
      feels: p.temp - 1,
      code: p.code,
      isDay,
      rain: p.rain,
      snow: 0,
      rainProb: p.prob,
      wind: p.wind,
      gusts: p.gusts,
      windDir: p.dir,
      humidity: p.hum,
      dewPoint: p.temp - 8,
      pressure: p.pres,
      visibility: 18_000,
      cloud: p.rain > 0 ? 78 : 34,
      uv: isDay ? p.uv : 0,
    };
  });

  const daySpecs = [
    { code: 2, max: 23, min: 12, rainProb: 65, rainSum: 2.5, rainHours: 2, windMax: 20, gustsMax: 34, sun: 8.5, uvMax: 6.2 },
    { code: 0, max: 25, min: 13, rainProb: 10, rainSum: 0, rainHours: 0, windMax: 14, gustsMax: 24, sun: 11.2, uvMax: 7.0 },
    { code: 1, max: 24, min: 14, rainProb: 15, rainSum: 0, rainHours: 0, windMax: 16, gustsMax: 27, sun: 9.8, uvMax: 6.4 },
    { code: 61, max: 18, min: 11, rainProb: 80, rainSum: 6.8, rainHours: 5, windMax: 26, gustsMax: 42, sun: 2.4, uvMax: 3.1 },
    { code: 80, max: 19, min: 10, rainProb: 45, rainSum: 1.9, rainHours: 2, windMax: 21, gustsMax: 35, sun: 5.6, uvMax: 4.5 },
    { code: 2, max: 22, min: 12, rainProb: 20, rainSum: 0.2, rainHours: 1, windMax: 15, gustsMax: 25, sun: 8.9, uvMax: 5.9 },
    { code: 0, max: 26, min: 14, rainProb: 5, rainSum: 0, rainHours: 0, windMax: 12, gustsMax: 20, sun: 12.1, uvMax: 7.4 },
  ];

  const days: Day[] = daySpecs.map((s, i) => {
    const d = addDays(todayStart, i);
    const dk = dayKey(d);
    return {
      date: dk,
      code: s.code,
      max: s.max,
      min: s.min,
      feelsMax: s.max,
      feelsMin: s.min - 1,
      rainProb: s.rainProb,
      rainSum: s.rainSum,
      snowSum: 0,
      rainHours: s.rainHours,
      windMax: s.windMax,
      gustsMax: s.gustsMax,
      windDir: 250,
      sunrise: `${dk}T06:18`,
      sunset: `${dk}T20:42`,
      sunshine: s.sun * 3600,
      daylight: 14.4 * 3600,
      uvMax: s.uvMax,
    };
  });

  const nowcast: Quarter[] = Array.from({ length: 8 }, (_, i) => ({
    time: isoMinute(now, i * 15),
    rain: i >= 4 && i <= 6 ? 0.35 : 0,
    snow: 0,
  }));

  const pollen: PollenDay[] = days.slice(0, 3).map((d) => ({
    date: d.date,
    values: { alder: 0, birch: 18, grass: 42, mugwort: 0, olive: 0, ragweed: 0 },
  }));

  const air = hours.map((h) => ({
    time: h.time,
    aqi: 26,
    pm25: 7,
    pm10: 14,
    no2: 11,
    o3: 58,
  }));

  const data: WeatherData = {
    fetchedAt: now.getTime(),
    current: {
      time: hours[0].time,
      temp: 21,
      feels: 20,
      code: 2,
      isDay: true,
      wind: 14,
      gusts: 24,
      windDir: 245,
      humidity: 54,
      precipitation: 0,
      pressure: 1018,
      cloud: 34,
      dewPoint: 13,
      visibility: 18_000,
      uv: 5.8,
    },
    nowcast,
    hours,
    days,
    pollen,
    air,
    alerts: [],
  };

  return { place, data };
}

/**
 * Builds rich, realistic, static preview data for the visual Widget Gallery.
 * All mutations/navigation callbacks are no-ops so previews stay completely isolated.
 */
export function buildPreviewDashData(members: Member[], lang: string): DashData {
  const now = new Date();
  now.setHours(14, 30, 0, 0);
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const m0 = members[0]?.id ? [members[0].id] : [];
  const m1 = members[1]?.id ? [members[1].id] : m0;
  const isDe = lang === 'de';

  const mkEvent = (
    key: string,
    title: string,
    day: Date,
    sh: number,
    sm: number,
    eh: number,
    em: number,
    memberIds: string[],
  ): CalEvent => {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em);
    return { key, calendarIds: ['preview'], title, start, end, allDay: false, memberIds };
  };

  const events: CalEvent[] = [
    mkEvent('p-ev-1', isDe ? 'Fußballtraining' : 'Soccer practice', today, 16, 0, 17, 30, m1),
    mkEvent('p-ev-2', isDe ? 'Abendessen bei Oma' : 'Dinner at Grandma’s', today, 18, 30, 20, 0, m0),
    mkEvent('p-ev-3', isDe ? 'Zahnarzt' : 'Dentist', tomorrow, 9, 30, 10, 15, m0),
    mkEvent('p-ev-4', isDe ? 'Klavierunterricht' : 'Piano lesson', tomorrow, 15, 0, 16, 0, m1),
  ];

  const todayStr = dayKey(today);
  const tomorrowStr = dayKey(tomorrow);

  const pinboard: DashData['pinboard'] = {
    notes: [
      { id: 'p-t1', text: isDe ? 'Geschenk einpacken' : 'Wrap birthday gift', memberIds: m0, done: false, due: todayStr, createdAt: 1 },
      { id: 'p-t2', text: isDe ? 'Sportsachen packen' : 'Pack sports bag', memberIds: m1, done: false, due: todayStr, createdAt: 2 },
      { id: 'p-t3', text: isDe ? 'Blumen gießen' : 'Water the plants', memberIds: m0, done: false, due: tomorrowStr, createdAt: 3 },
      { id: 'p-t4', text: isDe ? 'Fahrrad aufpumpen' : 'Pump bike tires', memberIds: m1, done: false, createdAt: 4 },
    ],
    upsert: noop,
    setDone: () => false,
    remove: noop,
    clearDone: noop,
  };

  const shopping: DashData['shopping'] = {
    scope: 0,
    family: false,
    canWrite: false,
    list: [
      { itemId: 'milk', qty: 2, addedAt: 1 },
      { itemId: 'bread', qty: 1, addedAt: 2 },
      { itemId: 'apples', qty: 6, addedAt: 3 },
      { itemId: 'tomatoes', qty: 4, addedAt: 4 },
      { itemId: 'gouda', qty: 1, addedAt: 5 },
    ],
    custom: [],
    hidden: [],
    bought: {},
    add: () => false,
    check: () => false,
    restore: () => false,
    setQty: () => false,
    clearList: () => false,
    restoreList: () => false,
    addFamilyProduct: () => false,
    createAndAdd: () => ({ id: 'preview', name: '', emoji: '🛒', cat: 'other', custom: true }),
    removeItem: () => false,
    unhideAll: () => false,
  };

  const holidayStart = addDays(today, 14);
  const holidayEnd = addDays(today, 28);
  const holidays: Holiday[] = [
    {
      id: 'p-h-school',
      name: isDe ? 'Sommerferien' : 'Summer break',
      start: dayKey(holidayStart),
      end: dayKey(holidayEnd),
      type: 'school',
    },
    {
      id: 'p-h-1',
      name: isDe ? 'Tag der Arbeit' : 'Labour Day',
      start: dayKey(addDays(today, 5)),
      end: dayKey(addDays(today, 5)),
      type: 'public',
    },
    {
      id: 'p-h-2',
      name: isDe ? 'Christi Himmelfahrt' : 'Ascension Day',
      start: dayKey(addDays(today, 19)),
      end: dayKey(addDays(today, 19)),
      type: 'public',
    },
    {
      id: 'p-h-3',
      name: isDe ? 'Pfingstmontag' : 'Whit Monday',
      start: dayKey(addDays(today, 30)),
      end: dayKey(addDays(today, 30)),
      type: 'public',
    },
  ];

  const b1 = addDays(today, 5);
  const b2 = addDays(today, 18);
  const b3 = addDays(today, 42);
  const b4 = addDays(today, 75);
  const birthdays: Birthday[] = [
    {
      id: 'p-b1',
      name: 'Mia',
      month: b1.getMonth() + 1,
      day: b1.getDate(),
      year: today.getFullYear() - 8,
      group: 'family',
      celebration: {
        date: dayKey(addDays(b1, 2)),
        startTime: '15:00',
        endTime: '18:00',
        location: isDe ? 'Garten' : 'Garden',
        showInCalendar: true,
      },
      createdAt: 1,
    },
    {
      id: 'p-b2',
      name: isDe ? 'Oma Helga' : 'Grandma Helen',
      month: b2.getMonth() + 1,
      day: b2.getDate(),
      year: today.getFullYear() - 70,
      group: 'family',
      createdAt: 2,
    },
    {
      id: 'p-b3',
      name: 'Lukas',
      month: b3.getMonth() + 1,
      day: b3.getDate(),
      year: today.getFullYear() - 11,
      group: 'friends',
      createdAt: 3,
    },
    {
      id: 'p-b4',
      name: 'Anna',
      month: b4.getMonth() + 1,
      day: b4.getDate(),
      group: 'friends',
      createdAt: 4,
    },
  ];

  const previewMeds: { medications: Medication[]; logs: MedLog[] } = {
    medications: [
      {
        id: 'p-m1',
        name: 'Vitamin D3',
        dosage: isDe ? '1 Kapsel' : '1 capsule',
        icon: 'capsule-soft',
        color: '#f59e0b',
        active: true,
        schedule: { kind: 'daily', slots: ['morning'] },
        stock: { remaining: 24, perDose: 1, lowThreshold: 7 },
        createdAt: 1,
      },
      {
        id: 'p-m2',
        name: 'Magnesium',
        dosage: '300 mg',
        icon: 'effervescent',
        color: '#0ea5e9',
        active: true,
        schedule: { kind: 'daily', slots: ['evening'] },
        stock: { remaining: 5, perDose: 1, lowThreshold: 7 },
        createdAt: 2,
      },
      {
        id: 'p-m3',
        name: 'Omega-3',
        dosage: isDe ? '1 Kapsel' : '1 capsule',
        icon: 'capsule',
        color: '#10b981',
        active: true,
        schedule: { kind: 'daily', slots: ['noon'] },
        createdAt: 3,
      },
    ],
    logs: [
      {
        id: 'p-ml1',
        medId: 'p-m1',
        date: todayStr,
        slot: 'morning',
        takenAt: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 8, 12).getTime(),
      },
    ],
  };

  const previewWaste: WasteState = {
    bins: [
      {
        id: 'p-w1',
        kind: 'paper',
        name: isDe ? 'Papier' : 'Paper',
        color: '#2563eb',
        active: true,
        schedule: { kind: 'dates', customDates: [dayKey(addDays(today, 1))] },
      },
      {
        id: 'p-w2',
        kind: 'plastic',
        name: isDe ? 'Gelber Sack' : 'Recycling',
        color: '#eab308',
        active: true,
        schedule: { kind: 'dates', customDates: [dayKey(addDays(today, 4))] },
      },
      {
        id: 'p-w3',
        kind: 'bio',
        name: isDe ? 'Biomüll' : 'Organic',
        color: '#16a34a',
        active: true,
        schedule: { kind: 'dates', customDates: [dayKey(addDays(today, 6))] },
      },
    ],
    putOut: {},
  };

  const previewMeals: { state: MealsState; settings: MealsSettings } = {
    state: {
      recipes: [],
      favoriteIds: [],
      plan: {
        [planKey(todayStr, 'lunch')]: { recipeId: 'cat-pesto-pasta' },
        [planKey(todayStr, 'dinner')]: { recipeId: 'cat-curry' },
        [planKey(dayKey(addDays(today, 1)), 'dinner')]: { recipeId: 'cat-pizza' },
      },
    },
    settings: defaultMealsSettings(),
  };

  const previewTraining: TrainingState = {
    plan: [
      {
        id: 'p-t1',
        memberId: m0[0],
        title: isDe ? 'Rückenübungen' : 'Back exercises',
        category: 'mobility',
        weekday: 1,
        perWeek: 3,
        durationMin: 10,
        active: true,
      },
      {
        id: 'p-t2',
        memberId: m1[0],
        title: isDe ? 'Laufen' : 'Running',
        category: 'cardio',
        weekday: (today.getDay() + 2) % 7,
        durationMin: 30,
        active: true,
      },
    ],
    logs: [
      ...[2, 4, 7, 9, 12, 15, 18, 20, 23, 25].map((ago, i) => ({
        id: `p-tl${i}`,
        date: dayKey(addDays(today, -ago)),
        planId: 'p-t1',
        memberId: m0[0],
        title: isDe ? 'Rückenübungen' : 'Back exercises',
        category: 'mobility' as const,
        durationMin: 10,
        loggedAt: i,
      })),
      ...[5, 12, 19, 26].map((ago, i) => ({
        id: `p-tr${i}`,
        date: dayKey(addDays(today, -ago)),
        planId: 'p-t2',
        memberId: m1[0],
        title: isDe ? 'Laufen' : 'Running',
        category: 'cardio' as const,
        durationMin: 30,
        loggedAt: i,
      })),
    ],
  };

  const previewStudy: StudyState = {
    courses: [
      {
        id: 'p-s1',
        memberId: m1[0],
        title: isDe ? 'Algorithmen & Datenstrukturen' : 'Algorithms & Data Structures',
        short: 'AuD',
        kind: 'lecture',
        color: '#2563eb',
        weekday: Math.min(5, Math.max(1, today.getDay())),
        start: '10:00',
        end: '11:30',
        room: 'H14',
        credits: 6,
      },
    ],
    deadlines: [
      {
        id: 'p-d1',
        memberId: m1[0],
        title: isDe ? 'Klausur Analysis II' : 'Calculus II Exam',
        kind: 'exam',
        date: dayKey(addDays(today, 24)),
        startOn: dayKey(addDays(today, 5)),
        progress: 0,
        done: false,
      },
      {
        id: 'p-d2',
        memberId: m1[0],
        title: isDe ? 'Übungsblatt 6' : 'Problem set 6',
        kind: 'paper',
        courseId: 'p-s1',
        date: dayKey(addDays(today, 3)),
        progress: 0,
        done: false,
      },
    ],
    sessions: [{ id: 'p-ss1', date: todayStr, minutes: 75 }],
  };

  const inMinIso = (m: number) => new Date(now.getTime() + m * 60_000).toISOString();
  const previewRoad: [number, number][] = [
    [52.52, 13.405],
    [52.517, 13.398],
    [52.516, 13.388],
    [52.516, 13.38],
    [52.5096, 13.3761],
  ];
  const previewDepartures: { stop: DepartureStop; list: LiveDeparture[]; routes: { route: SavedRoute; road: LiveRoadRoute }[] } = {
    stop: {
      id: 'p-stop',
      name: isDe ? 'Hauptstraße' : 'Main Street',
      walkMin: 5,
      products: ['suburban', 'bus', 'tram'],
      memberIds: [],
    },
    list: [
      {
        tripId: 't1',
        line: 'S1',
        product: 'suburban',
        direction: isDe ? 'Hauptbahnhof' : 'Central Station',
        when: inMinIso(7),
        plannedWhen: inMinIso(7),
        delayMin: 0,
        platform: '2',
        cancelled: false,
      },
      {
        tripId: 't2',
        line: 'Bus 12',
        product: 'bus',
        direction: isDe ? 'Universität' : 'University',
        when: inMinIso(11),
        plannedWhen: inMinIso(9),
        delayMin: 2,
        cancelled: false,
      },
      {
        tripId: 't3',
        line: 'Tram 5',
        product: 'tram',
        direction: isDe ? 'Marktplatz' : 'Market Square',
        when: inMinIso(16),
        plannedWhen: inMinIso(16),
        delayMin: 0,
        cancelled: false,
      },
    ],
    routes: [
      {
        route: {
          id: 'p-route-work',
          label: isDe ? 'Arbeit' : 'Work',
          icon: '🏢',
          mode: 'car',
          from: { name: isDe ? 'Zuhause' : 'Home', lat: 52.52, lon: 13.405 },
          to: { name: isDe ? 'Potsdamer Platz' : 'City Office', lat: 52.5096, lon: 13.3761 },
          memberIds: [],
        },
        road: {
          provider: 'tomtom',
          durationMin: 24,
          baseDurationMin: 20,
          delayMin: 4,
          distanceM: 14_200,
          traffic: 'slow',
          hasLiveTraffic: true,
          coords: previewRoad,
          segments: [
            { coords: previewRoad, level: 'free' },
            { coords: previewRoad.slice(1, 3), level: 'slow' },
          ],
        },
      },
      {
        route: {
          id: 'p-route-school',
          label: isDe ? 'Schule' : 'School',
          icon: '🎒',
          mode: 'car',
          from: { name: isDe ? 'Zuhause' : 'Home', lat: 52.52, lon: 13.405 },
          to: { name: isDe ? 'Gymnasium Nord' : 'North School', lat: 52.538, lon: 13.42 },
          memberIds: [],
        },
        road: {
          provider: 'tomtom',
          durationMin: 11,
          baseDurationMin: 11,
          delayMin: 0,
          distanceM: 5_400,
          traffic: 'free',
          hasLiveTraffic: true,
          coords: previewRoad,
          segments: [{ coords: previewRoad, level: 'free' }],
        },
      },
    ],
  };

  const kidA = members[2] ?? members[0];
  const kidB = members[3] ?? members[1] ?? members[0];
  const adultA = members[0];
  const adultB = members[1] ?? members[0];
  const prevWeek = addDays(today, -5);
  const previewFinance: { data: FinanceData; members: Member[] } = {
    members,
    data: {
      plans: [
        { memberId: kidA.id, cents: 800, firstDate: dayKey(addDays(today, -26)), frequency: 'weekly' },
        { memberId: kidB.id, cents: 500, firstDate: dayKey(addDays(today, -24)), frequency: 'weekly' },
      ],
      paid: [
        {
          memberId: kidA.id,
          cents: 800,
          date: dayKey(prevWeek),
          period: allowancePeriod(prevWeek, 'weekly'),
          paidOn: dayKey(prevWeek),
        },
      ],
      chores: [{ id: 'p-c1', title: isDe ? 'Müll rausbringen' : 'Take out trash', cents: 100, icon: '🗑️' }],
      choreLogs: [
        {
          id: 'p-cl1',
          choreId: 'p-c1',
          title: isDe ? 'Müll rausbringen' : 'Take out trash',
          icon: '🗑️',
          memberId: kidA.id,
          cents: 150,
          date: dayKey(today),
        },
      ],
      expenses: [
        {
          id: 'p-e1',
          group: '',
          title: isDe ? 'Wocheneinkauf' : 'Weekly groceries',
          date: dayKey(addDays(today, -1)),
          cents: 6420,
          payer: { id: adultA.id, memberId: adultA.id, name: adultA.name },
          participants: [
            { id: adultA.id, memberId: adultA.id, name: adultA.name },
            { id: adultB.id, memberId: adultB.id, name: adultB.name },
          ],
          settlement: false,
        },
      ],
    },
  };

  const previewPrepping: { state: PreppingState; settings: PreppingSettings } = {
    settings: defaultPreppingSettings(),
    state: {
      ...defaultPreppingState(),
      items: [
        {
          id: 'p-pr1',
          slotId: 'chk-water-store',
          name: isDe ? 'Trinkwasser (Kanister & Kisten)' : 'Drinking water (jugs & cases)',
          category: 'water',
          quantity: 54,
          target: 60,
          unit: 'L',
          location: 'cellar',
          expiresAt: dayKey(addDays(today, 180)),
          createdAt: 1,
        },
        {
          id: 'p-pr2',
          slotId: 'chk-food-milk',
          name: isDe ? 'H-Milch & Haferdrink' : 'UHT milk & oat drink',
          category: 'food',
          quantity: 6,
          target: 8,
          unit: 'L',
          location: 'pantry',
          expiresAt: dayKey(addDays(today, 14)),
          createdAt: 2,
        },
        {
          id: 'p-pr3',
          slotId: 'chk-radio-crank',
          name: isDe ? 'Kurbel- & Solar-Notfallradio' : 'Crank & solar emergency radio',
          category: 'radio',
          quantity: 1,
          target: 1,
          unit: '×',
          location: 'backpack',
          createdAt: 3,
        },
        {
          id: 'p-pr4',
          slotId: 'chk-food-meals',
          name: isDe ? 'Konserven & Eintöpfe' : 'Canned meals & stews',
          category: 'food',
          packGrams: 800,
          quantity: 30,
          target: 16,
          unit: isDe ? 'Dosen' : 'cans',
          location: 'pantry',
          expiresAt: dayKey(addDays(today, 320)),
          createdAt: 4,
        },
      ],
      checkedIds: ['chk-light-led', 'chk-radio-apps', 'chk-power-bank', 'chk-firstaid-kit', 'chk-docs-folder', 'chk-docs-cash'],
    },
  };

  const previewCleaning: { state: CleaningState; settings: CleaningSettings; members: Member[] } = {
    settings: defaultCleaningSettings(),
    members: [adultA, adultB, kidA],
    state: {
      ...defaultCleaningState(),
      tasks: [
        {
          id: 'p-cl1',
          title: isDe ? 'Bad & WC putzen' : 'Clean bathroom & WC',
          icon: 'bath',
          color: CLEANING_ICON_COLORS.bath,
          points: 4,
          frequency: 'weekly',
          weekday: 6,
          dueDate: dayKey(today),
          taskAssign: 'rotation',
          assigneeId: adultA.id,
          rotationOrder: [adultA.id, adultB.id],
          steps: isDe ? ['Waschbecken & Spiegel', 'Dusche & Armaturen', 'Boden wischen'] : ['Sink & mirror', 'Shower & taps', 'Mop floor'],
          stepsDone: [0],
          active: true,
          createdAt: 1,
        },
        {
          id: 'p-cl2',
          title: isDe ? 'Küche & Arbeitsflächen' : 'Kitchen & counters',
          icon: 'kitchen',
          color: CLEANING_ICON_COLORS.kitchen,
          points: 3,
          frequency: 'weekly',
          dueDate: dayKey(addDays(today, 1)),
          taskAssign: 'rotation',
          assigneeId: adultB.id,
          rotationOrder: [adultA.id, adultB.id],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 2,
        },
        {
          id: 'p-cl3',
          title: isDe ? 'Zimmer aufräumen' : 'Tidy rooms',
          icon: 'kidsroom',
          color: CLEANING_ICON_COLORS.kidsroom,
          points: 2,
          frequency: 'weekly',
          dueDate: dayKey(addDays(today, 2)),
          taskAssign: 'fixed',
          assigneeId: kidA.id,
          rotationOrder: [],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 3,
        },
        {
          id: 'p-cl4',
          title: isDe ? 'Staubsaugen & Flur' : 'Vacuum & hallway',
          icon: 'vacuum',
          color: CLEANING_ICON_COLORS.vacuum,
          points: 3,
          frequency: 'weekly',
          dueDate: dayKey(addDays(today, 4)),
          taskAssign: 'rotation',
          assigneeId: adultA.id,
          rotationOrder: [adultA.id, adultB.id, kidA.id],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 4,
        },
      ],
      logs: [
        {
          id: 'p-cll1',
          taskId: 'p-cl1',
          taskTitle: isDe ? 'Bad & WC putzen' : 'Clean bathroom & WC',
          icon: 'bath',
          color: CLEANING_ICON_COLORS.bath,
          memberId: adultB.id,
          points: 4,
          date: dayKey(addDays(today, -8)),
          completedAt: now.getTime() - 8 * 86_400_000,
        },
      ],
    },
  };

  const previewReminders: { state: RemindersState; members: Member[] } = {
    members: [adultA, adultB, kidA],
    state: {
      ...defaultRemindersState(),
      entities: [
        { id: 'p-re1', kind: 'caravan', name: isDe ? 'Wohnwagen' : 'Caravan', color: REMINDER_KIND_COLORS.caravan, createdAt: 1 },
        { id: 'p-re2', kind: 'car', name: isDe ? 'VW Golf' : 'Family Car', color: REMINDER_KIND_COLORS.car, createdAt: 2 },
        {
          id: 'p-re3',
          kind: 'health',
          name: isDe ? 'Zahnarzt' : 'Dentist',
          color: REMINDER_KIND_COLORS.health,
          memberId: adultA.id,
          createdAt: 3,
        },
      ],
      items: [
        {
          id: 'p-ri1',
          entityId: 'p-re1',
          title: isDe ? 'Gasprüfung' : 'Gas inspection',
          task: 'appointment',
          dueDate: dayKey(addDays(today, 12)),
          interval: '2y',
          leadDays: 60,
          active: true,
          createdAt: 1,
        },
        {
          id: 'p-ri2',
          entityId: 'p-re3',
          title: isDe ? 'Zahnreinigung' : 'Dental cleaning',
          dueDate: dayKey(addDays(today, 22)),
          interval: '1y',
          leadDays: 30,
          memberId: adultA.id,
          active: true,
          createdAt: 2,
        },
        {
          id: 'p-ri3',
          entityId: 'p-re2',
          title: isDe ? 'TÜV / HU & AU' : 'Technical inspection',
          task: 'appointment',
          dueDate: dayKey(addDays(today, 110)),
          interval: '2y',
          leadDays: 60,
          active: true,
          createdAt: 3,
        },
      ],
    },
  };

  const previewFlatshare: { state: FlatshareState; members: Member[] } = {
    members: [adultA, adultB, kidA],
    state: {
      ...defaultFlatshareState(),
      notes: [
        {
          id: 'p-wgn1',
          text: isDe ? 'Paket liegt im Flur beim Schuhregal 📦' : 'Package is in the hallway by the shoe rack 📦',
          color: 'amber',
          authorId: adultA.id,
          pinned: true,
          createdAt: now.getTime() - 3600_000,
        },
        {
          id: 'p-wgn2',
          text: isDe ? 'Freitag Pasta kochen – wer ist dabei? 🍝' : 'Cooking pasta on Friday — who is in? 🍝',
          color: 'sky',
          authorId: adultB.id,
          pinned: false,
          createdAt: now.getTime() - 7200_000,
        },
        {
          id: 'p-wgn3',
          text: isDe ? 'Besuch da' : 'Guest over',
          color: 'sky',
          authorId: kidA.id,
          createdAt: now.getTime() - 7200_000,
          from: now.getTime() + 4 * 3600_000,
          to: now.getTime() + 8 * 3600_000,
          level: 'quiet',
        },
        {
          id: 'p-wgn4',
          text: 'Party',
          color: 'rose',
          authorId: adultB.id,
          createdAt: now.getTime() - 7200_000,
          from: now.getTime() + 26 * 3600_000,
          to: now.getTime() + 32 * 3600_000,
          level: 'loud',
        },
      ],
      supplies: [
        { id: 'p-wgs1', name: isDe ? 'Toilettenpapier' : 'Toilet paper', emoji: '🧻', status: 'low' },
        { id: 'p-wgs2', name: isDe ? 'Spülmittel' : 'Dish soap', emoji: '🧴', status: 'ok' },
      ],
      rules: [],
    },
  };

  const previewGames = {
    members,
    records: {
      [`gems2@${monthKey(now)}`]: { [kidA.id]: 1420, [kidB.id]: 1180, [adultA.id]: 940 },
      [`mines:easy@${monthKey(now)}`]: { [adultA.id]: 34, [kidA.id]: 48 },
      [`tiles2:easy@${monthKey(now)}`]: { [kidB.id]: 29, [kidA.id]: 35 },
    },
  };

  const nowMs = now.getTime();
  const previewBattery: { status: BatteryStatus; history: BatterySample[] } = {
    status: { level: 84, charging: false, full: false, tempC: 29.4 },
    history: [
      { t: nowMs - 22 * 3600_000, level: 98, charging: true },
      { t: nowMs - 18 * 3600_000, level: 100, charging: false },
      { t: nowMs - 14 * 3600_000, level: 95, charging: false },
      { t: nowMs - 10 * 3600_000, level: 91, charging: false },
      { t: nowMs - 6 * 3600_000, level: 88, charging: false },
      { t: nowMs - 3 * 3600_000, level: 86, charging: false },
      { t: nowMs, level: 84, charging: false },
    ],
  };

  const previewTimer = {
    members,
    state: {
      favorites: [],
      activeTimers: [
        {
          id: 'p-tm1',
          label: isDe ? 'Nudeln' : 'Pasta',
          icon: '🍝',
          category: 'kitchen' as const,
          memberId: adultA.id,
          totalSec: 600,
          remainingSec: 432,
          endsAt: nowMs + 432_000,
          paused: false,
          done: false,
        },
      ],
      sessions: [
        {
          id: 'p-ts1',
          subject: isDe ? 'Pomodoro' : 'Pomodoro',
          icon: '🍅',
          category: 'focus' as const,
          memberId: kidA.id,
          who: kidA.name,
          minutes: 25,
          at: nowMs - 3_600_000,
        },
      ],
    },
  };

  return {
    events,
    pinboard,
    shopping,
    marks: new Map(),
    openModule: noop,
    startFrame: noop,
    openSettings: noop,
    preview: {
      now,
      weather: buildPreviewWeather(now, lang),
      holidays,
      birthdays,
      meds: previewMeds,
      waste: previewWaste,
      meals: previewMeals,
      training: previewTraining,
      study: previewStudy,
      timer: previewTimer,
      departures: previewDepartures,
      finance: previewFinance,
      prepping: previewPrepping,
      cleaning: previewCleaning,
      reminders: previewReminders,
      pets: { state: buildDemoPets([adultA.id, adultB.id], isDe ? 'de' : 'en', now), members: [adultA, adultB, kidA] } as {
        state: PetsState;
        members: Member[];
      },
      health: { state: buildDemoHealth([adultA.id, kidA.id], isDe ? 'de' : 'en', now), members: [adultA, adultB, kidA] } as {
        state: HealthState;
        members: Member[];
      },
      flatshare: previewFlatshare,
      presence: {
        members: [adultA, adultB, kidA],
        entries: { [adultA.id]: { status: 'home' }, [adultB.id]: { status: 'work' }, [kidA.id]: { status: 'focus' } },
      },
      games: previewGames,
      battery: previewBattery,
      myday: {
        doneCount: 4,
        open: [
          { id: 'p-md1', title: isDe ? 'Oberkörper-Workout (35 min)' : 'Upper body workout (35 min)', source: 'training' },
          { id: 'p-md2', title: isDe ? 'Abend-Medikation' : 'Evening medication', source: 'meds' },
          { id: 'p-md3', title: isDe ? 'Biomüll rausstellen' : 'Take out organic bin', source: 'waste' },
          { id: 'p-md4', title: isDe ? 'Steuerbeleg sortieren' : 'Sort tax receipt', source: 'myday', overdue: true },
        ],
      },
    },
  };
}
