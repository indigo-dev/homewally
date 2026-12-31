import { t } from '../i18n';
import { dayKey } from '../lib/dates';
import type { CareItem } from '../lib/healthCare';
import { phoneOf } from './wording';

export interface CareHandlers {
  onBook: (item: CareItem) => void;
  /** the appointment took place */
  onDone: (item: CareItem) => void;
  /** it was done without an appointment in here */
  onVisited: (item: CareItem) => void;
  isCompleting: (id: string) => boolean;
}

/** The next step of one item: make an appointment, change it, or say that it is over. */
export function CareActions({ item, today, handlers }: { item: CareItem; today: Date; handlers: CareHandlers }) {
  const apt = item.appointment;
  const phone = phoneOf(apt?.phone ?? item.checkup?.phone);
  if (apt) {
    const over = apt.date <= dayKey(today);
    return (
      <div className="hlth-actions">
        {over && (
          <button type="button" className="btn primary" disabled={handlers.isCompleting(item.id)} onClick={() => handlers.onDone(item)}>
            {t('health.step.done')}
          </button>
        )}
        <button type="button" className="btn" onClick={() => handlers.onBook(item)}>
          {t('health.changeAppointment')}
        </button>
        {!over && phone && (
          <a className="btn" href={phone}>
            {t('health.call')}
          </a>
        )}
      </div>
    );
  }
  return (
    <div className="hlth-actions">
      <button type="button" className={`btn ${item.step === 'due' ? 'primary' : ''}`} onClick={() => handlers.onBook(item)}>
        {t('health.step.due')}
      </button>
      <button type="button" className="btn" disabled={handlers.isCompleting(item.id)} onClick={() => handlers.onVisited(item)}>
        {item.icon === 'vaccine' ? t('health.step.vaccinated') : t('health.step.done')}
      </button>
    </div>
  );
}
