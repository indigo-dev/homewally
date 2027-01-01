import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t, useLanguage } from '../i18n';
import { dayKey, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import type { CareItem } from '../lib/healthCare';
import { Row, Switch } from '../settings/controls';
import { careIcon } from './wording';
import {
  ALLERGY_SEVERITIES,
  BLOOD_TYPES,
  CHECKUP_PRESETS,
  DOCTOR_SPECIALTIES,
  SPECIALTY_ICON,
  VACCINE_PRESETS,
  addHealthMonths,
  parseHealthYmd,
  startsShared,
  vaccineStartsShared,
  type AllergySeverity,
  type BloodType,
  type DoctorSpecialty,
  type HealthAllergy,
  type HealthAppointment,
  type HealthCheckup,
  type HealthCondition,
  type HealthDatePrecision,
  type HealthProfile,
  type HealthVaccine,
} from '../lib/health';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';

function MemberPickerField({ members, value, onChange }: { members: readonly Member[]; value: string; onChange: (id: string) => void }) {
  if (members.length <= 1) return null;
  return (
    <div className="event-field">
      <span>{t('health.personLabel')}</span>
      <div className="chip-row">
        {members.map((m) => {
          const on = value === m.id;
          return (
            <button
              key={m.id}
              type="button"
              className={`chip small ${on ? 'on' : 'off'}`}
              style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
              onClick={() => onChange(m.id)}
            >
              <Avatar member={m} size={22} ring={false} />
              <span>{m.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Follows the usual choice for this kind of entry until the person decides. */
function SharedRow({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="hlth-shared">
      <Row label={t('health.sharedLabel')} hint={checked ? t('health.sharedOn') : t('health.sharedOff')}>
        <Switch checked={checked} onChange={onChange} label={t('health.sharedLabel')} />
      </Row>
    </div>
  );
}

export function HealthProfileEditor({
  member,
  initial,
  onSave,
  onClose,
}: {
  member: Member;
  initial?: HealthProfile;
  onSave: (p: HealthProfile) => void;
  onClose: () => void;
}) {
  const [bloodType, setBloodType] = useState<BloodType | ''>(initial?.bloodType ?? '');
  const [insurance, setInsurance] = useState(initial?.insurance ?? '');
  const [insuranceNumber, setInsuranceNumber] = useState(initial?.insuranceNumber ?? '');
  const [gpName, setGpName] = useState(initial?.gpName ?? '');
  const [gpPhone, setGpPhone] = useState(initial?.gpPhone ?? '');
  const [emergencyContact, setEmergencyContact] = useState(initial?.emergencyContact ?? '');
  const [organDonor, setOrganDonor] = useState<'yes' | 'no' | 'unset'>(initial?.organDonor ?? 'unset');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      memberId: member.id,
      ...(bloodType ? { bloodType } : {}),
      ...(insurance.trim() ? { insurance: insurance.trim() } : {}),
      ...(insuranceNumber.trim() ? { insuranceNumber: insuranceNumber.trim() } : {}),
      ...(gpName.trim() ? { gpName: gpName.trim() } : {}),
      ...(gpPhone.trim() ? { gpPhone: gpPhone.trim() } : {}),
      ...(emergencyContact.trim() ? { emergencyContact: emergencyContact.trim() } : {}),
      ...(organDonor !== 'unset' ? { organDonor } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(initial?.emergencyOpen ? { emergencyOpen: true } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('health.editProfileTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2 className="hlth-editor-title">
            <Avatar member={member} size={30} ring={false} />
            <span>{member.name}</span>
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-field">
            <span>{t('health.bloodTypeLabel')}</span>
            <div className="hlth-blood-grid" role="radiogroup" aria-label={t('health.bloodTypeLabel')}>
              <button
                type="button"
                role="radio"
                aria-checked={bloodType === ''}
                className={`chip small ${bloodType === '' ? 'on tinted' : 'off'}`}
                onClick={() => setBloodType('')}
              >
                –
              </button>
              {BLOOD_TYPES.map((bt) => (
                <button
                  key={bt}
                  type="button"
                  role="radio"
                  aria-checked={bloodType === bt}
                  className={`chip small ${bloodType === bt ? 'on tinted' : 'off'}`}
                  onClick={() => {
                    haptic('tap');
                    setBloodType(bt);
                  }}
                >
                  {bt}
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.insuranceLabel')}</span>
              <input type="text" value={insurance} onChange={(e) => setInsurance(e.target.value)} placeholder="TK / AOK / Barmer …" />
            </label>
            <label className="event-field">
              <span>{t('health.insuranceNumLabel')}</span>
              <input type="text" value={insuranceNumber} onChange={(e) => setInsuranceNumber(e.target.value)} placeholder="A123456789" />
            </label>
          </div>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.gpNameLabel')}</span>
              <input type="text" value={gpName} onChange={(e) => setGpName(e.target.value)} placeholder={t('health.gpPlaceholder')} />
            </label>
            <label className="event-field">
              <span>{t('health.gpPhoneLabel')}</span>
              <input type="tel" value={gpPhone} onChange={(e) => setGpPhone(e.target.value)} placeholder="030 …" />
            </label>
          </div>

          <label className="event-field">
            <span>{t('health.emergencyContactLabel')}</span>
            <input
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder={t('health.emergencyPlaceholder')}
            />
          </label>

          <div className="event-field">
            <span>{t('health.organDonorLabel')}</span>
            <OptionGroup<'unset' | 'yes' | 'no'>
              size="default"
              label={t('health.organDonorLabel')}
              value={organDonor}
              onChange={setOrganDonor}
              options={(['unset', 'yes', 'no'] as const).map((opt) => ({ value: opt, label: t(`health.organDonor.${opt}`) }))}
            />
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>

        <div className="event-editor-foot">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary">
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function VaccineEditor({
  initial,
  isNew,
  members,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthVaccine, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
  today: Date;
  onSave: (draft: Omit<HealthVaccine, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const [memberId, setMemberId] = useState(initial.memberId);
  const [name, setName] = useState(initial.name);
  const [datePrecision, setDatePrecision] = useState<'day' | 'year'>(initial.datePrecision === 'year' ? 'year' : 'day');
  const [lastDate, setLastDate] = useState(initial.lastDate || dayKey(startOfDay(today)));
  const [lastYear, setLastYear] = useState(() => (initial.lastDate ? initial.lastDate.slice(0, 4) : String(today.getFullYear())));
  const [scheduled, setScheduled] = useState(!!initial.validUntil);
  const [boosterYears, setBoosterYears] = useState(initial.boosterYears ?? 0);
  const [validUntil, setValidUntil] = useState(initial.validUntil ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [shared, setShared] = useState(initial.shared);
  const isShared = shared ?? (isNew && vaccineStartsShared(name.trim()));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const applyPreset = (p: (typeof VACCINE_PRESETS)[number]) => {
    haptic('tap');
    setName(lang === 'de' ? p.de : p.en);
    setScheduled(!!p.boosterYears);
    setBoosterYears(p.boosterYears ?? 0);
    setValidUntil(p.boosterYears && lastDate ? dayKey(addHealthMonths(parseHealthYmd(lastDate), p.boosterYears * 12)) : '');
  };

  const handleLastDateChange = (nextDate: string) => {
    setLastDate(nextDate);
    if (boosterYears > 0 && nextDate) {
      setValidUntil(dayKey(addHealthMonths(parseHealthYmd(nextDate), boosterYears * 12)));
    }
  };

  const handleBoosterYearsChange = (yrs: number) => {
    setBoosterYears(yrs);
    setValidUntil(yrs > 0 && lastDate ? dayKey(addHealthMonths(parseHealthYmd(lastDate), yrs * 12)) : '');
  };

  const effectiveLastDate = datePrecision === 'year' && /^\d{4}$/.test(lastYear.trim()) ? `${lastYear.trim()}-01-01` : lastDate;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !memberId || !effectiveLastDate) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      name: name.trim(),
      lastDate: effectiveLastDate,
      ...(isNew || shared !== undefined ? { shared: isShared } : {}),
      ...(datePrecision === 'year' ? { datePrecision: 'year' as const } : {}),
      ...(scheduled && validUntil ? { validUntil, ...(boosterYears ? { boosterYears } : {}) } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  const title = isNew ? t('health.addVaccineTitle') : t('health.editVaccineTitle');
  if (confirmDelete && initial.id) {
    return (
      <ConfirmDialog
        title={name || title}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        <p>{t('health.confirmDeleteEntry', { name: name || title })}</p>
      </ConfirmDialog>
    );
  }
  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>💉 {title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <MemberPickerField members={members} value={memberId} onChange={setMemberId} />

          {isNew && (
            <div className="event-field">
              <span>{t('health.presetsLabel')}</span>
              <div className="chip-row">
                {VACCINE_PRESETS.map((p) => {
                  const label = lang === 'de' ? p.de : p.en;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip small ${name === label ? 'on tinted' : 'off'}`}
                      onClick={() => applyPreset(p)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('health.vaccineNameLabel')}</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus={isNew} />
          </label>

          <div className="field-row">
            <div className="event-field">
              <span>{t('health.vaccineLastDateLabel')}</span>
              <OptionGroup<'day' | 'year'>
                size="small"
                label={t('health.vaccineLastDateLabel')}
                value={datePrecision}
                onChange={setDatePrecision}
                options={[
                  { value: 'day', label: t('health.dateExact') },
                  { value: 'year', label: t('health.dateYearOnly') },
                ]}
              />
              {datePrecision === 'year' ? (
                <input
                  type="number"
                  min={1930}
                  max={today.getFullYear()}
                  value={lastYear}
                  onChange={(e) => {
                    const y = e.target.value;
                    setLastYear(y);
                    if (/^\d{4}$/.test(y) && boosterYears > 0) {
                      setValidUntil(dayKey(addHealthMonths(parseHealthYmd(`${y}-01-01`), boosterYears * 12)));
                    }
                  }}
                  required
                />
              ) : (
                <input type="date" max={dayKey(today)} value={lastDate} onChange={(e) => handleLastDateChange(e.target.value)} required />
              )}
            </div>
            <div className="event-field">
              <span>{t('health.vaccineValidityLabel')}</span>
              <OptionGroup<'scheduled' | 'none'>
                size="default"
                label={t('health.vaccineValidityLabel')}
                value={scheduled ? 'scheduled' : 'none'}
                onChange={(v) => setScheduled(v === 'scheduled')}
                options={[
                  { value: 'scheduled', label: t('health.vaccineExpiring') },
                  { value: 'none', label: t('health.noReminder') },
                ]}
              />
            </div>
          </div>

          {scheduled && (
            <div className="field-row">
              <label className="event-field">
                <span>{t('health.boosterYearsLabel')}</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={boosterYears || ''}
                  onChange={(e) => handleBoosterYearsChange(Number(e.target.value))}
                />
              </label>
              <label className="event-field">
                <span>{t('health.validUntilLabel')}</span>
                <input type="date" min={lastDate} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} required />
              </label>
            </div>
          )}

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('health.vaccineNotePlaceholder')} />
          </label>
          <SharedRow checked={isShared} onChange={setShared} />
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AllergyEditor({
  initial,
  isNew,
  members,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthAllergy, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
  onSave: (draft: Omit<HealthAllergy, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [memberId, setMemberId] = useState(initial.memberId);
  const [name, setName] = useState(initial.name);
  const [kind, setKind] = useState<'allergy' | 'intolerance'>(initial.kind);
  const [severity, setSeverity] = useState<AllergySeverity>(initial.severity);
  const [reaction, setReaction] = useState(initial.reaction ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !memberId) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      name: name.trim(),
      kind,
      severity,
      ...(reaction.trim() ? { reaction: reaction.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  if (confirmDelete && initial.id) {
    return (
      <ConfirmDialog
        title={name || t('health.editAllergyTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        <p>{t('health.confirmDeleteEntry', { name: name || t('health.editAllergyTitle') })}</p>
      </ConfirmDialog>
    );
  }

  return (
    <Modal onClose={onClose} label={isNew ? t('health.addAllergyTitle') : t('health.editAllergyTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>⚠️ {isNew ? t('health.addAllergyTitle') : t('health.editAllergyTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <MemberPickerField members={members} value={memberId} onChange={setMemberId} />

          <div className="event-field">
            <span>{t('health.allergyKindLabel')}</span>
            <OptionGroup<'allergy' | 'intolerance'>
              size="default"
              label={t('health.allergyKindLabel')}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'allergy', label: t('health.kindAllergy') },
                { value: 'intolerance', label: t('health.kindIntolerance') },
              ]}
            />
          </div>

          <label className="event-field">
            <span>{t('health.allergyNameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('health.allergyPlaceholder')}
              required
              autoFocus={isNew}
            />
          </label>

          <div className="event-field">
            <span>{t('health.severityLabel')}</span>
            <OptionGroup<AllergySeverity>
              size="default"
              label={t('health.severityLabel')}
              value={severity}
              onChange={setSeverity}
              options={ALLERGY_SEVERITIES.map((sev) => ({ value: sev, label: t(`health.severities.${sev}`) }))}
            />
          </div>

          <label className="event-field">
            <span>{t('health.reactionLabel')}</span>
            <input
              type="text"
              value={reaction}
              onChange={(e) => setReaction(e.target.value)}
              placeholder={t('health.reactionPlaceholder')}
            />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ConditionEditor({
  initial,
  isNew,
  members,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthCondition, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
  onSave: (draft: Omit<HealthCondition, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [memberId, setMemberId] = useState(initial.memberId);
  const [name, setName] = useState(initial.name);
  const [sinceYear, setSinceYear] = useState(initial.sinceYear ?? '');
  const [doctor, setDoctor] = useState(initial.doctor ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !memberId) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      name: name.trim(),
      ...(sinceYear.trim() ? { sinceYear: sinceYear.trim() } : {}),
      ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  if (confirmDelete && initial.id) {
    return (
      <ConfirmDialog
        title={name || t('health.editConditionTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        <p>{t('health.confirmDeleteEntry', { name: name || t('health.editConditionTitle') })}</p>
      </ConfirmDialog>
    );
  }

  return (
    <Modal onClose={onClose} label={isNew ? t('health.addConditionTitle') : t('health.editConditionTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>🩺 {isNew ? t('health.addConditionTitle') : t('health.editConditionTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <MemberPickerField members={members} value={memberId} onChange={setMemberId} />

          <label className="event-field">
            <span>{t('health.conditionNameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('health.conditionPlaceholder')}
              required
              autoFocus={isNew}
            />
          </label>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.sinceYearLabel')}</span>
              <input type="text" value={sinceYear} onChange={(e) => setSinceYear(e.target.value)} placeholder="2019" />
            </label>
            <label className="event-field">
              <span>{t('health.doctorLabel')}</span>
              <input type="text" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </label>
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CheckupEditor({
  initial,
  isNew,
  members,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthCheckup, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
  today: Date;
  onSave: (draft: Omit<HealthCheckup, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const [memberId, setMemberId] = useState(initial.memberId);
  const [title, setTitle] = useState(initial.title);
  const [specialty, setSpecialty] = useState<DoctorSpecialty>(initial.specialty);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [intervalMonths, setIntervalMonths] = useState(initial.intervalMonths);
  const [doctor, setDoctor] = useState(initial.doctor ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [shared, setShared] = useState(initial.shared);
  const isShared = shared ?? (isNew && startsShared(specialty));
  const [lastKind, setLastKind] = useState<HealthDatePrecision | 'unknown'>('unknown');
  const [lastDay, setLastDay] = useState('');
  const [lastYear, setLastYear] = useState(String(today.getFullYear() - 1));
  const lastDate =
    lastKind === 'day'
      ? lastDay
      : lastKind === 'year' && /^\d{4}$/.test(lastYear) && Number(lastYear) <= today.getFullYear()
        ? `${lastYear}-01-01`
        : '';
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** The next date counts on from the last visit, as long as nobody chose another one. */
  const follow = (last: string, months: number) => {
    if (last) setDueDate(dayKey(addHealthMonths(parseHealthYmd(last), months)));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !memberId || !dueDate) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      title: title.trim(),
      specialty,
      dueDate,
      intervalMonths,
      ...(isNew || shared !== undefined ? { shared: isShared } : {}),
      ...(isNew && lastDate
        ? { visits: [{ id: uid(), date: lastDate, ...(lastKind === 'year' ? { precision: 'year' as const } : {}) }] }
        : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  if (confirmDelete && initial.id) {
    return (
      <ConfirmDialog
        title={title || t('health.editCheckupTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        <p>{t('health.confirmDeleteEntry', { name: title || t('health.editCheckupTitle') })}</p>
      </ConfirmDialog>
    );
  }

  return (
    <Modal onClose={onClose} label={isNew ? t('health.addCheckupTitle') : t('health.editCheckupTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>🛡️ {isNew ? t('health.addCheckupTitle') : t('health.editCheckupTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <MemberPickerField members={members} value={memberId} onChange={setMemberId} />

          {isNew && (
            <div className="event-field">
              <span>{t('health.presetsLabel')}</span>
              <div className="chip-row">
                {CHECKUP_PRESETS.map((p) => {
                  const label = lang === 'de' ? p.de : p.en;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip small ${title === label ? 'on tinted' : 'off'}`}
                      onClick={() => {
                        haptic('tap');
                        setTitle(label);
                        setSpecialty(p.specialty);
                        setIntervalMonths(p.intervalMonths);
                        follow(lastDate, p.intervalMonths);
                      }}
                    >
                      {SPECIALTY_ICON[p.specialty]} {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('health.checkupTitleLabel')}</span>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus={isNew} />
          </label>

          <div className="event-field">
            <span>{t('health.specialtyLabel')}</span>
            <div className="chip-row">
              {DOCTOR_SPECIALTIES.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip small ${specialty === sp ? 'on tinted' : 'off'}`}
                  onClick={() => setSpecialty(sp)}
                >
                  {SPECIALTY_ICON[sp]} {t(`health.specialties.${sp}`)}
                </button>
              ))}
            </div>
          </div>

          {isNew && (
            <div className="event-field">
              <span>{t('health.whenVisited')}</span>
              <OptionGroup<HealthDatePrecision | 'unknown'>
                size="default"
                label={t('health.whenVisited')}
                value={lastKind}
                onChange={(kind) => {
                  setLastKind(kind);
                  if (kind === 'year') follow(`${lastYear}-01-01`, intervalMonths);
                  if (kind === 'day') follow(lastDay, intervalMonths);
                }}
                options={[
                  { value: 'unknown', label: t('health.lastDontKnow') },
                  { value: 'day', label: t('health.dateExact') },
                  { value: 'year', label: t('health.dateYearOnly') },
                ]}
              />
              {lastKind === 'day' && (
                <input
                  type="date"
                  aria-label={t('health.dateExact')}
                  max={dayKey(today)}
                  value={lastDay}
                  onChange={(e) => {
                    setLastDay(e.target.value);
                    follow(e.target.value, intervalMonths);
                  }}
                />
              )}
              {lastKind === 'year' && (
                <input
                  type="number"
                  aria-label={t('health.dateYearOnly')}
                  min={1920}
                  max={today.getFullYear()}
                  value={lastYear}
                  onChange={(e) => {
                    setLastYear(e.target.value);
                    if (/^\d{4}$/.test(e.target.value)) follow(`${e.target.value}-01-01`, intervalMonths);
                  }}
                />
              )}
            </div>
          )}

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.dueDateLabel')}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </label>
            <label className="event-field">
              <span>{t('health.intervalMonthsLabel')}</span>
              <select
                value={intervalMonths}
                onChange={(e) => {
                  setIntervalMonths(Number(e.target.value));
                  follow(isNew ? lastDate : '', Number(e.target.value));
                }}
              >
                {[...new Set([3, 6, 12, 24, 36, 60, initial.intervalMonths])]
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {t('health.everyMonths', { n: m })}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.doctorLabel')}</span>
              <input type="text" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('health.gpPhoneLabel')}</span>
              <input type="tel" value={phone} maxLength={50} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <SharedRow checked={isShared} onChange={setShared} />
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AppointmentEditor({
  initial,
  isNew,
  members,
  care,
  onSave,
  onDelete,
  onReopen,
  onClose,
}: {
  initial: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
  /** checkups and vaccines of this person the visit can be for */
  care: readonly CareItem[];
  onReopen: () => void;
  onSave: (draft: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [memberId, setMemberId] = useState(initial.memberId);
  const [title, setTitle] = useState(initial.title);
  const [specialty, setSpecialty] = useState<DoctorSpecialty>(initial.specialty);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time ?? '');
  const [doctor, setDoctor] = useState(initial.doctor ?? '');
  const [location, setLocation] = useState(initial.location ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [careIds, setCareIds] = useState<readonly string[]>(initial.careIds ?? []);
  const [shared, setShared] = useState(initial.shared);
  const isShared = shared ?? (isNew && startsShared(specialty));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** The first thing chosen also fills in what is still empty. */
  const toggleCare = (item: CareItem) => {
    haptic('tap');
    if (careIds.includes(item.id)) return setCareIds(careIds.filter((id) => id !== item.id));
    setCareIds([...careIds, item.id]);
    if (title.trim()) return;
    setTitle(item.title);
    if (item.icon !== 'vaccine') setSpecialty(item.icon);
    if (!doctor) setDoctor(item.checkup?.doctor ?? '');
    if (!phone) setPhone(item.checkup?.phone ?? '');
    if (shared === undefined && !item.shared) setShared(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !memberId || !date) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      title: title.trim(),
      specialty,
      date,
      ...(time ? { time } : {}),
      ...(careIds.length ? { careIds: [...careIds] } : {}),
      ...(isNew || shared !== undefined ? { shared: isShared } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
      ...(location.trim() ? { location: location.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      done: initial.done,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  if (confirmDelete && initial.id) {
    return (
      <ConfirmDialog
        title={title || t('health.editAppointmentTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        <p>{t('health.confirmDeleteEntry', { name: title || t('health.editAppointmentTitle') })}</p>
      </ConfirmDialog>
    );
  }

  return (
    <Modal onClose={onClose} label={isNew ? t('health.addAppointmentTitle') : t('health.editAppointmentTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>📅 {isNew ? t('health.addAppointmentTitle') : t('health.editAppointmentTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <MemberPickerField members={members} value={memberId} onChange={setMemberId} />

          {care.length > 0 && !initial.done && (
            <div className="event-field">
              <span>{t('health.belongsTo')}</span>
              <div className="chip-row">
                {care.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`chip small ${careIds.includes(item.id) ? 'on tinted' : 'off'}`}
                    aria-pressed={careIds.includes(item.id)}
                    onClick={() => toggleCare(item)}
                  >
                    {careIcon(item)} {item.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('health.appointmentTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('health.appointmentPlaceholder')}
              required
              autoFocus={isNew}
            />
          </label>

          <div className="event-field">
            <span>{t('health.specialtyLabel')}</span>
            <div className="chip-row">
              {DOCTOR_SPECIALTIES.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip small ${specialty === sp ? 'on tinted' : 'off'}`}
                  onClick={() => setSpecialty(sp)}
                >
                  {SPECIALTY_ICON[sp]} {t(`health.specialties.${sp}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <label className="event-field">
              <span>{t('calendar.local.dateLabel')}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="event-field">
              <span>{t('health.timeOptionalLabel')}</span>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.doctorLabel')}</span>
              <input type="text" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('health.gpPhoneLabel')}</span>
              <input type="tel" value={phone} maxLength={50} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
          <label className="event-field">
            <span>{t('calendar.local.locationLabel')}</span>
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>

          <label className="event-field">
            <span>{t('health.visitNotes')}</span>
            <textarea rows={3} value={notes} maxLength={280} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <SharedRow checked={isShared} onChange={setShared} />
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          {initial.done && (
            <button type="button" className="btn" onClick={onReopen}>
              {t('health.reopen')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
