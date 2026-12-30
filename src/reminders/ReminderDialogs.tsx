import { useState, type ReactNode } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { addDays, dayKey } from '../lib/dates';
import { nextCycle, nextWeekendYmd, noticeDeadline, validReminderDate, type ReminderItem } from '../lib/reminders';
import { appointmentLabel, dateLabel } from './wording';

export interface Outcome {
  dueDate?: string;
  termEnd?: string;
  ended?: boolean;
  /** a new contract: its data comes next */
  replaced?: boolean;
}
type Result = 'stays' | 'new' | 'ended';

function Foot({ onCancel, children }: { onCancel: () => void; children: ReactNode }) {
  return (
    <div className="rm-card-actions">
      <button type="button" className="btn" onClick={onCancel}>
        {t('common.cancel')}
      </button>
      {children}
    </div>
  );
}

/** Finishing always shows the next deadline first: a wrong date would only be noticed years later. */
export function DoneDialog({
  item,
  today,
  onFinish,
  onCancel,
}: {
  item: ReminderItem;
  today: Date;
  onFinish: (outcome: Outcome) => void;
  onCancel: () => void;
}) {
  const day = dayKey(today);
  const once = item.interval === 'once';
  const contract = !once && (!!item.termEnd || item.task === 'cancel' || item.task === 'compare');
  const [result, setResult] = useState<Result>('stays');
  const [next, setNext] = useState(() => {
    const cycle = nextCycle(item, today);
    return cycle.termEnd ?? cycle.dueDate;
  });
  const ended = once || result === 'ended';
  const known = validReminderDate(next);
  const deadline = known && item.termEnd ? noticeDeadline(next, item.notice) : next;
  const valid = ended || (known && deadline > day);
  return (
    <>
      <span>{t('reminders.wasDue', { date: dateLabel(item.dueDate) })}</span>
      {contract && (
        <OptionGroup<Result>
          label={t('reminders.outcomeLabel')}
          value={result}
          onChange={setResult}
          options={(['stays', 'new', 'ended'] as const).map((value) => ({ value, label: t(`reminders.outcomes.${value}`) }))}
        />
      )}
      {ended ? (
        <span>{t(once ? 'reminders.ends' : 'reminders.endedHint')}</span>
      ) : (
        <label className="field">
          {t(item.termEnd ? 'reminders.nextTermEnd' : 'reminders.nextDueLabel')}
          <input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
          <span className="small muted">
            {item.termEnd && known ? t('reminders.noticeBy', { date: dateLabel(deadline) }) : t('reminders.dateHint')}
          </span>
          {!valid && <span role="alert">{t('reminders.future')}</span>}
        </label>
      )}
      <Foot onCancel={onCancel}>
        <button
          type="button"
          className="btn primary"
          disabled={!valid}
          onClick={() =>
            onFinish(ended ? { ended: true } : { [item.termEnd ? 'termEnd' : 'dueDate']: next, replaced: contract && result === 'new' })
          }
        >
          {t('reminders.confirm')}
        </button>
      </Foot>
    </>
  );
}

export function AppointmentDialog({
  item,
  today,
  onSave,
  onCancel,
}: {
  item: ReminderItem;
  today: Date;
  onSave: (date?: string, time?: string) => void;
  onCancel: () => void;
}) {
  const day = dayKey(today);
  const [date, setDate] = useState(item.appointment ?? '');
  const [time, setTime] = useState(item.appointmentTime ?? '');
  const valid = validReminderDate(date) && date >= day;
  return (
    <>
      <span className="muted">{t('reminders.appointmentHint')}</span>
      <div className="rm-cost-row">
        <label className="field">
          {t('reminders.appointmentDate')}
          <input type="date" min={day} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          {t('reminders.appointmentTime')}
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {valid && date > item.dueDate && <span role="alert">{t('reminders.appointmentLate', { date: dateLabel(item.dueDate) })}</span>}
      <Foot onCancel={onCancel}>
        {item.appointment && (
          <button
            type="button"
            className="btn"
            aria-label={`${t('reminders.appointmentClear')}: ${appointmentLabel(item)}`}
            onClick={() => onSave()}
          >
            {t('reminders.appointmentClear')}
          </button>
        )}
        <button type="button" className="btn primary" disabled={!valid} onClick={() => onSave(date, time || undefined)}>
          {t('reminders.appointmentSave')}
        </button>
      </Foot>
    </>
  );
}

export function DeferDialog({
  item,
  today,
  onDefer,
  onCancel,
}: {
  item: ReminderItem;
  today: Date;
  onDefer: (until?: string) => void;
  onCancel: () => void;
}) {
  const day = dayKey(today);
  const paused = !!item.deferUntil && item.deferUntil > day;
  const tomorrow = dayKey(addDays(today, 1));
  const weekend = nextWeekendYmd(today);
  const [until, setUntil] = useState(paused ? item.deferUntil! : weekend);
  return (
    <>
      <span className="muted small">{t('reminders.deferHint', { date: dateLabel(item.dueDate) })}</span>
      <div className="rm-card-actions plain">
        <button type="button" className="btn" onClick={() => onDefer(tomorrow)}>
          {t('common.tomorrow')}
        </button>
        <button type="button" className="btn" onClick={() => onDefer(weekend)}>
          {t('reminders.deferWeekend')}
        </button>
      </div>
      <label className="field">
        {t('reminders.deferDateLabel')}
        <input type="date" min={tomorrow} value={until} onChange={(e) => setUntil(e.target.value)} />
      </label>
      {validReminderDate(until) && until > item.dueDate && (
        <span role="alert">{t('reminders.appointmentLate', { date: dateLabel(item.dueDate) })}</span>
      )}
      <Foot onCancel={onCancel}>
        {paused && (
          <button type="button" className="btn" onClick={() => onDefer()}>
            {t('reminders.deferClearBtn')}
          </button>
        )}
        <button type="button" className="btn primary" disabled={!validReminderDate(until) || until <= day} onClick={() => onDefer(until)}>
          {t('reminders.deferBtn')}
        </button>
      </Foot>
    </>
  );
}
