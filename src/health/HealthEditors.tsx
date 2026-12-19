import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import { dayKey, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  ALLERGY_SEVERITIES,
  BLOOD_TYPES,
  CHECKUP_PRESETS,
  DOCTOR_SPECIALTIES,
  SPECIALTY_ICON,
  VACCINE_PRESETS,
  addHealthMonths,
  parseHealthYmd,
  type AllergySeverity,
  type BloodType,
  type DoctorSpecialty,
  type HealthAllergy,
  type HealthAppointment,
  type HealthCheckup,
  type HealthCondition,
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
            <div className="segmented" role="radiogroup" aria-label={t('health.organDonorLabel')}>
              {(['unset', 'yes', 'no'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={organDonor === opt}
                  className={organDonor === opt ? 'active' : ''}
                  onClick={() => setOrganDonor(opt)}
                >
                  {t(`health.organDonor.${opt}`)}
                </button>
              ))}
            </div>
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
  const [lastDate, setLastDate] = useState(initial.lastDate || dayKey(startOfDay(today)));
  const [permanent, setPermanent] = useState(!initial.validUntil && !isNew);
  const [boosterYears, setBoosterYears] = useState<number>(initial.boosterYears ?? 10);
  const [validUntil, setValidUntil] = useState(
    initial.validUntil ?? dayKey(addHealthMonths(parseHealthYmd(initial.lastDate || dayKey(today)), (initial.boosterYears ?? 10) * 12)),
  );
  const [notes, setNotes] = useState(initial.notes ?? '');

  const applyPreset = (p: (typeof VACCINE_PRESETS)[number]) => {
    haptic('tap');
    setName(lang === 'de' ? p.de : p.en);
    if (p.boosterYears) {
      setPermanent(false);
      setBoosterYears(p.boosterYears);
      setValidUntil(dayKey(addHealthMonths(parseHealthYmd(lastDate), p.boosterYears * 12)));
    } else {
      setPermanent(true);
    }
  };

  const handleLastDateChange = (nextDate: string) => {
    setLastDate(nextDate);
    if (!permanent && boosterYears > 0 && nextDate) {
      setValidUntil(dayKey(addHealthMonths(parseHealthYmd(nextDate), boosterYears * 12)));
    }
  };

  const handleBoosterYearsChange = (yrs: number) => {
    setBoosterYears(yrs);
    if (!permanent && yrs > 0 && lastDate) {
      setValidUntil(dayKey(addHealthMonths(parseHealthYmd(lastDate), yrs * 12)));
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !memberId || !lastDate) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      memberId,
      name: name.trim(),
      lastDate,
      ...(!permanent && validUntil ? { validUntil, boosterYears } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('health.addVaccineTitle') : t('health.editVaccineTitle')}>
      <form className="modal event-editor hlth-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2>💉 {isNew ? t('health.addVaccineTitle') : t('health.editVaccineTitle')}</h2>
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
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </label>

          <div className="field-row">
            <label className="event-field">
              <span>{t('health.vaccineLastDateLabel')}</span>
              <input type="date" value={lastDate} onChange={(e) => handleLastDateChange(e.target.value)} required />
            </label>
            <div className="event-field">
              <span>{t('health.vaccineValidityLabel')}</span>
              <div className="segmented" role="radiogroup" aria-label={t('health.vaccineValidityLabel')}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!permanent}
                  className={!permanent ? 'active' : ''}
                  onClick={() => setPermanent(false)}
                >
                  {t('health.vaccineExpiring')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={permanent}
                  className={permanent ? 'active' : ''}
                  onClick={() => setPermanent(true)}
                >
                  {t('health.vaccinePermanent')}
                </button>
              </div>
            </div>
          </div>

          {!permanent && (
            <div className="field-row">
              <label className="event-field">
                <span>{t('health.boosterYearsLabel')}</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={boosterYears}
                  onChange={(e) => handleBoosterYearsChange(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                />
              </label>
              <label className="event-field">
                <span>{t('health.validUntilLabel')}</span>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} required />
              </label>
            </div>
          )}

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('health.vaccineNotePlaceholder')} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onDelete(initial.id!);
                playSound('shopPop');
                haptic('tap');
                onClose();
              }}
            >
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
            <div className="segmented" role="radiogroup" aria-label={t('health.allergyKindLabel')}>
              <button
                type="button"
                role="radio"
                aria-checked={kind === 'allergy'}
                className={kind === 'allergy' ? 'active' : ''}
                onClick={() => setKind('allergy')}
              >
                {t('health.kindAllergy')}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={kind === 'intolerance'}
                className={kind === 'intolerance' ? 'active' : ''}
                onClick={() => setKind('intolerance')}
              >
                {t('health.kindIntolerance')}
              </button>
            </div>
          </div>

          <label className="event-field">
            <span>{t('health.allergyNameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('health.allergyPlaceholder')}
              required
              autoFocus
            />
          </label>

          <div className="event-field">
            <span>{t('health.severityLabel')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('health.severityLabel')}>
              {ALLERGY_SEVERITIES.map((sev) => (
                <button
                  key={sev}
                  type="button"
                  role="radio"
                  aria-checked={severity === sev}
                  className={severity === sev ? 'active' : ''}
                  onClick={() => setSeverity(sev)}
                >
                  {t(`health.severities.${sev}`)}
                </button>
              ))}
            </div>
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
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onDelete(initial.id!);
                playSound('shopPop');
                haptic('tap');
                onClose();
              }}
            >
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
              autoFocus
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
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onDelete(initial.id!);
                playSound('shopPop');
                haptic('tap');
                onClose();
              }}
            >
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
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthCheckup, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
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
  const [notes, setNotes] = useState(initial.notes ?? '');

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
      ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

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
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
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
              <span>{t('health.dueDateLabel')}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </label>
            <label className="event-field">
              <span>{t('health.intervalMonthsLabel')}</span>
              <select value={intervalMonths} onChange={(e) => setIntervalMonths(Number(e.target.value))}>
                {[6, 12, 24, 36].map((m) => (
                  <option key={m} value={m}>
                    {t('health.everyMonths', { n: m })}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="event-field">
            <span>{t('health.doctorLabel')}</span>
            <input type="text" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
          </label>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onDelete(initial.id!);
                playSound('shopPop');
                haptic('tap');
                onClose();
              }}
            >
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
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<HealthAppointment, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  members: readonly Member[];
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
  const [notes, setNotes] = useState(initial.notes ?? '');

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
      ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
      ...(location.trim() ? { location: location.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      done: initial.done,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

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

          <label className="event-field">
            <span>{t('health.appointmentTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('health.appointmentPlaceholder')}
              required
              autoFocus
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
              <span>{t('calendar.local.locationLabel')}</span>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && initial.id && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onDelete(initial.id!);
                playSound('shopPop');
                haptic('tap');
                onClose();
              }}
            >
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
