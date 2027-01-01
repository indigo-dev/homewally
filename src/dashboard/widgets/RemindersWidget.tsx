import { useMemo, type CSSProperties } from 'react';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt, parseYmd } from '../../lib/dates';
import { useSize } from '../../lib/hooks';
import { usePersisted } from '../../lib/persisted';
import { requestReminder } from '../../lib/reminderNav';
import { reminderRows, remindersStore, scopedReminders, type RemindersState } from '../../lib/reminders';
import { useMiniApps } from '../../modules/miniAppsStore';
import { sleepDepth } from '../../reminders/ReminderBed';
import { ReminderIcon } from '../../reminders/ReminderIcon';
import { reminderAsk, reminderLeft } from '../../reminders/wording';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

const ROW = 72;
const COMPACT_ROW = 52;
const BED = 92;

export function RemindersWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <RemindersView size={size} {...preview.reminders} today={preview.now} /> : <Live size={size} />;
}
function Live({ size }: WidgetProps) {
  const raw = usePersisted(remindersStore);
  const allowed = useMiniApps().builtInMembers?.reminders;
  const state = useMemo(() => scopedReminders(raw, allowed), [raw, allowed]);
  const { members } = useStore();
  const today = useToday();
  return <RemindersView size={size} state={state} members={members} today={today} />;
}
/** What is awake, and below it the blanket with whatever wakes up next. */
function RemindersView({ size, state, members, today }: WidgetProps & { state: RemindersState; members: Member[]; today: Date }) {
  const { openModule, preview } = useDash();
  const [ref, { height, width }] = useSize<HTMLDivElement>();
  const rows = useMemo(() => reminderRows(state, today), [state, today]);
  const awake = rows.filter((r) => r.awake);
  const asleep = rows.filter((r) => !r.awake).sort((a, b) => a.wake.localeCompare(b.wake));
  const slim = size === 's' || size === 't' || width < 265;
  const compact = !slim && height < 136;
  const row = slim ? 92 : compact ? COMPACT_ROW : ROW;
  const bed = asleep.length > 0 && height >= (awake.length ? row : 40) + BED;
  const limit = size === 's' ? 1 : Math.max(1, Math.floor((height - (bed ? BED : 0) + 6) / row));
  const rest = awake.length - limit;
  function open(id?: string) {
    if (preview) return;
    requestReminder(id);
    openModule('reminders');
  }
  return (
    <div className={`w-deadlines w-reminders ${slim ? 'slim' : ''} ${compact ? 'compact' : ''}`}>
      <Head title={t('nav.reminders')} meta={rest > 0 ? `+${rest}` : undefined} />
      <div className="w-deadline-list" ref={ref}>
        {!rows.length && (
          <Empty action={t('reminders.setupFirstBtn')} onAction={() => open()}>
            {t('reminders.widgetEmpty')}
          </Empty>
        )}
        {rows.length > 0 && !awake.length && <span className="w-rm-calm">{t('reminders.allAsleep')}</span>}
        {awake.slice(0, limit).map(({ item, entity, ownerId, days }) => {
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
              <b className={days < 0 ? 'late' : ''}>
                {(item.appointment && reminderAsk(item, today)) || reminderLeft(item.dueDate, today)}
              </b>
            </button>
          );
        })}
        {bed && (
          <div className="w-rm-bed">
            {asleep.slice(0, Math.max(1, Math.floor(width / 84))).map(({ item, entity, wake }) => (
              <button
                key={item.id}
                type="button"
                disabled={!!preview}
                aria-label={`${entity.name}: ${item.title}, ${t('reminders.wakesOn', { date: fmt(parseYmd(wake), { month: 'long', year: 'numeric' }) })}`}
                style={{ '--deep': sleepDepth(wake, today).toFixed(3) } as CSSProperties}
                onClick={(e) => {
                  stop(e);
                  open(item.id);
                }}
              >
                <span className="w-rm-pit" aria-hidden>
                  <span>
                    <ReminderIcon kind={entity.kind} title={item.title} symbol={item.symbol} size={22} />
                  </span>
                </span>
                <span className="w-rm-when" aria-hidden>
                  {fmt(parseYmd(wake), { month: 'short', year: '2-digit' })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
