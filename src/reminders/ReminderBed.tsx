import type { CSSProperties } from 'react';
import { t } from '../i18n';
import { daysUntilDue, type ReminderEntity, type ReminderItem } from '../lib/reminders';
import { ReminderIcon } from './ReminderIcon';
import { useBlanket } from './useBlanket';
import { appointmentLabel, dateLabel, monthLabel, reminderSleep } from './wording';

export interface Sleeper {
  item: ReminderItem;
  entity: ReminderEntity;
  wake: string;
  dueDate: string;
}

/** 0 = about to wake up, 1 = more than a year away. The last weeks move the most. */
export function sleepDepth(wake: string, date: Date): number {
  return Math.min(1, Math.max(0, daysUntilDue(wake, date)) / 400) ** 0.6;
}

/** Everything that can be forgotten for now. The sooner something wakes up, the further it looks out from under the blanket. */
export function ReminderBed({
  sleepers,
  date,
  peeking,
  onOpen,
}: {
  sleepers: readonly Sleeper[];
  date: Date;
  /** a sleeper that opens its eyes for a moment */
  peeking: string | null;
  onOpen: (id: string) => void;
}) {
  const { tap, bed } = useBlanket(onOpen);
  return (
    <ul className="rm-bed" ref={bed}>
      {sleepers.map(({ item, entity, wake, dueDate }, index) => {
        const held = item.appointment === wake || item.deferUntil === wake;
        return (
          <li key={item.id} data-sleeper={item.id}>
            <button
              type="button"
              className={`rm-sleeper ${peeking === item.id ? 'peeks' : ''}`}
              style={{ '--deep': sleepDepth(wake, date).toFixed(3) } as CSSProperties}
              onClick={() => tap(item.id)}
            >
              <span className="rm-pit" aria-hidden>
                <span className="rm-sleeper-ico">
                  <ReminderIcon kind={entity.kind} title={item.title} symbol={item.symbol} size={32} />
                  <span className="rm-eyes">
                    <i />
                    <i />
                  </span>
                </span>
              </span>
              <span className="rm-cloth">
                <span className="rm-sleeper-text">
                  <strong>{item.title}</strong>
                  <span>{entity.name}</span>
                  <span className="rm-sleeper-wake">
                    {t(item.appointment === wake ? 'reminders.appointmentOn' : 'reminders.wakesOn', {
                      date: held ? dateLabel(wake) : monthLabel(wake),
                    })}
                  </span>
                </span>
              </span>
              <span className="rm-under">
                <span className="rm-under-ico" aria-hidden>
                  <ReminderIcon kind={entity.kind} title={item.title} symbol={item.symbol} size={28} />
                  <span className="rm-lids">
                    <i />
                    <i />
                  </span>
                </span>
                <span className="rm-under-text">
                  <strong>{reminderSleep(wake, date)}</strong>
                  {item.appointment === wake ? (
                    <span>{t('reminders.appointmentOn', { date: appointmentLabel(item) })}</span>
                  ) : (
                    item.task && <span>{t(`reminders.tasks.${item.task}`)}</span>
                  )}
                  <span>{item.location ?? t('reminders.underDue', { date: dateLabel(dueDate) })}</span>
                </span>
              </span>
            </button>
            {/* The last row stays covered to the edge, even with one sleeper in it. */}
            {index === sleepers.length - 1 && (
              <span className="rm-tail" aria-hidden>
                <span>
                  <i />
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
