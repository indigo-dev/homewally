import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { SnoozeButton, useReminderSnooze } from '../components/ReminderSnooze';
import { clearSnoozes, deadlineKey, snoozeStatus } from '../lib/reminderSnooze';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import {
  scopedReminders,
  nextReminderNudge,
  daysUntilDue,
  dueReminderNudges,
  formatReminderCountdown,
  markReminderNudged,
  reminderNudgesStore,
  remindersSettingsStore,
  remindersStore,
} from '../lib/reminders';
import { isQuietTime, playSound, useSoundSettings } from '../lib/sounds';
import { isBuiltInMiniAppEnabled, useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { ReminderIcon } from './ReminderIcon';
import { reminderAsk } from './wording';
import { requestReminder } from '../lib/reminderNav';
import { fmt, fmtTime } from '../lib/dates';

/**
 * Global escalating reminder banner (mounted alongside EventReminders).
 * Respects Wapp enabled state, global quiet hours, and per-device escalating cadence (14d -> 7d -> 2d -> 1d).
 */
export function LifeReminderBanner({ onOpenReminders }: { onOpenReminders: () => void }) {
  const { settings: appSettings, memberById } = useStore();
  const miniApps = useMiniApps();
  const sound = useSoundSettings();
  const now = useMinute();
  const { pending, nowMs } = useReminderSnooze();
  const raw = usePersisted(remindersStore);
  const allowed = miniApps.builtInMembers?.reminders;
  const state = useMemo(() => scopedReminders(raw, allowed), [raw, allowed]);
  const settings = usePersisted(remindersSettingsStore);
  const nudgeMap = usePersisted(reminderNudgesStore);

  const enabled = isBuiltInMiniAppEnabled('reminders', miniApps, appSettings.schoolEnabled, true);
  const quiet = isQuietTime(sound, now);

  const due = useMemo(() => {
    if (!enabled || !settings.nudgesEnabled || quiet) return [];
    // An explicit repeat can cross midnight, before the next day's regular nudge hour.
    return dueReminderNudges(state.items, nudgeMap, now, 0).filter((item) => {
      const status = snoozeStatus(pending, deadlineKey(item), nowMs);
      if (status ? status !== 'due' : now.getHours() < settings.nudgeHour) return false;
      return state.entities.some((e) => e.id === item.entityId);
    });
  }, [enabled, settings.nudgesEnabled, settings.nudgeHour, quiet, state, nudgeMap, now, pending, nowMs]);

  const entityById = useMemo(() => new Map(state.entities.map((e) => [e.id, e])), [state.entities]);

  const skipChime = useRef<string | undefined>(undefined);
  const top = due.find((item) => snoozeStatus(pending, deadlineKey(item), nowMs) === 'due') ?? due[0];
  const topId = top?.id;
  const [expandedId, setExpandedId] = useState<string>();
  useEffect(() => {
    const silent = skipChime.current === topId;
    skipChime.current = undefined;
    if (!topId || quiet || silent) return;
    if (sound.enabled && sound.reminderSound) playSound('reminder', { now });
    // Only chime once when a fresh top nudge appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topId]);

  if (!top) return null;
  const item = top;
  const next = nextReminderNudge(item, now, settings.nudgeHour);
  const entity = entityById.get(item.entityId);
  const days = daysUntilDue(item.dueDate, now);
  const ask = reminderAsk(item, now);
  const ownerId = item.memberId ?? entity?.memberId;
  const owner = ownerId ? memberById.get(ownerId) : undefined;

  return (
    <div className="life-reminders" role="region" aria-label={t('titles.reminders')}>
      {expandedId !== topId && (
        <button type="button" className="reminder-expand" onClick={() => setExpandedId(topId)}>
          {t('reminders.expandDue')} ({due.length})
        </button>
      )}
      <div key={item.id} className="reminder-banner life-nudge-card">
        <span
          className="life-nudge-ico"
          style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))', color: 'var(--accent-ink, var(--accent))' }}
        >
          <ReminderIcon kind={entity?.kind ?? 'custom'} size={20} />
        </span>
        <div className="reminder-meta">
          <div className="reminder-lead">
            {entity ? `${entity.name} · ` : ''}
            {formatReminderCountdown(days)}
            {ask && ask !== item.title && ` · ${ask}`}
            {due.length > 1 && ` · +${due.length - 1}`}
          </div>
          <div className="reminder-title">{item.title}</div>
        </div>
        {owner && <Avatar member={owner} size={24} ring={false} />}
        <div className="reminder-actions life-nudge-actions">
          <button
            type="button"
            className="btn small"
            title={next ? t('reminders.nudgeAt', { date: fmt(next, { day: 'numeric', month: 'short' }), time: fmtTime(next) }) : undefined}
            onClick={() => {
              // the next deadline moves up without another chime
              skipChime.current = due.find((other) => other.id !== item.id)?.id;
              clearSnoozes([deadlineKey(item)]);
              markReminderNudged(item.id, now);
              haptic('tap');
            }}
          >
            {t('reminders.laterBtn')}
          </button>
          <SnoozeButton
            voiceOnly
            target={deadlineKey(item)}
            onSnooze={() => {
              skipChime.current = due.find((other) => other.id !== item.id)?.id;
            }}
          />
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              requestReminder(item.id);
              onOpenReminders();
              haptic('tap');
            }}
          >
            {t('reminders.view')}
          </button>
        </div>
      </div>
    </div>
  );
}
