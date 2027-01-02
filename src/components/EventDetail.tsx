import { useState } from 'react';
import type { CalEvent, Member } from '../types';
import type { BuiltInModuleId } from './ModuleNav';
import { useStore } from '../store';
import { addDays, fmt, fmtTime, isSameDay } from '../lib/dates';
import { useLocalEvents } from '../lib/localEvents';
import { requestBirthday } from '../lib/birthdays';
import { requestMeal } from '../lib/mealsNav';
import { requestCleaning } from '../lib/cleaningNav';
import { requestReminder } from '../lib/reminderNav';
import { requestPetTask } from '../lib/petNav';
import { requestFinanceTab } from '../lib/financeNav';
import { requestStudy } from '../lib/studyNav';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { ConfirmDialog } from './ConfirmDialog';
import { t } from '../i18n';

export function describeWhen(e: CalEvent): string {
  if (e.allDay) {
    const last = addDays(e.end, -1);
    const d = (x: Date) => fmt(x, { weekday: 'short', day: 'numeric', month: 'long' });
    return isSameDay(e.start, last) ? `${d(e.start)} · ${t('common.allDay')}` : `${d(e.start)} – ${d(last)} · ${t('common.allDay')}`;
  }
  if (isSameDay(e.start, e.end)) {
    return `${fmt(e.start, { weekday: 'short', day: 'numeric', month: 'long' })} · ${fmtTime(e.start)} – ${fmtTime(e.end)}`;
  }
  const d = (x: Date) => `${fmt(x, { weekday: 'short', day: 'numeric', month: 'short' })} ${fmtTime(x)}`;
  return `${d(e.start)} – ${d(e.end)}`;
}

export function EventDetail({
  event,
  onClose,
  onEdit,
  onDelete,
  onOpenModule,
}: {
  event: CalEvent;
  onClose: () => void;
  onEdit?: (localId: string, occurrence?: string) => void;
  onDelete?: (localId: string, occurrence?: string) => void;
  onOpenModule?: (moduleId: string) => void;
}) {
  const { memberById, selectMembers } = useStore();
  const { events: locals } = useLocalEvents();
  const [askDelete, setAskDelete] = useState<'single' | 'series' | null>(null);
  const members = event.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => !!m);
  const localSource = event.localId ? locals.find((x) => x.id === event.localId) : undefined;
  const isBday = Boolean(event.birthdayId);
  const barColor = isBday ? 'var(--bday, #ec4899)' : members[0]?.color;
  const [source] = useState(localSource);
  const series = source && source.repeat !== 'none';
  const stale = source !== localSource;
  if (askDelete && source && onDelete) {
    const whole = askDelete === 'series';
    return (
      <ConfirmDialog
        title={t(whole ? 'calendar.local.deleteSeries' : series ? 'calendar.local.deleteOccurrence' : 'calendar.local.deleteOneTitle')}
        confirmLabel={t(whole ? 'calendar.local.deleteSeries' : series ? 'calendar.local.deleteOccurrence' : 'common.delete')}
        confirmDisabled={stale}
        onConfirm={() => onDelete(source.id, whole ? undefined : event.occurrenceDate)}
        onClose={() => setAskDelete(null)}
      >
        <p>
          {stale
            ? t('calendar.local.changed')
            : whole
              ? t('calendar.local.seriesWarning', { title: source.title })
              : t('calendar.local.deleteOneConfirm', { title: event.title })}
        </p>
        {!whole && <p>{describeWhen(event)}</p>}
      </ConfirmDialog>
    );
  }
  return (
    <Modal onClose={onClose} label={event.title}>
      <div className="modal event-detail">
        <div className="event-detail-bar" style={{ background: barColor }} />
        <h2>
          {isBday && !event.birthdayCelebration && <span aria-hidden>🎂 </span>}
          {event.schoolFree && <span aria-hidden>🎒 </span>}
          {event.title}
        </h2>
        <p className="muted">
          {describeWhen(event)}
          {isBday && !event.birthdayCelebration
            ? ` · ${t('calendar.local.repeat.yearly')}`
            : localSource && localSource.repeat !== 'none'
              ? ` · ${t(`calendar.local.repeat.${localSource.repeat}`)}`
              : ''}
          {event.schoolFree ? ` · ${t('calendar.local.schoolFreeBadge')}` : ''}
        </p>
        {event.location && <p>📍 {event.location}</p>}
        {members.length > 0 && (
          <div className="event-detail-members">
            {members.map((m) => (
              <span key={m.id} className="chip static">
                <Avatar member={m} size={26} ring={false} />
                {m.name}
              </span>
            ))}
          </div>
        )}
        {event.notes && <p className="event-notes">{event.notes}</p>}
        {event.calendarName && (
          <p className="muted small">
            {t('calendar.calendarOf', { name: event.calendarName })}
            {event.origin?.shared && ` · ${t('calendar.sharedReadOnly')}`}
          </p>
        )}
        {stale && <p role="alert">{t('calendar.local.changed')}</p>}
        <div className="modal-actions">
          {source && !stale && (!series || event.occurrenceDate) && onDelete && (
            <button className="btn danger" onClick={() => setAskDelete('single')}>
              {t(series ? 'calendar.local.deleteOccurrence' : 'common.delete')}
            </button>
          )}
          {source && !stale && (!series || event.occurrenceDate) && onEdit && (
            <button className="btn" onClick={() => onEdit(source.id, event.occurrenceDate)}>
              {t(series ? 'calendar.local.editOccurrence' : 'common.edit')}
            </button>
          )}
          {series && !stale && onDelete && (
            <button className="btn danger" onClick={() => setAskDelete('series')}>
              {t('calendar.local.deleteSeries')}
            </button>
          )}
          {series && !stale && onEdit && (
            <button className="btn" onClick={() => onEdit(source.id)}>
              {t('calendar.local.editSeries')}
            </button>
          )}
          {event.sourceModuleId && event.sourceModuleId !== 'cycle' && onOpenModule && (
            <button
              className="btn"
              onClick={() => {
                if (event.birthdayId && event.sourceModuleId === 'birthdays')
                  requestBirthday(event.birthdayId, event.birthdayCelebration ? undefined : event.start.getFullYear());
                if (event.sourceModuleId === 'meals') requestMeal(event.start, event.mealSlot);
                if (event.sourceModuleId === 'cleaning') requestCleaning(event.cleaningTaskId);
                if (event.sourceModuleId === 'reminders') requestReminder(event.reminderItemId);
                if (event.sourceModuleId === 'pets') requestPetTask(event.petTaskId);
                if (event.sourceModuleId === 'finance') requestFinanceTab('allowance', event.memberIds?.[0]);
                if (event.sourceModuleId === 'study') {
                  selectMembers(event.memberIds ?? []);
                  requestStudy('deadlines', event.key.replace(/^study-dl:/, ''));
                }
                onOpenModule(event.sourceModuleId!);
              }}
            >
              {t('calendar.openSourceModule', { name: t(`nav.${event.sourceModuleId as BuiltInModuleId}`) })}
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
