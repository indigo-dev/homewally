import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { cleaningAssignee, cleaningMembers, orderedCleaningTasks, useCleaning, type CleaningState } from '../../lib/cleaning';
import { requestCleaning } from '../../lib/cleaningNav';
import { useSize } from '../../lib/hooks';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function CleaningWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? (
    <CleaningView size={size} state={preview.cleaning.state} members={preview.cleaning.members} today={preview.now} />
  ) : (
    <CleaningLive size={size} />
  );
}
function CleaningLive({ size }: WidgetProps) {
  const { state } = useCleaning();
  const today = useToday();
  const { members } = useStore();
  const allowed = useMiniApps().builtInMembers?.cleaning;
  return <CleaningView size={size} state={state} members={cleaningMembers(members, allowed)} today={today} />;
}
function CleaningView({ size, state, members, today }: WidgetProps & { state: CleaningState; members: Member[]; today: Date }) {
  const { preview, openModule } = useDash();
  const [ref, { height }] = useSize<HTMLDivElement>();
  const items = orderedCleaningTasks(state.tasks, today);
  const due = items.filter((x) => x.days <= 0).length;
  const narrow = size === 's' || size === 't';
  const compact = height < 122;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + 6) / (narrow ? 86 : compact ? 50 : 60)));
  const rest = items.length - limit;
  function open(id?: string) {
    if (preview) return;
    requestCleaning(id);
    openModule('cleaning');
  }
  return (
    <div className={`w-clean ${size}`}>
      <Head title={t('nav.cleaning')} meta={due ? t('cleaning.dueTodayCount', { n: due }) : rest > 0 ? `+${rest}` : undefined} />
      <div className={`w-clean-list ${compact ? 'compact' : ''}`} ref={ref}>
        {!items.length && (
          <Empty action={t('cleaning.starterBtn')} onAction={() => open()}>
            {t('cleaning.widgetEmpty')}
          </Empty>
        )}
        {items.slice(0, limit).map(({ task, days }, index) => {
          const id = cleaningAssignee(task);
          const member = members.find((m) => m.id === id);
          const when =
            days < 0
              ? t('cleaning.overdueDays', { n: -days })
              : days === 0
                ? t('common.today')
                : days === 1
                  ? t('common.tomorrow')
                  : t('dashboard.inDays', { n: days });
          return (
            <button
              key={task.id}
              className="w-clean-row"
              disabled={!!preview}
              onClick={(e) => {
                stop(e);
                open(task.id);
              }}
            >
              <strong>{task.title}</strong>
              <span>
                {member && <Avatar member={member} size={18} ring={false} />}
                <span className="w-clean-person">
                  {member?.name ??
                    t(id || (task.taskAssign !== 'open' && task.substituteId !== null) ? 'cleaning.reassign' : 'cleaning.openLabel')}
                </span>
                {due > 0 && rest > 0 && index === limit - 1 && <small>+{rest}</small>}
                <b className={days < 0 ? 'late' : ''}>{when}</b>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
