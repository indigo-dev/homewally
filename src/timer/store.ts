import { publicDemo } from '../lib/publicDemo';
import { uid } from '../lib/id';
import { arrayOf, isRecord, oneOf, persisted, storage, usePersisted } from '../lib/persisted';
import { isQuietTime, playSound, soundSettings } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { speak } from '../native/speech';
import { t } from '../i18n';
import {
  DEFAULT_TIMER_SETTINGS,
  DEFAULT_TIMER_STATE,
  TIMER_CATEGORY_IDS,
  type ActiveTimer,
  type TimerCategoryId,
  type TimerSession,
  type TimerSettings,
  type TimerState,
} from './types';

const STATE_KEY = 'fc.timer';
const SETTINGS_KEY = 'fc.timer.settings';
const LEGACY_MINIAPP_KEY = 'fc.miniapp.study-timer';
const MAX_ACTIVE = 8;
const MAX_SESSIONS = 60;

const validCategory = (v: unknown): TimerCategoryId => oneOf(v, TIMER_CATEGORY_IDS, 'kitchen');
const optionalCategory = (v: unknown): TimerCategoryId | undefined =>
  typeof v === 'string' && (TIMER_CATEGORY_IDS as readonly string[]).includes(v) ? (v as TimerCategoryId) : undefined;

const clampMinutes = (m: number) => Math.max(1, Math.min(180, Math.round(m)));

function parseActiveTimer(raw: unknown): ActiveTimer | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const totalSec =
    typeof raw.totalSec === 'number' && Number.isFinite(raw.totalSec) && raw.totalSec > 0
      ? Math.max(60, Math.min(180 * 60, Math.round(raw.totalSec)))
      : 15 * 60;
  const remainingSec =
    typeof raw.remainingSec === 'number' && Number.isFinite(raw.remainingSec)
      ? Math.max(0, Math.min(totalSec, raw.remainingSec))
      : totalSec;
  const endsAt = typeof raw.endsAt === 'number' && Number.isFinite(raw.endsAt) ? raw.endsAt : null;
  const done = Boolean(raw.done);
  const paused = done ? true : raw.paused !== undefined ? Boolean(raw.paused) : endsAt === null;
  const started = raw.started !== undefined ? Boolean(raw.started) : !paused || done;
  const category = optionalCategory(raw.category);
  return {
    id: raw.id,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 60) : 'Timer',
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim().slice(0, 8) : '⏱️',
    ...(category ? { category } : {}),
    memberId: typeof raw.memberId === 'string' ? raw.memberId : '',
    totalSec,
    remainingSec,
    endsAt,
    paused,
    started,
    done,
    pomodoro: Boolean(raw.pomodoro),
  };
}

function parseTimerSession(raw: unknown): TimerSession | null {
  if (!isRecord(raw) || typeof raw.subject !== 'string' || !raw.subject.trim()) return null;
  const minutes = typeof raw.minutes === 'number' && Number.isFinite(raw.minutes) ? Math.max(1, Math.min(180, Math.round(raw.minutes))) : 1;
  const at = typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : Date.now();
  const category = optionalCategory(raw.category);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `log-${uid()}`,
    subject: raw.subject.trim().slice(0, 60),
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim().slice(0, 8) : '⏱️',
    ...(category ? { category } : {}),
    memberId: typeof raw.memberId === 'string' ? raw.memberId : '',
    who: typeof raw.who === 'string' && raw.who.trim() ? raw.who.trim().slice(0, 40) : undefined,
    minutes,
    at,
  };
}

export function parseTimerState(raw: unknown): TimerState {
  if (!isRecord(raw)) return { ...DEFAULT_TIMER_STATE, activeTimers: [], sessions: [] };
  const activeTimers = arrayOf(raw.activeTimers, (item): item is ActiveTimer => parseActiveTimer(item) !== null)
    .map((item) => parseActiveTimer(item)!)
    .slice(0, MAX_ACTIVE);
  const sessions = arrayOf(raw.sessions, (item): item is TimerSession => parseTimerSession(item) !== null)
    .map((item) => parseTimerSession(item)!)
    .slice(0, MAX_SESSIONS);
  return { activeTimers, sessions };
}

export function parseTimerSettings(raw: unknown): TimerSettings {
  if (!isRecord(raw)) return { ...DEFAULT_TIMER_SETTINGS };
  return {
    defaultCategory: validCategory(raw.defaultCategory),
    autoStart: typeof raw.autoStart === 'boolean' ? raw.autoStart : DEFAULT_TIMER_SETTINGS.autoStart,
    announceOnFinish: typeof raw.announceOnFinish === 'boolean' ? raw.announceOnFinish : DEFAULT_TIMER_SETTINGS.announceOnFinish,
  };
}

/** One-time migration from the former external `study-timer` `.wapp` storage into `fc.timer`. */
export function migrateLegacyStudyTimer(): boolean {
  if (publicDemo) return false;
  try {
    if (storage.read(STATE_KEY) !== undefined) return false;
    const raw = storage.read(LEGACY_MINIAPP_KEY);
    if (raw === undefined) return false;
    const parsed = parseTimerState(raw);
    if (!parsed.activeTimers.length && !parsed.sessions.length) return false;
    return storage.write(STATE_KEY, parsed);
  } catch {
    return false;
  }
}

migrateLegacyStudyTimer();

export const timerStore = persisted<TimerState>(STATE_KEY, parseTimerState);
export const timerSettingsStore = persisted<TimerSettings>(SETTINGS_KEY, parseTimerSettings);

export const useTimer = () => usePersisted(timerStore);
export const useTimerSettings = () => usePersisted(timerSettingsStore);
export const updateTimerSettings = (patch: Partial<TimerSettings>) => timerSettingsStore.set((cur) => ({ ...cur, ...patch }));

export function remainingSecondsOf(timer: ActiveTimer, now = Date.now()): number {
  if (timer.done) return 0;
  if (timer.paused || timer.endsAt === null) return Math.max(0, timer.remainingSec);
  return Math.max(0, (timer.endsAt - now) / 1000);
}

export function fmtTimerClock(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function fmtTimeOfDay(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function localYmdOf(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface AddTimerInput {
  label: string;
  icon?: string;
  category?: TimerCategoryId;
  memberId?: string;
  minutes: number;
  autoStart?: boolean;
  pomodoro?: boolean;
}

export function orderedTimers(timers: readonly ActiveTimer[]) {
  const priority = (item: ActiveTimer) => (item.done ? 0 : item.paused ? 2 : 1);
  const sorted = [...timers].sort((a, b) => priority(a) - priority(b) || (a.endsAt ?? 0) - (b.endsAt ?? 0));
  // Keep both the outstanding alert and the widget's countdown in the first two rows.
  const next = sorted.findIndex((item) => !item.done);
  if (next > 1) sorted.splice(1, 0, ...sorted.splice(next, 1));
  return sorted;
}

function createTimerItem(input: AddTimerInput, now: number): ActiveTimer {
  const mins = clampMinutes(input.minutes || 15);
  const totalSec = mins * 60;
  const autoStart = input.autoStart ?? timerSettingsStore.get().autoStart;
  return {
    id: `tm-${uid()}`,
    label: input.label.trim().slice(0, 60) || t('timer.defaultLabel'),
    icon: input.icon?.trim() || '⏱️',
    ...(input.category ? { category: input.category } : {}),
    memberId: input.memberId ?? '',
    totalSec,
    remainingSec: totalSec,
    endsAt: autoStart ? now + totalSec * 1000 : null,
    paused: !autoStart,
    started: autoStart,
    done: false,
    pomodoro: Boolean(input.pomodoro),
  };
}

export function addTimer(input: AddTimerInput, now = Date.now()): ActiveTimer | null {
  if (timerStore.get().activeTimers.length >= MAX_ACTIVE) return null;
  const item = createTimerItem(input, now);
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: [item, ...cur.activeTimers],
  }));
  ensureTimerWatcher();
  return item;
}

/** Sets the single active rotary-dial timer, replacing any previous unstarted/active timer. */
export function setSingleTimer(input: AddTimerInput, now = Date.now()): ActiveTimer {
  const item = createTimerItem(input, now);
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: [item],
  }));
  ensureTimerWatcher();
  return item;
}

/** Restores a recently cancelled active timer (e.g. from an Undo toast). */
export function restoreActiveTimer(snapshot: ActiveTimer, now = Date.now()): void {
  const restored: ActiveTimer = snapshot.done
    ? snapshot
    : snapshot.paused || snapshot.endsAt === null
      ? snapshot
      : {
          ...snapshot,
          endsAt: now + Math.max(1, Math.round(snapshot.remainingSec)) * 1000,
        };
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: [restored],
  }));
  ensureTimerWatcher();
}

/** Sets the active timer's remaining duration directly (e.g. by turning the rotary dial). */
export function setActiveTimerDuration(id: string, minutes: number, now = Date.now()): void {
  const sec = clampMinutes(minutes) * 60;
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.map((item) => {
      if (item.id !== id || item.done) return item;
      const totalSec = item.started ? Math.max(item.totalSec, sec) : sec;
      if (item.paused || item.endsAt === null) {
        return { ...item, totalSec, remainingSec: sec };
      }
      return { ...item, totalSec, remainingSec: sec, endsAt: now + sec * 1000 };
    }),
  }));
  ensureTimerWatcher();
}

/** Adjusts the active timer's remaining duration by deltaSec (e.g. ±60 or ±300), clamped to 1..180 min. */
export function adjustActiveTimer(id: string, deltaSec: number, now = Date.now()): void {
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.map((item) => {
      if (item.id !== id || item.done) return item;
      const currentRem = remainingSecondsOf(item, now);
      const nextRem = Math.max(60, Math.min(180 * 60, currentRem + deltaSec));
      const totalSec = item.started ? Math.max(item.totalSec, Math.ceil(nextRem)) : Math.round(nextRem);
      if (item.paused || item.endsAt === null) {
        return { ...item, totalSec, remainingSec: nextRem };
      }
      return { ...item, totalSec, remainingSec: nextRem, endsAt: now + nextRem * 1000 };
    }),
  }));
  ensureTimerWatcher();
}

export function toggleTimer(id: string, now = Date.now()): void {
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.map((item) => {
      if (item.id !== id || item.done) return item;
      if (item.paused) {
        const rem = Math.max(1, item.remainingSec || item.totalSec);
        return { ...item, started: true, paused: false, endsAt: now + rem * 1000 };
      }
      return { ...item, paused: true, remainingSec: remainingSecondsOf(item, now), endsAt: null };
    }),
  }));
  ensureTimerWatcher();
}

export function extendTimer(id: string, extraSeconds = 300): void {
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.map((item) => {
      if (item.id !== id || item.done) return item;
      const delta = Math.max(0, Math.min(180 * 60 - item.totalSec, extraSeconds));
      const totalSec = item.totalSec + delta;
      if (item.paused || item.endsAt === null) {
        return { ...item, totalSec, remainingSec: item.remainingSec + delta };
      }
      return { ...item, totalSec, endsAt: item.endsAt + delta * 1000 };
    }),
  }));
}

export function finishTimer(id: string, memberName?: string, now = Date.now()): void {
  timerStore.set((cur) => {
    const target = cur.activeTimers.find((item) => item.id === id);
    if (!target) return cur;
    const elapsedMin = Math.max(1, Math.round((target.totalSec - remainingSecondsOf(target, now)) / 60));
    const entry: TimerSession = {
      id: `log-${uid()}`,
      subject: target.label,
      icon: target.icon,
      ...(target.category ? { category: target.category } : {}),
      memberId: target.memberId,
      who: memberName,
      minutes: elapsedMin,
      at: now,
    };
    return {
      activeTimers: cur.activeTimers.filter((item) => item.id !== id),
      sessions: [entry, ...cur.sessions].slice(0, MAX_SESSIONS),
    };
  });
}

export function dismissTimer(id: string): void {
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.filter((item) => item.id !== id),
  }));
}

export function cancelTimer(id: string): void {
  timerStore.set((cur) => ({
    ...cur,
    activeTimers: cur.activeTimers.filter((item) => item.id !== id),
  }));
}

export function deleteTimerSession(id: string): void {
  timerStore.set((cur) => ({
    ...cur,
    sessions: cur.sessions.filter((item) => item.id !== id),
  }));
}

export function restoreTimerSession(entry: TimerSession): void {
  timerStore.set((cur) =>
    cur.sessions.some((s) => s.id === entry.id)
      ? cur
      : {
          ...cur,
          sessions: [entry, ...cur.sessions].sort((a, b) => b.at - a.at).slice(0, MAX_SESSIONS),
        },
  );
}

export function clearTimerSessions(): void {
  timerStore.set((cur) => (cur.sessions.length === 0 ? cur : { ...cur, sessions: [] }));
}

/** Removes references to a deleted family member without deleting the timer/history entry itself. */
export function pruneTimerMember(memberId: string): void {
  timerStore.set((cur) => {
    const hasActive = cur.activeTimers.some((t) => t.memberId === memberId);
    const hasSession = cur.sessions.some((s) => s.memberId === memberId);
    if (!hasActive && !hasSession) return cur;
    return {
      activeTimers: cur.activeTimers.map((t) => (t.memberId === memberId ? { ...t, memberId: '' } : t)),
      sessions: cur.sessions.map((s) => (s.memberId === memberId ? { ...s, memberId: '' } : s)),
    };
  });
}

/** Marks any elapsed running timers as done, logs completed sessions, and returns the newly finished timers. */
export function checkTimerCompletions(now = Date.now(), resolveMemberName?: (id: string) => string | undefined): ActiveTimer[] {
  const cur = timerStore.get();
  const finished: ActiveTimer[] = [];
  const nextActive = cur.activeTimers.map((item) => {
    if (!item.done && !item.paused && item.endsAt !== null && item.endsAt <= now) {
      const doneItem: ActiveTimer = { ...item, done: true, paused: true, remainingSec: 0 };
      finished.push(doneItem);
      return doneItem;
    }
    return item;
  });
  if (!finished.length) return [];

  const newLogs: TimerSession[] = finished.map((item) => ({
    id: `log-${uid()}`,
    subject: item.label,
    icon: item.icon,
    ...(item.category ? { category: item.category } : {}),
    memberId: item.memberId,
    who: item.memberId ? resolveMemberName?.(item.memberId) : undefined,
    minutes: Math.max(1, Math.round(item.totalSec / 60)),
    at: now,
  }));

  timerStore.set({
    activeTimers: nextActive,
    sessions: [...newLogs, ...cur.sessions].slice(0, MAX_SESSIONS),
  });
  return finished;
}

let watcherHandle: ReturnType<typeof setInterval> | null = null;
let memberNameResolver: ((id: string) => string | undefined) | undefined;

export function setTimerMemberNameResolver(fn: (id: string) => string | undefined): void {
  memberNameResolver = fn;
}

function notifyFinishedTimers(finished: ActiveTimer[]): void {
  if (!finished.length) return;
  playSound('reminder');
  haptic('combo');
  const settings = timerSettingsStore.get();
  const sound = soundSettings.get();
  if (settings.announceOnFinish && sound.enabled && !isQuietTime(sound)) {
    const first = finished[0];
    const msg =
      finished.length === 1 ? t('timer.finishedSpeech', { label: first.label }) : t('timer.finishedSpeechMany', { n: finished.length });
    void speak(msg);
  }
}

/** Keeps running timers ticking in the background so completions play chime & log even from another Wapp. */
export function ensureTimerWatcher(): void {
  if (typeof window === 'undefined') return;
  const finishedNow = checkTimerCompletions(Date.now(), memberNameResolver);
  if (finishedNow.length) notifyFinishedTimers(finishedNow);

  const anyRunning = timerStore.get().activeTimers.some((item) => !item.done && !item.paused);
  if (anyRunning && !watcherHandle) {
    watcherHandle = window.setInterval(() => {
      const done = checkTimerCompletions(Date.now(), memberNameResolver);
      if (done.length) notifyFinishedTimers(done);
      const stillRunning = timerStore.get().activeTimers.some((item) => !item.done && !item.paused);
      if (!stillRunning && watcherHandle) {
        window.clearInterval(watcherHandle);
        watcherHandle = null;
      }
    }, 1000);
  } else if (!anyRunning && watcherHandle) {
    window.clearInterval(watcherHandle);
    watcherHandle = null;
  }
}
