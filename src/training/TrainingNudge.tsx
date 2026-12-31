import { useEffect } from 'react';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { dayKey } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { isQuietTime, playSound, useSoundSettings } from '../lib/sounds';
import {
  completePlannedWorkout,
  dueTrainingNudges,
  participantTraining,
  trainingNudgesStore,
  trainingSettingsStore,
  trainingStore,
} from '../lib/training';
import { isBuiltInMiniAppEnabled, useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';

/** At the time someone chose: one friendly line. "Not today" is a complete answer. */
export function TrainingNudge({ onOpen }: { onOpen: () => void }) {
  const { settings: app, memberById, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const sound = useSoundSettings();
  const now = useMinute();
  const raw = usePersisted(trainingStore);
  const settings = usePersisted(trainingSettingsStore);
  const answered = usePersisted(trainingNudgesStore);
  const enabled = isBuiltInMiniAppEnabled('training', miniApps, app.schoolEnabled, true) && !isQuietTime(sound, now);
  const due = enabled
    ? dueTrainingNudges(participantTraining(raw, miniApps.builtInMembers?.training, deviceMemberId), settings, answered, now)
    : [];
  const item = due[0];
  const id = item?.id;

  useEffect(() => {
    if (id && sound.enabled && sound.reminderSound) playSound('reminder', { now });
    // one chime per item
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!item) return null;
  const owner = item.memberId ? memberById.get(item.memberId) : undefined;
  return (
    <div className="life-reminders" role="region" aria-label={t('titles.training')}>
      <div key={item.id} className="reminder-banner life-nudge-card">
        {owner ? (
          <Avatar member={owner} size={24} ring={false} />
        ) : (
          <span className="life-nudge-ico hw-tile--mono" aria-hidden>
            <Icon name="training" />
          </span>
        )}
        <button type="button" className="reminder-meta trn-nudge-open" title={t('training.nudgeOpen')} onClick={onOpen}>
          <span className="reminder-lead">{t('training.nudgeLead', { n: item.durationMin })}</span>
          <strong className="reminder-title">{item.title}</strong>
        </button>
        <div className="reminder-actions life-nudge-actions">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              trainingNudgesStore.set((cur) => ({ ...cur, [item.id]: dayKey(now) }));
              haptic('tap');
            }}
          >
            {t('training.notToday')}
          </button>
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              if (!completePlannedWorkout(item, dayKey(now))) return;
              haptic('match');
              playSound('todoDone');
            }}
          >
            {t('training.doneBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
