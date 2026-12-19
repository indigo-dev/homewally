import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import {
  completeReminderItem,
  daysUntilDue,
  dueReminderNudges,
  formatReminderCountdown,
  markReminderNudged,
  reminderNudgesStore,
  remindersSettingsStore,
  remindersStore,
} from '../lib/reminders';
import { isQuietTime, playSound, useSoundSettings } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import { useGamesSettings } from '../games/store';
import { useStore } from '../store';
import { ReminderIcon } from './ReminderIcon';

/**
 * Global escalating reminder banner (mounted alongside EventReminders).
 * Respects Wapp enabled state, global quiet hours, and per-device escalating cadence (14d -> 7d -> 2d -> 1d).
 */
export function LifeReminderBanner({ onOpenReminders }: { onOpenReminders: () => void }) {
  const { settings: appSettings, memberById } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const sound = useSoundSettings();
  const now = useMinute();
  const state = usePersisted(remindersStore);
  const settings = usePersisted(remindersSettingsStore);
  const nudgeMap = usePersisted(reminderNudgesStore);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);

  const enabled = isAnyModuleEnabled('reminders', appSettings.schoolEnabled, games.enabled, miniApps);
  const quiet = isQuietTime(sound, now);

  const due = useMemo(() => {
    if (!enabled || !settings.nudgesEnabled || quiet) return [];
    const hidden = new Set(hiddenIds);
    return dueReminderNudges(state.items, nudgeMap, now, settings.nudgeHour)
      .filter((item) => !hidden.has(item.id))
      .slice(0, 2);
  }, [enabled, settings.nudgesEnabled, settings.nudgeHour, quiet, state.items, nudgeMap, now, hiddenIds]);

  const entityById = useMemo(() => new Map(state.entities.map((e) => [e.id, e])), [state.entities]);

  const topId = due[0]?.id;
  useEffect(() => {
    if (!topId || quiet) return;
    if (sound.enabled && sound.reminderSound) playSound('reminder', { now });
    // Only chime once when a fresh top nudge appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topId]);

  if (due.length === 0) return null;

  return (
    <div className="reminder-stack" role="region" aria-label={t('titles.reminders')}>
      {due.map((item) => {
        const entity = entityById.get(item.entityId);
        const days = daysUntilDue(item.dueDate, now);
        const ownerId = item.memberId ?? entity?.memberId;
        const owner = ownerId ? memberById.get(ownerId) : undefined;
        const color = entity?.color ?? 'var(--accent)';
        return (
          <div key={item.id} className="reminder-banner life-nudge-card" style={{ '--ent-c': color } as CSSProperties}>
            <span className="life-nudge-ico" style={{ background: `color-mix(in srgb, ${color} 16%, var(--surface-2))`, color }}>
              <ReminderIcon kind={entity?.kind ?? 'custom'} size={22} />
            </span>
            <div className="reminder-meta">
              <div className="reminder-lead">
                {entity ? `${entity.name} · ` : ''}
                {formatReminderCountdown(days)}
              </div>
              <div className="reminder-title">{item.title}</div>
            </div>
            {owner && <Avatar member={owner} size={28} ring={false} />}
            <div className="life-nudge-actions">
              <button
                type="button"
                className="btn small primary"
                onClick={() => {
                  completeReminderItem(item.id, now);
                  playSound('todoDone');
                  haptic('match');
                }}
              >
                ✓ {t('reminders.doneBtn')}
              </button>
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  markReminderNudged(item.id, now);
                  setHiddenIds((cur) => [...cur, item.id]);
                  haptic('tap');
                }}
              >
                {t('reminders.laterBtn')}
              </button>
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  markReminderNudged(item.id, now);
                  setHiddenIds((cur) => [...cur, item.id]);
                  onOpenReminders();
                  haptic('tap');
                }}
              >
                {t('reminders.openBtn')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
