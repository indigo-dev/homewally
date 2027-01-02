import { reminderStorage } from '../lib/publicDemo';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CalEvent, Member } from '../types';
import { useStore } from '../store';
import { isHouseholdEvent, useEvents } from '../lib/events';
import { medReminderEvents, medsStore } from '../lib/meds';
import { pinboardNotes, pinboardReminderEvents, pinboardSettingsStore } from '../lib/pinboard';
import { wasteReminderEvents, wasteSettingsStore, wasteStore } from '../lib/waste';
import { usePersisted } from '../lib/persisted';
import { isBuiltInMiniAppEnabled, useMiniApps } from '../modules/miniAppsStore';
import { proxyOf } from '../lib/icsFetch';
import { addDays, fmtTime, startOfDay } from '../lib/dates';
import { useMinute, useToday } from '../lib/clock';
import { isQuietTime, playSound, useSoundSettings } from '../lib/sounds';
import { speak } from '../native/speech';
import { AvatarStack } from './Avatar';
import { LocalMark } from './Icon';
import { t } from '../i18n';
import { clearSnoozes, eventKey, eventKeys, snoozes, snoozeStatus, type Snoozes } from '../lib/reminderSnooze';
import { SnoozeButton, useReminderSnooze } from './ReminderSnooze';

const SEEN_KEY = 'fc.reminded';
/** how long a reminder banner stays visible if nobody taps OK */
const AUTO_DISMISS_MS = 120_000;

function readSeen(): Set<string> {
  try {
    const raw = reminderStorage().getItem(SEEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeSeen(set: Set<string>) {
  try {
    reminderStorage().setItem(SEEN_KEY, JSON.stringify([...set].slice(-400)));
  } catch {
    /* ignore */
  }
}

/** Wapps with a reminder switch of their own, which works whether or not the calendar shows them. */
const OWN_REMINDERS = new Set<string>(['meds', 'pinboard', 'waste']);

/**
 * A device that belongs to one person reminds of their own appointments and of those for everybody. The tablet on the
 * wall reminds of all, otherwise every phone would ring for the whole family.
 */
export function concernsDevice(e: CalEvent, owner: string | null, members: readonly Member[]): boolean {
  if (!owner || e.memberIds.length === 0 || e.memberIds.includes(owner) || isHouseholdEvent(e)) return true;
  return members.every((m) => e.memberIds.includes(m.id));
}

/** An explicit snooze takes precedence over both the usual lead window and prior delivery. */
export function dueReminders(
  events: CalEvent[],
  now: Date,
  leadMinutes: number,
  seen: ReadonlySet<string>,
  pending: Snoozes = {},
  clockMs = now.getTime(),
): CalEvent[] {
  const nowMs = now.getTime();
  return events.filter((e) => {
    if (e.allDay) return false;
    const status = eventKeys(e)
      .map((key) => snoozeStatus(pending, key, clockMs))
      .find(Boolean);
    if (status) return status === 'due';
    if (seen.has(e.key) || e.aliasKeys?.some((key) => seen.has(key))) return false;
    const minsLeft = Math.round((e.start.getTime() - nowMs) / 60_000);
    return minsLeft <= leadMinutes && minsLeft >= -1;
  });
}

function formatLead(minsLeft: number): string {
  if (minsLeft < 0) return t('reminders.minutesAgo', { n: -minsLeft });
  if (minsLeft <= 0) return t('reminders.now');
  return t('reminders.inMinutes', { n: minsLeft });
}

function spokenReminder(e: CalEvent, minsLeft: number, memberNames: string[], totalMembers: number): string {
  const who =
    memberNames.length > 0 && memberNames.length < totalMembers
      ? t('reminders.forWhom', {
          names:
            memberNames.length === 1
              ? memberNames[0]
              : `${memberNames.slice(0, -1).join(', ')} ${t('voice.and')} ${memberNames[memberNames.length - 1]}`,
        })
      : '';
  if (minsLeft < 0) return t('reminders.speakAgain', { title: e.title, who });
  if (minsLeft === 0) return t('reminders.speakNow', { title: e.title, who });
  return t('reminders.speakIn', { n: minsLeft, title: e.title, who });
}

/**
 * Watches upcoming timed calendar events (subscribed + local) and displays a calm visual banner,
 * optional chime, and optional spoken announcement. Mounted globally so it also works over the photo frame.
 */
export function EventReminders({ onOpenEvent, covered = false }: { onOpenEvent?: (e: CalEvent) => void; covered?: boolean } = {}) {
  const sound = useSoundSettings();
  const { members, calendars, settings, memberById, deviceMemberId } = useStore();
  const now = useMinute();
  const { pending, nowMs } = useReminderSnooze();
  const today = useToday();
  const range = useMemo(() => {
    const start = startOfDay(today);
    // Include short appointments snoozed just before midnight.
    return { start: addDays(start, -1), end: addDays(start, 2) };
  }, [today]);
  const { events: calendarEvents } = useEvents(range, members, calendars, proxyOf(settings), 0);
  const medsState = usePersisted(medsStore);
  const miniApps = useMiniApps();
  const notes = usePersisted(pinboardNotes);
  const pinboard = usePersisted(pinboardSettingsStore);
  const bins = usePersisted(wasteStore);
  const waste = usePersisted(wasteSettingsStore);
  const events = useMemo(() => {
    const on = (id: 'meds' | 'pinboard' | 'waste') => isBuiltInMiniAppEnabled(id, miniApps, true, true);
    return [
      ...calendarEvents.filter(
        (e) => (!e.sourceModuleId || !OWN_REMINDERS.has(e.sourceModuleId)) && concernsDevice(e, deviceMemberId, members),
      ),
      ...(on('meds') ? medReminderEvents(medsState, range, miniApps.builtInMembers?.meds) : []),
      ...(on('pinboard') ? pinboardReminderEvents(notes, pinboard, range) : []),
      ...(on('waste') ? wasteReminderEvents(bins, waste, range) : []),
    ];
  }, [calendarEvents, medsState, notes, pinboard, bins, waste, miniApps, range, deviceMemberId, members]);
  const seenRef = useRef<Set<string> | null>(null);
  const [active, setActive] = useState<CalEvent[]>([]);
  const speechTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(speechTimer.current), [covered, sound.reminderSpeak, sound.remindersEnabled]);

  useEffect(() => {
    if (!sound.remindersEnabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActive((cur) => (cur.length ? [] : cur));
      return;
    }
    if (!seenRef.current) seenRef.current = readSeen();
    const seen = seenRef.current;
    const due = dueReminders(events, now, sound.reminderMinutes, seen, snoozes.get(), nowMs);
    if (due.length === 0) return;

    due.forEach((e) => [e.key, ...(e.aliasKeys ?? [])].forEach((key) => seen.add(key)));
    clearSnoozes(due.flatMap(eventKeys));

    setActive((cur) => {
      const existing = new Set(cur.map((x) => x.key));
      return [...cur, ...due.filter((e) => !existing.has(e.key))];
    });

    const quiet = isQuietTime(sound, now);
    const playedChime = sound.enabled && sound.reminderSound && !quiet;
    if (playedChime) playSound('reminder', { now });

    if (sound.reminderSpeak && !quiet && !covered) {
      const lines = due.map((e) => {
        const minsLeft = Math.round((e.start.getTime() - now.getTime()) / 60_000);
        const names = e.memberIds.map((id) => memberById.get(id)?.name).filter((n): n is string => !!n);
        return spokenReminder(e, minsLeft, names, members.length);
      });
      const text = lines.join(' ');
      window.clearTimeout(speechTimer.current);
      if (playedChime) speechTimer.current = window.setTimeout(() => void speak(text), 480);
      else void speak(text);
    }
  }, [events, now, sound, memberById, members.length, covered, nowMs, pending]);

  // auto-dismiss banners after 2 minutes so the wall display stays clean
  useEffect(() => {
    if (active.length === 0 || covered) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      if (seenRef.current) writeSeen(seenRef.current);
      timer = window.setTimeout(() => setActive([]), AUTO_DISMISS_MS);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      document.removeEventListener('visibilitychange', schedule);
      window.clearTimeout(timer);
    };
  }, [active, covered]);

  // The family stopped sharing this calendar: nothing of it stays on the screen.
  const known = new Set(events.flatMap((e) => [e.key, ...(e.aliasKeys ?? [])]));
  const shown = active.filter((e) => !e.origin?.shared || known.has(e.key) || e.aliasKeys?.some((key) => known.has(key)));
  if (shown.length === 0) return null;

  const dismiss = (key: string) => setActive((cur) => cur.filter((x) => x.key !== key));

  const openEvent = (e: CalEvent) => {
    dismiss(e.key);
    onOpenEvent?.(e);
  };

  return (
    <div className="event-reminders" role="region" aria-live="polite" aria-label={t('reminders.region')}>
      {shown.map((e) => {
        const ms = e.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => !!m);
        const minsLeft = Math.round((e.start.getTime() - now.getTime()) / 60_000);
        return (
          <div key={e.key} className={`reminder-banner${onOpenEvent ? ' clickable' : ''}`} role="status">
            <button type="button" className="reminder-open" onClick={() => openEvent(e)}>
              <span className="reminder-bar" style={{ background: ms[0]?.color ?? 'var(--accent)' }} />
              <div className="reminder-body">
                <div className="reminder-meta">
                  <span className="reminder-when">{formatLead(minsLeft)}</span>
                  <span className="muted">· {fmtTime(e.start)}</span>
                  {e.location && <span className="muted">· 📍 {e.location}</span>}
                </div>
                <strong className="reminder-title">
                  {e.localId && <LocalMark title={t('calendar.local.badge')} />}
                  {e.title}
                </strong>
              </div>
              {ms.length > 0 && <AvatarStack members={ms} size={28} />}
            </button>
            <div className="reminder-actions">
              <SnoozeButton
                target={eventKey(e)}
                onSnooze={() => {
                  if (shown.length === 1) window.clearTimeout(speechTimer.current);
                  dismiss(e.key);
                }}
              />
              <button type="button" className="btn primary reminder-ok" onClick={() => dismiss(e.key)}>
                {t('reminders.ok')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
