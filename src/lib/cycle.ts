import { cyclePinStore } from './cyclePin';
import type { Pins } from './pins';
import { useCallback } from 'react';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange } from '../types';
import { configStore } from './config';
import { addDays, dayKey, daysBetweenYmd, parseYmd, startOfDay } from './dates';
export { daysBetweenYmd, parseYmd };
import { isRecord, persisted, usePersisted } from './persisted';

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type CycleMood = 'great' | 'good' | 'calm' | 'tired' | 'irritable' | 'low';
export type CycleSymptom = 'cramps' | 'headache' | 'bloating' | 'backache' | 'fatigue' | 'skin' | 'cravings';
export type CyclePhase = 'menstruation' | 'follicular' | 'ovulation' | 'luteal';

export const FLOW_LEVELS: readonly FlowLevel[] = ['none', 'spotting', 'light', 'medium', 'heavy'];
export const CYCLE_MOODS: readonly CycleMood[] = ['great', 'good', 'calm', 'tired', 'irritable', 'low'];
export const CYCLE_SYMPTOMS: readonly CycleSymptom[] = ['cramps', 'headache', 'bloating', 'backache', 'fatigue', 'skin', 'cravings'];

export interface CycleDayLog {
  /** YYYY-MM-DD */
  date: string;
  /** Optional family member id (empty = default/shared profile) */
  memberId?: string;
  flow?: FlowLevel;
  mood?: CycleMood;
  symptoms?: CycleSymptom[];
  notes?: string;
}

export interface CycleState {
  logs: CycleDayLog[];
}

export interface CycleSettings {
  defaultCycleLength: number;
  defaultPeriodLength: number;
  showFertileWindow: boolean;
  /** Neutral widget and no shared calendar entries. */
  discreetMode: boolean;
  /** Opt-in calendar integration (default false for privacy). */
  showInCalendar: boolean;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const FLOW_SET = new Set<string>(FLOW_LEVELS);
const MOOD_SET = new Set<string>(CYCLE_MOODS);
const SYMPTOM_SET = new Set<string>(CYCLE_SYMPTOMS);

export function defaultCycleState(): CycleState {
  return { logs: [] };
}

export function defaultCycleSettings(): CycleSettings {
  return {
    defaultCycleLength: 28,
    defaultPeriodLength: 5,
    showFertileWindow: false,
    discreetMode: false,
    showInCalendar: false,
  };
}

function sanitizeLog(v: unknown): CycleDayLog | null {
  if (!isRecord(v) || typeof v.date !== 'string' || !YMD_RE.test(v.date)) return null;
  const flow = typeof v.flow === 'string' && FLOW_SET.has(v.flow) ? (v.flow as FlowLevel) : undefined;
  const mood = typeof v.mood === 'string' && MOOD_SET.has(v.mood) ? (v.mood as CycleMood) : undefined;
  const symptoms = Array.isArray(v.symptoms)
    ? [...new Set(v.symptoms.filter((s): s is CycleSymptom => typeof s === 'string' && SYMPTOM_SET.has(s)))]
    : undefined;
  const notes = typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined;
  const memberId = typeof v.memberId === 'string' && v.memberId ? v.memberId : undefined;
  if (!flow && !mood && (!symptoms || symptoms.length === 0) && !notes) return null;
  return {
    date: v.date,
    memberId,
    flow: flow === 'none' ? undefined : flow,
    mood,
    symptoms: symptoms?.length ? symptoms : undefined,
    notes,
  };
}

export function sanitizeCycleState(raw: unknown): CycleState {
  if (!isRecord(raw) || !Array.isArray(raw.logs)) return defaultCycleState();
  const logs = raw.logs.map(sanitizeLog).filter((x): x is CycleDayLog => Boolean(x));
  return { logs };
}

export function sanitizeCycleSettings(raw: unknown): CycleSettings {
  const def = defaultCycleSettings();
  if (!isRecord(raw)) return def;
  const cl =
    typeof raw.defaultCycleLength === 'number' && Number.isFinite(raw.defaultCycleLength)
      ? Math.round(raw.defaultCycleLength)
      : def.defaultCycleLength;
  const pl =
    typeof raw.defaultPeriodLength === 'number' && Number.isFinite(raw.defaultPeriodLength)
      ? Math.round(raw.defaultPeriodLength)
      : def.defaultPeriodLength;
  return {
    defaultCycleLength: Math.max(20, Math.min(45, cl)),
    defaultPeriodLength: Math.max(2, Math.min(10, pl)),
    showFertileWindow: typeof raw.showFertileWindow === 'boolean' ? raw.showFertileWindow : def.showFertileWindow,
    discreetMode: typeof raw.discreetMode === 'boolean' ? raw.discreetMode : def.discreetMode,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
  };
}

export const cycleStore = persisted<CycleState>('fc.cycle', sanitizeCycleState);
export const cycleSettingsStore = persisted<CycleSettings>('fc.cycle.settings', sanitizeCycleSettings);

/* ----------------------------------------------------- Cycle math & forecast */

export interface CyclePeriod {
  start: string;
  end: string;
  length: number;
}

export interface CycleSummary {
  periods: CyclePeriod[];
  /** Historical cycle lengths (start-to-start), oldest to newest */
  cycleLengths: number[];
  avgCycleLength: number;
  avgPeriodLength: number;
  /** Current 1-based cycle day relative to `today`, or null if no period logged yet */
  currentDay: number | null;
  phase: CyclePhase | null;
  /** Predicted next period start YYYY-MM-DD */
  nextPeriodStart: string | null;
  daysUntilNextPeriod: number | null;
  /** Predicted ovulation day YYYY-MM-DD in current cycle */
  ovulationDate: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
}

const PERIOD_FLOWS = new Set<FlowLevel>(['light', 'medium', 'heavy']);

export function filterCycleLogs(logs: CycleDayLog[], memberId?: string): CycleDayLog[] {
  if (!memberId) return logs.filter((l) => !l.memberId);
  return logs.filter((l) => l.memberId === memberId);
}

/** Extracts period episodes from flow logs (gaps of <= 2 days merge into the same period). */
export function extractPeriods(logs: CycleDayLog[]): CyclePeriod[] {
  const bleedDays = [...new Set(logs.filter((l) => l.flow && PERIOD_FLOWS.has(l.flow)).map((l) => l.date))].sort();
  if (bleedDays.length === 0) return [];

  const periods: CyclePeriod[] = [];
  let start = bleedDays[0];
  let end = bleedDays[0];
  for (let i = 1; i < bleedDays.length; i++) {
    const d = bleedDays[i];
    if (daysBetweenYmd(end, d) <= 2) {
      end = d;
    } else {
      periods.push({ start, end, length: daysBetweenYmd(start, end) + 1 });
      start = d;
      end = d;
    }
  }
  periods.push({ start, end, length: daysBetweenYmd(start, end) + 1 });
  return periods;
}

export function analyzeCycle(logs: CycleDayLog[], settings: CycleSettings, today: Date): CycleSummary {
  const todayKey = dayKey(startOfDay(today));
  const periods = extractPeriods(logs.filter((l) => l.date <= todayKey));
  const cycleLengths: number[] = [];
  for (let i = 1; i < periods.length; i++) {
    const len = daysBetweenYmd(periods[i - 1].start, periods[i].start);
    if (len >= 18 && len <= 60) cycleLengths.push(len);
  }

  // Average over up to the last 6 cycles
  const recentCycles = cycleLengths.slice(-6);
  const avgCycleLength = recentCycles.length
    ? Math.round(recentCycles.reduce((a, b) => a + b, 0) / recentCycles.length)
    : settings.defaultCycleLength;

  const recentPeriods = periods.slice(-6);
  const avgPeriodLength = recentPeriods.length
    ? Math.round(recentPeriods.reduce((a, b) => a + b.length, 0) / recentPeriods.length)
    : settings.defaultPeriodLength;

  if (periods.length === 0) {
    return {
      periods,
      cycleLengths,
      avgCycleLength,
      avgPeriodLength,
      currentDay: null,
      phase: null,
      nextPeriodStart: null,
      daysUntilNextPeriod: null,
      ovulationDate: null,
      fertileStart: null,
      fertileEnd: null,
    };
  }

  const last = periods[periods.length - 1];
  const currentDay = daysBetweenYmd(last.start, todayKey) + 1;

  // Predicted next period start
  const nextDate = addDays(parseYmd(last.start), avgCycleLength);
  const nextPeriodStart = dayKey(nextDate);
  const daysUntilNextPeriod = daysBetweenYmd(todayKey, nextPeriodStart);

  // Ovulation is typically ~14 days before the next period
  const ovDayNum = Math.max(avgPeriodLength + 2, avgCycleLength - 14);
  const ovulationDate = dayKey(addDays(parseYmd(last.start), ovDayNum - 1));
  const fertileStart = dayKey(addDays(parseYmd(ovulationDate), -4));
  const fertileEnd = dayKey(addDays(parseYmd(ovulationDate), 1));

  const isLoggedPeriodToday = logs.some((l) => l.date === todayKey && l.flow && PERIOD_FLOWS.has(l.flow));
  let phase: CyclePhase;
  if (isLoggedPeriodToday || (currentDay >= 1 && currentDay <= avgPeriodLength)) {
    phase = 'menstruation';
  } else if (currentDay < ovDayNum - 2) {
    phase = 'follicular';
  } else if (currentDay <= ovDayNum + 1) {
    phase = 'ovulation';
  } else {
    phase = 'luteal';
  }

  const showEstimate = daysUntilNextPeriod >= 0 && settings.showFertileWindow && !settings.discreetMode;
  return {
    periods,
    cycleLengths,
    avgCycleLength,
    avgPeriodLength,
    currentDay,
    phase: showEstimate ? phase : null,
    nextPeriodStart,
    daysUntilNextPeriod,
    ovulationDate: showEstimate ? ovulationDate : null,
    fertileStart: showEstimate ? fertileStart : null,
    fertileEnd: showEstimate ? fertileEnd : null,
  };
}

export type DayPrediction = 'loggedPeriod' | 'predictedPeriod' | 'ovulation' | 'fertile' | null;

/** Classifies a calendar date for the visual cycle month grid. */
export function classifyCycleDay(ymd: string, logs: CycleDayLog[], summary: CycleSummary, settings: CycleSettings): DayPrediction {
  if (logs.some((l) => l.date === ymd && l.flow && PERIOD_FLOWS.has(l.flow))) return 'loggedPeriod';
  if (!summary.nextPeriodStart || (summary.daysUntilNextPeriod ?? 0) < 0) return null;

  // Project up to 3 future cycles
  const base = parseYmd(summary.nextPeriodStart);
  for (let c = -1; c <= 2; c++) {
    const start = addDays(base, c * summary.avgCycleLength);
    const startKey = dayKey(start);
    const diff = daysBetweenYmd(startKey, ymd);
    if (c >= 0 && diff >= 0 && diff < summary.avgPeriodLength) return 'predictedPeriod';
    if (settings.showFertileWindow && !settings.discreetMode) {
      const ovDayNum = Math.max(summary.avgPeriodLength + 2, summary.avgCycleLength - 14);
      const ovOffset = ovDayNum - 1;
      if (diff === ovOffset) return 'ovulation';
      if (diff >= ovOffset - 4 && diff <= ovOffset + 1) return 'fertile';
    }
  }
  return null;
}

export function pruneCycleMember(memberId: string): void {
  cycleStore.set((cur) => {
    if (!cur.logs.some((l) => l.memberId === memberId)) return cur;
    return { logs: cur.logs.filter((l) => l.memberId !== memberId) };
  });
}

/* ------------------------------------------------------------------ React hook */

export function useCycle() {
  const state = usePersisted(cycleStore);
  const settings = usePersisted(cycleSettingsStore);

  const upsertDay = useCallback((entry: CycleDayLog, originalDate = entry.date) => {
    cycleStore.set((cur) => {
      const cleaned = sanitizeLog(entry);
      const rest = cur.logs.filter((l) => !(l.date === originalDate && (l.memberId ?? '') === (entry.memberId ?? '')));
      return { logs: cleaned ? [...rest, cleaned] : rest };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<CycleSettings>) => {
    cycleSettingsStore.set((cur) => sanitizeCycleSettings({ ...cur, ...patch }));
  }, []);

  return {
    state,
    logs: state.logs,
    settings,
    upsertDay,
    updateSettings,
  };
}

/* ---------------------------------------------------- Calendar provider (opt-in) */

export function expandCycleEvents(
  state: CycleState,
  settings: CycleSettings,
  range: DateRange,
  today: Date,
  participants: ReadonlySet<string>,
): CalEvent[] {
  if (!settings.showInCalendar || settings.discreetMode || state.logs.length === 0) return [];
  const dates = new Set<string>();
  const out: CalEvent[] = [];

  for (const memberId of participants) {
    const memberLogs = filterCycleLogs(state.logs, memberId);
    const summary = analyzeCycle(memberLogs, settings, today);
    if (!summary.nextPeriodStart || (summary.daysUntilNextPeriod ?? 0) < 0) continue;

    // Emit predicted period start day(s) within range
    const base = parseYmd(summary.nextPeriodStart);
    for (let c = 0; c < 3; c++) {
      const pStart = addDays(base, c * summary.avgCycleLength);
      if (pStart >= range.start && pStart < range.end) {
        const ymd = dayKey(pStart);
        if (dates.has(ymd)) continue;
        dates.add(ymd);
        out.push({
          key: `cycle:${ymd}`,
          title: t('cycle.privateReminder'),
          start: pStart,
          end: addDays(pStart, 1),
          allDay: true,
          memberIds: [],
          sourceModuleId: 'cycle',
        });
      }
    }
  }

  return out;
}

let snapshot:
  | {
      state: CycleState;
      settings: CycleSettings;
      members: { id: string }[];
      allowed?: string[];
      pins: Pins;
      participants: Set<string>;
    }
  | undefined;
function getCalendarSnapshot() {
  const state = cycleStore.get();
  const settings = cycleSettingsStore.get();
  const { members } = configStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.cycle;
  const pins = cyclePinStore.get();
  if (
    snapshot?.state !== state ||
    snapshot.settings !== settings ||
    snapshot.members !== members ||
    snapshot.allowed !== allowed ||
    snapshot.pins !== pins
  ) {
    // Anyone can switch the reminder on in the settings, so protected people are left out of it.
    const participants = new Set(members.filter((m) => (!allowed || allowed.includes(m.id)) && !pins[m.id]).map((m) => m.id));
    snapshot = { state, settings, members, allowed, pins, participants };
  }
  return snapshot;
}

registerCalendarProvider({
  moduleId: 'cycle',
  subscribe: (fn) => {
    const u1 = cycleStore.subscribe(fn);
    const u2 = cycleSettingsStore.subscribe(fn);
    const u3 = configStore.subscribe(fn);
    const u4 = miniAppsStore.subscribe(fn);
    const u5 = cyclePinStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => {
    const { state, settings, participants } = getCalendarSnapshot();
    return expandCycleEvents(state, settings, range, new Date(), participants);
  },
});
