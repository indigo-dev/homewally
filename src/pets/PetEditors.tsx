import { Switch } from '../settings/controls';
import { useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t, useLanguage } from '../i18n';
import { addDays, dayKey, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  PET_INTERVALS,
  PET_SPECIES,
  PET_SPECIES_COLOR,
  PET_SPECIES_PRESETS,
  nextPetDueDate,
  speciesFields,
  validPetDate,
  petTitleKind,
  PET_TASK_KINDS,
  type PetCoat,
  type PetTaskKind,
  type PetCareInterval,
  type PetCareTask,
  type PetLivingMode,
  type PetProfile,
  type PetSpecies,
  firstMateId,
  joinPetNames,
  petMates,
  PET_TOGETHER,
  canJoin,
  targetNames,
  targetPetIds,
  walkGroup,
  type PetMate,
} from '../lib/pets';
import { uid } from '../lib/id';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { COATS, coatOf, mateCoat, PetFace } from './PetArt';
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
    dueDate:
      p.interval === 'daily' || p.interval === 'twiceDaily'
        ? dayKey(base)
        : (nextPetDueDate(p.interval, addDays(base, idx)) ?? dayKey(addDays(base, 7))),
    interval: p.interval,
    leadDays: p.leadDays,
  }));
}

type HealthFields = Pick<PetProfile, 'allergies' | 'lastVaccine' | 'emergencyPhone' | 'sitterNotes'>;
function HealthInputs({ value, onChange }: { value: HealthFields; onChange: (v: HealthFields) => void }) {
  return (
    <>
      {(['allergies', 'emergencyPhone', 'lastVaccine', 'sitterNotes'] as const).map((key) => (
        <label key={key} className="event-field">
          <span>{t(`pets.${key}`)}</span>
          <input
            type={key === 'lastVaccine' ? 'date' : key === 'emergencyPhone' ? 'tel' : 'text'}
            maxLength={key === 'emergencyPhone' ? 50 : key === 'sitterNotes' ? 400 : 240}
            value={value[key] ?? ''}
            onChange={(e) => onChange({ ...value, [key]: e.target.value || undefined })}
          />
        </label>
      ))}
    </>
  );
}
function CoatPicker({ species, value, onChange }: { species: PetSpecies; value?: PetCoat; onChange: (coat: PetCoat) => void }) {
  const chosen = coatOf(species, value);
  return (
    <div className="event-field">
      <span>{t('pets.coatLabel')}</span>
      <div className="pet-coats" role="radiogroup" aria-label={t('pets.coatLabel')}>
        {COATS[species].map((coat) => (
          <button
            key={coat}
            type="button"
            role="radio"
            aria-checked={coat === chosen}
            aria-label={t(`pets.coats.${coat}`)}
            className={coat === chosen ? 'on' : ''}
            onClick={() => onChange(coat)}
          >
            <PetFace species={species} coat={coat} size={48} />
          </button>
        ))}
      </div>
    </div>
  );
}
/** Everyone in the same cage, tank or hutch: what belongs to one animal stays with it. */
function MatesFields({
  species,
  value,
  onChange,
}: {
  species: PetSpecies;
  value: readonly PetMate[];
  onChange: (mates: readonly PetMate[]) => void;
}) {
  const fields = speciesFields(species);
  const patch = (id: string, change: Partial<PetMate>) => onChange(value.map((m) => (m.id === id ? { ...m, ...change } : m)));
  const coats = value.map((m) => m.coat);
  return (
    <section className="pet-mates-edit" aria-label={t('pets.mates.title')}>
      <h3>{t('pets.mates.title')}</h3>
      <p className="muted small">{t('pets.mates.shared')}</p>
      {value.map((m, i) => (
        <fieldset key={m.id} className="pet-mate">
          <legend className="visually-hidden">{m.name || t('pets.mates.nth', { n: i + 1 })}</legend>
          <div className="pet-mate-head">
            <label className="event-field">
              <span>{t('pets.mates.name')}</span>
              <input
                type="text"
                required
                maxLength={40}
                autoFocus={i > 0 && !m.name}
                value={m.name}
                onChange={(e) => patch(m.id, { name: e.target.value })}
              />
            </label>
            {value.length > 1 && (
              <button
                type="button"
                className="icon-btn"
                aria-label={t('pets.mates.remove', { name: m.name || t('pets.mates.nth', { n: i + 1 }) })}
                onClick={() => onChange(value.filter((x) => x.id !== m.id))}
              >
                ✕
              </button>
            )}
          </div>
          <CoatPicker species={species} value={m.coat ?? mateCoat(species, coats, i)} onChange={(coat) => patch(m.id, { coat })} />
          <div className="field-row">
            <label className="event-field">
              <span>{t('pets.birthDateLabel')}</span>
              <input type="date" value={m.birthDate ?? ''} onChange={(e) => patch(m.id, { birthDate: e.target.value || undefined })} />
            </label>
            {fields.ring && (
              <label className="event-field">
                <span>{t('pets.ringLabel')}</span>
                <input type="text" value={m.ringNumber ?? ''} onChange={(e) => patch(m.id, { ringNumber: e.target.value || undefined })} />
              </label>
            )}
            {species !== 'fish' && (
              <label className="event-field">
                <span>{t('pets.weightLabel')}</span>
                <input type="text" value={m.weight ?? ''} onChange={(e) => patch(m.id, { weight: e.target.value || undefined })} />
              </label>
            )}
          </div>
        </fieldset>
      ))}
      {value.length < 12 && (
        <button type="button" className="btn" onClick={() => onChange([...value, { id: uid(), name: '' }])}>
          {t('pets.mates.more')}
        </button>
      )}
    </section>
  );
}
const namedMates = (species: PetSpecies, mates: readonly PetMate[]): PetMate[] =>
  mates.map((m, i) => ({
    ...m,
    name: m.name.trim(),
    coat: mateCoat(
      species,
      mates.map((x) => x.coat),
      i,
    ),
    ringNumber: m.ringNumber?.trim() || undefined,
    weight: m.weight?.trim() || undefined,
  }));
const MoveIn = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="btn pet-move-in" onClick={onClick}>
    {t('pets.mates.start')}
  </button>
);
const WalksSwitch = ({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) => (
  <div className="pet-switch-row">
    <span>
      {t('pets.walksLabel')}
      <span className="muted small">{t('pets.walksHint')}</span>
    </span>
    <Switch checked={value} onChange={onChange} label={t('pets.walksLabel')} />
  </div>
);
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
  const [health, setHealth] = useState<HealthFields>({});
  const [coat, setCoat] = useState<PetCoat>();
  const [walks, setWalks] = useState(false);
  const [mates, setMates] = useState<readonly PetMate[]>([]);
  const group = mates.length > 0;
  const moveIn = () => {
    setMates([
      {
        id: uid(),
        name,
        ...(coat ? { coat } : {}),
        ...(birthDate ? { birthDate } : {}),
        ...(ringNumber ? { ringNumber } : {}),
        ...(weight ? { weight } : {}),
      },
      { id: uid(), name: '' },
    ]);
    setName('');
    setBirthDate('');
    setRingNumber('');
    setWeight('');
  };
  const [showMore, setShowMore] = useState(false);
  const [presets, setPresets] = useState<PresetRow[]>(() => defaultPresetsFor('dog', lang, today));

  const fields = speciesFields(species);

  const pickSpecies = (next: PetSpecies) => {
    haptic('tap');
    if (next === species) {
      setStep(2);
      return;
    }
    setSpecies(next);
    setMates([]);
    setPresets(defaultPresetsFor(next, lang, today));
    setStep(2);
  };

  const updatePreset = (id: string, patch: Partial<PresetRow>) => {
    setPresets((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const validPreset = (row: PresetRow) => !!row.title.trim() && validPetDate(row.dueDate);
  const canSave =
    step === 2 &&
    (group ? mates.every((m) => m.name.trim()) : !!name.trim()) &&
    presets.every((row) => !row.selected || validPreset(row)) &&
    (!memberId || members.some((m) => m.id === memberId));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const petDraft: Omit<PetProfile, 'id' | 'createdAt'> = {
      ...health,
      name: name.trim(),
      species,
      color: PET_SPECIES_COLOR[species],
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
      ...(coat ? { coat: coatOf(species, coat) } : {}),
      ...(species === 'dog' && walks ? { walks } : {}),
      ...(memberId ? { memberId } : {}),
      ...(group ? { mates: namedMates(species, mates) } : {}),
    };
    const taskDrafts = presets
      .filter((r) => r.selected)
      .map((r) => ({
        title: r.title.trim(),
        dueDate: r.dueDate,
        interval: r.interval,
        leadDays: r.leadDays,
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
                <button key={sp} type="button" className="pet-species-tile" onClick={() => pickSpecies(sp)}>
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
              <div className="pet-wiz-banner">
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
                  <span>{t(group ? 'pets.mates.home' : 'pets.nameLabel')}</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={group ? joinPetNames(mates.map((m) => m.name).filter(Boolean)) : t(`pets.namePlaceholders.${species}`)}
                    required={!group}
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

              {group ? (
                <MatesFields species={species} value={mates} onChange={setMates} />
              ) : (
                <>
                  <CoatPicker species={species} value={coat} onChange={setCoat} />
                  {PET_TOGETHER.includes(species) && <MoveIn onClick={moveIn} />}
                </>
              )}
              {species === 'dog' && <WalksSwitch value={walks} onChange={setWalks} />}

              {/* Primary species-specific highlights directly visible */}
              {(fields.chip || (fields.ring && !group) || fields.tank || fields.uvLamp) && (
                <div className="field-row">
                  {fields.chip && (
                    <label className="event-field">
                      <span>{t('pets.chipLabel')}</span>
                      <input type="text" value={chipNumber} onChange={(e) => setChipNumber(e.target.value)} placeholder="27609810…" />
                    </label>
                  )}
                  {fields.ring && (!group || ringNumber) && (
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
                  <OptionGroup<PetLivingMode>
                    size="default"
                    label={t('pets.livingLabel')}
                    value={livingMode}
                    onChange={setLivingMode}
                    options={(['indoor', 'outdoor', 'both'] as PetLivingMode[]).map((mode) => ({
                      value: mode,
                      label: t(`pets.livingModes.${mode}`),
                    }))}
                  />
                </div>
              )}

              {members.length > 0 && (
                <div className="event-field">
                  <span>{t('pets.ownerLabel')}</span>
                  <PersonPicker
                    mode="single"
                    label={t('pets.ownerLabel')}
                    members={members}
                    value={memberId || null}
                    onChange={(id) => setMemberId(id ?? '')}
                    allOption={{ label: t('pets.household') }}
                  />
                </div>
              )}

              <button type="button" className="btn small pet-more-btn" onClick={() => setShowMore((v) => !v)}>
                {showMore ? `▴ ${t('pets.lessDetails')}` : `▾ ${t('pets.moreDetails')}`}
              </button>

              {showMore && (
                <div className="pet-details-box">
                  <div className="field-row">
                    {!group && (
                      <label className="event-field">
                        <span>{t('pets.birthDateLabel')}</span>
                        <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                      </label>
                    )}
                    {fields.weight && (!group || weight) && (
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
                  <HealthInputs value={health} onChange={setHealth} />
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
                      <div className="pet-preset-check">
                        <label>
                          <input
                            type="checkbox"
                            aria-label={row.title || t('pets.taskTitleLabel')}
                            checked={row.selected}
                            onChange={(e) => updatePreset(row.id, { selected: e.target.checked })}
                          />
                        </label>
                        <input
                          type="text"
                          aria-label={t('pets.taskTitleLabel')}
                          className="pet-preset-title"
                          value={row.title}
                          onChange={(e) => updatePreset(row.id, { title: e.target.value })}
                        />
                      </div>
                      {row.selected && !validPreset(row) && <span role="alert">{t('pets.invalid')}</span>}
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
            <button type="submit" className="btn primary" disabled={!canSave}>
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
  pets,
  members,
  taskCount,
  onSave,
  onJoin,
  onDelete,
  onClose,
}: {
  pet: PetProfile;
  pets: readonly PetProfile[];
  members: readonly Member[];
  taskCount: number;
  onSave: (draft: Omit<PetProfile, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  /** another animal moves in with this one */
  onJoin: (guest: PetProfile) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  // the names of everyone together are only the name of the home as long as it has none of its own
  const [name, setName] = useState(() =>
    petMates(pet).length && (!pet.mates || joinPetNames(pet.mates.map((m) => m.name)) === pet.name) ? '' : pet.name,
  );
  const [species, setSpecies] = useState<PetSpecies>(pet.species);
  const [breed, setBreed] = useState(pet.breed ?? '');
  const [birthDate, setBirthDate] = useState(pet.birthDate ?? '');
  const [chipNumber, setChipNumber] = useState(pet.chipNumber ?? '');
  const [ringNumber, setRingNumber] = useState(pet.ringNumber ?? '');
  const [livingMode, setLivingMode] = useState<PetLivingMode>(pet.livingMode ?? 'indoor');
  const [health, setHealth] = useState<HealthFields>({
    allergies: pet.allergies,
    lastVaccine: pet.lastVaccine,
    emergencyPhone: pet.emergencyPhone,
    sitterNotes: pet.sitterNotes,
  });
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
  const [coat, setCoat] = useState(pet.coat);
  const [walks, setWalks] = useState(pet.walks ?? false);
  const [walksAlone, setWalksAlone] = useState(pet.walksAlone ?? false);
  const [guest, setGuest] = useState<PetProfile>();
  const [mates, setMates] = useState<readonly PetMate[]>(() => petMates(pet));
  const group = mates.length > 0;
  const moveIn = () => {
    setMates([
      {
        id: firstMateId(pet.id),
        name,
        ...(coat ? { coat } : {}),
        ...(birthDate ? { birthDate } : {}),
        ...(ringNumber ? { ringNumber } : {}),
        ...(weight ? { weight } : {}),
      },
      { id: uid(), name: '' },
    ]);
    setName('');
    setBirthDate('');
    setRingNumber('');
    setWeight('');
  };
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fields = speciesFields(species);

  const ready = group ? mates.every((m) => m.name.trim()) : !!name.trim();
  const walkers = walkGroup({ ...pet, walksAlone: false }, pets).filter((p) => p !== pet && p.id !== pet.id);
  const joinable = canJoin(pet, pets);
  const store = () =>
    onSave({
      ...health,
      id: pet.id,
      createdAt: pet.createdAt,
      name: name.trim(),
      species,
      color: pet.color,
      ...(breed.trim() ? { breed: breed.trim() } : {}),
      ...(birthDate ? { birthDate } : {}),
      ...(fields.chip && chipNumber.trim() ? { chipNumber: chipNumber.trim() } : {}),
      ...(fields.ring && ringNumber.trim() ? { ringNumber: ringNumber.trim() } : {}),
      ...(fields.livingMode ? { livingMode } : {}),
      ...((fields.weight || species === pet.species) && weight.trim() ? { weight: weight.trim() } : {}),
      ...(fields.vet && vetName.trim() ? { vetName: vetName.trim() } : {}),
      ...(fields.vet && vetPhone.trim() ? { vetPhone: vetPhone.trim() } : {}),
      ...(fields.insurance && insuranceProvider.trim() ? { insuranceProvider: insuranceProvider.trim() } : {}),
      ...(fields.insurance && insurancePolicy.trim() ? { insurancePolicy: insurancePolicy.trim() } : {}),
      ...(fields.tank && tankLiters.trim() ? { tankLiters: tankLiters.trim() } : {}),
      ...(fields.climate && habitatClimate.trim() ? { habitatClimate: habitatClimate.trim() } : {}),
      ...(fields.uvLamp && uvLampType.trim() ? { uvLampType: uvLampType.trim() } : {}),
      ...(foodNotes.trim() ? { foodNotes: foodNotes.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(coat ? { coat: coatOf(species, coat) } : {}),
      ...(walks ? { walks } : {}),
      ...(walks && walksAlone ? { walksAlone } : {}),
      ...(memberId ? { memberId } : {}),
      ...(group ? { mates: namedMates(species, mates) } : {}),
    });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    store();
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <>
      {!confirmDelete && !guest && (
        <Modal onClose={onClose} label={t('pets.editPetTitle')}>
          <form className="modal event-editor pet-editor" onSubmit={submit}>
            <div className="event-editor-head">
              <h2 className="pet-editor-title">
                <span
                  className="pet-editor-ico"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))',
                    color: 'var(--accent-ink, var(--accent))',
                  }}
                >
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
                  <span>{t(group ? 'pets.mates.home' : 'pets.nameLabel')}</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={group ? joinPetNames(mates.map((m) => m.name).filter(Boolean)) : undefined}
                    required={!group}
                  />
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

              {group ? (
                <MatesFields species={species} value={mates} onChange={setMates} />
              ) : (
                <>
                  <CoatPicker species={species} value={coat} onChange={setCoat} />
                  {PET_TOGETHER.includes(species) && <MoveIn onClick={moveIn} />}
                </>
              )}
              {species === pet.species && joinable.length > 0 && (
                <div className="event-field">
                  <span>{t('pets.mates.join')}</span>
                  <div className="chip-row">
                    {joinable.map((p) => (
                      <button key={p.id} type="button" className="chip small off" disabled={!ready} onClick={() => setGuest(p)}>
                        <PetIcon species={p.species} size={15} />
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(species === 'dog' || walks) && <WalksSwitch value={walks} onChange={setWalks} />}
              {walks && walkers.length > 0 && (
                <div className="pet-switch-row">
                  <span>{t('pets.walksWith', { names: joinPetNames(walkers.map((p) => p.name)) })}</span>
                  <Switch
                    checked={!walksAlone}
                    onChange={(on) => setWalksAlone(!on)}
                    label={t('pets.walksWith', { names: joinPetNames(walkers.map((p) => p.name)) })}
                  />
                </div>
              )}

              <div className="field-row">
                {(!group || birthDate) && (
                  <label className="event-field">
                    <span>{t('pets.birthDateLabel')}</span>
                    <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                  </label>
                )}
                {fields.weight && (!group || weight) && (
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
                {fields.ring && (!group || ringNumber) && (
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
                  <OptionGroup<PetLivingMode>
                    size="default"
                    label={t('pets.livingLabel')}
                    value={livingMode}
                    onChange={setLivingMode}
                    options={(['indoor', 'outdoor', 'both'] as PetLivingMode[]).map((mode) => ({
                      value: mode,
                      label: t(`pets.livingModes.${mode}`),
                    }))}
                  />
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

              <HealthInputs value={health} onChange={setHealth} />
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
                  <PersonPicker
                    mode="single"
                    label={t('pets.ownerLabel')}
                    members={members}
                    value={memberId || null}
                    onChange={(id) => setMemberId(id ?? '')}
                    allOption={{ label: t('pets.household') }}
                  />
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
              <button type="submit" className="btn primary" disabled={!ready}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {guest && (
        <ConfirmDialog
          title={t('pets.mates.joinTitle', { a: pet.name, b: guest.name })}
          confirmLabel={t('pets.mates.joinBtn')}
          onConfirm={() => {
            store();
            onJoin(guest);
            playSound('eventSaved');
            haptic('tap');
            onClose();
          }}
          onClose={() => setGuest(undefined)}
        >
          <p>{t('pets.mates.joinText')}</p>
        </ConfirmDialog>
      )}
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
  const [chosen, setChosen] = useState<{ petIds: readonly string[]; mateIds: readonly string[] } | undefined>(() =>
    isNew ? undefined : { petIds: targetPetIds(initial), mateIds: initial.mateIds ?? [] },
  );
  const [title, setTitle] = useState(initial.title);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [endDate, setEndDate] = useState(initial.endDate ?? '');
  const [shareNotes, setShareNotes] = useState(initial.shareNotes ?? false);
  const [interval, setInterval] = useState<PetCareInterval>(initial.interval);
  const [leadDays, setLeadDays] = useState(initial.leadDays);
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [time, setTime] = useState(initial.time ?? '');
  const [picked, setPicked] = useState<PetTaskKind | undefined>(initial.kind);
  const kind = picked ?? petTitleKind(title);

  // Food and water are for everyone of a kind, the vet sees one animal. Any other choice is up to the person.
  const first = pets.find((p) => p.id === initial.petId);
  const aboutOne = ['med', 'vet'].includes(kind);
  const suggested = {
    petIds: !first ? [] : ['feed', 'water'].includes(kind) ? pets.filter((p) => p.species === first.species).map((p) => p.id) : [first.id],
    mateIds:
      first && aboutOne
        ? petMates(first)
            .slice(0, 1)
            .map((m) => m.id)
        : [],
  };
  const { petIds, mateIds } = chosen ?? suggested;
  const pet = pets.find((p) => petIds.includes(p.id));
  const togglePet = (p: PetProfile) => {
    const on = petIds.includes(p.id);
    const own = petMates(p).map((m) => m.id);
    setChosen({
      petIds: on ? petIds.filter((id) => id !== p.id) : [...petIds, p.id],
      mateIds: [...mateIds.filter((id) => !own.includes(id)), ...(!on && aboutOne ? own.slice(0, 1) : [])],
    });
  };
  const toggleMate = (p: PetProfile, id: string) => {
    const own = petMates(p).map((m) => m.id);
    const now = mateIds.some((x) => own.includes(x)) ? mateIds.filter((x) => own.includes(x)) : own;
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    if (!next.length) return;
    setChosen({ petIds, mateIds: [...mateIds.filter((x) => !own.includes(x)), ...(next.length < own.length ? next : [])] });
  };
  const inherited = members.find((m) => m.id === pet?.memberId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canSave =
    !!title.trim() &&
    !!pet &&
    validPetDate(dueDate) &&
    (interval === 'once' || !endDate || (validPetDate(endDate) && endDate >= dueDate)) &&
    (!memberId || members.some((m) => m.id === memberId));

  const targets = () => {
    const ids = [...pets.map((p) => p.id).filter((id) => petIds.includes(id)), ...petIds.filter((id) => !pets.some((p) => p.id === id))];
    const gone = pets.filter((p) => !petIds.includes(p.id)).flatMap((p) => petMates(p).map((m) => m.id));
    const some = mateIds.filter((id) => !gone.includes(id));
    return { petId: ids[0], petIds: ids.length > 1 ? ids : undefined, mateIds: some.length ? some : undefined };
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSave({
      endDate: interval !== 'once' && endDate ? endDate : undefined,
      shareNotes: !!notes.trim() && shareNotes,
      id: initial.id,
      createdAt: initial.createdAt,
      // in the order of the pets; whoever is hidden on this device stays included
      ...targets(),
      title: title.trim(),
      dueDate,
      interval,
      leadDays,
      ...(kind !== petTitleKind(title) ? { kind } : {}),
      ...(time && interval !== 'twiceDaily' ? { time } : {}),
      ...(memberId ? { memberId } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      active: true,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  if (confirmDelete && initial.id)
    return (
      <ConfirmDialog
        title={t('common.delete')}
        confirmLabel={t('common.delete')}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          onDelete(initial.id!);
          playSound('shopPop');
          haptic('tap');
          onClose();
        }}
      >
        {t('pets.deleteTask', { title: initial.title, name: targetNames(initial, pets) })}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={isNew ? t('pets.newTaskTitle') : t('pets.editTaskTitle')}>
      <form className="modal event-editor pet-editor" onSubmit={submit}>
        <div className="event-editor-head">
          <h2 className="pet-editor-title">
            {pet && (
              <span
                className="pet-editor-ico"
                style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))', color: 'var(--accent-ink, var(--accent))' }}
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
          <label className="event-field">
            <span>{t('pets.taskTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('pets.taskTitlePlaceholder')}
              required
              autoFocus={isNew}
            />
          </label>

          <div className="event-field">
            <span>{t('pets.kindLabel')}</span>
            <div className="chip-row" role="radiogroup" aria-label={t('pets.kindLabel')}>
              {PET_TASK_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  className={`chip small ${kind === k ? 'on tinted' : 'off'}`}
                  onClick={() => setPicked(k)}
                >
                  {t(k === 'other' ? 'pets.kinds.misc' : `pets.kinds.${k}`)}
                </button>
              ))}
            </div>
          </div>

          {(pets.length > 1 || (pet && petMates(pet).length > 0)) && (
            <div className="event-field">
              <span>{t('pets.forWhom')}</span>
              {pets.length > 1 && (
                <div className="chip-row" role="group" aria-label={t('pets.forWhom')}>
                  {pets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={petIds.includes(p.id)}
                      className={`chip small ${petIds.includes(p.id) ? 'on tinted' : 'off'}`}
                      onClick={() => togglePet(p)}
                    >
                      <PetIcon species={p.species} size={15} />
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
              {pets
                .filter((p) => petIds.includes(p.id) && petMates(p).length > 1)
                .map((p) => {
                  const some = petMates(p).some((m) => mateIds.includes(m.id));
                  return (
                    <div key={p.id} className="chip-row pet-for-mates" role="group" aria-label={p.name}>
                      {petMates(p).map((m) => {
                        const on = !some || mateIds.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={on}
                            className={`chip small ${on ? 'on tinted' : 'off'}`}
                            onClick={() => toggleMate(p, m.id)}
                          >
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              {petIds.length > 1 && <small className="muted">{t('pets.forAllHint')}</small>}
            </div>
          )}

          <div className="field-row">
            <label className="event-field">
              <span>{t('pets.dueDateLabel')}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </label>
            {interval !== 'twiceDaily' && (
              <label className="event-field">
                <span>{t('pets.timeLabel')}</span>
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
            )}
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

          {interval !== 'once' && (
            <label className="event-field">
              <span>{t('pets.endDate')}</span>
              <input type="date" min={dueDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          )}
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
              <PersonPicker
                mode="single"
                label={t('pets.ownerLabel')}
                members={members}
                value={memberId || null}
                onChange={(id) => setMemberId(id ?? '')}
                allOption={{ label: inherited ? t('pets.inherit', { name: inherited.name }) : t('pets.household') }}
              />
            </div>
          )}

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <textarea rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          {notes.trim() && (
            <div className="pet-actions">
              <span>{t('pets.shareNotes')}</span>
              <Switch checked={shareNotes} onChange={setShareNotes} label={t('pets.shareNotes')} />
            </div>
          )}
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
          <button type="submit" className="btn primary" disabled={!canSave}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
