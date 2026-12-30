import type { CSSProperties } from 'react';
import { t } from '../i18n';
import { daysUntilDue, type ReminderEntity, type ReminderItem } from '../lib/reminders';
import { ReminderIcon } from './ReminderIcon';
import { dateLabel, monthLabel } from './wording';

export interface Sleeper {
  item: ReminderItem;
  entity: ReminderEntity;
  wake: string;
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
  return (
    <ul className="rm-bed">
      {sleepers.map(({ item, entity, wake }) => {
        const held = item.appointment === wake || item.deferUntil === wake;
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`rm-sleeper ${peeking === item.id ? 'peeks' : ''}`}
              style={{ '--deep': sleepDepth(wake, date).toFixed(3) } as CSSProperties}
              onClick={() => onOpen(item.id)}
            >
              <span className="rm-pit" aria-hidden>
                <span className="rm-sleeper-ico">
                  <ReminderIcon kind={entity.kind} size={26} />
                  <span className="rm-eyes">
                    <i />
                    <i />
                  </span>
                </span>
              </span>
              <span className="rm-sleeper-text">
                <strong>{item.title}</strong>
                <span>{entity.name}</span>
                <span className="rm-sleeper-wake">
                  {t(item.appointment === wake ? 'reminders.appointmentOn' : 'reminders.wakesOn', {
                    date: held ? dateLabel(wake) : monthLabel(wake),
                  })}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
