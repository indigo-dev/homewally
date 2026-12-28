import { useState } from 'react';
import { daysBetween, localTimeZone, parseYmd, toYmd, RECURRENCES, type LocalEvent, type Recurrence } from '../lib/localEvents';
import { newBirthday, type Birthday } from '../lib/birthdays';
import { addDays, fmt } from '../lib/dates';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { OptionGroup } from './OptionGroup';
import { ViewTabs } from './ViewTabs';
import { ConfirmDialog } from './ConfirmDialog';
import { Switch } from '../settings/controls';
import { t } from '../i18n';

export type EditorKind = 'event' | 'birthday' | 'schoolFree';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
export const FIVE_MIN_STEPS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

/** Splits an HH:MM string into zero-padded 24h hour and minute strings. */
export function splitHm(hm: string): { hour: string; minute: string } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  const h = m ? Math.min(23, Math.max(0, Number(m[1]))) : 9;
  const min = m ? Math.min(59, Math.max(0, Number(m[2]))) : 0;
  return { hour: String(h).padStart(2, '0'), minute: String(min).padStart(2, '0') };
}

/** Joins zero-padded hour and minute strings as HH:MM. */
export function formatHm(hour: string, minute: string): string {
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

/** Builds minute options in 5-minute increments, preserving any non-aligned existing minute value. */
export function minuteOptionsFor(minute: string): string[] {
  return FIVE_MIN_STEPS.includes(minute) ? FIVE_MIN_STEPS : [...FIVE_MIN_STEPS, minute].sort();
}

/** Adds 1 hour to an HH:MM string (clamped to 23:55 so it stays on 5-minute steps). */
function plusOneHour(hm: string): string {
  const [h, m] = hm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '10:00';
  const total = Math.min(23 * 60 + 55, h * 60 + m + 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  const { hour, minute } = splitHm(value);
  const minutes = minuteOptionsFor(minute);
  return (
    <div className="event-field">
      <span>{label}</span>
      <div className="event-time-select">
        <select aria-label={`${label} (HH)`} value={hour} onChange={(e) => onChange(formatHm(e.target.value, minute))}>
          {HOURS_24.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="event-time-sep" aria-hidden>
          :
        </span>
        <select aria-label={`${label} (MM)`} value={minute} onChange={(e) => onChange(formatHm(hour, e.target.value))}>
          {minutes.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function EventEditor({
  initial,
  initialKind,
  occurrence = false,
  stale = false,
  initialDate,
  isNew,
  onSave,
  onSaveBirthday,
  onDelete,
  onClose,
}: {
  initial: LocalEvent;
  occurrence?: boolean;
  stale?: boolean;
  /** initial tab when creating a new entry; defaults to 'schoolFree' for existing school-free events */
  initialKind?: EditorKind;
  /** reference Date used to prefill the birthday day/month when switching to the birthday tab */
  initialDate?: Date;
  isNew: boolean;
  onSave: (ev: LocalEvent) => void;
  onSaveBirthday?: (b: Birthday) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members, settings } = useStore();
  const schoolKids = members.filter((m) => m.timetable);
  const canEvent = settings.localCalendarEnabled && members.length > 0;
  const canBirthday = Boolean(onSaveBirthday);
  const canSchoolFree = canEvent && settings.schoolEnabled && schoolKids.length > 0;

  const [kind, setKind] = useState<EditorKind>(() => {
    if (initialKind) return initialKind;
    if (!isNew && initial.schoolFree) return 'schoolFree';
    if (canEvent) return 'event';
    return 'birthday';
  });

  // --- local event / school-free state
  const [title, setTitle] = useState(initial.title);
  const [date, setDate] = useState(initial.date);
  const [endDate, setEndDate] = useState(initial.endDate ?? initial.date);
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startTime, setStartTime] = useState(initial.startTime ?? '15:00');
  const [endTime, setEndTime] = useState(initial.endTime ?? plusOneHour(initial.startTime ?? '15:00'));
  const [timeZone, setTimeZone] = useState(initial.timeZone ?? localTimeZone());
  const [repeat, setRepeat] = useState<Recurrence>(initial.repeat);
  const [until, setUntil] = useState(initial.until ?? '');
  const [exdates, setExdates] = useState<string[]>(initial.exdates ?? []);
  const [newExdate, setNewExdate] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>(() => {
    const valid = initial.memberIds.filter((id) => members.some((m) => m.id === id));
    return valid.length ? valid : members.map((m) => m.id);
  });
  const [schoolKidIds, setSchoolKidIds] = useState<string[]>(() => {
    if (!isNew && initial.schoolFree) {
      const valid = initial.memberIds.filter((id) => schoolKids.some((k) => k.id === id));
      return valid.length ? valid : schoolKids.map((k) => k.id);
    }
    const valid = initial.memberIds.filter((id) => schoolKids.some((k) => k.id === id));
    return valid.length ? valid : schoolKids.map((k) => k.id);
  });
  const [location, setLocation] = useState(initial.location ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [busyOnly, setBusyOnly] = useState(Boolean(initial.busyOnly));

  // --- birthday state (shared in the same Modal so switching never flashes the backdrop)
  const [bdayBase] = useState<Birthday>(() => newBirthday(initialDate ?? new Date(`${initial.date}T00:00`)));
  const [bdayName, setBdayName] = useState('');
  const [bdayMonth, setBdayMonth] = useState(bdayBase.month);
  const [bdayDay, setBdayDay] = useState(bdayBase.day);
  const [bdayYear, setBdayYear] = useState('');
  const [bdayNotes, setBdayNotes] = useState('');

  const [askDelete, setAskDelete] = useState(false);

  const allSelected = members.length > 0 && memberIds.length === members.length;
  const allKidsSelected = schoolKids.length > 0 && schoolKidIds.length === schoolKids.length;

  const toggleMember = (id: string) => {
    setMemberIds((cur) => {
      if (cur.includes(id)) return cur.length > 1 ? cur.filter((x) => x !== id) : cur;
      return [...cur, id];
    });
  };

  const toggleAll = () => {
    if (allSelected && members.length > 0) setMemberIds([members[0].id]);
    else setMemberIds(members.map((m) => m.id));
  };

  const toggleSchoolKid = (id: string) => {
    setSchoolKidIds((cur) => {
      if (cur.includes(id)) return cur.length > 1 ? cur.filter((x) => x !== id) : cur;
      return [...cur, id];
    });
  };

  const toggleAllKids = () => {
    if (allKidsSelected && schoolKids.length > 0) setSchoolKidIds([schoolKids[0].id]);
    else setSchoolKidIds(schoolKids.map((k) => k.id));
  };

  const onStartChange = (next: string) => {
    setStartTime(next);
    if (endTime <= next) setEndTime(plusOneHour(next));
  };

  const onDateChange = (next: string) => {
    setDate(next);
    if (occurrence && next) {
      const span = initial.endDate ? daysBetween(parseYmd(initial.date), parseYmd(initial.endDate)) : 0;
      setEndDate(toYmd(addDays(parseYmd(next), span)));
    } else if (endDate < next) setEndDate(next);
  };

  const maxBdayDay = MAX_DAYS[bdayMonth - 1] ?? 31;
  const clampedBdayDay = Math.min(bdayDay, maxBdayDay);
  const onBdayMonthChange = (nextMonth: number) => {
    setBdayMonth(nextMonth);
    const limit = MAX_DAYS[nextMonth - 1] ?? 31;
    if (bdayDay > limit) setBdayDay(limit);
  };
  const parsedBdayYear = bdayYear.trim() ? Number(bdayYear.trim()) : undefined;
  const bdayYearValid =
    parsedBdayYear === undefined || (Number.isInteger(parsedBdayYear) && parsedBdayYear >= 1900 && parsedBdayYear <= 2100);

  const canSave =
    kind === 'birthday'
      ? bdayName.trim().length > 0 && bdayYearValid
      : kind === 'schoolFree'
        ? title.trim().length > 0 && !!date && schoolKidIds.length > 0
        : title.trim().length > 0 && !!date && memberIds.length > 0;

  const save = () => {
    if (!canSave || stale) return;
    if (kind === 'birthday' && onSaveBirthday) {
      onSaveBirthday({
        ...bdayBase,
        name: bdayName.trim(),
        month: bdayMonth,
        day: clampedBdayDay,
        year: parsedBdayYear,
        notes: bdayNotes.trim() || undefined,
      });
      return;
    }
    const trimmedTitle = title.trim();
    const trimmedNotes = notes.trim();
    if (kind === 'schoolFree') {
      onSave({
        ...initial,
        title: trimmedTitle,
        date,
        endDate: endDate > date ? endDate : undefined,
        allDay: true,
        startTime: undefined,
        endTime: undefined,
        repeat: 'none',
        memberIds: schoolKidIds,
        schoolFree: true,
        location: undefined,
        notes: trimmedNotes || undefined,
      });
      return;
    }
    const trimmedLoc = location.trim();
    onSave({
      ...initial,
      title: trimmedTitle,
      date,
      endDate: allDay && endDate > date ? endDate : undefined,
      allDay,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime > startTime ? endTime : plusOneHour(startTime),
      timeZone: allDay ? undefined : timeZone || localTimeZone(),
      repeat,
      until: repeat !== 'none' && until && until >= date ? until : undefined,
      exdates: repeat !== 'none' && exdates.length ? [...new Set(exdates)].sort() : undefined,
      overrides: repeat !== 'none' ? initial.overrides : undefined,
      memberIds,
      schoolFree: undefined,
      busyOnly: busyOnly || undefined,
      location: trimmedLoc || undefined,
      notes: trimmedNotes || undefined,
    });
  };

  const series = !isNew && initial.repeat !== 'none';
  const heading = occurrence
    ? t('calendar.local.editOccurrence')
    : series
      ? t('calendar.local.editSeries')
      : kind === 'birthday'
        ? t('calendar.birthdays.newTitle')
        : kind === 'schoolFree'
          ? isNew
            ? t('calendar.local.newSchoolFreeTitle')
            : t('calendar.local.editSchoolFreeTitle')
          : isNew
            ? t('calendar.local.newTitle')
            : t('calendar.local.editTitle');

  const tabs: { id: EditorKind; label: string }[] = [
    ...(canEvent ? [{ id: 'event' as const, label: t('calendar.local.kindEvent') }] : []),
    ...(canBirthday ? [{ id: 'birthday' as const, label: `🎂 ${t('calendar.birthdays.kindBirthday')}` }] : []),
    ...(canSchoolFree ? [{ id: 'schoolFree' as const, label: `🎒 ${t('calendar.local.kindSchoolFree')}` }] : []),
  ];

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t(series ? 'calendar.local.deleteSeries' : occurrence ? 'calendar.local.deleteOccurrence' : 'calendar.local.deleteOneTitle')}
        confirmLabel={t(series ? 'calendar.local.deleteSeries' : occurrence ? 'calendar.local.deleteOccurrence' : 'common.delete')}
        confirmDisabled={stale}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>
          {stale
            ? t('calendar.local.changed')
            : t(series ? 'calendar.local.seriesWarning' : 'calendar.local.deleteOneConfirm', { title: initial.title })}
        </p>
        {occurrence && <p>{fmt(parseYmd(initial.date), { dateStyle: 'full' })}</p>}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={heading}>
      <div className="modal event-editor">
        <div className="event-editor-head">
          <h2>{heading}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        {isNew && tabs.length > 1 && (
          <ViewTabs
            className="vtabs event-kind-switch"
            ariaLabel={heading}
            value={kind}
            onChange={setKind}
            options={tabs.map((tab) => ({ id: tab.id, label: tab.label }))}
          />
        )}

        {kind === 'birthday' && (
          <div className="event-editor-body" key="birthday">
            <label className="event-field">
              <span>{t('calendar.birthdays.nameLabel')}</span>
              <input
                type="text"
                value={bdayName}
                onChange={(e) => setBdayName(e.target.value)}
                placeholder={t('calendar.birthdays.namePlaceholder')}
                autoFocus={isNew}
              />
            </label>

            <div className="event-editor-grid bday-dates">
              <label className="event-field">
                <span>{t('calendar.birthdays.dayLabel')}</span>
                <select value={clampedBdayDay} onChange={(e) => setBdayDay(Number(e.target.value))}>
                  {Array.from({ length: maxBdayDay }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}.
                    </option>
                  ))}
                </select>
              </label>
              <label className="event-field">
                <span>{t('calendar.birthdays.monthLabel')}</span>
                <select value={bdayMonth} onChange={(e) => onBdayMonthChange(Number(e.target.value))}>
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
                  value={bdayYear}
                  onChange={(e) => setBdayYear(e.target.value)}
                  placeholder={t('calendar.birthdays.yearPlaceholder')}
                />
              </label>
            </div>

            <label className="event-field">
              <span>{t('calendar.local.notesLabel')}</span>
              <textarea
                rows={2}
                value={bdayNotes}
                onChange={(e) => setBdayNotes(e.target.value)}
                placeholder={t('calendar.birthdays.notesPlaceholder')}
              />
            </label>

            <p className="muted small event-editor-note">{t('calendar.birthdays.localOnlyNote')}</p>
          </div>
        )}

        {kind === 'schoolFree' && (
          <div className="event-editor-body" key="schoolFree">
            <label className="event-field">
              <span>{t('calendar.local.schoolFreeTitleLabel')}</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('calendar.local.schoolFreePlaceholder')}
                autoFocus={isNew}
              />
            </label>

            <div className="event-field">
              <span>{t('calendar.local.schoolFreeKidsLabel')}</span>
              <div className="event-editor-members">
                {schoolKids.length > 1 && (
                  <button
                    type="button"
                    className={`chip all ${allKidsSelected ? 'on' : ''}`}
                    aria-pressed={allKidsSelected}
                    onClick={toggleAllKids}
                  >
                    {t('common.all')}
                  </button>
                )}
                {schoolKids.map((m) => {
                  const on = schoolKidIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 20%, var(--surface))` : undefined,
                      }}
                      aria-pressed={on}
                      onClick={() => toggleSchoolKid(m.id)}
                    >
                      <Avatar member={m} size={24} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="event-editor-grid">
              <label className="event-field">
                <span>{t('calendar.local.startDate')}</span>
                <input type="date" value={date} onChange={(e) => onDateChange(e.target.value)} />
              </label>
              <label className="event-field">
                <span>{t('calendar.local.endDate')}</span>
                <input type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
              </label>
            </div>

            <label className="event-field">
              <span>{t('calendar.local.notesLabel')}</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('calendar.local.notesPlaceholder')}
              />
            </label>

            <p className="muted small event-editor-note">{t('calendar.local.schoolFreeHint')}</p>
          </div>
        )}

        {kind === 'event' && (
          <div className="event-editor-body" key="event">
            <label className="event-field">
              <span>{t('calendar.local.titleLabel')}</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('calendar.local.titlePlaceholder')}
                autoFocus={isNew}
              />
            </label>

            <div className="event-field">
              <span>{t('calendar.local.whoLabel')}</span>
              <div className="event-editor-members">
                {members.length > 1 && (
                  <button type="button" className={`chip all ${allSelected ? 'on' : ''}`} aria-pressed={allSelected} onClick={toggleAll}>
                    {t('common.all')}
                  </button>
                )}
                {members.map((m) => {
                  const on = memberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 20%, var(--surface))` : undefined,
                      }}
                      aria-pressed={on}
                      onClick={() => toggleMember(m.id)}
                    >
                      <Avatar member={m} size={24} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {!occurrence && (
              <div className="event-editor-row">
                <span>{t('common.allDay')}</span>
                <Switch checked={allDay} onChange={setAllDay} label={t('common.allDay')} />
              </div>
            )}

            {allDay ? (
              <div className="event-editor-grid">
                <label className="event-field">
                  <span>{t('calendar.local.startDate')}</span>
                  <input type="date" value={date} onChange={(e) => onDateChange(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('calendar.local.endDate')}</span>
                  <input type="date" value={endDate} min={date} disabled={occurrence} onChange={(e) => setEndDate(e.target.value)} />
                </label>
              </div>
            ) : (
              <div className="event-editor-grid timed">
                <label className="event-field">
                  <span>{t('calendar.local.dateLabel')}</span>
                  <input type="date" value={date} onChange={(e) => onDateChange(e.target.value)} />
                </label>
                <TimeSelect label={t('calendar.local.fromTime')} value={startTime} onChange={onStartChange} />
                <TimeSelect label={t('calendar.local.toTime')} value={endTime} onChange={setEndTime} />
              </div>
            )}

            {!occurrence && (
              <div className="event-field">
                <span>{t('calendar.local.repeatLabel')}</span>
                <OptionGroup
                  size="default"
                  className="event-repeat"
                  label={t('calendar.local.repeatLabel')}
                  value={repeat}
                  onChange={setRepeat}
                  options={RECURRENCES.map((r) => ({ value: r, label: t(`calendar.local.repeat.${r}`) }))}
                />
              </div>
            )}

            {repeat !== 'none' && (
              <div className="event-editor-grid">
                <label className="event-field">
                  <span>{t('calendar.local.untilLabel')}</span>
                  <input type="date" value={until} min={date} onChange={(e) => setUntil(e.target.value)} />
                </label>
                <div className="event-field">
                  <span>{t('calendar.local.skipDateLabel')}</span>
                  <div className="event-time-select">
                    <input type="date" value={newExdate} min={date} onChange={(e) => setNewExdate(e.target.value)} />
                    <button
                      type="button"
                      className="btn small"
                      disabled={!newExdate || exdates.includes(newExdate)}
                      onClick={() => {
                        if (newExdate && !exdates.includes(newExdate)) {
                          setExdates([...exdates, newExdate].sort());
                          setNewExdate('');
                        }
                      }}
                    >
                      {t('calendar.local.skipDateAdd')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {repeat !== 'none' && exdates.length > 0 && (
              <div className="event-editor-members">
                {exdates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="chip"
                    title={t('calendar.local.skipDateRemove')}
                    onClick={() => setExdates(exdates.filter((x) => x !== d))}
                  >
                    {d} ✕
                  </button>
                ))}
              </div>
            )}

            {!allDay && (
              <details open={timeZone !== localTimeZone()}>
                <summary className="muted small">{`${t('calendar.local.timeZoneLabel')}: ${timeZone}`}</summary>
                <label className="event-field" style={{ marginTop: 6 }}>
                  <select
                    aria-label={t('calendar.local.timeZoneLabel')}
                    value={timeZone}
                    disabled={occurrence}
                    onChange={(e) => setTimeZone(e.target.value)}
                  >
                    {[
                      ...new Set([
                        localTimeZone(),
                        timeZone,
                        'Europe/Berlin',
                        'Europe/Vienna',
                        'Europe/Zurich',
                        'Europe/London',
                        'America/New_York',
                        'UTC',
                      ]),
                    ].map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>
              </details>
            )}

            {!occurrence && (
              <div className="event-editor-row">
                <span>{t('calendar.local.busyOnlyLabel')}</span>
                <Switch checked={busyOnly} onChange={setBusyOnly} label={t('calendar.local.busyOnlyLabel')} />
              </div>
            )}

            <label className="event-field">
              <span>{t('calendar.local.locationLabel')}</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t('calendar.local.locationPlaceholder')}
              />
            </label>

            <label className="event-field">
              <span>{t('calendar.local.notesLabel')}</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('calendar.local.notesPlaceholder')}
              />
            </label>

            <p className="muted small event-editor-note">{t('calendar.local.localOnlyNote')}</p>
          </div>
        )}

        {stale && <p role="alert">{t('calendar.local.changed')}</p>}
        <div className="modal-actions event-editor-actions">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" disabled={stale} onClick={() => setAskDelete(true)}>
              {t(series ? 'calendar.local.deleteSeries' : occurrence ? 'calendar.local.deleteOccurrence' : 'common.delete')}
            </button>
          )}
          <span className="board-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave || stale} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
