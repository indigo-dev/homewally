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
  /** Optional primary responsible family member */
  memberId?: string;
  createdAt: number;
}

export interface PetCareTask {
  undoLogId?: string;
  endDate?: string;
  shareNotes?: boolean;
  id: string;
  petId: string;
  title: string;
  /** YYYY-MM-DD next due date */
  dueDate: string;
  interval: PetCareInterval;
  /** Days ahead to mark as upcoming/attention */
  leadDays: number;
  memberId?: string;
  notes?: string;
  active: boolean;
  createdAt: number;
}

export type PetSlot = 'morning' | 'evening';
export const PET_SLOTS: readonly PetSlot[] = ['morning', 'evening'];
export interface PetCareLog {
  slot?: PetSlot;
  confirmedActor?: boolean;
  previousLogId?: string;
  sitter?: boolean;
  sitterName?: string;
  id: string;
  taskId: string;
  petId: string;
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

export const PET_SPECIES_PRESETS: Record<PetSpecies, readonly PetCarePreset[]> = {
  dog: [
    { id: 'feed', de: 'Füttern (morgens & abends)', en: 'Feeding (morning & evening)', interval: 'twiceDaily', leadDays: 0 },
    { id: 'walk', de: 'Gassi', en: 'Walk', interval: 'daily', leadDays: 0 },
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
    { id: 'feed', de: 'Füttern (morgens & abends)', en: 'Feeding (morning & evening)', interval: 'twiceDaily', leadDays: 0 },
    { id: 'litter', de: 'Katzenklo komplett reinigen', en: 'Deep-clean litter box', interval: '2w', leadDays: 2, selectedByDefault: true },
    { id: 'deworm', de: 'Wurmkur', en: 'Deworming', interval: '3m', leadDays: 7, selectedByDefault: true },
    { id: 'vaccine', de: 'Impfung (Katzenschnupfen/-seuche)', en: 'Vaccinations', interval: '1y', leadDays: 30, selectedByDefault: true },
    { id: 'flea', de: 'Floh- & Zeckenschutz', en: 'Flea & tick treatment', interval: '1m', leadDays: 5 },
    { id: 'vet', de: 'Tierarzt-Vorsorge & Zähne', en: 'Vet & dental checkup', interval: '1y', leadDays: 30 },
  ],
  bird: [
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
  if (!allowed.length) return { pets: [], tasks: [], logs: [] };
  const visible = (x: { memberId?: string }) => !x.memberId || allowed.includes(x.memberId);
  const pets = state.pets.filter(visible);
  const ids = new Set(pets.map((p) => p.id));
  const tasks = state.tasks.filter((x) => ids.has(x.petId) && visible(x));
  const sharedTasks = new Set(tasks.map((x) => x.id));
  const hidden = new Set(state.tasks.filter((x) => !visible(x)).map((x) => x.id));
  // A shared routine must not look unrecorded just because the actor left the scope.
  const logs = state.logs.flatMap((x): PetCareLog[] => {
    if (!ids.has(x.petId) || hidden.has(x.taskId)) return [];
    if (visible(x)) return [x];
    if (!sharedTasks.has(x.taskId)) return [];
    return [{ ...x, memberId: undefined, confirmedActor: false, prevDueDate: undefined, previousLogId: undefined }];
  });
  return { pets, tasks, logs };
}

export function petCareRows(state: PetsState, today: Date) {
  const pets = new Map(state.pets.map((p) => [p.id, p]));
  return state.tasks
    .flatMap((task) => {
      const pet = pets.get(task.petId);
      if (!pet || !task.active || (task.endDate && task.endDate < dayKey(today))) return [];
      return [
        {
          task,
          pet,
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
    ...(Array.isArray(raw.weightHistory)
      ? {
          weightHistory: raw.weightHistory.flatMap((v) =>
            isRecord(v) && typeof v.date === 'string' && (v.date === '' || validPetDate(v.date)) && cleanStr(v.weight, 40)
              ? [{ date: v.date, weight: cleanStr(v.weight, 40)! }]
              : [],
          ),
        }
      : {}),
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
    ...(cleanStr(raw.memberId, 96) ? { memberId: cleanStr(raw.memberId, 96) } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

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
    petId: raw.petId,
    undoLogId: cleanStr(raw.undoLogId),
    ...(typeof raw.endDate === 'string' && validPetDate(raw.endDate) ? { endDate: raw.endDate } : {}),
    ...(raw.shareNotes === true ? { shareNotes: true } : {}),
    title,
    dueDate: raw.dueDate,
    interval,
    leadDays,
    ...(cleanStr(raw.memberId, 96) ? { memberId: cleanStr(raw.memberId, 96) } : {}),
    ...(cleanStr(raw.notes, 300) ? { notes: cleanStr(raw.notes, 300) } : {}),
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
    ...(raw.confirmedActor === true ? { confirmedActor: true } : {}),
    ...(raw.sitter === true ? { sitter: true, sitterName: cleanStr(raw.sitterName, 48) } : {}),
    ...(cleanStr(raw.previousLogId) ? { previousLogId: cleanStr(raw.previousLogId) } : {}),
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
    petId: typeof raw.petId === 'string' ? raw.petId : '',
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

export function parsePetsState(raw: unknown): PetsState {
  const r = isRecord(raw) ? raw : {};
  const pets = Array.isArray(r.pets) ? r.pets.map(parsePet).filter((x): x is PetProfile => x !== null) : [];
  const petIds = new Set(pets.map((p) => p.id));
  const tasks = Array.isArray(r.tasks) ? r.tasks.map(parseTask).filter((x): x is PetCareTask => x !== null && petIds.has(x.petId)) : [];
  const logs = Array.isArray(r.logs)
    ? r.logs
        .map(parseLog)
        .filter((x): x is PetCareLog => x !== null)
        .slice(0, 150)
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
  return { pets, tasks, logs };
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

export function upsertPet(draft: Omit<PetProfile, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): PetProfile {
  const before = petsStore.get().pets.find((p) => p.id === draft.id);
  const saved: PetProfile = {
    ...draft,
    id: draft.id ?? uid(),
    name: draft.name.trim().slice(0, 80),
    createdAt: draft.createdAt ?? Date.now(),
  };
  petsStore.set((cur) => {
    if (before?.weightHistory?.length) saved.weightHistory = before.weightHistory;
    else if (before?.weight) saved.weightHistory = [{ date: '', weight: before.weight }];
    if (saved.weight && saved.weight !== before?.weight)
      saved.weightHistory = [...(saved.weightHistory ?? []), { date: dayKey(new Date()), weight: saved.weight }];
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
    tasks: cur.tasks.filter((task) => task.petId !== petId),
  }));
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
  if (!petDraft.name.trim() || taskDrafts.some((d) => !d.title.trim() || !validPetDate(d.dueDate)))
    throw new Error('Invalid pet care draft');
  const pet: PetProfile = {
    ...petDraft,
    ...(petDraft.weight ? { weightHistory: [{ date: dayKey(new Date()), weight: petDraft.weight }] } : {}),
    id: uid(),
    name: petDraft.name.trim().slice(0, 80),
    createdAt: Date.now(),
  };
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
  const log: PetCareLog = {
    ...(slot ? { slot } : {}),
    ...(sitter ? { sitter: true, sitterName: sitter } : {}),
    confirmedActor: !!memberId || !!sitter,
    previousLogId: task.undoLogId,
    id: uid(),
    taskId: task.id,
    petId: task.petId,
    petName: pet.name,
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
    logs: [log, ...state.logs].slice(0, 150),
  }));
  return log;
}

export function canUndoPetCare(state: PetsState, log: PetCareLog) {
  return (
    !!log.prevDueDate &&
    validPetDate(log.prevDueDate) &&
    state.tasks.some((x) => x.id === log.taskId && x.petId === log.petId && x.undoLogId === log.id) &&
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
export function findPetCareTaskByQuery(state: PetsState, query: string): { task: PetCareTask; pet: PetProfile } | null {
  const q = normQuery(query);
  if (!q) return null;
  const qTokens = q.split(' ');
  const petById = new Map(state.pets.map((p) => [p.id, p]));
  let match: { task: PetCareTask; pet: PetProfile } | null = null;
  for (const task of state.tasks) {
    if (!task.active || (task.endDate && task.endDate < dayKey(new Date()))) continue;
    const pet = petById.get(task.petId);
    if (!pet) continue;
    const title = normQuery(task.title).split(' ');
    const words = [...normQuery(pet.name).split(' '), ...title];
    if (!qTokens.every((token) => words.includes(token)) || !qTokens.some((token) => title.includes(token))) continue;
    if (match) return null;
    match = { task, pet };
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
  const m0 = memberIds[0];
  const m1 = memberIds[1] ?? m0;
  const dogId = demoId();
  const birdId = demoId();
  const catId = demoId();
  const birdTask1Id = demoId();
  const now = Date.now();
  return {
    pets: [
      {
        id: dogId,
        name: 'Balu',
        species: 'dog',
        color: PET_SPECIES_COLOR.dog,
        breed: lang === 'de' ? 'Labrador' : 'Labrador',
        birthDate: `${base.getFullYear() - 4}-05-12`,
        chipNumber: '276098104219876',
        weight: '29 kg',
        weightHistory: [
          { date: dayKey(addDays(base, -35)), weight: '28 kg' },
          { date: dayKey(base), weight: '29 kg' },
        ],
        allergies: lang === 'de' ? 'Kein Huhn' : 'No chicken',
        foodNotes: lang === 'de' ? '120 g je Portion' : '120 g per portion',
        lastVaccine: dayKey(addDays(base, -240)),
        sitterNotes: lang === 'de' ? 'Die Leine hängt im Flur.' : 'The leash is in the hall.',
        vetName: lang === 'de' ? 'Kleintierpraxis Sonnenhof' : 'Sun Valley Vet Clinic',
        vetPhone: '030 555 2410',
        insuranceProvider: 'Barmenia',
        insurancePolicy: 'HT-402918',
        memberId: m0,
        createdAt: now - 3000,
      },
      {
        id: birdId,
        name: 'Koko',
        species: 'bird',
        color: PET_SPECIES_COLOR.bird,
        breed: lang === 'de' ? 'Wellensittich' : 'Budgie',
        ringNumber: 'AZ-23-419',
        memberId: m1,
        createdAt: now - 2000,
      },
      {
        id: catId,
        name: 'Mila',
        species: 'cat',
        color: PET_SPECIES_COLOR.cat,
        breed: lang === 'de' ? 'Europäisch Kurzhaar' : 'European Shorthair',
        chipNumber: '276098104299112',
        livingMode: 'indoor',
        weight: '4,2 kg',
        vetName: lang === 'de' ? 'Kleintierpraxis Sonnenhof' : 'Sun Valley Vet Clinic',
        memberId: m0,
        createdAt: now - 1000,
      },
    ],
    tasks: [
      {
        id: demoId(),
        petId: dogId,
        title: lang === 'de' ? 'Füttern' : 'Feed',
        dueDate: dayKey(base),
        interval: 'twiceDaily',
        leadDays: 0,
        active: true,
        createdAt: now - 4000,
      },
      {
        id: birdTask1Id,
        petId: birdId,
        title: lang === 'de' ? 'Käfig gründlich reinigen' : 'Deep-clean cage',
        dueDate: dayKey(base),
        interval: 'weekly',
        leadDays: 1,
        memberId: m1,
        active: true,
        createdAt: now - 3000,
      },
      {
        id: demoId(),
        petId: dogId,
        title: lang === 'de' ? 'Wurmkur' : 'Deworming',
        dueDate: dayKey(addDays(base, 3)),
        interval: '3m',
        leadDays: 7,
        memberId: m0,
        active: true,
        createdAt: now - 2000,
      },
      {
        id: demoId(),
        petId: birdId,
        title: lang === 'de' ? 'Krallen schneiden' : 'Trim claws',
        dueDate: dayKey(addDays(base, 9)),
        interval: '6w',
        leadDays: 5,
        memberId: m1,
        active: true,
        createdAt: now - 1500,
      },
      {
        id: demoId(),
        petId: dogId,
        title: lang === 'de' ? 'Impfung & Tollwut-Check' : 'Vaccination & rabies check',
        dueDate: dayKey(addPetMonths(base, 4)),
        interval: '1y',
        leadDays: 30,
        memberId: m0,
        active: true,
        createdAt: now - 1000,
      },
      {
        id: demoId(),
        petId: catId,
        title: lang === 'de' ? 'Katzenklo komplett reinigen' : 'Deep-clean litter box',
        dueDate: dayKey(addDays(base, 5)),
        interval: '2w',
        leadDays: 2,
        memberId: m0,
        active: true,
        createdAt: now - 500,
      },
    ],
    logs: [
      {
        id: demoId(),
        taskId: birdTask1Id,
        petId: birdId,
        petName: 'Koko',
        species: 'bird',
        color: PET_SPECIES_COLOR.bird,
        title: lang === 'de' ? 'Käfig gründlich reinigen' : 'Deep-clean cage',
        date: dayKey(addDays(base, -7)),
        completedAt: now - 7 * 86_400_000,
        memberId: m1,
      },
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
    const pet = petById.get(task.petId);
    if (!pet) continue;
    const start = parsePetYmd(task.dueDate);
    const memberId = task.memberId ?? pet.memberId;
    const label = `${pet.name}: ${task.title}`;
    out.push({
      key: `pets:${task.id}:${task.dueDate}`,
      petTaskId: task.id,
      title: `🐾 ${label}`,
      start,
      end: addDays(start, 1),
      allDay: true,
      notes: task.notes,
      calendarName: calName,
      sourceModuleId: 'pets',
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
    cachedLookupEntries = pets.map((p) => ({
      id: p.id,
      name: p.name,
      species: p.species,
      icon: PET_LOOKUP_EMOJI[p.species] ?? '🐾',
      ...(p.birthDate ? { birthDate: p.birthDate } : {}),
    }));
  }
  return cachedLookupEntries;
}

registerPetLookup({
  subscribe: (fn) => petsStore.subscribe(fn),
  getSnapshot: getPetLookupSnapshot,
});
