import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey, daysBetweenYmd, fmt } from '../../lib/dates';
import { usePersisted } from '../../lib/persisted';
import {
  participantTraining,
  trainingFocus,
  trainingSettingsStore,
  trainingStore,
  type TrainingSettings,
  type TrainingState,
} from '../../lib/training';
import { ofMember, trainingBounce, trainingSuccess, type Bounce } from '../../lib/trainingBounce';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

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
  return <TrainingView size={size} state={state} settings={settings} today={today} />;
}

/** The same track as in the Wapp, only the last weeks and standing still. */
function MiniTrack({ bounce, days }: { bounce: Bounce; days: number }) {
  const W = 280;
  const ground = 50;
  const step = W / (days + 9);
  const x = (day: number) => (day + days + 0.5) * step;
  return (
    <svg className="w-trn-track" viewBox={`0 0 ${W} ${ground + 5}`} aria-hidden="true">
      <line x1={0} x2={W} y1={ground} y2={ground} />
      {bounce.segments
        .filter((s) => s.from >= -days)
        .map((s) => {
          const h = s.kind === 'settle' ? (s.to - s.from === 2 ? 13 : 5) : Math.min(42, 18 + 3.5 * (s.to - s.from));
          const d =
            s.kind === 'roll'
              ? `M${x(s.from)} ${ground - 2}H${x(s.to)}`
              : `M${x(s.from)} ${ground}Q${(x(s.from) + x(s.to)) / 2} ${ground - 2 * h} ${x(s.to)} ${ground}`;
          return <path key={`${s.from}:${s.to}`} className={s.kind} d={d} />;
        })}
      {bounce.points
        .filter((p) => p.day >= -days)
        .map((p) => (
          <circle key={p.day} cx={x(p.day)} cy={ground} r={2.8} />
        ))}
      <circle cx={x(bounce.ball)} cy={ground - 8.5} r={8.5} />
    </svg>
  );
}

function TrainingView({
  size,
  state,
  settings,
  today,
}: {
  size: WidgetProps['size'];
  state: TrainingState;
  settings?: TrainingSettings;
  today: Date;
}) {
  const { members } = useStore();
  const lanes = [...members, undefined]
    .map((member) => {
      const own = ofMember(state, member?.id);
      const focus = trainingFocus(own, today, settings);
      return { member, own, focus, bounce: trainingBounce(own, today, settings, member?.id) };
    })
    .filter((l) => l.own.plan.length || l.own.logs.length)
    .sort((a, b) => Number(b.focus.open.length > 0) - Number(a.focus.open.length > 0));
  const shown = lanes.slice(0, size === 'l' ? 3 : 1);
  const doneToday = (own: TrainingState) => own.logs.some((l) => l.date === dayKey(today));
  return (
    <div className={`w-trn ${size}`}>
      <Head title={t('nav.training')} />
      {!shown.length ? (
        <Empty>{t('training.widgetEmpty')}</Empty>
      ) : (
        <div className="w-trn-body">
          {shown.map(({ member, own, focus, bounce }) => {
            const open = focus.open[0];
            const next = focus.next;
            const when = open
              ? t('common.today')
              : next && !bounce.paused
                ? daysBetweenYmd(dayKey(today), dayKey(next.date)) === 1
                  ? t('common.tomorrow')
                  : fmt(next.date, { weekday: 'long' })
                : '';
            const title = bounce.paused
              ? t('training.pausedTitle')
              : (open?.title ?? (doneToday(own) ? t('training.doneTitle') : (next?.item.title ?? t('training.idleTitle'))));
            return (
              <div
                className="w-trn-lane"
                key={member?.id ?? 'all'}
                style={member ? ({ '--lane': member.color } as CSSProperties) : undefined}
              >
                {size === 's' ? (
                  <div className="w-trn-title">
                    {member && <Avatar member={member} size={24} ring={false} />}
                    <span className="w-trn-caption">{when}</span>
                  </div>
                ) : (
                  size === 'm' && when && <div className="w-trn-caption">{when}</div>
                )}
                <div className="w-trn-title">
                  {member && size !== 's' && <Avatar member={member} size={26} ring={false} />}
                  <strong>{title}</strong>
                  {size === 'l' && when && <span>{when}</span>}
                </div>
                {size !== 's' && <MiniTrack bounce={bounce} days={size === 'l' ? 27 : 20} />}
                {size !== 'm' && shown.length < 3 && (
                  <small>
                    {t('training.times', { n: trainingSuccess(own.logs, today).fourWeeks })} {t('training.inFourWeeks')}
                  </small>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
