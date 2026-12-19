import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import { addDays, dayKey, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  PET_COLORS,
  PET_INTERVALS,
  PET_SPECIES,
  PET_SPECIES_COLOR,
  PET_SPECIES_PRESETS,
  nextPetDueDate,
  speciesFields,
  type PetCareInterval,
  type PetCareTask,
  type PetLivingMode,
  type PetProfile,
  type PetSpecies,
} from '../lib/pets';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { PetIcon } from './PetIcon';

interface PresetRow {
  id: string;
  selected: boolean;
  title: string;
  dueDate: string;
  interval: PetCareInterval;
  leadDays: number;
}

function defaultPresetsFor(species: PetSpecies, lang: 'de' | 'en', today: Date): PresetRow[] {
  const base = startOfDay(today);
  return PET_SPECIES_PRESETS[species].map((p, idx) => ({
    id: p.id,
    selected: Boolean(p.selectedByDefault),
    title: lang === 'de' ? p.de : p.en,
    dueDate: nextPetDueDate(p.interval, addDays(base, idx)) ?? dayKey(addDays(base, 7)),
    interval: p.interval,
    leadDays: p.leadDays,
  }));
}

export function PetWizard({
  members,
  today,
  onCreate,
  onClose,
}: {
  members: readonly Member[];
  today: Date;
  onCreate: (
    petDraft: Omit<PetProfile, 'id' | 'createdAt'>,
    taskDrafts: Omit<PetCareTask, 'id' | 'petId' | 'createdAt' | 'active'>[],
  ) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const [step, setStep] = useState<1 | 2>(1);
  const [species, setSpecies] = useState<PetSpecies>('dog');
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [color, setColor] = useState(PET_SPECIES_COLOR.dog);
  const [birthDate, setBirthDate] = useState('');
  const [chipNumber, setChipNumber] = useState('');
  const [ringNumber, setRingNumber] = useState('');
  const [livingMode, setLivingMode] = useState<PetLivingMode>('indoor');
  const [weight, setWeight] = useState('');
  const [vetName, setVetName] = useState('');
  const [vetPhone, setVetPhone] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [insurancePolicy, setInsurancePolicy] = useState('');
  const [tankLiters, setTankLiters] = useState('');
  const [habitatClimate, setHabitatClimate] = useState('');
  const [uvLampType, setUvLampType] = useState('');
  const [foodNotes, setFoodNotes] = useState('');
  const [memberId, setMemberId] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [presets, setPresets] = useState<PresetRow[]>(() => defaultPresetsFor('dog', lang, today));

  const fields = speciesFields(species);

  const pickSpecies = (next: PetSpecies) => {
    haptic('tap');
    setSpecies(next);
    setColor(PET_SPECIES_COLOR[next]);
    setPresets(defaultPresetsFor(next, lang, today));
    setStep(2);
  };

  const updatePreset = (id: string, patch: Partial<PresetRow>) => {
    setPresets((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const petDraft: Omit<PetProfile, 'id' | 'createdAt'> = {
      name: name.trim(),
      species,
      color,
      ...(breed.trim() ? { breed: breed.trim() } : {}),
      ...(birthDate ? { birthDate } : {}),
      ...(fields.chip && chipNumber.trim() ? { chipNumber: chipNumber.trim() } : {}),
      ...(fields.ring && ringNumber.trim() ? { ringNumber: ringNumber.trim() } : {}),
      ...(fields.livingMode ? { livingMode } : {}),
      ...(fields.weight && weight.trim() ? { weight: weight.trim() } : {}),
      ...(fields.vet && vetName.trim() ? { vetName: vetName.trim() } : {}),
      ...(fields.vet && vetPhone.trim() ? { vetPhone: vetPhone.trim() } : {}),
      ...(fields.insurance && insuranceProvider.trim() ? { insuranceProvider: insuranceProvider.trim() } : {}),
      ...(fields.insurance && insurancePolicy.trim() ? { insurancePolicy: insurancePolicy.trim() } : {}),
      ...(fields.tank && tankLiters.trim() ? { tankLiters: tankLiters.trim() } : {}),
      ...(fields.climate && habitatClimate.trim() ? { habitatClimate: habitatClimate.trim() } : {}),
      ...(fields.uvLamp && uvLampType.trim() ? { uvLampType: uvLampType.trim() } : {}),
      ...(foodNotes.trim() ? { foodNotes: foodNotes.trim() } : {}),
      ...(memberId ? { memberId } : {}),
    };
    const taskDrafts = presets
      .filter((r) => r.selected && r.title.trim())
      .map((r) => ({
        title: r.title.trim(),
        dueDate: r.dueDate,
        interval: r.interval,
        leadDays: r.leadDays,
        ...(memberId ? { memberId } : {}),
      }));
    onCreate(petDraft, taskDrafts);
    playSound('eventSaved');
    haptic('match');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('pets.newPetTitle')}>
      <form className="modal event-editor pet-wizard" onSubmit={submit}>
        <div className="event-editor-head">
          <div className="pet-wiz-head">
            <h2>🐾 {t('pets.newPetTitle')}</h2>
            <span className="muted small">{step === 1 ? t('pets.wizardStep1') : t('pets.wizardStep2')}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {step === 1 ? (
            <div className="pet-species-grid">
              {PET_SPECIES.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className="pet-species-tile"
                  style={{ '--pet-c': PET_SPECIES_COLOR[sp] } as CSSProperties}
                  onClick={() => pickSpecies(sp)}
                >
                  <span className="pet-species-ico">
                    <PetIcon species={sp} size={26} />
                  </span>
                  <strong>{t(`pets.species.${sp}`)}</strong>
                  <span className="muted small">{t(`pets.speciesExamples.${sp}`)}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="pet-wiz-banner" style={{ '--pet-c': color } as CSSProperties}>
                <span className="pet-species-ico">
                  <PetIcon species={species} size={24} />
                </span>
                <div>
                  <strong>{t(`pets.species.${species}`)}</strong>
                  <span className="muted small">{t(`pets.speciesExamples.${species}`)}</span>
                </div>
                <button type="button" className="btn small" onClick={() => setStep(1)}>
                  {t('common.edit')}
                </button>
              </div>

              <div className="field-row">
                <label className="event-field">
                  <span>{t('pets.nameLabel')}</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t(`pets.namePlaceholders.${species}`)}
                    required
                    autoFocus
                  />
                </label>
                <label className="event-field">
                  <span>{t('pets.breedLabel')}</span>
                  <input
                    type="text"
                    value={breed}
                    onChange={(e) => setBreed(e.target.value)}
                    placeholder={t(`pets.speciesExamples.${species}`)}
                  />
                </label>
              </div>

              <div className="event-field">
                <span>{t('pets.colorLabel')}</span>
                <div className="pet-swatches">
                  {PET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`pet-swatch ${color === c ? 'on' : ''}`}
                      style={{ background: c }}
                      aria-label={c}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
              </div>

              {/* Primary species-specific highlights directly visible */}
              {(fields.chip || fields.ring || fields.tank || fields.uvLamp) && (
                <div className="field-row">
                  {fields.chip && (
                    <label className="event-field">
                      <span>{t('pets.chipLabel')}</span>
                      <input type="text" value={chipNumber} onChange={(e) => setChipNumber(e.target.value)} placeholder="27609810…" />
                    </label>
                  )}
                  {fields.ring && (
                    <label className="event-field">
                      <span>{species === 'horse' ? t('pets.equineIdLabel') : t('pets.ringLabel')}</span>
                      <input
                        type="text"
                        value={ringNumber}
                        onChange={(e) => setRingNumber(e.target.value)}
                        placeholder={species === 'horse' ? 'DE 441…' : 'DE-24-…'}
                      />
                    </label>
                  )}
                  {fields.tank && (
                    <label className="event-field">
                      <span>{t('pets.tankLitersLabel')}</span>
                      <input type="text" value={tankLiters} onChange={(e) => setTankLiters(e.target.value)} placeholder="120 L" />
                    </label>
                  )}
                  {fields.uvLamp && (
                    <label className="event-field">
                      <span>{t('pets.uvLampLabel')}</span>
                      <input type="text" value={uvLampType} onChange={(e) => setUvLampType(e.target.value)} placeholder="UVB 10.0 · 50 W" />
                    </label>
                  )}
                  {fields.insurance && (
                    <label className="event-field">
                      <span>{t('pets.insuranceLabel')}</span>
                      <input
                        type="text"
                        value={insuranceProvider}
                        onChange={(e) => setInsuranceProvider(e.target.value)}
                        placeholder={t('pets.insurancePlaceholder')}
                      />
                    </label>
                  )}
                  {fields.climate && (
                    <label className="event-field">
                      <span>{t('pets.climateLabel')}</span>
                      <input
                        type="text"
                        value={habitatClimate}
                        onChange={(e) => setHabitatClimate(e.target.value)}
                        placeholder={species === 'fish' ? '24–26 °C · pH 7.0' : '28 °C · 60 %'}
                      />
                    </label>
                  )}
                </div>
              )}

              {fields.livingMode && (
                <div className="event-field">
                  <span>{t('pets.livingLabel')}</span>
                  <div className="segmented" role="radiogroup" aria-label={t('pets.livingLabel')}>
                    {(['indoor', 'outdoor', 'both'] as PetLivingMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={livingMode === mode}
                        className={livingMode === mode ? 'active' : ''}
                        onClick={() => setLivingMode(mode)}
                      >
                        {t(`pets.livingModes.${mode}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {members.length > 0 && (
                <div className="event-field">
                  <span>{t('pets.ownerLabel')}</span>
                  <div className="chip-row">
                    <button type="button" className={`chip small ${memberId === '' ? 'on tinted' : 'off'}`} onClick={() => setMemberId('')}>
                      {t('common.all')}
                    </button>
                    {members.map((m) => {
                      const on = memberId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`chip small ${on ? 'on' : 'off'}`}
                          style={
                            on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined
                          }
                          onClick={() => setMemberId(m.id)}
                        >
                          <Avatar member={m} size={22} ring={false} />
                          <span>{m.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button type="button" className="btn small pet-more-btn" onClick={() => setShowMore((v) => !v)}>
                {showMore ? `▴ ${t('pets.lessDetails')}` : `▾ ${t('pets.moreDetails')}`}
              </button>

              {showMore && (
                <div className="pet-details-box">
                  <div className="field-row">
                    <label className="event-field">
                      <span>{t('pets.birthDateLabel')}</span>
                      <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                    </label>
                    {fields.weight && (
                      <label className="event-field">
                        <span>{t('pets.weightLabel')}</span>
                        <input type="text" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="4,5 kg" />
                      </label>
                    )}
                  </div>
                  {fields.vet && (
                    <div className="field-row">
                      <label className="event-field">
                        <span>{t('pets.vetNameLabel')}</span>
                        <input
                          type="text"
                          value={vetName}
                          onChange={(e) => setVetName(e.target.value)}
                          placeholder={t('pets.vetNamePlaceholder')}
                        />
                      </label>
                      <label className="event-field">
                        <span>{t('pets.vetPhoneLabel')}</span>
                        <input type="tel" value={vetPhone} onChange={(e) => setVetPhone(e.target.value)} placeholder="030 …" />
                      </label>
                    </div>
                  )}
                  {fields.insurance && (
                    <label className="event-field">
                      <span>{t('pets.insurancePolicyLabel')}</span>
                      <input type="text" value={insurancePolicy} onChange={(e) => setInsurancePolicy(e.target.value)} placeholder="POL-…" />
                    </label>
                  )}
                  <label className="event-field">
                    <span>{t('pets.foodNotesLabel')}</span>
                    <input
                      type="text"
                      value={foodNotes}
                      onChange={(e) => setFoodNotes(e.target.value)}
                      placeholder={t('pets.foodNotesPlaceholder')}
                    />
                  </label>
                </div>
              )}

              {/* Species-specific care presets */}
              <div className="event-field">
                <span>{t('pets.presetsTitle')}</span>
                <div className="pet-preset-list">
                  {presets.map((row) => (
                    <div key={row.id} className={`pet-preset-row ${row.selected ? 'on' : ''}`}>
                      <label className="pet-preset-check">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) => updatePreset(row.id, { selected: e.target.checked })}
                        />
                        <input
                          type="text"
                          className="pet-preset-title"
                          value={row.title}
                          onChange={(e) => updatePreset(row.id, { title: e.target.value })}
                        />
                      </label>
                      {row.selected && (
                        <div className="pet-preset-controls">
                          <label className="pet-inline-field">
                            <span className="muted small">{t('pets.dueDateLabel')}</span>
                            <input type="date" value={row.dueDate} onChange={(e) => updatePreset(row.id, { dueDate: e.target.value })} />
                          </label>
                          <label className="pet-inline-field">
                            <span className="muted small">{t('pets.intervalLabel')}</span>
                            <select
                              value={row.interval}
                              onChange={(e) => updatePreset(row.id, { interval: e.target.value as PetCareInterval })}
                            >
                              {PET_INTERVALS.map((iv) => (
                                <option key={iv} value={iv}>
                                  {t(`pets.intervals.${iv}`)}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="event-editor-foot">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {step === 2 && (
            <button type="submit" className="btn primary" disabled={!name.trim()}>
              {t('common.save')}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export function PetProfileEditor({
  pet,
  members,
  taskCount,
  onSave,
  onDelete,
  onClose,
}: {
  pet: PetProfile;
  members: readonly Member[];
  taskCount: number;
  onSave: (draft: Omit<PetProfile, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(pet.name);
  const [species, setSpecies] = useState<PetSpecies>(pet.species);
  const [color, setColor] = useState(pet.color);
  const [breed, setBreed] = useState(pet.breed ?? '');
  const [birthDate, setBirthDate] = useState(pet.birthDate ?? '');
  const [chipNumber, setChipNumber] = useState(pet.chipNumber ?? '');
  const [ringNumber, setRingNumber] = useState(pet.ringNumber ?? '');
  const [livingMode, setLivingMode] = useState<PetLivingMode>(pet.livingMode ?? 'indoor');
  const [weight, setWeight] = useState(pet.weight ?? '');
  const [vetName, setVetName] = useState(pet.vetName ?? '');
  const [vetPhone, setVetPhone] = useState(pet.vetPhone ?? '');
  const [insuranceProvider, setInsuranceProvider] = useState(pet.insuranceProvider ?? '');
  const [insurancePolicy, setInsurancePolicy] = useState(pet.insurancePolicy ?? '');
  const [tankLiters, setTankLiters] = useState(pet.tankLiters ?? '');
  const [habitatClimate, setHabitatClimate] = useState(pet.habitatClimate ?? '');
  const [uvLampType, setUvLampType] = useState(pet.uvLampType ?? '');
  const [foodNotes, setFoodNotes] = useState(pet.foodNotes ?? '');
  const [notes, setNotes] = useState(pet.notes ?? '');
  const [memberId, setMemberId] = useState(pet.memberId ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fields = speciesFields(species);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: pet.id,
      createdAt: pet.createdAt,
      name: name.trim(),
      species,
      color,
      ...(breed.trim() ? { breed: breed.trim() } : {}),
      ...(birthDate ? { birthDate } : {}),
      ...(fields.chip && chipNumber.trim() ? { chipNumber: chipNumber.trim() } : {}),
      ...(fields.ring && ringNumber.trim() ? { ringNumber: ringNumber.trim() } : {}),
      ...(fields.livingMode ? { livingMode } : {}),
      ...(fields.weight && weight.trim() ? { weight: weight.trim() } : {}),
      ...(fields.vet && vetName.trim() ? { vetName: vetName.trim() } : {}),
      ...(fields.vet && vetPhone.trim() ? { vetPhone: vetPhone.trim() } : {}),
      ...(fields.insurance && insuranceProvider.trim() ? { insuranceProvider: insuranceProvider.trim() } : {}),
      ...(fields.insurance && insurancePolicy.trim() ? { insurancePolicy: insurancePolicy.trim() } : {}),
      ...(fields.tank && tankLiters.trim() ? { tankLiters: tankLiters.trim() } : {}),
      ...(fields.climate && habitatClimate.trim() ? { habitatClimate: habitatClimate.trim() } : {}),
      ...(fields.uvLamp && uvLampType.trim() ? { uvLampType: uvLampType.trim() } : {}),
      ...(foodNotes.trim() ? { foodNotes: foodNotes.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(memberId ? { memberId } : {}),
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <>
      <Modal onClose={onClose} label={t('pets.editPetTitle')}>
        <form className="modal event-editor pet-editor" onSubmit={submit}>
          <div className="event-editor-head">
            <h2 className="pet-editor-title">
              <span className="pet-editor-ico" style={{ background: `color-mix(in srgb, ${color} 16%, var(--surface-2))`, color }}>
                <PetIcon species={species} size={22} />
              </span>
              {t('pets.editPetTitle')}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              ✕
            </button>
          </div>

          <div className="event-editor-body">
            <div className="field-row">
              <label className="event-field">
                <span>{t('pets.nameLabel')}</span>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
              </label>
              <label className="event-field">
                <span>{t('pets.breedLabel')}</span>
                <input type="text" value={breed} onChange={(e) => setBreed(e.target.value)} />
              </label>
            </div>

            <div className="event-field">
              <span>{t('pets.speciesLabel')}</span>
              <div className="chip-row">
                {PET_SPECIES.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`chip small ${species === sp ? 'on tinted' : 'off'}`}
                    onClick={() => setSpecies(sp)}
                  >
                    <PetIcon species={sp} size={15} />
                    {t(`pets.species.${sp}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="event-field">
              <span>{t('pets.colorLabel')}</span>
              <div className="pet-swatches">
                {PET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`pet-swatch ${color === c ? 'on' : ''}`}
                    style={{ background: c }}
                    aria-label={c}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </div>

            <div className="field-row">
              <label className="event-field">
                <span>{t('pets.birthDateLabel')}</span>
                <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
              </label>
              {fields.weight && (
                <label className="event-field">
                  <span>{t('pets.weightLabel')}</span>
                  <input type="text" value={weight} onChange={(e) => setWeight(e.target.value)} />
                </label>
              )}
              {fields.chip && (
                <label className="event-field">
                  <span>{t('pets.chipLabel')}</span>
                  <input type="text" value={chipNumber} onChange={(e) => setChipNumber(e.target.value)} />
                </label>
              )}
              {fields.ring && (
                <label className="event-field">
                  <span>{species === 'horse' ? t('pets.equineIdLabel') : t('pets.ringLabel')}</span>
                  <input type="text" value={ringNumber} onChange={(e) => setRingNumber(e.target.value)} />
                </label>
              )}
              {fields.tank && (
                <label className="event-field">
                  <span>{t('pets.tankLitersLabel')}</span>
                  <input type="text" value={tankLiters} onChange={(e) => setTankLiters(e.target.value)} />
                </label>
              )}
              {fields.climate && (
                <label className="event-field">
                  <span>{t('pets.climateLabel')}</span>
                  <input type="text" value={habitatClimate} onChange={(e) => setHabitatClimate(e.target.value)} />
                </label>
              )}
              {fields.uvLamp && (
                <label className="event-field">
                  <span>{t('pets.uvLampLabel')}</span>
                  <input type="text" value={uvLampType} onChange={(e) => setUvLampType(e.target.value)} />
                </label>
              )}
            </div>

            {fields.livingMode && (
              <div className="event-field">
                <span>{t('pets.livingLabel')}</span>
                <div className="segmented" role="radiogroup" aria-label={t('pets.livingLabel')}>
                  {(['indoor', 'outdoor', 'both'] as PetLivingMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={livingMode === mode}
                      className={livingMode === mode ? 'active' : ''}
                      onClick={() => setLivingMode(mode)}
                    >
                      {t(`pets.livingModes.${mode}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {fields.vet && (
              <div className="field-row">
                <label className="event-field">
                  <span>{t('pets.vetNameLabel')}</span>
                  <input type="text" value={vetName} onChange={(e) => setVetName(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('pets.vetPhoneLabel')}</span>
                  <input type="tel" value={vetPhone} onChange={(e) => setVetPhone(e.target.value)} />
                </label>
              </div>
            )}

            {fields.insurance && (
              <div className="field-row">
                <label className="event-field">
                  <span>{t('pets.insuranceLabel')}</span>
                  <input type="text" value={insuranceProvider} onChange={(e) => setInsuranceProvider(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('pets.insurancePolicyLabel')}</span>
                  <input type="text" value={insurancePolicy} onChange={(e) => setInsurancePolicy(e.target.value)} />
                </label>
              </div>
            )}

            {members.length > 0 && (
              <div className="event-field">
                <span>{t('pets.ownerLabel')}</span>
                <div className="chip-row">
                  <button type="button" className={`chip small ${memberId === '' ? 'on tinted' : 'off'}`} onClick={() => setMemberId('')}>
                    {t('common.all')}
                  </button>
                  {members.map((m) => {
                    const on = memberId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`chip small ${on ? 'on' : 'off'}`}
                        style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                        onClick={() => setMemberId(m.id)}
                      >
                        <Avatar member={m} size={22} ring={false} />
                        <span>{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="event-field">
              <span>{t('pets.foodNotesLabel')}</span>
              <input type="text" value={foodNotes} onChange={(e) => setFoodNotes(e.target.value)} />
            </label>

            <label className="event-field">
              <span>{t('calendar.local.notesLabel')}</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>

          <div className="event-editor-foot">
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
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

      {confirmDelete && (
        <ConfirmDialog
          title={t('pets.deletePetTitle', { name: pet.name })}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onDelete(pet.id);
            playSound('shopPop');
            haptic('tap');
            setConfirmDelete(false);
            onClose();
          }}
          onClose={() => setConfirmDelete(false)}
        >
          <p>{t('pets.deletePetConfirm', { name: pet.name, n: taskCount })}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function PetCareTaskEditor({
  initial,
  isNew,
  pets,
  members,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<PetCareTask, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  pets: readonly PetProfile[];
  members: readonly Member[];
  onSave: (draft: Omit<PetCareTask, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [petId, setPetId] = useState(initial.petId);
  const [title, setTitle] = useState(initial.title);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [interval, setInterval] = useState<PetCareInterval>(initial.interval);
  const [leadDays, setLeadDays] = useState(initial.leadDays);
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');

  const pet = pets.find((p) => p.id === petId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !petId) return;
    onSave({
      id: initial.id,
      createdAt: initial.createdAt,
      petId,
      title: title.trim(),
      dueDate,
      interval,
      leadDays,
      ...(memberId ? { memberId } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      active: true,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('pets.newTaskTitle') : t('pets.editTaskTitle')}>
      <form className="modal event-editor pet-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2 className="pet-editor-title">
            {pet && (
              <span
                className="pet-editor-ico"
                style={{ background: `color-mix(in srgb, ${pet.color} 16%, var(--surface-2))`, color: pet.color }}
              >
                <PetIcon species={pet.species} size={20} />
              </span>
            )}
            {isNew ? t('pets.newTaskTitle') : t('pets.editTaskTitle')}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {pets.length > 1 && (
            <div className="event-field">
              <span>{t('pets.petLabel')}</span>
              <div className="chip-row">
                {pets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`chip small ${petId === p.id ? 'on tinted' : 'off'}`}
                    onClick={() => setPetId(p.id)}
                  >
                    <PetIcon species={p.species} size={15} />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('pets.taskTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('pets.taskTitlePlaceholder')}
              required
              autoFocus
            />
          </label>

          <div className="field-row">
            <label className="event-field">
              <span>{t('pets.dueDateLabel')}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </label>
            <label className="event-field">
              <span>{t('pets.intervalLabel')}</span>
              <select value={interval} onChange={(e) => setInterval(e.target.value as PetCareInterval)}>
                {PET_INTERVALS.map((iv) => (
                  <option key={iv} value={iv}>
                    {t(`pets.intervals.${iv}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="event-field">
            <span>{t('pets.leadDaysLabel')}</span>
            <input
              type="number"
              min={0}
              max={90}
              value={leadDays}
              onChange={(e) => setLeadDays(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
            />
          </label>

          {members.length > 0 && (
            <div className="event-field">
              <span>{t('pets.ownerLabel')}</span>
              <div className="chip-row">
                <button type="button" className={`chip small ${memberId === '' ? 'on tinted' : 'off'}`} onClick={() => setMemberId('')}>
                  {t('common.all')}
                </button>
                {members.map((m) => {
                  const on = memberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip small ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => setMemberId(m.id)}
                    >
                      <Avatar member={m} size={22} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
