import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { usePersisted } from '../lib/persisted';
import { SNOOZE_MINUTES, snoozeReminder, snoozes, type Snoozes } from '../lib/reminderSnooze';
import { playSound } from '../lib/sounds';
import { OverlayToast } from './OverlayToast';

const SnoozeContext = createContext<{ pending: Snoozes; nowMs: number; snooze: (key: string) => void } | null>(null);

export function useReminderSnooze() {
  const value = useContext(SnoozeContext);
  if (!value) throw new Error('Missing ReminderSnoozeProvider');
  return value;
}

export function ReminderSnoozeProvider({ children }: { children: ReactNode }) {
  const pending = usePersisted(snoozes);
  const minute = useMinute();
  const [tick, setTick] = useState(Date.now);
  const [feedback, setFeedback] = useState(0);
  const nowMs = Math.max(tick, minute.getTime());
  // The shared minute tick catches standby. One additional timer preserves seconds from the tap.
  const next = Math.min(...Object.values(pending).filter((at) => at > nowMs));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setTick(Math.max(next, Date.now())), Math.max(0, next - Date.now()));
    return () => window.clearTimeout(timer);
  }, [next]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(0), 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function snooze(key: string) {
    snoozeReminder(key);
    setFeedback((n) => n + 1);
    playSound('snooze');
  }

  return (
    <SnoozeContext.Provider value={{ pending, nowMs, snooze }}>
      {feedback > 0 && (
        <OverlayToast inReminderStack key={feedback}>
          {t('reminders.snoozed', { n: SNOOZE_MINUTES })}
        </OverlayToast>
      )}
      {children}
    </SnoozeContext.Provider>
  );
}

/** `voiceOnly` keeps the button out of sight: the voice command "remind me again in 15 minutes" presses it. */
export function SnoozeButton({ target, onSnooze, voiceOnly }: { target: string; onSnooze?: () => void; voiceOnly?: boolean }) {
  const { snooze } = useReminderSnooze();
  return (
    <button
      type="button"
      className={voiceOnly ? 'reminder-snooze visually-hidden' : 'btn small reminder-snooze'}
      tabIndex={voiceOnly ? -1 : undefined}
      aria-hidden={voiceOnly}
      title={t('reminders.snoozeHint', { n: SNOOZE_MINUTES })}
      onClick={() => {
        snooze(target);
        onSnooze?.();
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="13" r="8" />
        <path d="M3 5l3-3m12 0 3 3M10 10h4l-4 6h4" />
      </svg>
      {t('reminders.snooze')}
    </button>
  );
}
