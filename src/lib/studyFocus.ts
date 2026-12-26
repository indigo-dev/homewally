import { useEffect } from 'react';
import { isBuiltInMiniAppEnabled, miniAppsStore } from '../modules/miniAppsStore';
import { configStore } from './config';
import { dayKey } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted, withStorageBatch } from './persisted';
import { playSound } from './sounds';
import { isStudyFeatureEnabled, studySettingsStore, studyStore } from './study';

export interface StudyFocus {
  id: string;
  memberId?: string;
  courseId?: string;
  minutes: number;
  pause: boolean;
  end: number | null;
  remaining: number;
}

export const studyFocusStore = persisted<StudyFocus | null>('fc.study.focus', (raw) => {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.pause !== 'boolean' ||
    typeof raw.minutes !== 'number' ||
    !(raw.pause ? [5, 15] : [25, 45, 60]).includes(raw.minutes) ||
    typeof raw.remaining !== 'number' ||
    raw.remaining <= 0 ||
    raw.remaining > raw.minutes * 60000 ||
    (raw.end !== null && (typeof raw.end !== 'number' || !Number.isFinite(raw.end))) ||
    (raw.memberId !== undefined && typeof raw.memberId !== 'string') ||
    (raw.courseId !== undefined && typeof raw.courseId !== 'string')
  )
    return null;
  return {
    id: raw.id,
    memberId: raw.memberId,
    courseId: raw.courseId,
    minutes: raw.minutes,
    pause: raw.pause,
    end: raw.end,
    remaining: raw.remaining,
  };
});

export function pruneStudyFocusMember(memberId: string): void {
  studyFocusStore.set((cur) => (cur?.memberId === memberId ? null : cur));
}

function focusAllowed(run: StudyFocus) {
  const apps = miniAppsStore.get();
  const allowed = apps.builtInMembers?.study;
  return (
    isBuiltInMiniAppEnabled('study', apps, false, false) &&
    isStudyFeatureEnabled(studySettingsStore.get(), 'focus') &&
    (run.memberId
      ? configStore.get().members.some((m) => m.id === run.memberId) && (!allowed?.length || allowed.includes(run.memberId))
      : !allowed?.length)
  );
}

export function toggleFocus(run: StudyFocus | null, minutes: number, memberId?: string, courseId?: string) {
  const time = Date.now();
  if (studyFocusStore.get() === run) {
    if (!run) {
      const remaining = minutes * 60000;
      const pause = minutes < 25;
      studyFocusStore.set({
        id: uid(),
        minutes,
        memberId,
        courseId: pause ? undefined : courseId,
        pause,
        remaining,
        end: time + remaining,
      });
    } else if (run.end === null) studyFocusStore.set({ ...run, end: time + run.remaining });
    else if (run.end <= time) finishStudyFocus(time);
    else studyFocusStore.set({ ...run, end: null, remaining: run.end - time });
  }
  return time;
}

export function finishStudyFocus(now = Date.now()) {
  const run = studyFocusStore.get();
  if (!run || run.end === null || run.end > now) return false;
  const date = dayKey(new Date(run.end));
  const allowed = focusAllowed(run);
  withStorageBatch(() => {
    if (allowed && !run.pause)
      studyStore.set((cur) => {
        if (cur.sessions.some((s) => s.id === run.id)) return cur;
        const courseId = cur.courses.find((c) => c.id === run.courseId && c.memberId === run.memberId)?.id;
        return { ...cur, sessions: [...cur.sessions, { id: run.id, memberId: run.memberId, courseId, date, minutes: run.minutes }] };
      });
    studyFocusStore.set(null);
  });
  return allowed;
}

// The deadline outlives the Study view. No background second-by-second rendering.
export function useStudyFocusAlarm() {
  const run = usePersisted(studyFocusStore);
  useEffect(() => {
    if (!run) return;
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      if (studyFocusStore.get() !== run) return;
      if (!focusAllowed(run)) {
        studyFocusStore.set(null);
        return;
      }
      if (run.end === null) return;
      const delay = run.end - Date.now();
      if (delay > 0) timer = window.setTimeout(check, Math.min(delay, 2_147_483_647));
      else if (finishStudyFocus()) playSound('eventSaved');
    };
    const off = [miniAppsStore.subscribe(check), studySettingsStore.subscribe(check), configStore.subscribe(check)];
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      window.clearTimeout(timer);
      off.forEach((fn) => fn());
      document.removeEventListener('visibilitychange', check);
    };
  }, [run]);
}
