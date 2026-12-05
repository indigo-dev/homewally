import type { CalEvent, DateRange } from '../types';
import { addDays } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { registerCalendarProvider } from '../modules/calendarProviders';
import {
  addToShoppingSink,
  registerShoppingCatalogProvider,
  removeFromShoppingSink,
  type ExternalShoppingCategory,
} from '../modules/shoppingProviders';
import { t } from '../i18n';

const KEY = 'fc.schoolExtras';

export const SUPPLY_PRESETS = [
  'gridA4',
  'linedA4',
  'gridA5',
  'linedA5',
  'vocabA5',
  'vocabA4',
  'musicBook',
  'drawingPad',
  'folder',
  'ruler',
  'setSquare',
  'compass',
  'pen',
  'pencil',
  'coloredPencils',
  'eraser',
  'sharpener',
  'glue',
  'scissors',
  'gymBag',
] as const;
export type SupplyPresetId = (typeof SUPPLY_PRESETS)[number];

export interface SchoolSupply {
  id: string;
  name: string;
  /** optional details like cover colour or line type */
  detail?: string;
  memberId?: string;
  subjectId?: string;
  status: 'needed' | 'have';
  createdAt: number;
}

export interface SchoolExam {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  memberId?: string;
  subjectId?: string;
  notes?: string;
  createdAt: number;
}

export interface SchoolExtrasState {
  supplies: SchoolSupply[];
  exams: SchoolExam[];
  /** subjectId -> short packing reminder (e.g. "Hallenschuhe & Trinkflasche") */
  packHints: Record<string, string>;
  /** Automatically sync needed school supplies into the Shopping list under a dedicated "School" category. */
  syncSuppliesToShopping?: boolean;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseSupply(raw: unknown): SchoolSupply | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  return {
    id: raw.id,
    name,
    detail: typeof raw.detail === 'string' && raw.detail.trim() ? raw.detail.trim() : undefined,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : undefined,
    status: raw.status === 'have' ? 'have' : 'needed',
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseExam(raw: unknown): SchoolExam | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!title || !date) return null;
  return {
    id: raw.id,
    title,
    date,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseState(raw: unknown): SchoolExtrasState {
  const r = isRecord(raw) ? raw : {};
  const supplies = Array.isArray(r.supplies) ? r.supplies.map(parseSupply).filter((s): s is SchoolSupply => !!s) : [];
  const exams = Array.isArray(r.exams) ? r.exams.map(parseExam).filter((e): e is SchoolExam => !!e) : [];
  const packHints: Record<string, string> = {};
  if (isRecord(r.packHints)) {
    for (const [k, v] of Object.entries(r.packHints)) {
      if (k && typeof v === 'string' && v.trim()) packHints[k] = v.trim();
    }
  }
  return {
    supplies,
    exams,
    packHints,
    syncSuppliesToShopping: r.syncSuppliesToShopping === true,
  };
}

export function supplyEmojiFor(name: string): string {
  const low = name.toLowerCase();
  if (low.includes('vokabel') || low.includes('vocab')) return '📙';
  if (low.includes('kariert') || low.includes('squared')) return '📘';
  if (low.includes('liniert') || low.includes('lined')) return '📗';
  if (low.includes('noten') || low.includes('music')) return '🎵';
  if (low.includes('zeichen') || low.includes('drawing')) return '🎨';
  if (low.includes('hefter') || low.includes('folder')) return '📂';
  if (low.includes('geodreieck') || low.includes('set square')) return '📐';
  if (low.includes('lineal') || low.includes('ruler')) return '📏';
  if (low.includes('zirkel') || low.includes('compass')) return '🧭';
  if (low.includes('füller') || low.includes('pen')) return '🖋️';
  if (low.includes('buntstift') || low.includes('colour')) return '🖍️';
  if (low.includes('radier') || low.includes('eraser')) return '🧽';
  if (low.includes('klebe') || low.includes('glue')) return '🧴';
  if (low.includes('schere') || low.includes('scissor')) return '✂️';
  if (low.includes('turn') || low.includes('pe ')) return '👟';
  return '✏️';
}

export const schoolExtrasStore = persisted<SchoolExtrasState>(KEY, parseState);

export const schoolShoppingItemId = (supplyId: string) => `ext:school:${supplyId}`;

export function addSchoolSupply(item: Omit<SchoolSupply, 'id' | 'createdAt' | 'status'>): SchoolSupply {
  const entry: SchoolSupply = {
    ...item,
    id: uid(),
    name: item.name.trim(),
    detail: item.detail?.trim() || undefined,
    status: 'needed',
    createdAt: Date.now(),
  };
  schoolExtrasStore.set((s) => ({ ...s, supplies: [entry, ...s.supplies] }));
  if (schoolExtrasStore.get().syncSuppliesToShopping) {
    addToShoppingSink(schoolShoppingItemId(entry.id), 1);
  }
  return entry;
}

export function toggleSchoolSupply(id: string): void {
  let nextStatus: 'needed' | 'have' | null = null;
  schoolExtrasStore.set((s) => ({
    ...s,
    supplies: s.supplies.map((x) => {
      if (x.id !== id) return x;
      nextStatus = x.status === 'needed' ? 'have' : 'needed';
      return { ...x, status: nextStatus };
    }),
  }));
  if (schoolExtrasStore.get().syncSuppliesToShopping && nextStatus) {
    if (nextStatus === 'needed') addToShoppingSink(schoolShoppingItemId(id), 1);
    else removeFromShoppingSink(schoolShoppingItemId(id));
  }
}

export function removeSchoolSupply(id: string): void {
  schoolExtrasStore.set((s) => ({ ...s, supplies: s.supplies.filter((x) => x.id !== id) }));
  removeFromShoppingSink(schoolShoppingItemId(id));
}

export function clearNeededSchoolSupplies(memberId?: string): void {
  const cur = schoolExtrasStore.get();
  const toClear = cur.supplies.filter((x) => x.status === 'needed' && (!memberId || !x.memberId || x.memberId === memberId));
  if (toClear.length === 0) return;
  const ids = new Set(toClear.map((x) => x.id));
  schoolExtrasStore.set((s) => ({ ...s, supplies: s.supplies.filter((x) => !ids.has(x.id)) }));
  for (const x of toClear) removeFromShoppingSink(schoolShoppingItemId(x.id));
}

export function setSyncSuppliesToShopping(enabled: boolean): void {
  schoolExtrasStore.set((s) => ({ ...s, syncSuppliesToShopping: enabled }));
  if (enabled) {
    for (const sup of schoolExtrasStore.get().supplies) {
      if (sup.status === 'needed') addToShoppingSink(schoolShoppingItemId(sup.id), 1);
    }
  }
}

export function addSchoolExam(exam: Omit<SchoolExam, 'id' | 'createdAt'>): SchoolExam {
  const entry: SchoolExam = {
    ...exam,
    id: uid(),
    title: exam.title.trim(),
    notes: exam.notes?.trim() || undefined,
    createdAt: Date.now(),
  };
  schoolExtrasStore.set((s) => ({ ...s, exams: [...s.exams, entry].sort((a, b) => a.date.localeCompare(b.date)) }));
  return entry;
}

export function removeSchoolExam(id: string): void {
  schoolExtrasStore.set((s) => ({ ...s, exams: s.exams.filter((x) => x.id !== id) }));
}

export function setPackHint(subjectId: string, hint: string): void {
  const clean = hint.trim();
  schoolExtrasStore.set((s) => {
    const next = { ...s.packHints };
    if (clean) next[subjectId] = clean;
    else delete next[subjectId];
    return { ...s, packHints: next };
  });
}

export function pruneSchoolExtrasMember(memberId: string): void {
  schoolExtrasStore.set((s) => ({
    ...s,
    supplies: s.supplies.map((x) => (x.memberId === memberId ? { ...x, memberId: undefined } : x)),
    exams: s.exams.map((x) => (x.memberId === memberId ? { ...x, memberId: undefined } : x)),
  }));
}

export function useSchoolExtras() {
  const state = usePersisted(schoolExtrasStore);
  return {
    ...state,
    addSupply: addSchoolSupply,
    toggleSupply: toggleSchoolSupply,
    removeSupply: removeSchoolSupply,
    clearNeededSupplies: clearNeededSchoolSupplies,
    setSyncSuppliesToShopping,
    addExam: addSchoolExam,
    removeExam: removeSchoolExam,
    setPackHint,
  };
}

/** Returns unique packing hints for a list of subject IDs on a school day. */
export function packHintsForSubjects(subjectIds: readonly (string | null | undefined)[], packHints: Record<string, string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of subjectIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const hint = packHints[id];
    if (hint) out.push(hint);
  }
  return out;
}

/** Expands school exams into all-day Calendar events via the standardized MiniAppCalendarProvider. */
export function expandSchoolExams(exams: SchoolExam[], range: DateRange): CalEvent[] {
  if (exams.length === 0) return [];
  const calName = t('nav.timetable');
  const out: CalEvent[] = [];
  for (const ex of exams) {
    const [y, m, d] = ex.date.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = addDays(start, 1);
    if (end <= range.start || start >= range.end) continue;
    out.push({
      key: `school-exam:${ex.id}`,
      title: `📝 ${ex.title}`,
      start,
      end,
      allDay: true,
      notes: ex.notes,
      calendarName: calName,
      sourceModuleId: 'timetable',
      memberIds: ex.memberId ? [ex.memberId] : [],
    });
  }
  return out;
}

// Register School exams with standardized Calendar provider
registerCalendarProvider({
  moduleId: 'timetable',
  subscribe: (fn) => schoolExtrasStore.subscribe(fn),
  getSnapshot: () => schoolExtrasStore.get().exams,
  expand: (range) => expandSchoolExams(schoolExtrasStore.get().exams, range),
});

// Register School supplies & custom "School" category with the generic Shopping collector
registerShoppingCatalogProvider({
  moduleId: 'timetable',
  subscribe: (fn) => schoolExtrasStore.subscribe(fn),
  getSnapshot: () => {
    const s = schoolExtrasStore.get();
    return `${s.supplies.length}:${s.supplies.map((x) => `${x.id}:${x.status}`).join(',')}:${s.syncSuppliesToShopping ? 1 : 0}`;
  },
  getCategories: (): ExternalShoppingCategory[] => [
    {
      id: 'school',
      label: t('schoolExtras.shoppingCategoryLabel'),
      short: t('schoolExtras.shoppingCategoryShort'),
      icon: '🎒',
      color: '#4f46e5',
      sourceModuleId: 'timetable',
    },
  ],
  getItems: () =>
    schoolExtrasStore
      .get()
      .supplies.filter((s) => s.status === 'needed')
      .map((s) => ({
        id: schoolShoppingItemId(s.id),
        name: s.detail ? `${s.name} (${s.detail})` : s.name,
        emoji: supplyEmojiFor(s.name),
        cat: 'school',
        sourceModuleId: 'timetable' as const,
      })),
});
