import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { usePersisted } from '../../lib/persisted';
import {
  computeTrainingStats,
  isTrainingPlanPaused,
  participantTraining,
  trainingFocus,
  trainingSettingsStore,
  trainingStore,
  type TrainingSettings,
  type TrainingState,
} from '../../lib/training';
import { requestTraining } from '../../lib/trainingNav';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function TrainingWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <TrainingView size={size} state={preview.training} today={preview.now} /> : <TrainingLive size={size} />;
}

function TrainingLive({ size }: WidgetProps) {
  const { deviceMemberId } = useStore();
  const allowed = useMiniApps().builtInMembers?.training;
  const state = participantTraining(usePersisted(trainingStore), allowed, deviceMemberId);
  const settings = usePersisted(trainingSettingsStore);
  const today = useToday();
  if (deviceMemberId && allowed?.length && !allowed.includes(deviceMemberId)) {
    return (
      <div className={`w-trn ${size}`}>
        <Head title={t('nav.training')} />
        <Empty>{t('training.unavailable')}</Empty>
      </div>
    );
  }
  return <TrainingView size={size} state={state} settings={settings} deviceMemberId={deviceMemberId ?? undefined} today={today} />;
}

function TrainingView({
  size,
  state,
  settings,
  deviceMemberId,
  today,
}: {
  size: WidgetProps['size'];
  state: TrainingState;
  settings?: TrainingSettings;
  deviceMemberId?: string;
  today: Date;
}) {
  const { memberById, resetMemberFilter } = useStore();
  const { openModule } = useDash();
  const paused = settings ? isTrainingPlanPaused(settings, deviceMemberId) : false;
  const { planned, open, next } = trainingFocus(state, today, settings);
  const first = open[0];
  const stats = computeTrainingStats(state, today, settings);
  const progress = stats.weekPlanned
    ? t('training.weekProgress', { done: stats.weekDone, total: stats.weekPlanned })
    : t('training.loggedCount', { n: stats.weekTotalLogged });
  const name = (id?: string) => (id && memberById.get(id)?.name) || t('training.personNone');
  return (
    <div className={`w-trn ${size}`}>
      <Head title={t('nav.training')} />
      {!state.plan.length && !state.logs.length ? (
        <Empty>{t('training.widgetEmpty')}</Empty>
      ) : (
        <div className="w-trn-body">
          <div className="w-trn-caption">
            {t('common.today')}
            {first && ` · ${name(first.memberId)}`}
          </div>
          <strong>
            {paused
              ? `⏸ ${t('training.planPausedWidget')}`
              : (first?.title ?? t(planned.length ? 'training.finished' : 'training.restDay'))}
          </strong>
          {first && (
            <span>
              {t('training.minutes', { n: first.durationMin })} · {t('training.open')}
            </span>
          )}
          {first && size !== 's' && (
            <button
              className="btn primary"
              onPointerDown={stop}
              onClick={(e) => {
                stop(e);
                resetMemberFilter();
                requestTraining('next');
                openModule('training');
              }}
            >
              {t(open.length === 1 ? 'training.openWorkout' : 'training.chooseWorkout')} →
            </button>
          )}
          {size === 'l' &&
            planned
              .filter((item) => item !== first)
              .map((item) => (
                <div className="w-trn-row" key={item.id}>
                  {name(item.memberId)} · {item.title} {open.includes(item) ? t('training.open') : '✓'}
                </div>
              ))}
          {(size !== 'm' || !first) && <small>{progress}</small>}
          {size === 'l' && (
            <div className="w-trn-week">
              {stats.weekDays.map((d) => (
                <span key={d.ymd} className={d.isToday ? 'today' : ''}>
                  {fmt(d.date, { weekday: 'short' })}
                  <b>{d.progress}</b>
                </span>
              ))}
            </div>
          )}
          {next && (!first || size === 'l') && (
            <small>
              {fmt(next.date, { weekday: 'short' })} · {name(next.item.memberId)} · {next.item.title}
            </small>
          )}
        </div>
      )}
    </div>
  );
}
