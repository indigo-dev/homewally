import { useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { dayKey } from '../lib/dates';
import { isReminderAwake, reminderWakeDate, type ReminderEntity, type ReminderItem } from '../lib/reminders';
import { ReminderIcon } from './ReminderIcon';
import { appointmentLabel, dateLabel, reminderAsk, reminderLeft } from './wording';

/** Everything the household knows about one thing: whom to call, which number, until when and where the papers are. */
export function ReminderProfile({
  item,
  entity,
  owner,
  today,
  cost,
  hideNumber,
  doneToday,
  onEdit,
  onDone,
  onAppointment,
  onSleep,
}: {
  item: ReminderItem;
  entity: ReminderEntity;
  owner: string;
  today: Date;
  cost?: string;
  /** shared device: the contract number only appears after a tap */
  hideNumber: boolean;
  doneToday: boolean;
  onEdit: () => void;
  onDone: () => void;
  onAppointment: () => void;
  onSleep: () => void;
}) {
  const [shown, setShown] = useState(!hideNumber);
  const awake = isReminderAwake(item, today);
  const wake = reminderWakeDate(item);
  const ask = awake ? reminderAsk(item, today) : null;
  const facts: [string, ReactNode][] = [
    [t('reminders.facts.provider'), item.provider],
    [
      t('reminders.facts.contractNo'),
      item.contractNo &&
        (shown ? (
          <span className="rm-number">{item.contractNo}</span>
        ) : (
          <button type="button" className="btn small" onClick={() => setShown(true)}>
            {t('reminders.showNumber')}
          </button>
        )),
    ],
    [t('reminders.facts.termEnd'), item.termEnd && dateLabel(item.termEnd)],
    [t('reminders.facts.location'), item.location],
    [t('reminders.facts.cost'), cost],
    [t('reminders.facts.repeat'), t(`reminders.intervals.${item.interval}`)],
    [t('reminders.facts.owner'), owner],
    [t('reminders.facts.notes'), item.notes],
  ];
  const known = facts.filter(([, value]) => !!value);
  const bare = !item.provider && !item.contractNo && !item.location;
  return (
    <>
      <div className="rm-profile-head">
        <span className="rm-ent-badge">
          <ReminderIcon kind={entity.kind} title={item.title} symbol={item.symbol} size={32} />
        </span>
        <div>
          <span className="muted small">{entity.name}</span>
          <strong>{ask ?? (awake ? reminderLeft(item.dueDate, today) : t('reminders.asleep', { date: dateLabel(wake) }))}</strong>
          <span>
            {t('reminders.deadlineOn', { date: dateLabel(item.dueDate) })}
            {item.dueDate >= dayKey(today) && awake && ask ? ` · ${reminderLeft(item.dueDate, today)}` : ''}
          </span>
          {item.appointment && <span>{t('reminders.appointmentOn', { date: appointmentLabel(item) })}</span>}
        </div>
      </div>
      {item.otherwise && <p className="rm-otherwise">{item.otherwise}</p>}
      <dl className="rm-facts">
        {known.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {bare && (
        <button type="button" className="btn rm-add-facts" onClick={onEdit}>
          {t('reminders.addFacts')}
        </button>
      )}
      <div className="rm-card-actions">
        {!doneToday && (
          <>
            <button type="button" className="btn primary" onClick={onDone}>
              {t('reminders.doneBtn')}
            </button>
            <button type="button" className="btn" onClick={onAppointment}>
              {t(item.appointment ? 'reminders.appointmentChange' : 'reminders.appointmentBtn')}
            </button>
            {awake && (
              <button type="button" className="btn" onClick={onSleep}>
                {t('reminders.laterBtn')}
              </button>
            )}
          </>
        )}
        <button type="button" className="btn" onClick={onEdit}>
          {t('common.edit')}
        </button>
      </div>
    </>
  );
}
