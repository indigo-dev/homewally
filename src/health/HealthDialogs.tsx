import { useState, type FormEvent, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { addDays, dayKey } from '../lib/dates';
import { parseHealthYmd, type HealthAllergy, type HealthDatePrecision, type HealthProfile } from '../lib/health';
import { nextAfter, type CareItem } from '../lib/healthCare';
import type { Member } from '../types';
import { careIcon, monthLabel, phoneOf } from './wording';

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal onClose={onClose} label={title}>
      <div className="modal hlth-sheet">
        <div className="hlth-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </Modal>
  );
}

export interface Booking {
  date: string;
  time?: string;
  doctor?: string;
  careIds: string[];
}

/** "Termin machen": day, time, practice. Whatever else is due at the same practice can come along. */
export function BookDialog({
  item,
  member,
  others,
  today,
  onSave,
  onClose,
}: {
  item: CareItem;
  member: Member;
  others: readonly CareItem[];
  today: Date;
  onSave: (booking: Booking) => void;
  onClose: () => void;
}) {
  const known = item.appointment;
  const source = known ?? item.checkup;
  const [date, setDate] = useState(known?.date ?? dayKey(addDays(today, 7)));
  const [time, setTime] = useState(known?.time ?? '');
  const [doctor, setDoctor] = useState(source?.doctor ?? '');
  const [along, setAlong] = useState<ReadonlySet<string>>(new Set());
  const phone = phoneOf(source?.phone ?? item.checkup?.phone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!date) return;
    onSave({ date, time: time || undefined, doctor: doctor.trim() || undefined, careIds: [item.id, ...along] });
  };
  return (
    <Sheet title={known ? t('health.changeAppointment') : t('health.step.due')} onClose={onClose}>
      <form className="hlth-sheet-form" onSubmit={submit}>
        <p className="hlth-sheet-who">
          <Avatar member={member} size={36} ring={false} />
          <strong>{known?.title ?? item.title}</strong>
          {phone && (
            <a className="btn" href={phone}>
              {t('health.callPractice')}
            </a>
          )}
        </p>
        <div className="hlth-sheet-two">
          <label className="event-field">
            <span>{t('calendar.local.dateLabel')}</span>
            <input type="date" value={date} min={known ? undefined : dayKey(today)} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="event-field">
            <span>{t('health.timeOptionalLabel')}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label className="event-field">
          <span>{t('health.doctorLabel')}</span>
          <input type="text" value={doctor} maxLength={100} onChange={(e) => setDoctor(e.target.value)} />
        </label>
        {!known && others.length > 0 && (
          <div className="event-field">
            <span>{t('health.comeAlong')}</span>
            <div className="chip-row">
              {others.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`chip ${along.has(o.id) ? 'on tinted' : 'off'}`}
                  aria-pressed={along.has(o.id)}
                  onClick={() => {
                    const next = new Set(along);
                    if (!next.delete(o.id)) next.add(o.id);
                    setAlong(next);
                  }}
                >
                  {careIcon(o)} {o.title}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!date}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** When was it? The day, or just the year from an old booklet. Shows at once when it is due again. */
export function VisitDialog({
  item,
  today,
  onSave,
  onClose,
}: {
  item: CareItem;
  today: Date;
  onSave: (date: Date, precision?: 'year') => void;
  onClose: () => void;
}) {
  const [precision, setPrecision] = useState<HealthDatePrecision>('day');
  const [date, setDate] = useState(dayKey(today));
  const [year, setYear] = useState(String(today.getFullYear()));
  const vaccine = item.icon === 'vaccine';
  const y = Number(year);
  const valid = precision === 'day' ? Boolean(date) && date <= dayKey(today) : y >= 1920 && y <= today.getFullYear();
  const day = valid ? parseHealthYmd(precision === 'day' ? date : `${y}-01-01`) : undefined;
  const older = day && item.last && dayKey(day) < item.last.date;
  const next = day && !older ? nextAfter(item, day) : undefined;
  return (
    <Sheet title={vaccine ? t('health.whenVaccinated') : t('health.whenVisited')} onClose={onClose}>
      <form
        className="hlth-sheet-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (day) onSave(day, precision === 'year' ? 'year' : undefined);
        }}
      >
        <p className="hlth-sheet-who">
          <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
            {careIcon(item)}
          </span>
          <strong>{item.title}</strong>
        </p>
        <OptionGroup<HealthDatePrecision>
          size="default"
          label={t('health.whenVisited')}
          value={precision}
          onChange={setPrecision}
          options={[
            { value: 'day', label: t('health.dateExact') },
            { value: 'year', label: t('health.dateYearOnly') },
          ]}
        />
        {precision === 'day' ? (
          <input
            type="date"
            aria-label={t('health.dateExact')}
            max={dayKey(today)}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        ) : (
          <input
            type="number"
            aria-label={t('health.dateYearOnly')}
            min={1920}
            max={today.getFullYear()}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            required
          />
        )}
        <p className="hlth-sheet-next" aria-live="polite">
          {older ? t('health.goesToHistory') : next ? t('health.nextTime', { date: monthLabel(next) }) : ''}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export type HealthAdd = 'checkup' | 'vaccine' | 'appointment' | 'allergy' | 'condition' | 'profile';
const ADD_ICON: Record<HealthAdd, string> = {
  checkup: '🛡️',
  vaccine: '💉',
  appointment: '📅',
  allergy: '🌼',
  condition: '📋',
  profile: '🩸',
};

export function AddDialog({
  kinds,
  onPick,
  onClose,
}: {
  kinds: readonly HealthAdd[];
  onPick: (kind: HealthAdd) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={t('health.add.title')} onClose={onClose}>
      <div className="hlth-add-grid">
        {kinds.map((kind) => (
          <button key={kind} type="button" className="hlth-row" onClick={() => onPick(kind)}>
            <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
              {ADD_ICON[kind]}
            </span>
            <span className="hlth-row-text">
              <strong>{t(`health.add.${kind}`)}</strong>
              <span className="muted small">{t(`health.add.${kind}Hint`)}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** What somebody released for an emergency, large enough to be read out on the phone. Nothing else of the record. */
export function EmergencyDialog({
  member,
  profile,
  allergies,
  onClose,
}: {
  member: Member;
  profile: HealthProfile;
  allergies: readonly HealthAllergy[];
  onClose: () => void;
}) {
  return (
    <Sheet title={t('health.emergency.of', { name: member.name })} onClose={onClose}>
      <div className="hlth-emergency">
        <div className="hlth-blood-line">
          <Avatar member={member} size={52} ring={false} />
          <div>
            <span className="muted small">{t('health.bloodTypeLabel')}</span>
            <strong className="hlth-blood">{profile.bloodType ?? t('health.emergency.unknown')}</strong>
          </div>
        </div>
        <div className="hlth-fact">
          <div className="hlth-row-text">
            <span className="muted small">{t('health.allergiesTitle')}</span>
            {allergies.length === 0 && <strong>{t('health.emergency.noAllergies')}</strong>}
            {allergies.map((a) => (
              <strong key={a.id}>
                {a.name}
                {a.severity === 'severe' && <span className="hlth-severe"> · {t('health.severities.severe')}</span>}
                {a.reaction && <span className="muted small"> · {a.reaction}</span>}
              </strong>
            ))}
          </div>
        </div>
        <Contact label={t('health.gpNameLabel')} name={profile.gpName} phone={profile.gpPhone} />
        <Contact label={t('health.emergencyContactLabel')} name={profile.emergencyContact} phone={profile.emergencyContact} />
      </div>
    </Sheet>
  );
}

export function Contact({ label, name, phone, icon }: { label: string; name?: string; phone?: string; icon?: string }) {
  if (!name && !phone) return null;
  const href = phoneOf(phone);
  return (
    <div className="hlth-fact">
      {icon && (
        <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
          {icon}
        </span>
      )}
      <div className="hlth-row-text">
        <strong>{name ?? phone}</strong>
        <span className="muted small">{label}</span>
      </div>
      {href && (
        <a className="btn" href={href} aria-label={`${t('health.call')}: ${name ?? phone}`}>
          {t('health.call')}
        </a>
      )}
    </div>
  );
}
