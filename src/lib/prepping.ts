import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import {
  acceptsExternalShoppingItems,
  addNamedToShoppingSink,
  addToShoppingSink,
  isItemOnShoppingSink,
  registerShoppingCatalogProvider,
  removeFromShoppingSink,
  resolveShoppingItemId,
  subscribeShoppingItemChecked,
  subscribeShoppingItemRestored,
  type ShoppingCategoryId,
} from '../modules/shoppingProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeNinaArs } from './nina';

const KEY = 'fc.prepping';
const SETTINGS_KEY = 'fc.prepping.settings';

export const PREP_CATEGORIES = [
  'water',
  'food',
  'light',
  'radio',
  'power',
  'firstAid',
  'cooking',
  'hygiene',
  'documents',
  'tools',
  'familyCare',
  'grabBag',
] as const;
export type PrepCategory = (typeof PREP_CATEGORIES)[number];

export const PREP_LOCATIONS = ['pantry', 'cellar', 'kitchen', 'backpack', 'garage', 'car'] as const;
export type PrepLocation = (typeof PREP_LOCATIONS)[number];

export const PREP_TYPE_GROUP_IDS = ['foodWater', 'techTools', 'careHealth', 'docsGrab'] as const;
export type PrepTypeGroupId = (typeof PREP_TYPE_GROUP_IDS)[number];

export const PREP_TYPE_GROUP_CATEGORIES: Record<PrepTypeGroupId, readonly PrepCategory[]> = {
  foodWater: ['water', 'food'],
  techTools: ['power', 'light', 'radio', 'cooking', 'tools'],
  careHealth: ['firstAid', 'familyCare', 'hygiene'],
  docsGrab: ['documents', 'grabBag'],
};

export const PREP_TYPE_GROUP_ICON: Record<PrepTypeGroupId, PrepCategory> = {
  foodWater: 'water',
  techTools: 'power',
  careHealth: 'firstAid',
  docsGrab: 'grabBag',
};

export type PrepStatusBucket = 'expiring' | 'low' | 'ok';
export const PREP_STATUS_BUCKETS: readonly PrepStatusBucket[] = ['expiring', 'low', 'ok'];

export type PreppingFeatureId = 'dashboard' | 'inventory' | 'checklist';
export const PREPPING_FEATURE_ORDER: readonly PreppingFeatureId[] = ['dashboard', 'inventory', 'checklist'];

export interface PreppingFeatures {
  inventory: boolean;
  checklist: boolean;
}

export const PREP_CATEGORY_COLORS: Record<PrepCategory, string> = {
  water: '#0ea5e9',
  food: '#f59e0b',
  light: '#eab308',
  radio: '#8b5cf6',
  power: '#10b981',
  firstAid: '#ef4444',
  cooking: '#f97316',
  hygiene: '#06b6d4',
  documents: '#6366f1',
  tools: '#64748b',
  familyCare: '#ec4899',
  grabBag: '#14b8a6',
};

export interface PrepItem {
  id: string;
  name: string;
  category: PrepCategory;
  /** Optional override colour for the icon badge */
  color?: string;
  quantity: number;
  target: number;
  unit: string;
  location: PrepLocation;
  /** Optional best-before / expiry date (YYYY-MM-DD) */
  expiresAt?: string;
  notes?: string;
  createdAt: number;
}

export interface PrepChecklistItem {
  id: string;
  title: string;
  category: PrepCategory;
  done: boolean;
  /** Optional responsible family member */
  memberId?: string;
  tip?: string;
}

export interface PrepContact {
  id: string;
  name: string;
  role: string;
  phone: string;
}

export interface PrepEmergencyPlan {
  meetingPointNear: string;
  meetingPointFar: string;
  radioStation: string;
  waterShutoff: string;
  fuseBox: string;
  gasShutoff: string;
  fireExtinguisher: string;
  firstAidLocation: string;
  documentsLocation: string;
  contacts: PrepContact[];
}

export interface PrepShoppingLink {
  shoppingItemId: string;
  qty: number;
  addedAt: number;
  /** Set when checked off in Shopping; cleared when applied to stock or dismissed */
  boughtAt?: number;
  boughtQty?: number;
}

export interface PreppingState {
  items: PrepItem[];
  /** Built-in checklist IDs ticked off */
  checkedIds: string[];
  /** Custom user-added checklist entries */
  customChecklist: PrepChecklistItem[];
  /** Responsible member per built-in checklist ID */
  checklistAssignees: Record<string, string>;
  /** Active emergency scenario checked steps: `${scenarioId}:${stepIndex}` */
  scenarioChecked: string[];
  plan: PrepEmergencyPlan;
  /** Optional local tracking of items sent to Shopping (omitted when empty) */
  shoppingLinks?: Record<string, PrepShoppingLink>;
}

export interface PreppingSettings {
  /** Target days of self-sufficiency (BBK recommends 10 days) */
  targetDays: number;
  /** Optional manual override for household size (0 = use family member count, min 1) */
  householdOverride: number;
  /** Days before expiry when items trigger the orange "expiring soon" warning */
  expiryWarnDays: number;
  /** Emit calendar reminders for soon-expiring supplies */
  showInCalendar: boolean;
  /** Modular Wapp features (`dashboard` is Basic and always on) */
  features: PreppingFeatures;
  /** Order of enabled views; the first enabled entry is the default view */
  featureOrder: PreppingFeatureId[];
  /** Optional official German BBK/NINA civil protection alerts */
  ninaEnabled?: boolean;
  /** 12-digit German ARS region code (Amtlicher Regionalschlüssel) */
  ninaArs?: string;
  /** Display label for the chosen NINA region */
  ninaRegionName?: string;
}

export type ExpiryStatus = 'none' | 'ok' | 'soon' | 'expired';

const CAT_SET = new Set<string>(PREP_CATEGORIES);
const LOC_SET = new Set<string>(PREP_LOCATIONS);
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function defaultEmergencyPlan(): PrepEmergencyPlan {
  return {
    meetingPointNear: '',
    meetingPointFar: '',
    radioStation: '',
    waterShutoff: '',
    fuseBox: '',
    gasShutoff: '',
    fireExtinguisher: '',
    firstAidLocation: '',
    documentsLocation: '',
    contacts: [],
  };
}

export function defaultPreppingState(): PreppingState {
  return {
    items: [],
    checkedIds: [],
    customChecklist: [],
    checklistAssignees: {},
    scenarioChecked: [],
    plan: defaultEmergencyPlan(),
  };
}

export function defaultPreppingSettings(): PreppingSettings {
  return {
    targetDays: 10,
    householdOverride: 0,
    expiryWarnDays: 30,
    showInCalendar: true,
    features: {
      inventory: true,
      checklist: true,
    },
    featureOrder: [...PREPPING_FEATURE_ORDER],
  };
}

export function isPreppingFeatureEnabled(settings: PreppingSettings, id: PreppingFeatureId): boolean {
  if (id === 'dashboard') return true;
  return settings.features[id];
}

export function enabledPreppingFeatures(settings: PreppingSettings): PreppingFeatureId[] {
  return settings.featureOrder.filter((id) => isPreppingFeatureEnabled(settings, id));
}

export function defaultPreppingFeature(settings: PreppingSettings): PreppingFeatureId {
  return enabledPreppingFeatures(settings)[0] ?? 'dashboard';
}

function sanitizeItem(raw: unknown): PrepItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const category: PrepCategory = typeof raw.category === 'string' && CAT_SET.has(raw.category) ? (raw.category as PrepCategory) : 'food';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color.trim()) ? raw.color.trim() : undefined;
  const quantity = typeof raw.quantity === 'number' && Number.isFinite(raw.quantity) ? Math.max(0, Math.round(raw.quantity * 10) / 10) : 0;
  const target = typeof raw.target === 'number' && Number.isFinite(raw.target) && raw.target > 0 ? Math.round(raw.target * 10) / 10 : 1;
  const unit = typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim() : '×';
  const location: PrepLocation = typeof raw.location === 'string' && LOC_SET.has(raw.location) ? (raw.location as PrepLocation) : 'pantry';
  const expiresAt = typeof raw.expiresAt === 'string' && YMD_RE.test(raw.expiresAt) ? raw.expiresAt : undefined;
  const notes = typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined;
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  return { id: raw.id, name, category, color, quantity, target, unit, location, expiresAt, notes, createdAt };
}

function sanitizeCustomChecklist(raw: unknown): PrepChecklistItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const category: PrepCategory = typeof raw.category === 'string' && CAT_SET.has(raw.category) ? (raw.category as PrepCategory) : 'tools';
  return {
    id: raw.id,
    title,
    category,
    done: raw.done === true,
    memberId: typeof raw.memberId === 'string' && raw.memberId ? raw.memberId : undefined,
    tip: typeof raw.tip === 'string' && raw.tip.trim() ? raw.tip.trim() : undefined,
  };
}

function sanitizeContact(raw: unknown): PrepContact | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  if (!name && !phone) return null;
  return {
    id: raw.id,
    name: name || phone,
    role: typeof raw.role === 'string' ? raw.role.trim() : '',
    phone,
  };
}

function sanitizePlan(raw: unknown): PrepEmergencyPlan {
  const def = defaultEmergencyPlan();
  if (!isRecord(raw)) return def;
  const str = (k: keyof PrepEmergencyPlan) => (typeof raw[k] === 'string' ? (raw[k] as string).trim() : '');
  return {
    meetingPointNear: str('meetingPointNear'),
    meetingPointFar: str('meetingPointFar'),
    radioStation: str('radioStation'),
    waterShutoff: str('waterShutoff'),
    fuseBox: str('fuseBox'),
    gasShutoff: str('gasShutoff'),
    fireExtinguisher: str('fireExtinguisher'),
    firstAidLocation: str('firstAidLocation'),
    documentsLocation: str('documentsLocation'),
    contacts: Array.isArray(raw.contacts) ? raw.contacts.map(sanitizeContact).filter((x): x is PrepContact => Boolean(x)) : [],
  };
}

export function sanitizePreppingState(raw: unknown): PreppingState {
  if (!isRecord(raw)) return defaultPreppingState();
  const items = Array.isArray(raw.items) ? raw.items.map(sanitizeItem).filter((x): x is PrepItem => Boolean(x)) : [];
  const checkedIds = Array.isArray(raw.checkedIds)
    ? [...new Set(raw.checkedIds.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const customChecklist = Array.isArray(raw.customChecklist)
    ? raw.customChecklist.map(sanitizeCustomChecklist).filter((x): x is PrepChecklistItem => Boolean(x))
    : [];
  const checklistAssignees: Record<string, string> = {};
  if (isRecord(raw.checklistAssignees)) {
    for (const [k, v] of Object.entries(raw.checklistAssignees)) {
      if (typeof v === 'string' && v.length > 0) checklistAssignees[k] = v;
    }
  }
  const scenarioChecked = Array.isArray(raw.scenarioChecked)
    ? [...new Set(raw.scenarioChecked.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const shoppingLinks: Record<string, PrepShoppingLink> = {};
  if (isRecord(raw.shoppingLinks)) {
    for (const [prepId, val] of Object.entries(raw.shoppingLinks)) {
      if (!isRecord(val) || typeof val.shoppingItemId !== 'string' || !val.shoppingItemId) continue;
      const qty = typeof val.qty === 'number' && Number.isFinite(val.qty) && val.qty >= 1 ? Math.round(val.qty) : 1;
      const addedAt = typeof val.addedAt === 'number' && Number.isFinite(val.addedAt) ? val.addedAt : Date.now();
      const boughtAt = typeof val.boughtAt === 'number' && Number.isFinite(val.boughtAt) ? val.boughtAt : undefined;
      const boughtQty =
        typeof val.boughtQty === 'number' && Number.isFinite(val.boughtQty) && val.boughtQty >= 1 ? Math.round(val.boughtQty) : undefined;
      shoppingLinks[prepId] = {
        shoppingItemId: val.shoppingItemId,
        qty,
        addedAt,
        ...(boughtAt !== undefined ? { boughtAt } : {}),
        ...(boughtQty !== undefined ? { boughtQty } : {}),
      };
    }
  }
  return {
    items,
    checkedIds,
    customChecklist,
    checklistAssignees,
    scenarioChecked,
    plan: sanitizePlan(raw.plan),
    ...(Object.keys(shoppingLinks).length > 0 ? { shoppingLinks } : {}),
  };
}

export function sanitizePreppingSettings(raw: unknown): PreppingSettings {
  const def = defaultPreppingSettings();
  if (!isRecord(raw)) return def;
  const targetDays =
    typeof raw.targetDays === 'number' && Number.isFinite(raw.targetDays)
      ? Math.max(3, Math.min(30, Math.round(raw.targetDays)))
      : def.targetDays;
  const householdOverride =
    typeof raw.householdOverride === 'number' && Number.isFinite(raw.householdOverride)
      ? Math.max(0, Math.min(20, Math.round(raw.householdOverride)))
      : def.householdOverride;
  const expiryWarnDays =
    typeof raw.expiryWarnDays === 'number' && Number.isFinite(raw.expiryWarnDays)
      ? Math.max(7, Math.min(180, Math.round(raw.expiryWarnDays)))
      : def.expiryWarnDays;
  const rawFeatures = isRecord(raw.features) ? raw.features : {};
  const features: PreppingFeatures = {
    inventory: typeof rawFeatures.inventory === 'boolean' ? rawFeatures.inventory : def.features.inventory,
    checklist: typeof rawFeatures.checklist === 'boolean' ? rawFeatures.checklist : def.features.checklist,
  };
  const validOrder = new Set<string>(PREPPING_FEATURE_ORDER);
  const seen = new Set<PreppingFeatureId>();
  const featureOrder: PreppingFeatureId[] = [];
  if (Array.isArray(raw.featureOrder)) {
    for (const id of raw.featureOrder) {
      if (typeof id === 'string' && validOrder.has(id) && !seen.has(id as PreppingFeatureId)) {
        seen.add(id as PreppingFeatureId);
        featureOrder.push(id as PreppingFeatureId);
      }
    }
  }
  for (const id of PREPPING_FEATURE_ORDER) {
    if (!seen.has(id)) featureOrder.push(id);
  }
  const ninaEnabled = raw.ninaEnabled === true;
  const ninaArs = normalizeNinaArs(raw.ninaArs);
  const ninaRegionName = typeof raw.ninaRegionName === 'string' && raw.ninaRegionName.trim() ? raw.ninaRegionName.trim() : undefined;
  return {
    targetDays,
    householdOverride,
    expiryWarnDays,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
    features,
    featureOrder,
    ...(ninaEnabled ? { ninaEnabled: true } : {}),
    ...(ninaArs ? { ninaArs } : {}),
    ...(ninaRegionName ? { ninaRegionName } : {}),
  };
}

export const preppingStore = persisted<PreppingState>(KEY, sanitizePreppingState);
export const preppingSettingsStore = persisted<PreppingSettings>(SETTINGS_KEY, sanitizePreppingSettings);

/* ------------------------------------------------------------------ Helpers */

export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Days from `today` until `expiresAt` (negative = already expired). */
export function daysUntilExpiry(expiresAt: string, today = new Date()): number {
  const start = startOfDay(today).getTime();
  const exp = startOfDay(parseYmd(expiresAt)).getTime();
  return Math.round((exp - start) / 86_400_000);
}

export function expiryStatusOf(item: Pick<PrepItem, 'expiresAt'>, today = new Date(), warnDays = 30): ExpiryStatus {
  if (!item.expiresAt) return 'none';
  const d = daysUntilExpiry(item.expiresAt, today);
  if (d < 0) return 'expired';
  if (d <= warnDays) return 'soon';
  return 'ok';
}

export interface PrepCategoryGroup {
  category: PrepCategory;
  items: PrepItem[];
}

export interface PrepTypeGroup {
  group: PrepTypeGroupId;
  items: PrepItem[];
}

export interface PrepLocationGroup {
  location: PrepLocation;
  items: PrepItem[];
}

export interface PrepStatusGroup {
  status: PrepStatusBucket;
  items: PrepItem[];
}

const sortItemsStable = (list: PrepItem[], loc: string) =>
  list.sort((a, b) => a.name.localeCompare(b.name, loc, { sensitivity: 'base' }) || a.id.localeCompare(b.id));

/** Maps any granular item category to its consolidated overview type group. */
export function typeGroupOfCategory(cat: PrepCategory): PrepTypeGroupId {
  for (const group of PREP_TYPE_GROUP_IDS) {
    if (PREP_TYPE_GROUP_CATEGORIES[group].includes(cat)) return group;
  }
  return 'docsGrab';
}

/** Classifies a supply item into a primary status bucket for status filtering/grouping. */
export function statusBucketOfItem(item: PrepItem, today = new Date(), warnDays = 30): PrepStatusBucket {
  const exp = expiryStatusOf(item, today, warnDays);
  if (exp === 'expired' || exp === 'soon') return 'expiring';
  if (item.quantity < item.target) return 'low';
  return 'ok';
}

/**
 * Groups supply items by canonical category and sorts stably by name (never by quantity/expiry),
 * so tapping + / − or rotating an item never causes cards to jump around.
 */
export function groupPrepItemsByCategory(items: readonly PrepItem[], loc = 'de'): PrepCategoryGroup[] {
  const buckets = new Map<PrepCategory, PrepItem[]>();
  for (const item of items) {
    const list = buckets.get(item.category);
    if (list) list.push(item);
    else buckets.set(item.category, [item]);
  }
  const result: PrepCategoryGroup[] = [];
  for (const category of PREP_CATEGORIES) {
    const list = buckets.get(category);
    if (!list || list.length === 0) continue;
    sortItemsStable(list, loc);
    result.push({ category, items: list });
  }
  return result;
}

/** Groups supply items into the 4 consolidated type sections (Water/Food, Tech/Warmth/Tools, First Aid/Meds/Hygiene, Docs/Grab Bag). */
export function groupPrepItemsByTypeGroup(items: readonly PrepItem[], loc = 'de'): PrepTypeGroup[] {
  const buckets = new Map<PrepTypeGroupId, PrepItem[]>();
  for (const item of items) {
    const group = typeGroupOfCategory(item.category);
    const list = buckets.get(group);
    if (list) list.push(item);
    else buckets.set(group, [item]);
  }
  const result: PrepTypeGroup[] = [];
  for (const group of PREP_TYPE_GROUP_IDS) {
    const list = buckets.get(group);
    if (!list || list.length === 0) continue;
    sortItemsStable(list, loc);
    result.push({ group, items: list });
  }
  return result;
}

/** Groups supply items by storage room in canonical order. */
export function groupPrepItemsByLocation(items: readonly PrepItem[], loc = 'de'): PrepLocationGroup[] {
  const buckets = new Map<PrepLocation, PrepItem[]>();
  for (const item of items) {
    const list = buckets.get(item.location);
    if (list) list.push(item);
    else buckets.set(item.location, [item]);
  }
  const result: PrepLocationGroup[] = [];
  for (const location of PREP_LOCATIONS) {
    const list = buckets.get(location);
    if (!list || list.length === 0) continue;
    sortItemsStable(list, loc);
    result.push({ location, items: list });
  }
  return result;
}

/** Groups supply items by primary status (expiring/expired, restock needed, ok). */
export function groupPrepItemsByStatus(items: readonly PrepItem[], today = new Date(), warnDays = 30, loc = 'de'): PrepStatusGroup[] {
  const buckets = new Map<PrepStatusBucket, PrepItem[]>();
  for (const item of items) {
    const status = statusBucketOfItem(item, today, warnDays);
    const list = buckets.get(status);
    if (list) list.push(item);
    else buckets.set(status, [item]);
  }
  const result: PrepStatusGroup[] = [];
  for (const status of PREP_STATUS_BUCKETS) {
    const list = buckets.get(status);
    if (!list || list.length === 0) continue;
    sortItemsStable(list, loc);
    result.push({ status, items: list });
  }
  return result;
}

/** Recommended BBK litres of drinking water: 2 L per person per day. */
export function recommendedWaterLitres(persons: number, targetDays: number): number {
  return Math.max(1, persons) * Math.max(1, targetDays) * 2;
}

export function waterNeedsReview(item: PrepItem, today: Date) {
  return (
    item.category === 'water' &&
    item.quantity > 0 &&
    (!['l', 'liter', 'litre', 'litres', 'liters', 'ml'].includes(item.unit.toLowerCase()) || expiryStatusOf(item, today) === 'expired')
  );
}

export function stockedWaterLitres(items: readonly PrepItem[], today = new Date()): number {
  let litres = 0;
  for (const item of items) {
    if (item.category !== 'water' || waterNeedsReview(item, today)) continue;
    litres += item.unit.toLowerCase() === 'ml' ? item.quantity / 1000 : item.quantity;
  }
  return Math.round(litres * 1000) / 1000;
}

export interface ReadinessSummary {
  lowCount: number;
  expiredCount: number;
  soonCount: number;
  waterLitres: number;
  waterTargetLitres: number;
  waterDays: number;
  checklistDone: number;
  checklistTotal: number;
}

export function computeReadiness(
  state: PreppingState,
  settings: PreppingSettings,
  persons: number,
  builtInChecklistCount: number,
  today = new Date(),
): ReadinessSummary {
  const effectivePersons = settings.householdOverride > 0 ? settings.householdOverride : Math.max(1, persons);
  const waterTargetLitres = recommendedWaterLitres(effectivePersons, settings.targetDays);
  const waterLitres = stockedWaterLitres(state.items, today);
  const waterDays = Math.round((waterLitres / (effectivePersons * 2)) * 10) / 10;

  let lowCount = 0;
  let expiredCount = 0;
  let soonCount = 0;
  for (const item of state.items) {
    if (item.quantity < item.target) lowCount++;
    const st = expiryStatusOf(item, today, settings.expiryWarnDays);
    if (st === 'expired') expiredCount++;
    else if (st === 'soon') soonCount++;
  }
  const checklistTotal = builtInChecklistCount + state.customChecklist.length;
  const checklistDone = state.checkedIds.length + state.customChecklist.filter((c) => c.done).length;
  return {
    lowCount,
    expiredCount,
    soonCount,
    waterLitres,
    waterTargetLitres,
    waterDays,
    checklistDone,
    checklistTotal,
  };
}

/** Returns items with an expiry date sorted ascending by soonest expiration. */
export function expiringItems(items: readonly PrepItem[], today = new Date(), warnDays = 30): PrepItem[] {
  return items
    .filter((i) => {
      const st = expiryStatusOf(i, today, warnDays);
      return st === 'expired' || st === 'soon';
    })
    .sort((a, b) => (a.expiresAt ?? '').localeCompare(b.expiresAt ?? ''));
}

export function newPrepItem(category: PrepCategory = 'food'): PrepItem {
  return {
    id: uid(),
    name: '',
    category,
    color: PREP_CATEGORY_COLORS[category],
    quantity: 1,
    target: 4,
    unit: category === 'water' ? 'L' : '×',
    location: category === 'grabBag' ? 'backpack' : category === 'water' ? 'cellar' : 'pantry',
    createdAt: Date.now(),
  };
}

export function addStarterSupplyKit(persons: number, targetDays: number, lang = getLanguage()): void {
  const isDe = lang === 'de';
  const p = Math.max(1, persons);
  const d = Math.max(3, targetDays);
  const waterTarget = recommendedWaterLitres(p, d);
  const cansTarget = Math.max(4, Math.round((p * d) / 2));

  const starter: PrepItem[] = [
    {
      id: uid(),
      name: isDe ? 'Trinkwasser (still)' : 'Still drinking water',
      category: 'water',
      quantity: 0,
      target: waterTarget,
      unit: 'L',
      location: 'cellar',
      notes: isDe ? 'BBK-Richtwert: 2 L pro Person und Tag' : 'Recommended: 2 L per person per day',
      createdAt: Date.now(),
    },
    {
      id: uid(),
      name: isDe ? 'Nudeln, Reis & Haferflocken' : 'Pasta, rice & oats',
      category: 'food',
      quantity: 0,
      target: p * 2,
      unit: 'kg',
      location: 'pantry',
      createdAt: Date.now() + 1,
    },
    {
      id: uid(),
      name: isDe ? 'Konserven (Eintöpfe, Bohnen, Gemüse)' : 'Canned meals, beans & veggies',
      category: 'food',
      quantity: 0,
      target: cansTarget,
      unit: isDe ? 'Dosen' : 'cans',
      location: 'pantry',
      createdAt: Date.now() + 2,
    },
    {
      id: uid(),
      name: isDe ? 'H-Milch / Pflanzendrink' : 'UHT milk / oat drink',
      category: 'food',
      quantity: 0,
      target: p * 2,
      unit: 'L',
      location: 'pantry',
      createdAt: Date.now() + 3,
    },
    {
      id: uid(),
      name: isDe ? 'LED-Taschenlampe & Stirnlampe' : 'LED flashlight & headlamp',
      category: 'light',
      quantity: 0,
      target: 2,
      unit: '×',
      location: 'kitchen',
      createdAt: Date.now() + 4,
    },
    {
      id: uid(),
      name: isDe ? 'Kurbel- & Solar-Notfallradio (UKW/DAB+)' : 'Hand-crank & solar emergency radio',
      category: 'radio',
      quantity: 0,
      target: 1,
      unit: '×',
      location: 'backpack',
      createdAt: Date.now() + 5,
    },
    {
      id: uid(),
      name: isDe ? 'Powerbank & Ersatzbatterien (AA/AAA)' : 'Power bank & spare batteries (AA/AAA)',
      category: 'power',
      quantity: 0,
      target: 2,
      unit: 'Set',
      location: 'kitchen',
      createdAt: Date.now() + 6,
    },
    {
      id: uid(),
      name: isDe ? 'Erste-Hilfe-Set & Hausapotheke' : 'First-aid kit & essential meds',
      category: 'firstAid',
      quantity: 0,
      target: 1,
      unit: 'Set',
      location: 'backpack',
      createdAt: Date.now() + 7,
    },
    {
      id: uid(),
      name: isDe ? 'Camping-Gaskocher & Gaskartuschen' : 'Camping gas stove & cartridges',
      category: 'cooking',
      quantity: 0,
      target: 1,
      unit: 'Set',
      location: 'cellar',
      notes: isDe ? 'Nur bei offenem Fenster oder draußen nutzen!' : 'Only use outdoors or next to an open window!',
      createdAt: Date.now() + 8,
    },
    {
      id: uid(),
      name: isDe ? 'Hygiene-Set (Seife, Feuchttücher, Müllbeutel)' : 'Hygiene kit (soap, wet wipes, trash bags)',
      category: 'hygiene',
      quantity: 0,
      target: 1,
      unit: 'Set',
      location: 'pantry',
      createdAt: Date.now() + 9,
    },
  ];

  preppingStore.set((cur) => ({ ...cur, items: [...cur.items, ...starter] }));
}

/* ------------------------------------------------------------------ Mutations */

export function upsertPrepItem(item: PrepItem): void {
  preppingStore.set((cur) => ({
    ...cur,
    items: cur.items.some((x) => x.id === item.id) ? cur.items.map((x) => (x.id === item.id ? item : x)) : [item, ...cur.items],
  }));
}

export function adjustPrepItemQuantity(id: string, delta: number): void {
  preppingStore.set((cur) => ({
    ...cur,
    items: cur.items.map((x) => (x.id === id ? { ...x, quantity: Math.max(0, Math.round((x.quantity + delta) * 10) / 10) } : x)),
  }));
}

export function removePrepItem(id: string): void {
  preppingStore.set((cur) => {
    const nextLinks = cur.shoppingLinks ? { ...cur.shoppingLinks } : undefined;
    if (nextLinks) delete nextLinks[id];
    return {
      ...cur,
      items: cur.items.filter((x) => x.id !== id),
      shoppingLinks: nextLinks && Object.keys(nextLinks).length > 0 ? nextLinks : undefined,
    };
  });
}

export function toggleBuiltInCheck(checkId: string): boolean {
  let nextDone = false;
  preppingStore.set((cur) => {
    const has = cur.checkedIds.includes(checkId);
    nextDone = !has;
    return {
      ...cur,
      checkedIds: has ? cur.checkedIds.filter((x) => x !== checkId) : [...cur.checkedIds, checkId],
    };
  });
  return nextDone;
}

export function assignBuiltInCheck(checkId: string, memberId?: string): void {
  preppingStore.set((cur) => {
    const next = { ...cur.checklistAssignees };
    if (memberId) next[checkId] = memberId;
    else delete next[checkId];
    return { ...cur, checklistAssignees: next };
  });
}

export function addCustomCheck(title: string, category: PrepCategory, memberId?: string): void {
  const clean = title.trim();
  if (!clean) return;
  preppingStore.set((cur) => ({
    ...cur,
    customChecklist: [...cur.customChecklist, { id: uid(), title: clean, category, done: false, memberId }],
  }));
}

export function toggleCustomCheck(id: string): boolean {
  let nextDone = false;
  preppingStore.set((cur) => ({
    ...cur,
    customChecklist: cur.customChecklist.map((c) => {
      if (c.id !== id) return c;
      nextDone = !c.done;
      return { ...c, done: nextDone };
    }),
  }));
  return nextDone;
}

export function removeCustomCheck(id: string): void {
  preppingStore.set((cur) => ({
    ...cur,
    customChecklist: cur.customChecklist.filter((c) => c.id !== id),
  }));
}

export function toggleScenarioStep(key: string): boolean {
  let nextDone = false;
  preppingStore.set((cur) => {
    const has = cur.scenarioChecked.includes(key);
    nextDone = !has;
    return {
      ...cur,
      scenarioChecked: has ? cur.scenarioChecked.filter((x) => x !== key) : [...cur.scenarioChecked, key],
    };
  });
  return nextDone;
}

export function resetScenarioSteps(scenarioId: string): void {
  const prefix = `${scenarioId}:`;
  preppingStore.set((cur) => ({
    ...cur,
    scenarioChecked: cur.scenarioChecked.filter((x) => !x.startsWith(prefix)),
  }));
}

export function updateEmergencyPlan(patch: Partial<PrepEmergencyPlan>): void {
  preppingStore.set((cur) => ({ ...cur, plan: { ...cur.plan, ...patch } }));
}

export function updatePreppingSettings(patch: Partial<PreppingSettings>): void {
  preppingSettingsStore.set((cur) => ({ ...cur, ...patch }));
}

export function prunePreppingMember(memberId: string): void {
  preppingStore.set((cur) => {
    const assignees: Record<string, string> = {};
    for (const [k, v] of Object.entries(cur.checklistAssignees)) {
      if (v !== memberId) assignees[k] = v;
    }
    return {
      ...cur,
      checklistAssignees: assignees,
      customChecklist: cur.customChecklist.map((c) => (c.memberId === memberId ? { ...c, memberId: undefined } : c)),
    };
  });
}

/* ------------------------------------------------------------------ Hooks */

export function usePrepping() {
  const state = usePersisted(preppingStore);
  const settings = usePersisted(preppingSettingsStore);
  return {
    state,
    settings,
    upsertItem: upsertPrepItem,
    adjustQty: adjustPrepItemQuantity,
    removeItem: removePrepItem,
    toggleCheck: toggleBuiltInCheck,
    assignCheck: assignBuiltInCheck,
    addCustom: addCustomCheck,
    toggleCustom: toggleCustomCheck,
    removeCustom: removeCustomCheck,
    toggleScenario: toggleScenarioStep,
    resetScenario: resetScenarioSteps,
    updatePlan: updateEmergencyPlan,
    updateSettings: updatePreppingSettings,
  };
}

/* ------------------------------------------------------------------ Calendar & Shopping Integration */

const PREP_SHOPPING_EMOJI: Record<PrepCategory, string> = {
  water: '💧',
  food: '🥫',
  light: '🔦',
  radio: '📻',
  power: '🔋',
  firstAid: '🩹',
  cooking: '🔥',
  hygiene: '🧼',
  documents: '📄',
  tools: '🔧',
  familyCare: '🧸',
  grabBag: '🎒',
};

const PREP_SHOPPING_CAT: Record<PrepCategory, ShoppingCategoryId> = {
  water: 'drinks',
  food: 'pantry',
  light: 'household',
  radio: 'household',
  power: 'household',
  firstAid: 'care',
  cooking: 'household',
  hygiene: 'care',
  documents: 'other',
  tools: 'household',
  familyCare: 'care',
  grabBag: 'household',
};

export const prepShoppingItemId = (id: string) => `ext:prepping:${id}`;

/** Suggested whole-unit quantity to buy so an item reaches its target (at least 1). */
export function suggestedRestockQty(item: Pick<PrepItem, 'quantity' | 'target'>): number {
  return Math.max(1, Math.min(99, Math.ceil(Math.max(0, item.target - item.quantity)) || 1));
}

/** Supply items below target or nearing/past expiry, sorted stably by name. */
export function itemsNeedingRestock(items: readonly PrepItem[], today = new Date(), warnDays = 30, loc = 'de'): PrepItem[] {
  const list = items.filter((item) => {
    const exp = expiryStatusOf(item, today, warnDays);
    return item.quantity < item.target || exp === 'expired' || exp === 'soon';
  });
  return sortItemsStable([...list], loc);
}

/** Resolves the best Shopping item ID for a prepping supply (prefers core/custom catalog match to avoid duplicates). */
export function resolvePrepShoppingTarget(
  item: Pick<PrepItem, 'id' | 'name'>,
  state = preppingStore.get(),
): {
  shoppingItemId: string;
  matchedCatalog: boolean;
} {
  const linked = state.shoppingLinks?.[item.id]?.shoppingItemId;
  if (linked && isItemOnShoppingSink(linked)) return { shoppingItemId: linked, matchedCatalog: !linked.startsWith('ext:prepping:') };
  const catalogId = resolveShoppingItemId(item.name);
  if (catalogId) return { shoppingItemId: catalogId, matchedCatalog: true };
  return { shoppingItemId: linked || prepShoppingItemId(item.id), matchedCatalog: false };
}

/** Checks live whether a prepping supply item is currently sitting on the Shopping list. */
export function isPrepItemOnShoppingList(item: Pick<PrepItem, 'id' | 'name'>, state = preppingStore.get()): boolean {
  const linked = state.shoppingLinks?.[item.id]?.shoppingItemId;
  if (linked && isItemOnShoppingSink(linked)) return true;
  const catalogId = resolveShoppingItemId(item.name);
  if (catalogId && isItemOnShoppingSink(catalogId)) return true;
  return isItemOnShoppingSink(prepShoppingItemId(item.id));
}

function setPrepShoppingLink(prepId: string, link: PrepShoppingLink | null): void {
  preppingStore.set((cur) => {
    const next = { ...(cur.shoppingLinks ?? {}) };
    if (link) next[prepId] = link;
    else delete next[prepId];
    return { ...cur, shoppingLinks: Object.keys(next).length > 0 ? next : undefined };
  });
}

/**
 * Adds a prepping supply item to Shopping (using core catalog match, local external catalog item, or named family item).
 * Records the link so checking it off in Shopping can offer to restock the supply in Prepping.
 */
export function addPrepItemToShopping(item: PrepItem, qty = suggestedRestockQty(item)): { shoppingItemId: string; qty: number } | null {
  const safeQty = Math.max(1, Math.min(99, Math.round(qty)));
  const catalogId = resolveShoppingItemId(item.name);
  let shoppingItemId: string | null = null;
  if (catalogId) {
    if (addToShoppingSink(catalogId, safeQty)) shoppingItemId = catalogId;
  } else if (acceptsExternalShoppingItems()) {
    const extId = prepShoppingItemId(item.id);
    if (addToShoppingSink(extId, safeQty)) shoppingItemId = extId;
  } else {
    shoppingItemId = addNamedToShoppingSink(item.name, safeQty, {
      emoji: PREP_SHOPPING_EMOJI[item.category],
      cat: PREP_SHOPPING_CAT[item.category],
    });
  }
  if (!shoppingItemId) return null;
  setPrepShoppingLink(item.id, { shoppingItemId, qty: safeQty, addedAt: Date.now() });
  return { shoppingItemId, qty: safeQty };
}

/** Removes a prepping supply item from Shopping and clears its link. */
export function removePrepItemFromShopping(item: Pick<PrepItem, 'id' | 'name'>, state = preppingStore.get()): boolean {
  const candidates = new Set<string>();
  const linked = state.shoppingLinks?.[item.id]?.shoppingItemId;
  if (linked) candidates.add(linked);
  const catalogId = resolveShoppingItemId(item.name);
  if (catalogId) candidates.add(catalogId);
  candidates.add(prepShoppingItemId(item.id));
  let removed = false;
  for (const id of candidates) {
    if (isItemOnShoppingSink(id) && removeFromShoppingSink(id)) removed = true;
  }
  setPrepShoppingLink(item.id, null);
  return removed;
}

/** Applies a bought shopping restock directly to the supply quantity and clears the pending banner entry. */
export function applyBoughtRestock(prepId: string, qty?: number): boolean {
  const cur = preppingStore.get();
  const item = cur.items.find((i) => i.id === prepId);
  const link = cur.shoppingLinks?.[prepId];
  if (!item || !link) return false;
  const delta = Math.max(1, Math.round(qty ?? link.boughtQty ?? link.qty));
  preppingStore.set((state) => {
    const nextLinks = { ...(state.shoppingLinks ?? {}) };
    delete nextLinks[prepId];
    return {
      ...state,
      items: state.items.map((x) => (x.id === prepId ? { ...x, quantity: Math.max(0, Math.round((x.quantity + delta) * 10) / 10) } : x)),
      shoppingLinks: Object.keys(nextLinks).length > 0 ? nextLinks : undefined,
    };
  });
  return true;
}

/** Dismisses a pending bought restock entry without modifying supply quantity. */
export function dismissBoughtRestock(prepId: string): void {
  setPrepShoppingLink(prepId, null);
}

subscribeShoppingItemChecked((shoppingItemId, qty) => {
  const cur = preppingStore.get();
  if (!cur.shoppingLinks) return;
  const matchingIds = Object.entries(cur.shoppingLinks)
    .filter(([, link]) => link.shoppingItemId === shoppingItemId)
    .map(([prepId]) => prepId);
  if (matchingIds.length === 0) return;
  const now = Date.now();
  preppingStore.set((state) => {
    if (!state.shoppingLinks) return state;
    const nextLinks = { ...state.shoppingLinks };
    for (const prepId of matchingIds) {
      const link = nextLinks[prepId];
      if (!link) continue;
      nextLinks[prepId] = { ...link, boughtAt: now, boughtQty: Math.max(1, qty || link.qty) };
    }
    return { ...state, shoppingLinks: nextLinks };
  });
});

subscribeShoppingItemRestored((shoppingItemId) => {
  const cur = preppingStore.get();
  if (!cur.shoppingLinks) return;
  const matchingIds = Object.entries(cur.shoppingLinks)
    .filter(([, link]) => link.shoppingItemId === shoppingItemId && link.boughtAt !== undefined)
    .map(([prepId]) => prepId);
  if (matchingIds.length === 0) return;
  preppingStore.set((state) => {
    if (!state.shoppingLinks) return state;
    const nextLinks = { ...state.shoppingLinks };
    for (const prepId of matchingIds) {
      const link = nextLinks[prepId];
      if (!link) continue;
      const { boughtAt: _a, boughtQty: _q, ...rest } = link;
      void _a;
      void _q;
      nextLinks[prepId] = rest;
    }
    return { ...state, shoppingLinks: nextLinks };
  });
});

export function expandPreppingEvents(state: PreppingState, settings: PreppingSettings, range: DateRange): CalEvent[] {
  if (!settings.features.inventory || !settings.showInCalendar) return [];
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const calName = t('titles.prepping');
  const events: CalEvent[] = [];
  for (const item of state.items) {
    if (!item.expiresAt || item.expiresAt < startKey || item.expiresAt >= endKey) continue;
    const d = parseYmd(item.expiresAt);
    events.push({
      key: `prepping:exp:${item.id}:${item.expiresAt}`,
      memberIds: [],
      title: `🛡️ ${t('prepping.calendarExpiryTitle', { name: item.name })}`,
      start: d,
      end: addDays(d, 1),
      allDay: true,
      notes: `${item.quantity}/${item.target} ${item.unit} · ${t(`prepping.locations.${item.location}`)}`,
      calendarName: calName,
      sourceModuleId: 'prepping',
    });
  }
  return events;
}

let cachedCalState: PreppingState | undefined;
let cachedCalSettings: PreppingSettings | undefined;
let cachedCalSnap: { state: PreppingState; settings: PreppingSettings } | undefined;
function getCalendarSnapshot() {
  const state = preppingStore.get();
  const settings = preppingSettingsStore.get();
  if (!cachedCalSnap || cachedCalState !== state || cachedCalSettings !== settings) {
    cachedCalState = state;
    cachedCalSettings = settings;
    cachedCalSnap = { state, settings };
  }
  return cachedCalSnap;
}

registerCalendarProvider({
  moduleId: 'prepping',
  subscribe: (fn) => {
    const u1 = preppingStore.subscribe(fn);
    const u2 = preppingSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: getCalendarSnapshot,
  expand: (range) => expandPreppingEvents(preppingStore.get(), preppingSettingsStore.get(), range),
});

registerShoppingCatalogProvider({
  moduleId: 'prepping',
  subscribe: (fn) => preppingStore.subscribe(fn),
  getSnapshot: () => preppingStore.get().items,
  getItems: () =>
    preppingStore.get().items.map((item) => ({
      id: prepShoppingItemId(item.id),
      name: item.name,
      emoji: PREP_SHOPPING_EMOJI[item.category],
      cat: PREP_SHOPPING_CAT[item.category],
      sourceModuleId: 'prepping' as const,
    })),
});
