import { normalizeFeatureOrder } from './featureOrder';
import { t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { registerPetLookup, type PetLookupEntry } from '../modules/petLookup';
import { miniAppsStore } from '../modules/miniAppsStore';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { demoId, uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

export const PET_SPECIES = ['dog', 'cat', 'bird', 'small', 'fish', 'reptile', 'horse', 'custom'] as const;
export type PetSpecies = (typeof PET_SPECIES)[number];

export const PET_INTERVALS = ['twiceDaily', 'daily', 'weekly', '2w', '1m', '6w', '3m', '6m', '1y', 'once'] as const;
export type PetCareInterval = (typeof PET_INTERVALS)[number];

export type PetLivingMode = 'indoor' | 'outdoor' | 'both';

export interface PetProfile {
  id: string;
  name: string;
  species: PetSpecies;
  color: string;
  /** e.g. Wellensittich, Golden Retriever, Zwergkaninchen, Guppys */
  breed?: string;
  /** Optional YYYY-MM-DD birth or adoption date */
  birthDate?: string;
  /** Dog / Cat microchip or TASSO transponder number */
  chipNumber?: string;
  /** Bird leg ring number / Horse equine passport ID */
  ringNumber?: string;
  /** Cat / Small mammal living mode */
  livingMode?: PetLivingMode;
  /** Optional weight note, e.g. "14,5 kg" or "42 g" */
  weight?: string;
  weightHistory?: { date: string; weight: string }[];
  allergies?: string;
  emergencyPhone?: string;
  lastVaccine?: string;
  sitterNotes?: string;
  /** Vet / specialist clinic name */
  vetName?: string;
  /** Vet phone number */
  vetPhone?: string;
  /** Pet health insurance provider */
  insuranceProvider?: string;
  /** Insurance policy number */
  insurancePolicy?: string;
  /** Aquarium volume (liters) */
  tankLiters?: string;
  /** Aquarium / Terrarium target temperature & humidity */
  habitatClimate?: string;
  /** Reptile UV lamp model/wattage */
  uvLampType?: string;
  /** Feeding / diet notes */
  foodNotes?: string;
  /** General notes */
  notes?: string;
  /** animals that live here together, each with what belongs only to it; everything else is shared */
  mates?: PetMate[];
  /** natural fur or plumage of the drawn animal */
  coat?: PetCoat;
  /** walks are recorded for this pet, as often as they happen */
  walks?: boolean;
  /** does not join the walks of the others */
  walksAlone?: boolean;
  /** surgeries, illnesses and visits from before or outside the care tasks */
  history?: PetHealthEntry[];
  /** Optional primary responsible family member */
  memberId?: string;
  createdAt: number;
}

export const PET_COATS = ['sand', 'brown', 'black', 'grey', 'white', 'ginger', 'green', 'blue', 'yellow'] as const;
export type PetCoat = (typeof PET_COATS)[number];
/** One of several animals in the same cage, tank or hutch. */
export interface PetMate {
  id: string;
  name: string;
  coat?: PetCoat;
  birthDate?: string;
  ringNumber?: string;
  weight?: string;
  weightHistory?: { date: string; weight: string }[];
}
export interface PetHealthEntry {
  id: string;
  /** the animal it is about, if several live together */
  who?: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
}

export const PET_TASK_KINDS = ['feed', 'water', 'clean', 'med', 'vet', 'other'] as const;
export type PetTaskKind = (typeof PET_TASK_KINDS)[number];

/** Something a pet uses up. The amount is an estimate that anyone may correct. */
export interface PetSupply {
  id: string;
  petId: string;
  name: string;
  /** `bulk` in grams, `count` in pieces */
  kind: 'bulk' | 'count';
  amount: number;
  /** content of a new pack */
  pack: number;
  /** grams that one feeding takes; only for `bulk` */
  portion?: number;
  /** entry on the shopping list */
  listId?: string;
  createdAt: number;
}

/** Who something is for. One tick counts for all of them. */
export interface PetTargets {
  petId: string;
  /** everyone, `petId` included; only when it is more than one */
  petIds?: string[];
  /** only these animals of a shared home */
  mateIds?: string[];
}
export const targetPetIds = (x: PetTargets): readonly string[] => x.petIds ?? [x.petId];
export const isForPet = (x: PetTargets, petId: string) => (x.petIds ? x.petIds.includes(petId) : x.petId === petId);

/** “Balu & Luna”, or “Kiwi” if it is only about one of the birds. */
export function targetNames(x: PetTargets, pets: readonly PetProfile[]): string {
  return joinPetNames(
    pets
      .filter((p) => isForPet(x, p.id))
      .flatMap((p) => {
        const some = x.mateIds ? petMates(p).filter((m) => x.mateIds!.includes(m.id)) : [];
        return some.length ? some.map((m) => m.name) : [p.name];
      }),
  );
}

export interface PetCareTask extends PetTargets {
  undoLogId?: string;
  endDate?: string;
  shareNotes?: boolean;
  id: string;
  title: string;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  interval: PetCareInterval;
  /** Days ahead to mark as upcoming/attention */
  leadDays: number;
  memberId?: string;
  notes?: string;
  /** only when the title does not tell */
  kind?: PetTaskKind;
  /** HH:MM of an appointment */
  time?: string;
  active: boolean;
  createdAt: number;
}

type PetUse = { supplyId: string; amount: number };
export type PetSlot = 'morning' | 'evening';
export const PET_SLOTS: readonly PetSlot[] = ['morning', 'evening'];
export interface PetCareLog extends PetTargets {
  /** A walk belongs to the pet and not to a task: it happens several times a day. */
  walk?: true;
  /** what this feeding took from the supply, given back by undo */
  used?: PetUse;
  /** the same from the packs of the other animals */
  usedMore?: PetUse[];
  slot?: PetSlot;
  confirmedActor?: boolean;
  previousLogId?: string;
  sitter?: boolean;
  sitterName?: string;
  id: string;
  taskId: string;
  petName: string;
  species: PetSpecies;
  color: string;
  title: string;
  /** YYYY-MM-DD when completed */
  date: string;
  completedAt: number;
  memberId?: string;
  prevDueDate?: string;
  prevActive?: boolean;
}

export interface PetsState {
  pets: PetProfile[];
  tasks: PetCareTask[];
  logs: PetCareLog[];
  supplies: PetSupply[];
}

export const PET_VIEWS = ['care', 'profiles'] as const;
export type PetView = (typeof PET_VIEWS)[number];
export function petOrder(settings: PetsSettings) {
  return normalizeFeatureOrder(settings.featureOrder, PET_VIEWS);
}
export interface PetsSettings {
  featureOrder?: PetView[];
  showInCalendar: boolean;
}

export interface PetCarePreset {
  id: string;
  de: string;
  en: string;
  interval: PetCareInterval;
  leadDays: number;
  selectedByDefault?: boolean;
}

export const PET_SPECIES_COLOR: Record<PetSpecies, string> = {
  dog: '#d97706',
  cat: '#8b5cf6',
  bird: '#0ea5e9',
  small: '#ec4899',
  fish: '#06b6d4',
  reptile: '#16a34a',
  horse: '#92400e',
  custom: '#6366f1',
};

export const PET_COLORS = ['#d97706', '#8b5cf6', '#0ea5e9', '#16a34a', '#ec4899', '#06b6d4', '#e11d48', '#4f46e5'] as const;

const FEED_TWICE: PetCarePreset = {
  id: 'feed',
  de: 'Füttern',
  en: 'Feeding',
  interval: 'twiceDaily',
  leadDays: 0,
  selectedByDefault: true,
};
const FEED: PetCarePreset = { ...FEED_TWICE, interval: 'daily' };
const WATER: PetCarePreset = { id: 'drink', de: 'Trinkwasser auffüllen', en: 'Fresh drinking water', interval: 'daily', leadDays: 0 };

export const PET_SPECIES_PRESETS: Record<PetSpecies, readonly PetCarePreset[]> = {
  dog: [
    FEED_TWICE,
    WATER,
    { id: 'deworm', de: 'Wurmkur', en: 'Deworming', interval: '3m', leadDays: 7, selectedByDefault: true },
    {
      id: 'vaccine',
      de: 'Impfung & Tollwut-Check',
      en: 'Vaccination & rabies check',
      interval: '1y',
      leadDays: 30,
      selectedByDefault: true,
    },
    { id: 'tick', de: 'Zecken- & Flohschutz', en: 'Flea & tick prevention', interval: '1m', leadDays: 5, selectedByDefault: true },
    { id: 'claws', de: 'Krallen & Ohren prüfen', en: 'Check claws & ears', interval: '1m', leadDays: 3 },
    { id: 'vet', de: 'Jährlicher Tierarzt-Check', en: 'Annual vet checkup', interval: '1y', leadDays: 30 },
  ],
  cat: [
    FEED_TWICE,
    WATER,
    { id: 'litter', de: 'Katzenklo komplett reinigen', en: 'Deep-clean litter box', interval: '2w', leadDays: 2, selectedByDefault: true },
    { id: 'deworm', de: 'Wurmkur', en: 'Deworming', interval: '3m', leadDays: 7, selectedByDefault: true },
    { id: 'vaccine', de: 'Impfung (Katzenschnupfen/-seuche)', en: 'Vaccinations', interval: '1y', leadDays: 30, selectedByDefault: true },
    { id: 'flea', de: 'Floh- & Zeckenschutz', en: 'Flea & tick treatment', interval: '1m', leadDays: 5 },
    { id: 'vet', de: 'Tierarzt-Vorsorge & Zähne', en: 'Vet & dental checkup', interval: '1y', leadDays: 30 },
  ],
  bird: [
    FEED,
    { ...WATER, selectedByDefault: true },
    {
      id: 'cage',
      de: 'Käfig / Voliere gründlich reinigen',
      en: 'Deep-clean cage / aviary',
      interval: 'weekly',
      leadDays: 1,
      selectedByDefault: true,
    },
    { id: 'claws', de: 'Krallen schneiden / prüfen', en: 'Trim / check claws', interval: '6w', leadDays: 5, selectedByDefault: true },
    {
      id: 'perches',
      de: 'Sitzstangen & Näpfe desinfizieren',
      en: 'Sanitize perches & bowls',
      interval: '2w',
      leadDays: 2,
      selectedByDefault: true,
    },
    { id: 'beak', de: 'Schnabel-, Gefieder- & Mauser-Check', en: 'Beak, plumage & molt check', interval: '1m', leadDays: 3 },
    { id: 'vet', de: 'Vogelkundiger Tierarzt-Check', en: 'Avian vet checkup', interval: '1y', leadDays: 30 },
  ],
  small: [
    FEED,
    { ...WATER, selectedByDefault: true },
    {
      id: 'enclosure',
      de: 'Gehege / Käfig komplett misten',
      en: 'Deep-clean enclosure',
      interval: 'weekly',
      leadDays: 1,
      selectedByDefault: true,
    },
    { id: 'claws', de: 'Krallen schneiden', en: 'Trim claws', interval: '6w', leadDays: 5, selectedByDefault: true },
    { id: 'teeth', de: 'Zähne & Gewicht kontrollieren', en: 'Check teeth & weight', interval: '1m', leadDays: 3, selectedByDefault: true },
    { id: 'vaccine', de: 'RHD / Myxomatose-Impfung', en: 'RHD / Myxomatosis vaccine', interval: '1y', leadDays: 30 },
  ],
  fish: [
    FEED,
    {
      id: 'water',
      de: 'Teilwasserwechsel (30 %)',
      en: 'Partial water change (30%)',
      interval: 'weekly',
      leadDays: 1,
      selectedByDefault: true,
    },
    {
      id: 'params',
      de: 'Wasserwerte testen (pH / Nitrit)',
      en: 'Test water parameters (pH / nitrite)',
      interval: '2w',
      leadDays: 2,
      selectedByDefault: true,
    },
    { id: 'filter', de: 'Filter & Scheiben reinigen', en: 'Clean filter & glass', interval: '1m', leadDays: 4, selectedByDefault: true },
    { id: 'plants', de: 'Pflanzen kürzen & düngen', en: 'Trim & fertilize plants', interval: '1m', leadDays: 4 },
  ],
  reptile: [
    FEED,
    WATER,
    { id: 'uv', de: 'UV-Lampe wechseln', en: 'Replace UV lamp', interval: '6m', leadDays: 14, selectedByDefault: true },
    {
      id: 'substrate',
      de: 'Terrarium reinigen & Bodengrund',
      en: 'Clean terrarium & substrate',
      interval: '1m',
      leadDays: 4,
      selectedByDefault: true,
    },
    {
      id: 'vitamins',
      de: 'Vitamine & Calcium-Supplement',
      en: 'Vitamins & calcium supplement',
      interval: 'weekly',
      leadDays: 1,
      selectedByDefault: true,
    },
    { id: 'vet', de: 'Kotprobe & Reptilien-Check', en: 'Fecal test & reptile vet check', interval: '1y', leadDays: 30 },
  ],
  horse: [
    FEED,
    { id: 'farrier', de: 'Hufschmied', en: 'Farrier / hoof care', interval: '6w', leadDays: 7, selectedByDefault: true },
    { id: 'deworm', de: 'Wurmkur / Kotprobe', en: 'Deworming / fecal test', interval: '3m', leadDays: 7, selectedByDefault: true },
    {
      id: 'vaccine',
      de: 'Impfung (Influenza / Tetanus)',
      en: 'Vaccination (flu / tetanus)',
      interval: '6m',
      leadDays: 21,
      selectedByDefault: true,
    },
    { id: 'dentist', de: 'Pferdezahnarzt', en: 'Equine dentist', interval: '1y', leadDays: 30 },
  ],
  custom: [
    FEED,
    { id: 'clean', de: 'Pflege & Reinigung', en: 'Care & cleaning', interval: 'weekly', leadDays: 1, selectedByDefault: true },
    { id: 'check', de: 'Gesundheits-Check', en: 'Health check', interval: '6m', leadDays: 14, selectedByDefault: true },
  ],
};

/** Species-specific field visibility so every pet form stays focused and uncluttered. */
export function speciesFields(species: PetSpecies) {
  return {
    chip: species === 'dog' || species === 'cat',
    ring: species === 'bird' || species === 'horse',
    livingMode: species === 'cat' || species === 'small',
    weight: species === 'dog' || species === 'cat' || species === 'small' || species === 'reptile',
    insurance: species === 'dog' || species === 'cat' || species === 'horse',
    tank: species === 'fish',
    climate: species === 'fish' || species === 'reptile',
    uvLamp: species === 'reptile',
    vet: species !== 'fish',
  };
}

const DATA_KEY = 'fc.pets';
const SETTINGS_KEY = 'fc.pets.settings';
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function parsePetYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function validPetDate(value: string) {
  return YMD_RE.test(value) && dayKey(parsePetYmd(value)) === value;
}

export function scopedPets(state: PetsState, allowed?: readonly string[]): PetsState {
  if (!allowed) return state;
  if (!allowed.length) return { pets: [], tasks: [], logs: [], supplies: [] };
  const visible = (x: { memberId?: string }) => !x.memberId || allowed.includes(x.memberId);
  const pets = state.pets.filter(visible);
  const ids = new Set(pets.map((p) => p.id));
  const known = (x: PetTargets) => targetPetIds(x).some((id) => ids.has(id));
  const tasks = state.tasks.filter((x) => known(x) && visible(x));
  const sharedTasks = new Set(tasks.map((x) => x.id));
  const hidden = new Set(state.tasks.filter((x) => !visible(x)).map((x) => x.id));
  // A shared routine must not look unrecorded just because the actor left the scope.
  const logs = state.logs.flatMap((x): PetCareLog[] => {
    if (!known(x) || hidden.has(x.taskId)) return [];
    if (visible(x)) return [x];
    if (!sharedTasks.has(x.taskId) && !x.walk) return [];
    return [{ ...x, memberId: undefined, confirmedActor: false, prevDueDate: undefined, previousLogId: undefined }];
  });
  return { pets, tasks, logs, supplies: state.supplies.filter((x) => ids.has(x.petId)) };
}

export function petCareRows(state: PetsState, today: Date) {
  const pets = new Map(state.pets.map((p) => [p.id, p]));
  return state.tasks
    .flatMap((task) => {
      const pet = targetPetIds(task).flatMap((id) => pets.get(id) ?? [])[0];
      if (!pet || !task.active || (task.endDate && task.endDate < dayKey(today))) return [];
      return [
        {
          task,
          pet,
          names: targetNames(task, state.pets),
          days: petDaysUntil(task.dueDate, today),
          urgency: petTaskUrgency(task, today),
          ownerId: task.memberId ?? pet.memberId,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.days - b.days ||
        a.task.title.localeCompare(b.task.title) ||
        a.task.createdAt - b.task.createdAt ||
        a.task.id.localeCompare(b.task.id),
    );
}

export function addPetMonths(date: Date, months: number): Date {
  const targetMonth = date.getMonth() + months;
  const year = date.getFullYear() + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(date.getDate(), lastDay));
}

export function nextPetDueDate(interval: PetCareInterval, fromDate: Date): string | null {
  const base = startOfDay(fromDate);
  if (interval === 'once') return null;
  if (interval === 'daily' || interval === 'twiceDaily') return dayKey(addDays(base, 1));
  if (interval === 'weekly') return dayKey(addDays(base, 7));
  if (interval === '2w') return dayKey(addDays(base, 14));
  if (interval === '6w') return dayKey(addDays(base, 42));
  if (interval === '1m') return dayKey(addPetMonths(base, 1));
  if (interval === '3m') return dayKey(addPetMonths(base, 3));
  if (interval === '6m') return dayKey(addPetMonths(base, 6));
  return dayKey(addPetMonths(base, 12));
}

export function petDaysUntil(dueDate: string, today: Date): number {
  const diff = parsePetYmd(dueDate).getTime() - startOfDay(today).getTime();
  return Math.round(diff / 86_400_000);
}

export type PetUrgency = 'overdue' | 'due' | 'soon' | 'ok';

export function petTaskUrgency(task: Pick<PetCareTask, 'dueDate' | 'leadDays'>, today: Date): PetUrgency {
  const days = petDaysUntil(task.dueDate, today);
  if (days < 0) return 'overdue';
  if (days === 0) return 'due';
  if (days <= Math.max(1, task.leadDays)) return 'soon';
  return 'ok';
}

export function formatPetCountdown(days: number): string {
  if (days < 0) return t('pets.overdueDays', { n: Math.abs(days) });
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  if (days <= 30) return t('pets.inDays', { n: days });
  const months = Math.round(days / 30.4);
  if (months < 12) return t('pets.inMonths', { n: months });
  return t('pets.inYears', { n: Math.max(1, Math.round(days / 365)) });
}

const cleanStr = (v: unknown, max = 140): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().slice(0, max);
  return s || undefined;
};

const parseWeights = (raw: readonly unknown[]) =>
  raw.flatMap((v) =>
    isRecord(v) && typeof v.date === 'string' && (v.date === '' || validPetDate(v.date)) && cleanStr(v.weight, 40)
      ? [{ date: v.date, weight: cleanStr(v.weight, 40)! }]
      : [],
  );

const MAX_MATES = 12;
function parseMates(raw: readonly unknown[]): PetMate[] {
  const seen = new Set<string>();
  return raw
    .flatMap((v) => {
      const name = isRecord(v) && cleanStr(v.name, 40);
      if (!name || typeof v.id !== 'string' || !v.id || seen.has(v.id)) return [];
      seen.add(v.id);
      const ringNumber = cleanStr(v.ringNumber, 60);
      const weight = cleanStr(v.weight, 40);
      return [
        {
          id: v.id,
          name,
          ...(PET_COATS.includes(v.coat as PetCoat) ? { coat: v.coat as PetCoat } : {}),
          ...(typeof v.birthDate === 'string' && YMD_RE.test(v.birthDate) ? { birthDate: v.birthDate } : {}),
          ...(ringNumber ? { ringNumber } : {}),
          ...(weight ? { weight } : {}),
          ...(Array.isArray(v.weightHistory) ? { weightHistory: parseWeights(v.weightHistory) } : {}),
        },
      ];
    })
    .slice(0, MAX_MATES);
}

function parsePet(raw: unknown): PetProfile | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = cleanStr(raw.name, 80);
  if (!name) return null;
  const species: PetSpecies = PET_SPECIES.includes(raw.species as PetSpecies) ? (raw.species as PetSpecies) : 'dog';
  const color = typeof raw.color === 'string' && COLOR_RE.test(raw.color) ? raw.color : PET_SPECIES_COLOR[species];
  const livingMode: PetLivingMode | undefined =
    raw.livingMode === 'indoor' || raw.livingMode === 'outdoor' || raw.livingMode === 'both' ? raw.livingMode : undefined;
  return {
    id: raw.id,
    name,
    species,
    color,
    ...(cleanStr(raw.breed, 80) ? { breed: cleanStr(raw.breed, 80) } : {}),
    ...(typeof raw.birthDate === 'string' && YMD_RE.test(raw.birthDate) ? { birthDate: raw.birthDate } : {}),
    ...(cleanStr(raw.chipNumber, 60) ? { chipNumber: cleanStr(raw.chipNumber, 60) } : {}),
    ...(cleanStr(raw.ringNumber, 60) ? { ringNumber: cleanStr(raw.ringNumber, 60) } : {}),
    ...(livingMode ? { livingMode } : {}),
    ...(Array.isArray(raw.weightHistory) ? { weightHistory: parseWeights(raw.weightHistory) } : {}),
    ...(Array.isArray(raw.mates) && parseMates(raw.mates).length ? { mates: parseMates(raw.mates) } : {}),
    ...(typeof raw.lastVaccine === 'string' && validPetDate(raw.lastVaccine) ? { lastVaccine: raw.lastVaccine } : {}),
    ...(cleanStr(raw.emergencyPhone, 50) ? { emergencyPhone: cleanStr(raw.emergencyPhone, 50) } : {}),
    ...(cleanStr(raw.allergies, 240) ? { allergies: cleanStr(raw.allergies, 240) } : {}),
    ...(cleanStr(raw.sitterNotes, 400) ? { sitterNotes: cleanStr(raw.sitterNotes, 400) } : {}),
    ...(cleanStr(raw.weight, 40) ? { weight: cleanStr(raw.weight, 40) } : {}),
    ...(cleanStr(raw.vetName, 100) ? { vetName: cleanStr(raw.vetName, 100) } : {}),
    ...(cleanStr(raw.vetPhone, 50) ? { vetPhone: cleanStr(raw.vetPhone, 50) } : {}),
    ...(cleanStr(raw.insuranceProvider, 100) ? { insuranceProvider: cleanStr(raw.insuranceProvider, 100) } : {}),
    ...(cleanStr(raw.insurancePolicy, 60) ? { insurancePolicy: cleanStr(raw.insurancePolicy, 60) } : {}),
    ...(cleanStr(raw.tankLiters, 40) ? { tankLiters: cleanStr(raw.tankLiters, 40) } : {}),
    ...(cleanStr(raw.habitatClimate, 80) ? { habitatClimate: cleanStr(raw.habitatClimate, 80) } : {}),
    ...(cleanStr(raw.uvLampType, 80) ? { uvLampType: cleanStr(raw.uvLampType, 80) } : {}),
    ...(cleanStr(raw.foodNotes, 240) ? { foodNotes: cleanStr(raw.foodNotes, 240) } : {}),
    ...(cleanStr(raw.notes, 400) ? { notes: cleanStr(raw.notes, 400) } : {}),
    ...(PET_COATS.includes(raw.coat as PetCoat) ? { coat: raw.coat as PetCoat } : {}),
    ...(raw.walks === true ? { walks: true } : {}),
    ...(raw.walksAlone === true ? { walksAlone: true } : {}),
    ...(Array.isArray(raw.history)
      ? {
          history: raw.history.flatMap((v) => {
            const title = isRecord(v) && cleanStr(v.title, 160);
            return title && typeof v.id === 'string' && v.id && typeof v.date === 'string' && validPetDate(v.date)
              ? [{ id: v.id, date: v.date, title, ...(cleanStr(v.who, 96) ? { who: cleanStr(v.who, 96) } : {}) }]
              : [];
          }),
        }
      : {}),
    ...(cleanStr(raw.memberId, 96) ? { memberId: cleanStr(raw.memberId, 96) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

const quantity = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(1_000_000, Math.round(v)) : undefined;

function parseSupply(raw: unknown): PetSupply | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.petId !== 'string') return null;
  const name = cleanStr(raw.name, 80);
  const amount = quantity(raw.amount);
  if (!name || amount === undefined) return null;
  const kind = raw.kind === 'count' ? 'count' : 'bulk';
  const portion = kind === 'bulk' ? quantity(raw.portion) : undefined;
  return {
    id: raw.id,
    petId: raw.petId,
    name,
    kind,
    amount,
    pack: quantity(raw.pack) || amount || 1,
    ...(portion ? { portion } : {}),
    ...(cleanStr(raw.listId, 96) ? { listId: cleanStr(raw.listId, 96) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
  };
}

const idList = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === 'string' && !!id && id.length <= 96))].slice(0, 40) : [];
function parseTargets(raw: Record<string, unknown>, petId: string): PetTargets {
  const petIds = idList(raw.petIds);
  const mateIds = idList(raw.mateIds);
  return {
    petId,
    ...(petIds.length > 1 && petIds.includes(petId) ? { petIds } : {}),
    ...(mateIds.length ? { mateIds } : {}),
  };
}
/** Leaves out animals that are gone. Null when nobody is left. */
function onlyFor<T extends PetTargets>(x: T, keep: (petId: string) => boolean): T | null {
  const petIds = targetPetIds(x).filter(keep);
  if (!petIds.length) return null;
  if (petIds.length === targetPetIds(x).length) return x;
  return { ...x, petId: petIds[0], petIds: petIds.length > 1 ? petIds : undefined };
}
const parseUse = (v: unknown): PetUse[] =>
  isRecord(v) && typeof v.supplyId === 'string' && quantity(v.amount) ? [{ supplyId: v.supplyId, amount: quantity(v.amount)! }] : [];

function parseTask(raw: unknown): PetCareTask | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  if (typeof raw.petId !== 'string' || !raw.petId) return null;
  const title = cleanStr(raw.title, 120);
  if (!title || typeof raw.dueDate !== 'string' || !validPetDate(raw.dueDate)) return null;
  const interval: PetCareInterval = PET_INTERVALS.includes(raw.interval as PetCareInterval) ? (raw.interval as PetCareInterval) : '1m';
  const leadDays =
    typeof raw.leadDays === 'number' && Number.isFinite(raw.leadDays) ? Math.max(0, Math.min(90, Math.round(raw.leadDays))) : 7;
  return {
    id: raw.id,
    ...parseTargets(raw, raw.petId),
    undoLogId: cleanStr(raw.undoLogId),
    ...(typeof raw.endDate === 'string' && validPetDate(raw.endDate) ? { endDate: raw.endDate } : {}),
    ...(raw.shareNotes === true ? { shareNotes: true } : {}),
    title,
    dueDate: raw.dueDate,
    interval,
    leadDays,
    ...(cleanStr(raw.memberId, 96) ? { memberId: cleanStr(raw.memberId, 96) } : {}),
    ...(cleanStr(raw.notes, 300) ? { notes: cleanStr(raw.notes, 300) } : {}),
    ...(PET_TASK_KINDS.includes(raw.kind as PetTaskKind) ? { kind: raw.kind as PetTaskKind } : {}),
    ...(typeof raw.time === 'string' && TIME_RE.test(raw.time) ? { time: raw.time } : {}),
    active: raw.active !== false,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseLog(raw: unknown): PetCareLog | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = cleanStr(raw.title, 120);
  if (!title || typeof raw.date !== 'string' || !YMD_RE.test(raw.date)) return null;
  const species: PetSpecies = PET_SPECIES.includes(raw.species as PetSpecies) ? (raw.species as PetSpecies) : 'dog';
  const color = typeof raw.color === 'string' && COLOR_RE.test(raw.color) ? raw.color : PET_SPECIES_COLOR[species];
  return {
    id: raw.id,
    ...(raw.slot === 'morning' || raw.slot === 'evening' ? { slot: raw.slot } : {}),
    ...(raw.walk === true ? { walk: true as const } : {}),
    ...(parseUse(raw.used).length ? { used: parseUse(raw.used)[0] } : {}),
    ...(Array.isArray(raw.usedMore) && raw.usedMore.length ? { usedMore: raw.usedMore.slice(0, 40).flatMap(parseUse) } : {}),
    ...(raw.confirmedActor === true ? { confirmedActor: true } : {}),
    ...(raw.sitter === true ? { sitter: true, sitterName: cleanStr(raw.sitterName, 48) } : {}),
    ...(cleanStr(raw.previousLogId) ? { previousLogId: cleanStr(raw.previousLogId) } : {}),
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
    ...parseTargets(raw, typeof raw.petId === 'string' ? raw.petId : ''),
    petName: cleanStr(raw.petName, 80) ?? '',
    species,
    color,
    title,
    date: raw.date,
    completedAt: typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) ? raw.completedAt : Date.now(),
    ...(cleanStr(raw.memberId, 96) ? { memberId: cleanStr(raw.memberId, 96) } : {}),
    ...(typeof raw.prevDueDate === 'string' && YMD_RE.test(raw.prevDueDate) ? { prevDueDate: raw.prevDueDate } : {}),
    ...(typeof raw.prevActive === 'boolean' ? { prevActive: raw.prevActive } : {}),
  };
}

const MAX_LOGS = 300;
/** Several walks and meals a day fill the history quickly. The last time of every task stays, however long ago. */
export function trimPetLogs(logs: PetCareLog[], max = MAX_LOGS): PetCareLog[] {
  if (logs.length <= max) return logs;
  const sorted = [...logs].sort((a, b) => b.completedAt - a.completedAt || b.id.localeCompare(a.id));
  const seen = new Set<string>();
  const latest = new Set(sorted.filter((l) => !seen.has(l.taskId) && seen.add(l.taskId)));
  let room = max - latest.size;
  return sorted.filter((l) => latest.has(l) || room-- > 0);
}

export function parsePetsState(raw: unknown): PetsState {
  const r = isRecord(raw) ? raw : {};
  const pets = Array.isArray(r.pets) ? r.pets.map(parsePet).filter((x): x is PetProfile => x !== null) : [];
  const petIds = new Set(pets.map((p) => p.id));
  const tasks = Array.isArray(r.tasks) ? r.tasks.map(parseTask).flatMap((x) => (x && onlyFor(x, (id) => petIds.has(id))) ?? []) : [];
  const logs = Array.isArray(r.logs) ? trimPetLogs(r.logs.map(parseLog).filter((x): x is PetCareLog => x !== null)) : [];
  const supplies = Array.isArray(r.supplies)
    ? r.supplies.map(parseSupply).filter((x): x is PetSupply => x !== null && petIds.has(x.petId))
    : [];
  // Two offline devices may each have recorded one slot and left the same day due.
  // Never advance an edited routine, erase a conflict or guess a slot for old data.
  for (const task of tasks) {
    if (!task.active || task.interval !== 'twiceDaily' || !task.undoLogId) continue;
    const { entries, morning, evening, ambiguous } = petSlots(logs, task.id, task.dueDate);
    if (!entries.some((l) => l.id === task.undoLogId) || entries.length < 2) continue;
    const latest = entries.reduce((a, b) => (a.completedAt > b.completedAt || (a.completedAt === b.completedAt && a.id > b.id) ? a : b));
    task.undoLogId = latest.id;
    if (ambiguous || !morning || !evening) continue;
    task.dueDate = dayKey(addDays(parsePetYmd(task.dueDate), 1));
    task.active = !task.endDate || task.dueDate <= task.endDate;
  }
  return { pets, tasks, logs, supplies };
}

export function parsePetsSettings(raw: unknown): PetsSettings {
  const r = isRecord(raw) ? raw : {};
  return {
    ...(Array.isArray(r.featureOrder) ? { featureOrder: normalizeFeatureOrder(r.featureOrder, PET_VIEWS) } : {}),
    showInCalendar: typeof r.showInCalendar === 'boolean' ? r.showInCalendar : true,
  };
}

export const petsStore = persisted<PetsState>(DATA_KEY, parsePetsState);
export const petsSettingsStore = persisted<PetsSettings>(SETTINGS_KEY, parsePetsSettings);

export function updatePetsSettings(patch: Partial<PetsSettings>): void {
  petsSettingsStore.set((cur) => parsePetsSettings({ ...cur, ...patch }));
}

/* ------------------------------------------------------------------ Living together */

/** Animals that share a cage, a tank or a hutch. Dogs and cats each have a bowl of their own. */
export const PET_TOGETHER: readonly PetSpecies[] = ['bird', 'small', 'fish', 'reptile', 'custom'];

/** “Kiwi, Koko & Pip” */
export const joinPetNames = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;

/** Everyone who lives here, or nobody if it is a single animal. A name like “Kiwi & Koko” already means two. */
export function petMates(pet: Pick<PetProfile, 'id' | 'name' | 'species' | 'coat' | 'mates'>): readonly PetMate[] {
  if (pet.mates?.length) return pet.mates;
  if (!PET_TOGETHER.includes(pet.species)) return [];
  const names = pet.name.split(/\s*(?:&|\+|,|\bund\b|\band\b)\s*/i).filter(Boolean);
  if (names.length < 2) return [];
  return names
    .slice(0, MAX_MATES)
    .map((name, i) => ({ id: `${pet.id}:${i}`, name: name.slice(0, 40), ...(i === 0 && pet.coat ? { coat: pet.coat } : {}) }));
}

/** The id a single animal gets when others move in. */
export const firstMateId = (petId: string) => `${petId}:0`;

type Weighed = Pick<PetMate, 'weight' | 'weightHistory'>;
/** Keeps the earlier weights and notes a new one with today's date. */
function weighed<T extends Weighed>(now: T, before: Weighed | undefined): T {
  const past = before?.weightHistory?.length ? before.weightHistory : before?.weight ? [{ date: '', weight: before.weight }] : [];
  const fresh = now.weight && now.weight !== before?.weight ? [{ date: dayKey(new Date()), weight: now.weight }] : [];
  const weightHistory = [...past, ...fresh];
  return { ...now, weightHistory: weightHistory.length ? weightHistory : undefined };
}

/** Whoever moves in or out takes along what belongs to them, and nothing that was noted gets lost. */
function settle(draft: PetProfile, before: PetProfile | undefined): PetProfile {
  const own = (draft.mates ?? []).filter((m) => m.name.trim());
  const shared = before ? petMates(before) : [];
  const { mates: _, ...pet } = draft;
  if (!own.length && !shared.length) return weighed(pet, before);

  // a single animal that gets company becomes one of them
  const alone: PetMate | undefined =
    before && !shared.length
      ? { id: firstMateId(before.id), name: before.name, weight: before.weight, weightHistory: before.weightHistory }
      : undefined;
  const was = alone ? [alone] : shared;
  const mates = own.map((m) =>
    weighed(
      { ...m, name: m.name.trim().slice(0, 40) },
      was.find((x) => x.id === m.id),
    ),
  );
  const only = mates.length === 1 ? mates[0] : undefined;
  const history = draft.history?.map((entry): PetHealthEntry => {
    const { who = alone?.id, ...rest } = entry;
    if (!who || who === only?.id) return rest;
    if (mates.some((m) => m.id === who)) return { ...rest, who };
    const gone = was.find((m) => m.id === who)?.name;
    return gone ? { ...rest, title: `${gone}: ${rest.title}`.slice(0, 160) } : rest;
  });
  const common = alone ? { ...pet, weight: undefined, weightHistory: undefined } : weighed(pet, before);
  const name = pet.name || joinPetNames(mates.map((m) => m.name)).slice(0, 80);
  if (mates.length > 1) return { ...common, name, history, coat: mates[0].coat, mates };
  return {
    ...common,
    name,
    history,
    ...(only && {
      coat: only.coat ?? common.coat,
      birthDate: only.birthDate ?? common.birthDate,
      ringNumber: only.ringNumber ?? common.ringNumber,
      weight: only.weight ?? common.weight,
      weightHistory: only.weightHistory ?? common.weightHistory,
    }),
  };
}

export function upsertPet(draft: Omit<PetProfile, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): PetProfile {
  const before = petsStore.get().pets.find((p) => p.id === draft.id);
  const saved = settle(
    {
      ...draft,
      id: draft.id ?? uid(),
      name: draft.name.trim().slice(0, 80),
      history: draft.history ?? before?.history,
      createdAt: draft.createdAt ?? Date.now(),
    },
    before,
  );
  petsStore.set((cur) => {
    const exists = cur.pets.some((p) => p.id === saved.id);
    return {
      ...cur,
      pets: exists ? cur.pets.map((p) => (p.id === saved.id ? saved : p)) : [...cur.pets, saved],
    };
  });
  return saved;
}

export function removePet(petId: string): void {
  petsStore.set((cur) => ({
    ...cur,
    pets: cur.pets.filter((p) => p.id !== petId),
    tasks: cur.tasks.flatMap((task) => onlyFor(task, (id) => id !== petId) ?? []),
    supplies: cur.supplies.filter((x) => x.petId !== petId),
  }));
}

export function setPetHistory(petId: string, change: (cur: readonly PetHealthEntry[]) => PetHealthEntry[]): void {
  petsStore.set((cur) => ({ ...cur, pets: cur.pets.map((p) => (p.id === petId ? { ...p, history: change(p.history ?? []) } : p)) }));
}

/** Pets that could share a home with this one. */
export const canJoin = (pet: PetProfile, pets: readonly PetProfile[]) =>
  PET_TOGETHER.includes(pet.species)
    ? pets.filter((p) => p.id !== pet.id && p.species === pet.species && housemates(p).length + housemates(pet).length <= MAX_MATES)
    : [];

function housemates(pet: PetProfile): readonly PetMate[] {
  const mates = petMates(pet);
  if (mates.length) return mates;
  const { name, coat, birthDate, ringNumber, weight, weightHistory } = pet;
  return [{ id: firstMateId(pet.id), name, coat, birthDate, ringNumber, weight, weightHistory }];
}

/** Two homes become one. Every animal keeps what belongs to it, and equal daily tasks become a single one. */
export function mergePets(homeId: string, guestId: string): PetProfile | null {
  const cur = petsStore.get();
  const home = cur.pets.find((p) => p.id === homeId);
  const guest = cur.pets.find((p) => p.id === guestId);
  if (!home || !guest || !canJoin(home, [guest]).length) return null;
  const mates = [...housemates(home), ...housemates(guest)];
  const both = (a = '', b = '') => (!b || a === b ? a : a ? `${a} · ${guest.name}: ${b}` : b) || undefined;
  /** what used to be about a single animal stays about it */
  const aboutOne = (p: PetProfile) => (petMates(p).length ? undefined : [firstMateId(p.id)]);
  const personal = (x: { title: string; kind?: PetTaskKind }) => ['med', 'vet'].includes(petTaskKind(x));
  const history = [home, guest].flatMap((p) =>
    (p.history ?? []).map((entry): PetHealthEntry => {
      const who = entry.who ?? aboutOne(p)?.[0];
      if (who) return { ...entry, who };
      return p === guest ? { ...entry, title: `${guest.name}: ${entry.title}`.slice(0, 160) } : entry;
    }),
  );
  const named = petMates(home).length > 0 && home.name !== joinPetNames(petMates(home).map((m) => m.name));
  const saved: PetProfile = {
    ...guest,
    ...home,
    name: named ? home.name : joinPetNames(mates.map((m) => m.name)).slice(0, 80),
    mates,
    coat: mates[0].coat,
    breed: both(home.breed, guest.breed)?.replace(`· ${guest.name}: `, '· '),
    allergies: both(home.allergies, guest.allergies),
    foodNotes: both(home.foodNotes, guest.foodNotes),
    sitterNotes: both(home.sitterNotes, guest.sitterNotes),
    notes: both(home.notes, guest.notes),
    history: history.length ? history : undefined,
    birthDate: undefined,
    ringNumber: undefined,
    weight: undefined,
    weightHistory: undefined,
  };
  const moved = <T extends PetTargets & { title: string; kind?: PetTaskKind }>(x: T): T => {
    const from = isForPet(x, guestId) ? guest : isForPet(x, homeId) ? home : undefined;
    if (!from) return x;
    const petIds = [...new Set(targetPetIds(x).map((id) => (id === guestId ? homeId : id)))];
    const mateIds = x.mateIds ?? (personal(x) && targetPetIds(x).length === 1 ? aboutOne(from) : undefined);
    return { ...x, petId: petIds[0], petIds: petIds.length > 1 ? petIds : undefined, mateIds };
  };
  const same = (a: PetCareTask, b: PetCareTask) =>
    a.active && b.active && !personal(a) && a.interval === b.interval && a.title.trim().toLowerCase() === b.title.trim().toLowerCase();
  const own = cur.tasks.filter((x) => isForPet(x, homeId));
  petsStore.set({
    pets: cur.pets.flatMap((p) => (p.id === guestId ? [] : p.id === homeId ? [saved] : [p])),
    tasks: cur.tasks.filter((x) => isForPet(x, homeId) || !isForPet(x, guestId) || !own.some((o) => same(o, x))).map(moved),
    logs: cur.logs.map(moved),
    supplies: cur.supplies.map((x) => (x.petId === guestId ? { ...x, petId: homeId } : x)),
  });
  return saved;
}

/* ------------------------------------------------------------------ Supplies */

export function upsertPetSupply(draft: Omit<PetSupply, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): PetSupply | null {
  const saved = parseSupply({ ...draft, id: draft.id ?? uid(), createdAt: draft.createdAt ?? Date.now() });
  if (!saved || !petsStore.get().pets.some((p) => p.id === saved.petId)) return null;
  petsStore.set((cur) => ({
    ...cur,
    supplies: cur.supplies.some((x) => x.id === saved.id)
      ? cur.supplies.map((x) => (x.id === saved.id ? saved : x))
      : [...cur.supplies, saved],
  }));
  return saved;
}
export function removePetSupply(id: string): void {
  petsStore.set((cur) => ({ ...cur, supplies: cur.supplies.filter((x) => x.id !== id) }));
}
/** Changes the stock relative to what is there now. Returns false when nothing is left to take. */
export function changePetSupply(id: string, by: number): boolean {
  const supply = petsStore.get().supplies.find((x) => x.id === id);
  if (!supply || supply.amount + by < 0) return false;
  petsStore.set((cur) => ({ ...cur, supplies: takeSupply(cur.supplies, id, -by) }));
  return true;
}
const takeSupply = (supplies: PetSupply[], id: string, amount: number) =>
  supplies.map((x) => (x.id === id ? { ...x, amount: Math.max(0, x.amount - amount) } : x));

/** The pack that a feeding of this pet is taken from. */
export const petFoodSupply = (supplies: readonly PetSupply[], petId: string) =>
  supplies.find((x) => x.petId === petId && x.kind === 'bulk' && !!x.portion);

/* ------------------------------------------------------------------ Walks */

const walkTaskId = (petId: string) => `walk:${petId}`;
const SAME_WALK_MS = 5 * 60_000;

/** Everyone who goes out when this pet does. */
export const walkGroup = (pet: PetProfile, pets: readonly PetProfile[]) => [
  pet,
  ...(pet.walksAlone ? [] : pets.filter((p) => p !== pet && p.walks && !p.walksAlone && p.species === pet.species)),
];

/** Records one more walk. Two people or two taps right after each other mean the same one. */
export function logPetWalk(petId: string, title: string, memberId?: string, sitterName?: string, now = new Date()): PetCareLog | null {
  const cur = petsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.pets;
  const pets = scopedPets(cur, allowed).pets;
  const pet = pets.find((p) => p.id === petId);
  const sitter = cleanStr(sitterName, 48);
  if (!pet || (!memberId && !sitter) || (memberId && allowed && !allowed.includes(memberId))) return null;
  const at = now.getTime();
  const recent = cur.logs.filter((l) => l.walk && Math.abs(at - l.completedAt) < SAME_WALK_MS);
  if (recent.some((l) => isForPet(l, petId))) return null;
  const petIds = walkGroup(pet, pets)
    .map((p) => p.id)
    .filter((id) => !recent.some((l) => isForPet(l, id)));
  const targets: PetTargets = { petId, ...(petIds.length > 1 ? { petIds } : {}) };
  const log: PetCareLog = {
    walk: true,
    id: uid(),
    taskId: walkTaskId(petId),
    ...targets,
    petName: targetNames(targets, pets).slice(0, 80),
    species: pet.species,
    color: pet.color,
    title,
    date: dayKey(now),
    completedAt: at,
    confirmedActor: true,
    ...(memberId ? { memberId } : { sitter: true, sitterName: sitter }),
  };
  petsStore.set((state) => ({ ...state, logs: trimPetLogs([log, ...state.logs]) }));
  return log;
}

export function upsertPetCareTask(draft: Omit<PetCareTask, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): PetCareTask {
  if (
    !draft.title.trim() ||
    !validPetDate(draft.dueDate) ||
    (draft.endDate && (!validPetDate(draft.endDate) || draft.endDate < draft.dueDate))
  )
    throw new Error('Invalid pet care task');
  const saved: PetCareTask = {
    ...draft,
    undoLogId: undefined,
    id: draft.id ?? uid(),
    title: draft.title.trim().slice(0, 120),
    createdAt: draft.createdAt ?? Date.now(),
  };
  petsStore.set((cur) => {
    const exists = cur.tasks.some((x) => x.id === saved.id);
    return {
      ...cur,
      tasks: exists ? cur.tasks.map((x) => (x.id === saved.id ? saved : x)) : [...cur.tasks, saved],
    };
  });
  return saved;
}

export function createPetWithTasks(
  petDraft: Omit<PetProfile, 'id' | 'createdAt'>,
  taskDrafts: Omit<PetCareTask, 'id' | 'petId' | 'createdAt' | 'active'>[],
): PetProfile {
  if (!(petDraft.name.trim() || petDraft.mates?.length) || taskDrafts.some((d) => !d.title.trim() || !validPetDate(d.dueDate)))
    throw new Error('Invalid pet care draft');
  const pet = settle({ ...petDraft, id: uid(), name: petDraft.name.trim().slice(0, 80), createdAt: Date.now() }, undefined);
  const now = Date.now();
  const tasks: PetCareTask[] = taskDrafts.map((d, idx) => ({
    ...d,
    id: uid(),
    petId: pet.id,
    title: d.title.trim().slice(0, 120),
    active: true,
    createdAt: now + idx,
  }));
  petsStore.set((cur) => ({
    ...cur,
    pets: [...cur.pets, pet],
    tasks: [...cur.tasks, ...tasks],
  }));
  return pet;
}

export function removePetCareTask(taskId: string): void {
  petsStore.set((cur) => ({
    ...cur,
    tasks: cur.tasks.filter((x) => x.id !== taskId),
  }));
}

const KIND_WORDS: [PetTaskKind, RegExp][] = [
  ['feed', /f(ü|ue)tter|futter|\bfeed/i],
  ['water', /trinkwasser|trinken|drinking|^(frisches )?wasser( auffüllen| geben)?$|^(fresh )?water$/i],
  ['med', /impf|vaccin|wurmkur|deworm|tablette|medik|medic|\bpill|zecken|floh|flea|\btick|vitamin/i],
  ['vet', /tierarzt|zahnarzt|\bvet\b|dentist|operation|\bop\b|surgery|kastration|neuter/i],
  ['clean', /reinig|misten|putz|katzenklo|streu|desinfi|wasserwechsel|clean|litter|saniti|water change/i],
];
export const petTitleKind = (title: string): PetTaskKind => KIND_WORDS.find(([, words]) => words.test(title))?.[0] ?? 'other';
export const petTaskKind = (task: Pick<PetCareTask, 'title' | 'kind'>): PetTaskKind => task.kind ?? petTitleKind(task.title);

export function petTaskDailyLimit(interval: PetCareInterval): number {
  return interval === 'twiceDaily' ? 2 : 1;
}

export function petSlots(logs: readonly PetCareLog[], taskId: string, date: string) {
  const entries = logs.filter((l) => l.taskId === taskId && l.date === date);
  const morning = entries.find((l) => l.slot === 'morning');
  const evening = entries.find((l) => l.slot === 'evening');
  const ambiguous = entries.length > Number(!!morning) + Number(!!evening);
  return { entries, morning, evening, ambiguous };
}
export function completePetCareTask(
  taskId: string,
  today = new Date(),
  memberId?: string,
  expected?: PetCareTask,
  slot?: PetSlot,
  sitterName?: string,
): PetCareLog | null {
  const sitter = cleanStr(sitterName, 48);
  if (sitterName !== undefined && (!sitter || memberId)) return null;
  const cur = petsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.pets;
  const task = scopedPets(cur, allowed).tasks.find((x) => x.id === taskId);
  const todayStr = dayKey(today);
  const slots = petSlots(cur.logs, taskId, todayStr);
  const doneTodayCount = slots.entries.length;
  if (
    !task?.active ||
    !validPetDate(task.dueDate) ||
    (expected && task !== expected) ||
    (task.endDate && todayStr > task.endDate) ||
    (allowed && memberId && !allowed.includes(memberId)) ||
    doneTodayCount >= petTaskDailyLimit(task.interval)
  )
    return null;
  if (task.interval === 'twiceDaily') {
    if (!slot || !PET_SLOTS.includes(slot) || slots[slot] || slots.ambiguous || (!memberId && !sitter) || todayStr < task.dueDate)
      return null;
  } else if (slot) return null;
  const pet = cur.pets.find((p) => p.id === task.petId);
  if (!pet) return null;
  const remainingAfterThis = petTaskDailyLimit(task.interval) - (doneTodayCount + 1);
  const nextDue = remainingAfterThis > 0 ? todayStr : nextPetDueDate(task.interval, today);
  const packs = petTaskKind(task) === 'feed' ? targetPetIds(task).flatMap((id) => petFoodSupply(cur.supplies, id) ?? []) : [];
  const [used, ...usedMore] = packs.flatMap((x) => (x.amount ? [{ supplyId: x.id, amount: Math.min(x.portion!, x.amount) }] : []));
  const log: PetCareLog = {
    ...(slot ? { slot } : {}),
    ...(used ? { used } : {}),
    ...(usedMore.length ? { usedMore } : {}),
    ...(sitter ? { sitter: true, sitterName: sitter } : {}),
    confirmedActor: !!memberId || !!sitter,
    previousLogId: task.undoLogId,
    id: uid(),
    taskId: task.id,
    petId: task.petId,
    ...(task.petIds ? { petIds: task.petIds } : {}),
    ...(task.mateIds ? { mateIds: task.mateIds } : {}),
    petName: targetNames(task, cur.pets).slice(0, 80),
    species: pet.species,
    color: pet.color,
    title: task.title,
    date: todayStr,
    completedAt: Date.now(),
    memberId: sitter ? undefined : memberId,
    prevDueDate: task.dueDate,
    prevActive: task.active,
  };
  petsStore.set((state) => ({
    ...state,
    tasks: state.tasks.map((x) =>
      x.id === taskId
        ? { ...x, undoLogId: log.id, dueDate: nextDue ?? x.dueDate, active: !!nextDue && (!task.endDate || nextDue <= task.endDate) }
        : x,
    ),
    logs: trimPetLogs([log, ...state.logs]),
    supplies: usedOf(log).reduce((all, x) => takeSupply(all, x.supplyId, x.amount), state.supplies),
  }));
  return log;
}

const usedOf = (log: PetCareLog): readonly PetUse[] => [...(log.used ? [log.used] : []), ...(log.usedMore ?? [])];

export function canUndoPetCare(state: PetsState, log: PetCareLog) {
  if (log.walk) return state.pets.some((p) => isForPet(log, p.id));
  return (
    !!log.prevDueDate &&
    validPetDate(log.prevDueDate) &&
    state.tasks.some((x) => x.id === log.taskId && targetPetIds(x).some((id) => isForPet(log, id)) && x.undoLogId === log.id) &&
    !state.logs.some(
      (x) => x.taskId === log.taskId && x.id !== log.id && (x.date > log.date || (x.date === log.date && x.completedAt > log.completedAt)),
    )
  );
}

export function undoPetCareLog(logId: string): boolean {
  const cur = petsStore.get();
  const entry = scopedPets(cur, miniAppsStore.get().builtInMembers?.pets).logs.find((l) => l.id === logId);
  if (!entry || !canUndoPetCare(cur, entry)) return false;
  const otherSlot = entry.slot ? petSlots(cur.logs, entry.taskId, entry.date).entries.find((l) => l.id !== entry.id) : undefined;
  petsStore.set({
    ...cur,
    tasks: cur.tasks.map((task) =>
      task.id === entry.taskId
        ? {
            ...task,
            undoLogId: otherSlot?.id ?? entry.previousLogId,
            ...(otherSlot ? { dueDate: entry.date } : entry.prevDueDate ? { dueDate: entry.prevDueDate } : {}),
            ...(entry.prevActive !== undefined ? { active: entry.prevActive } : { active: true }),
          }
        : task,
    ),
    logs: cur.logs.filter((l) => l.id !== logId),
    supplies: usedOf(entry).reduce((all, x) => takeSupply(all, x.supplyId, -x.amount), cur.supplies),
  });
  return true;
}

function normQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Never resolve a tie or ignore an unmatched pet name. */
export function findPetCareTaskByQuery(state: PetsState, query: string): { task: PetCareTask; pet: PetProfile; names: string } | null {
  const q = normQuery(query);
  if (!q) return null;
  const qTokens = q.split(' ');
  const petById = new Map(state.pets.map((p) => [p.id, p]));
  let match: { task: PetCareTask; pet: PetProfile; names: string } | null = null;
  for (const task of state.tasks) {
    if (!task.active || (task.endDate && task.endDate < dayKey(new Date()))) continue;
    const own = targetPetIds(task).flatMap((id) => petById.get(id) ?? []);
    const pet = own[0];
    if (!pet) continue;
    const title = normQuery(task.title).split(' ');
    const words = [...normQuery(own.flatMap((p) => [p.name, ...petMates(p).map((m) => m.name)]).join(' ')).split(' '), ...title];
    if (!qTokens.every((token) => words.includes(token)) || !qTokens.some((token) => title.includes(token))) continue;
    if (match) return null;
    match = { task, pet, names: targetNames(task, state.pets) };
  }
  return match;
}

export function prunePetsMember(memberId: string): void {
  petsStore.set((cur) => ({
    ...cur,
    pets: cur.pets.map((p) => (p.memberId === memberId ? { ...p, memberId: undefined } : p)),
    tasks: cur.tasks.map((task) => (task.memberId === memberId ? { ...task, memberId: undefined } : task)),
    logs: cur.logs.map((l) => (l.memberId === memberId ? { ...l, memberId: undefined } : l)),
  }));
}

export function seedPetsStarter(memberIds: readonly string[], lang: 'de' | 'en', today = new Date()): void {
  const base = startOfDay(today);
  const first = memberIds[0];
  const second = memberIds[1] ?? first;
  const dogId = uid();
  const birdId = uid();
  const now = Date.now();
  const pets: PetProfile[] = [
    {
      id: dogId,
      name: 'Bello',
      species: 'dog',
      color: PET_SPECIES_COLOR.dog,
      breed: lang === 'de' ? 'Golden Retriever' : 'Golden Retriever',
      chipNumber: '276098106543210',
      weight: '28 kg',
      vetName: lang === 'de' ? 'Tierarztpraxis Dr. Weber' : 'Dr. Weber Vet Clinic',
      insuranceProvider: 'Agila',
      memberId: first,
      createdAt: now,
    },
    {
      id: birdId,
      name: 'Kiwi',
      species: 'bird',
      color: PET_SPECIES_COLOR.bird,
      breed: lang === 'de' ? 'Wellensittich' : 'Budgerigar',
      ringNumber: 'DE-24-8812',
      memberId: second,
      createdAt: now + 1,
    },
  ];
  const tasks: PetCareTask[] = [
    {
      id: uid(),
      petId: dogId,
      title: lang === 'de' ? 'Wurmkur' : 'Deworming',
      dueDate: dayKey(addDays(base, 4)),
      interval: '3m',
      leadDays: 7,
      memberId: first,
      active: true,
      createdAt: now,
    },
    {
      id: uid(),
      petId: dogId,
      title: lang === 'de' ? 'Impfung & Tollwut-Check' : 'Vaccination & rabies check',
      dueDate: dayKey(addPetMonths(base, 5)),
      interval: '1y',
      leadDays: 30,
      memberId: first,
      active: true,
      createdAt: now + 1,
    },
    {
      id: uid(),
      petId: birdId,
      title: lang === 'de' ? 'Käfig gründlich reinigen' : 'Deep-clean cage',
      dueDate: dayKey(addDays(base, 1)),
      interval: 'weekly',
      leadDays: 1,
      memberId: second,
      active: true,
      createdAt: now + 2,
    },
    {
      id: uid(),
      petId: birdId,
      title: lang === 'de' ? 'Krallen schneiden' : 'Trim claws',
      dueDate: dayKey(addDays(base, 12)),
      interval: '6w',
      leadDays: 5,
      memberId: second,
      active: true,
      createdAt: now + 3,
    },
  ];
  petsStore.set((cur) => ({
    ...cur,
    pets: [...cur.pets, ...pets],
    tasks: [...cur.tasks, ...tasks],
  }));
}

export function buildDemoPets(memberIds: readonly string[], lang: 'de' | 'en', today = new Date()): PetsState {
  const base = startOfDay(today);
  const de = lang === 'de';
  const m0 = memberIds[0];
  const m1 = memberIds[1] ?? m0;
  const now = Date.now();
  const color = PET_SPECIES_COLOR;
  const dog = { petId: demoId(), petName: 'Balu', species: 'dog' as const, color: color.dog };
  const kiwi = demoId();
  const birds = { petId: demoId(), petName: 'Kiwi & Koko', species: 'bird' as const, color: color.bird };
  const task = (
    petId: string,
    title: string,
    inDays: number,
    interval: PetCareInterval,
    leadDays: number,
    extra?: Partial<PetCareTask>,
  ) => ({
    id: demoId(),
    petId,
    title,
    dueDate: dayKey(addDays(base, inDays)),
    interval,
    leadDays,
    active: true,
    createdAt: now - 5000,
    ...extra,
  });
  const feed = task(dog.petId, de ? 'Füttern' : 'Feed', 0, 'twiceDaily', 0);
  const seed = task(birds.petId, de ? 'Futter auffüllen' : 'Refill seed feed', 0, 'daily', 0);
  const water = task(birds.petId, de ? 'Trinkwasser auffüllen' : 'Fresh drinking water', 0, 'daily', 0);
  const cage = task(birds.petId, de ? 'Käfig reinigen' : 'Clean cage', 2, '2w', 1);
  // hours of the current day that are still ahead have not happened yet
  const log = (
    pet: typeof dog | typeof birds,
    title: string,
    taskId: string,
    day: number,
    time: string,
    memberId?: string,
    extra?: Partial<PetCareLog>,
  ) => {
    const at = addDays(base, day);
    at.setHours(Number(time.slice(0, 2)), Number(time.slice(3)));
    const entry: PetCareLog = {
      ...pet,
      id: demoId(),
      taskId,
      title,
      date: dayKey(at),
      completedAt: at.getTime(),
      confirmedActor: !!memberId,
      memberId,
      ...extra,
    };
    return at.getTime() <= now ? [entry] : [];
  };
  const walk = (day: number, time: string, memberId?: string) =>
    log(dog, de ? 'Gassi' : 'Walk', `walk:${dog.petId}`, day, time, memberId, { walk: true });
  const logs = [
    ...walk(0, '12:40', m1),
    ...log(dog, feed.title, feed.id, 0, '07:10', m0, { slot: 'morning', prevDueDate: feed.dueDate, prevActive: true }),
    ...walk(0, '06:45', m0),
    ...log(birds, seed.title, seed.id, -1, '08:20', m1),
    ...log(birds, water.title, water.id, -1, '08:21', m1),
    ...log(dog, feed.title, feed.id, -1, '18:35', m1, { slot: 'evening' }),
    ...log(birds, cage.title, cage.id, -12, '17:05', m1),
  ].sort((a, b) => b.completedAt - a.completedAt);
  const fed = logs.find((l) => l.taskId === feed.id && l.date === feed.dueDate);
  if (fed) feed.undoLogId = fed.id;
  return {
    pets: [
      {
        id: dog.petId,
        name: dog.petName,
        species: dog.species,
        color: dog.color,
        coat: 'sand',
        walks: true,
        breed: 'Labrador',
        birthDate: `${base.getFullYear() - 4}-05-12`,
        chipNumber: '276098104219876',
        weight: '29 kg',
        weightHistory: [
          { date: dayKey(addDays(base, -35)), weight: '28 kg' },
          { date: dayKey(base), weight: '29 kg' },
        ],
        history: [
          {
            id: demoId(),
            date: dayKey(addDays(base, -410)),
            title: de ? 'Zahnstein entfernt, Vollnarkose' : 'Teeth cleaned under anaesthetic',
          },
        ],
        allergies: de ? 'Kein Huhn' : 'No chicken',
        foodNotes: de ? '120 g je Portion' : '120 g per portion',
        lastVaccine: dayKey(addDays(base, -240)),
        sitterNotes: de ? 'Die Leine hängt im Flur.' : 'The leash is in the hall.',
        vetName: de ? 'Kleintierpraxis Sonnenhof' : 'Sun Valley Vet Clinic',
        vetPhone: '030 555 2410',
        insuranceProvider: 'Barmenia',
        insurancePolicy: 'HT-402918',
        createdAt: now - 3000,
      },
      {
        id: birds.petId,
        name: birds.petName,
        species: birds.species,
        color: birds.color,
        coat: 'green',
        breed: de ? 'Wellensittiche' : 'Budgies',
        mates: [
          {
            id: kiwi,
            name: 'Kiwi',
            coat: 'green',
            birthDate: `${base.getFullYear() - 3}-04-02`,
            ringNumber: 'AZ-23-419',
            weight: '41 g',
            weightHistory: [{ date: dayKey(addDays(base, -20)), weight: '41 g' }],
          },
          { id: demoId(), name: 'Koko', coat: 'blue', birthDate: `${base.getFullYear() - 2}-06-18`, ringNumber: 'AZ-24-077' },
        ],
        history: [{ id: demoId(), who: kiwi, date: dayKey(addDays(base, -20)), title: de ? 'Schnabel gekürzt' : 'Beak trimmed' }],
        createdAt: now - 2000,
      },
    ],
    tasks: [
      feed,
      seed,
      water,
      cage,
      task(dog.petId, de ? 'Wurmkur' : 'Deworming', 3, '3m', 7, { memberId: m0 }),
      task(dog.petId, de ? 'Tierarzt: Impfung' : 'Vet: vaccination', 15, 'once', 7, { memberId: m0, time: '10:30' }),
      task(birds.petId, de ? 'Krallen prüfen' : 'Check claws', 9, '6w', 5),
    ],
    logs,
    supplies: [
      {
        id: demoId(),
        petId: dog.petId,
        name: de ? 'Trockenfutter' : 'Dry food',
        kind: 'bulk',
        amount: 4800,
        pack: 12000,
        portion: 120,
        createdAt: 1,
      },
      {
        id: demoId(),
        petId: birds.petId,
        name: de ? 'Körnerfutter' : 'Seed mix',
        kind: 'bulk',
        amount: 420,
        pack: 1000,
        portion: 15,
        createdAt: 2,
      },
      { id: demoId(), petId: birds.petId, name: de ? 'Hirsestangen' : 'Millet sprays', kind: 'count', amount: 3, pack: 5, createdAt: 3 },
      { id: demoId(), petId: birds.petId, name: 'Cracker', kind: 'count', amount: 1, pack: 2, createdAt: 4 },
    ],
  };
}

export function usePets() {
  const state = usePersisted(petsStore);
  const settings = usePersisted(petsSettingsStore);
  return {
    state,
    settings,
    upsertPet,
    removePet,
    upsertTask: upsertPetCareTask,
    createPetWithTasks,
    removeTask: removePetCareTask,
    completeTask: completePetCareTask,
    undoLog: undoPetCareLog,
    logWalk: logPetWalk,
    upsertSupply: upsertPetSupply,
    removeSupply: removePetSupply,
    changeSupply: changePetSupply,
    updateSettings: updatePetsSettings,
  };
}

/* ------------------------------------------------------------------ Calendar Integration */

export function expandPetEvents(
  raw: PetsState,
  settings: PetsSettings,
  range: DateRange,
  allowed = miniAppsStore.get().builtInMembers?.pets,
): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const state = scopedPets(raw, allowed);
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const calName = t('titles.pets');
  const petById = new Map(state.pets.map((p) => [p.id, p]));
  const out: CalEvent[] = [];
  for (const task of state.tasks) {
    if (!task.active || (task.endDate && task.dueDate > task.endDate) || task.dueDate < startKey || task.dueDate >= endKey) continue;
    const pet = targetPetIds(task).flatMap((id) => petById.get(id) ?? [])[0];
    if (!pet) continue;
    const start = parsePetYmd(task.dueDate);
    if (task.time) start.setHours(Number(task.time.slice(0, 2)), Number(task.time.slice(3)));
    const memberId = task.memberId ?? pet.memberId;
    const label = `${targetNames(task, state.pets)}: ${task.title}`;
    out.push({
      key: `pets:${task.id}:${task.dueDate}`,
      petTaskId: task.id,
      title: `🐾 ${label}`,
      start,
      end: task.time ? new Date(start.getTime() + 60 * 60_000) : addDays(start, 1),
      allDay: !task.time,
      notes: task.notes,
      calendarName: calName,
      sourceModuleId: 'pets',
      ...(petTaskKind(task) === 'vet' ? { appointment: true } : {}),
      memberIds: memberId ? [memberId] : [],
    });
  }
  return out;
}

let cachedCalState: PetsState | undefined;
let cachedCalSettings: PetsSettings | undefined;
let cachedAllowed: readonly string[] | undefined;
let cachedCalSnap: { state: PetsState; settings: PetsSettings } | undefined;
function getCalendarSnapshot() {
  const state = petsStore.get();
  const settings = petsSettingsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.pets;
  if (!cachedCalSnap || cachedCalState !== state || cachedCalSettings !== settings || cachedAllowed !== allowed) {
    cachedAllowed = allowed;
    cachedCalState = state;
    cachedCalSettings = settings;
    cachedCalSnap = { state, settings };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'pets',
  subscribe: (fn) => {
    const u1 = petsStore.subscribe(fn);
    const u2 = petsSettingsStore.subscribe(fn);
    const u3 = miniAppsStore.subscribe(fn);
    return () => {
      u1();
      u2();
      u3();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => expandPetEvents(petsStore.get(), petsSettingsStore.get(), range),
});

const PET_LOOKUP_EMOJI: Record<PetSpecies, string> = {
  dog: '🐶',
  cat: '🐱',
  bird: '🦜',
  small: '🐰',
  fish: '🐠',
  reptile: '🦎',
  horse: '🐴',
  custom: '🐾',
};

let cachedLookupSource: readonly PetProfile[] | undefined;
let cachedLookupEntries: readonly PetLookupEntry[] = [];
function getPetLookupSnapshot(): readonly PetLookupEntry[] {
  const pets = petsStore.get().pets;
  if (pets !== cachedLookupSource) {
    cachedLookupSource = pets;
    cachedLookupEntries = pets.flatMap((p) => {
      const entry = (id: string, { name, birthDate }: Pick<PetProfile, 'name' | 'birthDate'>): PetLookupEntry => ({
        id,
        name,
        species: p.species,
        icon: PET_LOOKUP_EMOJI[p.species] ?? '🐾',
        ...(birthDate ? { birthDate } : {}),
      });
      // whoever moved in later is still known by the earlier id, so that birthdays keep their animal
      const moved = (p.mates ?? []).filter((m) => m.id.endsWith(':0') && m.id !== firstMateId(p.id));
      return [entry(p.id, p), ...moved.map((m) => entry(m.id.slice(0, -2), m))];
    });
  }
  return cachedLookupEntries;
}

registerPetLookup({
  subscribe: (fn) => petsStore.subscribe(fn),
  getSnapshot: getPetLookupSnapshot,
});
