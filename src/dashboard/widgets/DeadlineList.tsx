import { useSize } from '../../lib/hooks';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

interface Props extends WidgetProps {
  rows: { item: { id: string; title: string }; entity: { name: string }; ownerId?: string; days: number; status?: string }[];
  members: Member[];
  title: string;
  action: string;
  empty: string;
  open: (id?: string) => void;
  countdown: (days: number) => string;
}
export function DeadlineList({ size, rows, members, title, action, empty, open, countdown }: Props) {
  const { preview } = useDash();
  const [ref, { height, width }] = useSize<HTMLDivElement>();
  const slim = size === 's' || size === 't' || width < 265;
  const compact = !slim && height < 136;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height + (compact ? 4 : 6)) / (slim ? 92 : compact ? 52 : 72)));
  const rest = rows.length - limit;
  return (
    <div className={`w-deadlines ${slim ? 'slim' : ''} ${compact ? 'compact' : ''}`}>
      <Head title={title} meta={rest > 0 ? `+${rest}` : undefined} />
      <div className="w-deadline-list" ref={ref}>
        {!rows.length && (
          <Empty action={action} onAction={() => !preview && open()}>
            {empty}
          </Empty>
        )}
        {rows.slice(0, limit).map(({ item, entity, ownerId, days, status }) => {
          const owner = members.find((m) => m.id === ownerId);
          return (
            <button
              key={item.id}
              className="w-deadline"
              disabled={!!preview}
              onClick={(e) => {
                stop(e);
                open(item.id);
              }}
            >
              <span>
                {entity.name}
                {owner && ` · ${owner.name}`}
              </span>
              <strong>{item.title}</strong>
              <b className={days < 0 ? 'late' : ''}>{status ?? countdown(days)}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}
