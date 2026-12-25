import { useState } from 'react';
import { BIRTHDAY_GROUPS, nextBirthdayInfo, type Birthday, type BirthdayGroup } from '../lib/birthdays';
import { dayKey, fmt } from '../lib/dates';
import { Modal } from './Modal';
import { ViewTabs } from './ViewTabs';
import { ConfirmDialog } from './ConfirmDialog';
import { t } from '../i18n';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function BirthdayEditor({
  initial,
  isNew,
  stale = false,
  onSave,
  onDelete,
  onClose,
  onSwitchToEvent,
}: {
  initial: Birthday;
  isNew: boolean;
  stale?: boolean;
  onSave: (b: Birthday) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** when creating from the calendar, switch to a normal local event */
  onSwitchToEvent?: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [month, setMonth] = useState(initial.month);
  const [day, setDay] = useState(initial.day);
  const [year, setYear] = useState(initial.year ? String(initial.year) : '');
  const [group, setGroup] = useState<BirthdayGroup>(initial.group ?? 'family');
  const [notes, setNotes] = useState(initial.notes ?? '');

  const [hasCelebration, setHasCelebration] = useState(Boolean(initial.celebration));
  const [celDate, setCelDate] = useState(initial.celebration?.date ?? '');
  const [celStart, setCelStart] = useState(initial.celebration ? (initial.celebration.startTime ?? '') : '15:00');
  const [celEnd, setCelEnd] = useState(initial.celebration?.endTime ?? '');
  const [celLocation, setCelLocation] = useState(initial.celebration?.location ?? '');
  const [celNote, setCelNote] = useState(initial.celebration?.note ?? '');
  const [celInCalendar, setCelInCalendar] = useState(initial.celebration?.showInCalendar ?? true);

  const [askDelete, setAskDelete] = useState(false);

  const maxDay = MAX_DAYS[month - 1] ?? 31;
  const clampedDay = Math.min(day, maxDay);

  const onMonthChange = (nextMonth: number) => {
    setMonth(nextMonth);
    const limit = MAX_DAYS[nextMonth - 1] ?? 31;
    if (day > limit) setDay(limit);
  };

  const parsedYear = year.trim() ? Number(year.trim()) : undefined;
  const yearValid = parsedYear === undefined || (Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100);
  const celValid = !hasCelebration || /^\d{4}-\d{2}-\d{2}$/.test(celDate);
  const invalidTime = hasCelebration && !!celEnd && (!celStart || celEnd <= celStart);
  const canSave = !stale && !invalidTime && name.trim().length > 0 && yearValid && celValid;

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      name: name.trim(),
      month,
      day: clampedDay,
      year: parsedYear,
      group,
      notes: notes.trim() || undefined,
      celebration: hasCelebration
        ? {
            date: celDate,
            startTime: celStart.trim() || undefined,
            endTime: celEnd || undefined,
            location: celLocation.trim() || undefined,
            note: celNote.trim() || undefined,
            showInCalendar: celInCalendar,
          }
        : undefined,
    });
  };

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t('calendar.birthdays.deleteOneTitle')}
        confirmLabel={t('common.delete')}
        confirmDisabled={stale}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{stale ? t('birthdays.changed') : t('calendar.birthdays.deleteOneConfirm', { name: initial.name })}</p>
        {!stale && Boolean(initial.celebration || initial.gifts?.length || initial.pastGifts?.length) && (
          <p>{t('birthdays.deleteScope')}</p>
        )}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={isNew ? t('calendar.birthdays.newTitle') : t('calendar.birthdays.editTitle')}>
      <div className="modal event-editor bday-editor">
        <div className="event-editor-head">
          <h2>{isNew ? t('calendar.birthdays.newTitle') : t('calendar.birthdays.editTitle')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        {isNew && onSwitchToEvent && (
          <ViewTabs<'event' | 'birthday'>
            className="vtabs event-kind-switch"
            ariaLabel={t('calendar.birthdays.newTitle')}
            value="birthday"
            onChange={(next) => {
              if (next === 'event') onSwitchToEvent();
            }}
            options={[
              { id: 'event', label: t('calendar.local.kindEvent') },
              { id: 'birthday', label: `🎂 ${t('calendar.birthdays.kindBirthday')}` },
            ]}
          />
        )}

        <div className="event-editor-body">
          <label className="event-field">
            <span>{t('calendar.birthdays.nameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('calendar.birthdays.namePlaceholder')}
              autoFocus={isNew}
            />
          </label>

          <div className="event-editor-grid bday-dates">
            <label className="event-field">
              <span>{t('calendar.birthdays.dayLabel')}</span>
              <select value={clampedDay} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}.
                  </option>
                ))}
              </select>
            </label>
            <label className="event-field">
              <span>{t('calendar.birthdays.monthLabel')}</span>
              <select value={month} onChange={(e) => onMonthChange(Number(e.target.value))}>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {fmt(new Date(2026, m - 1, 1), { month: 'long' })}
                  </option>
                ))}
              </select>
            </label>
            <label className="event-field">
              <span>{t('calendar.birthdays.yearLabel')}</span>
              <input
                type="number"
                min={1900}
                max={2100}
                inputMode="numeric"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder={t('calendar.birthdays.yearPlaceholder')}
              />
            </label>
          </div>

          <div className="event-field">
            <span>{t('birthdays.groupLabel')}</span>
            <div className="bday-group-pills">
              {BIRTHDAY_GROUPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`chip ${group === g ? 'on' : ''}`}
                  aria-pressed={group === g}
                  onClick={() => setGroup(g)}
                >
                  {t(`birthdays.groups.${g}`)}
                </button>
              ))}
            </div>
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('birthdays.notesPlaceholder')} />
          </label>

          <div className="bday-cel-box">
            <label className="bday-cel-toggle">
              <input
                type="checkbox"
                checked={hasCelebration}
                onChange={(e) => {
                  const on = e.target.checked;
                  setHasCelebration(on);
                  if (on && !celDate) setCelDate(dayKey(nextBirthdayInfo({ ...initial, month, day: clampedDay }).date));
                }}
              />
              <span>🎉 {t('birthdays.celebrationToggle')}</span>
            </label>

            {hasCelebration && (
              <div className="bday-cel-fields">
                <div className="event-editor-grid bday-cel-times">
                  <label className="event-field">
                    <span>{t('birthdays.celebrationDate')}</span>
                    <input type="date" value={celDate} onChange={(e) => setCelDate(e.target.value)} />
                  </label>
                  <label className="event-field">
                    <span>{t('birthdays.celebrationStart')}</span>
                    <input type="time" value={celStart} onChange={(e) => setCelStart(e.target.value)} />
                  </label>
                  <label className="event-field">
                    <span>{t('birthdays.celebrationEnd')}</span>
                    <input type="time" value={celEnd} onChange={(e) => setCelEnd(e.target.value)} />
                  </label>
                </div>
                {invalidTime ? (
                  <p role="alert">{t('birthdays.invalidTime')}</p>
                ) : (
                  celStart && !celEnd && celInCalendar && <p className="muted small">{t('birthdays.defaultDuration')}</p>
                )}
                <label className="event-field">
                  <span>{t('birthdays.celebrationLocation')}</span>
                  <input
                    type="text"
                    value={celLocation}
                    onChange={(e) => setCelLocation(e.target.value)}
                    placeholder={t('birthdays.celebrationLocationPlaceholder')}
                  />
                </label>
                <label className="event-field">
                  <span>{t('birthdays.celebrationNote')}</span>
                  <input
                    type="text"
                    value={celNote}
                    onChange={(e) => setCelNote(e.target.value)}
                    placeholder={t('birthdays.celebrationNotePlaceholder')}
                  />
                </label>
                <label className="bday-cel-cal">
                  <input type="checkbox" checked={celInCalendar} onChange={(e) => setCelInCalendar(e.target.checked)} />
                  <span>{t('birthdays.celebrationShowInCalendar')}</span>
                </label>
              </div>
            )}
          </div>
        </div>

        {stale && <p role="alert">{t('birthdays.changed')}</p>}
        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" disabled={stale} onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
