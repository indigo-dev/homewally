import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { addDays, dayKey, startOfWeek } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { playSound } from '../../lib/sounds';
import {
  computeTrainingStats,
  filterTrainingState,
  isTrainingFeatureEnabled,
  useTraining,
  type TrainingState,
  type WorkoutPlanItem,
} from '../../lib/training';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function TrainingWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <TrainingView size={size} state={preview.training} now={preview.now} onOpen={() => openModule('training')} />;
  }
  return <TrainingLive size={size} />;
}

function TrainingLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { state, settings, togglePlannedDone } = useTraining();
  const { deviceMemberId } = useStore();
  const now = useToday();
  const scoped = deviceMemberId ? filterTrainingState(state, new Set([deviceMemberId])) : state;
  return (
    <TrainingView
      size={size}
      state={scoped}
      now={now}
      showWeight={isTrainingFeatureEnabled(settings, 'weight')}
      showBodyFat={settings.trackBodyFat}
      onOpen={() => openModule('training')}
      onToggle={(item) => {
        const done = togglePlannedDone(item, dayKey(now));
        playSound(done ? 'todoDone' : 'shopPop');
        haptic('tap');
      }}
    />
  );
}

function TrainingView({
  size,
  state,
  now,
  showWeight = false,
  showBodyFat = false,
  onOpen,
  onToggle,
}: {
  size: WidgetProps['size'];
  state: TrainingState;
  now: Date;
  showWeight?: boolean;
  showBodyFat?: boolean;
  onOpen: () => void;
  onToggle?: (item: WorkoutPlanItem) => void;
}) {
  const { memberById } = useStore();
  const stats = computeTrainingStats(state, now);
  const todayKey = dayKey(now);
  const todayPlanned = state.plan.filter((p) => p.active && p.weekday === now.getDay());
  const firstToday = todayPlanned[0];
  const firstTodayDone = firstToday ? state.logs.some((l) => l.date === todayKey && l.planId === firstToday.id) : false;

  if (state.plan.length === 0 && state.logs.length === 0) {
    return (
      <div className={`w-trn ${size}`}>
        <Head icon="🏋️" iconName="training" title={t('nav.training')} />
        <Empty action={t('training.addPlanBtn')} onAction={onOpen}>
          {t('training.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const weekPct =
    stats.weekPlanned > 0 ? Math.min(100, Math.round((stats.weekDone / stats.weekPlanned) * 100)) : stats.weekDone > 0 ? 100 : 0;

  if (size === 's') {
    return (
      <div className="w-trn s">
        <Head icon="🏋️" iconName="training" title={t('nav.training')} meta={stats.weekStreak > 0 ? `🔥 ${stats.weekStreak}` : undefined} />
        <div className="w-trn-body w-trn-linear">
          <strong className="w-trn-big">
            {stats.weekDone}
            <span>/{stats.weekPlanned}</span>
          </strong>
          <div className="w-trn-bar" aria-hidden>
            <i style={{ width: `${weekPct}%` }} />
          </div>
          <span className="muted small">{firstToday ? firstToday.title : t('training.restDay')}</span>
        </div>
      </div>
    );
  }

  const monday = startOfWeek(now, 1);
  const dots = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const ymd = dayKey(d);
    const hasLog = state.logs.some((l) => l.date === ymd);
    const hasPlan = state.plan.some((p) => p.active && p.weekday === d.getDay());
    return hasLog ? 'done' : hasPlan ? 'planned' : 'rest';
  });

  return (
    <div className={`w-trn ${size}`}>
      <Head
        icon="🏋️"
        iconName="training"
        title={t('nav.training')}
        meta={stats.adherencePlanned > 0 ? `${stats.adherencePct} %` : `🔥 ${stats.weekStreak}`}
      />
      <div className="w-trn-body">
        <div className="w-trn-stat-box">
          <strong className="w-trn-big">
            {stats.weekDone}
            <span>/{stats.weekPlanned}</span>
          </strong>
          <div className="w-trn-bar" aria-hidden>
            <i style={{ width: `${weekPct}%` }} />
          </div>
          <div className="w-trn-dots" aria-hidden>
            {dots.map((st, idx) => (
              <span key={idx} className={`w-trn-dot ${st}`} />
            ))}
          </div>
        </div>
        <div className="w-trn-meta">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            {firstToday?.memberId && memberById.get(firstToday.memberId) && (
              <Avatar member={memberById.get(firstToday.memberId)!} size={22} ring={false} />
            )}
            <strong>{firstToday ? firstToday.title : t('training.restDay')}</strong>
          </div>
          <span className="muted small">
            {showWeight && stats.latestWeight
              ? `⚖️ ${stats.latestWeight.kg.toFixed(1)} kg${showBodyFat && stats.latestBodyFat ? ` · ${stats.latestBodyFat.pct.toFixed(1)} %` : ''}`
              : `🔥 ${t('training.streakWeeks', { n: stats.weekStreak })}`}
          </span>
          {firstToday && onToggle && (
            <button
              type="button"
              className={`btn small ${firstTodayDone ? '' : 'primary'}`}
              onPointerDown={stop}
              onClick={(e) => {
                stop(e);
                onToggle(firstToday);
              }}
            >
              {firstTodayDone ? `✓ ${t('common.done')}` : t('training.markDoneBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
