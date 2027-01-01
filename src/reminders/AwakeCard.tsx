import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { daysUntilDue, type ReminderEntity, type ReminderItem } from '../lib/reminders';
import type { Member } from '../types';
import { ReminderIcon } from './ReminderIcon';
import { appointmentLabel, dateLabel, reminderAsk, reminderLeft } from './wording';

/** A reminder that needs somebody: what to do, how long there is time and what happens otherwise. */
export function AwakeCard({
  item,
  entity,
  person,
  dueDate,
  date,
  ahead,
  doneToday,
  onOpen,
  onDone,
  onAppointment,
  onSleep,
}: {
  item: ReminderItem;
  entity: ReminderEntity;
  person?: Member;
  dueDate: string;
  /** the day the view shows */
  date: Date;
  /** looking ahead: nothing to press */
  ahead: boolean;
  doneToday: boolean;
  onOpen: () => void;
  onDone: () => void;
  onAppointment: () => void;
  onSleep: () => void;
}) {
  const ask = reminderAsk(ahead ? { ...item, appointment: undefined } : item, date);
  const left = reminderLeft(dueDate, date);
  const late = daysUntilDue(dueDate, date) < 0;
  const upcoming = !ahead && !!item.appointment;
  // Something with an appointment first needs one; after it, or without one, the next step is to finish.
  const bookFirst = !upcoming && (item.task === 'appointment' || item.task === 'renew');
  return (
    <article className={`rm-card ${late ? 'late' : ''}`} data-reminder={item.id}>
      <button type="button" className="rm-card-top" onClick={onOpen}>
        <span className="rm-card-ico">
          <ReminderIcon kind={entity.kind} title={item.title} symbol={item.symbol} size={42} />
        </span>
        <span className="rm-card-main">
          <span className="rm-card-entity">{entity.name}</span>
          <strong>{item.title}</strong>
        </span>
        {person && <Avatar member={person} size={32} ring={false} />}
      </button>
      <div className="rm-card-ask">
        {ask && <strong>{ask}</strong>}
        <span className="rm-card-left">
          <b>{left}</b> <span>{t('reminders.until', { date: dateLabel(dueDate) })}</span>
        </span>
        {upcoming && <span className="rm-card-hint">{t('reminders.appointmentOn', { date: appointmentLabel(item) })}</span>}
        {item.otherwise && <span className="rm-card-hint">{item.otherwise}</span>}
      </div>
      {!ahead && (
        <div className="rm-card-actions">
          {doneToday ? (
            <span className="rm-card-hint">{t('reminders.doneToday')}</span>
          ) : (
            <>
              {bookFirst && (
                <button type="button" className="btn primary" onClick={onAppointment}>
                  {t('reminders.appointmentBtn')}
                </button>
              )}
              <button type="button" className={`btn ${bookFirst ? '' : 'primary'}`} onClick={onDone}>
                {t('reminders.doneBtn')}
              </button>
              <button type="button" className="btn" onClick={onSleep}>
                {t('reminders.laterBtn')}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
