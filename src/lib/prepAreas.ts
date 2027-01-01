import { foodNeedGrams, foodSlotOf, gramsOf, isPrepFoodGroup, PREP_MEALS_SLOT } from './prepFood';
import {
  areaOfCategory,
  BUILTIN_PREP_SLOTS,
  defaultSlotIdForCategory,
  PREP_AREA_IDS,
  type PrepAreaId,
  type PrepCategory,
  type PrepSlotKind,
} from './preppingCatalog';
import {
  evaluatePrepSlot,
  expiryStatusOf,
  prepPersons,
  recommendedWaterLitres,
  stockedWaterLitres,
  waterNeedsReview,
  type PrepItem,
  type PrepLocation,
  type PreppingSettings,
  type PreppingState,
} from './prepping';

export type PrepSlotState = 'have' | 'part' | 'missing';

export interface PrepAreaSlot {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  /** added by the household */
  custom: boolean;
  /** on the official list and wanted, so it counts */
  official: boolean;
  /** official, but this household does not need it */
  skipped: boolean;
  /** only own points carry their text, the others come from the catalog */
  title?: string;
  tip?: string;
  state: PrepSlotState;
  /** ticked by hand */
  ticked: boolean;
  items: PrepItem[];
  /** how much is there and how much is recommended */
  amount?: { have: number; need: number; unit: 'L' | 'kg' };
  /** things that make up this point */
  parts: { id: string; done: boolean }[];
}

export interface PrepArea {
  id: PrepAreaId;
  slots: PrepAreaSlot[];
  /** recommended things that are there */
  have: number;
  /** recommended things altogether (own and skipped points do not count) */
  total: number;
  state: PrepSlotState;
  /** full days, only for what is used up */
  days?: number;
}

export interface PrepOutlook {
  areas: PrepArea[];
  /** nothing has been entered or ticked yet */
  empty: boolean;
  /** full days the household gets by on its own */
  days: number;
  /** what runs out first */
  first: 'water' | 'food';
  targetDays: number;
  persons: number;
  litres: number;
  waterDays: number;
  foodDays: number;
  have: number;
  part: number;
  total: number;
  /** water that is not counted, because its volume or its date is unclear */
  waterReview: boolean;
}

const tenth = (n: number) => Math.round(n * 10) / 10;

const freshGrams = (items: readonly PrepItem[], today: Date) =>
  items.reduce((sum, item) => sum + (expiryStatusOf(item, today) === 'expired' ? 0 : gramsOf(item)), 0);

export function prepOutlook(state: PreppingState, settings: PreppingSettings, memberCount: number, today = new Date()): PrepOutlook {
  const { targetDays } = settings;
  const persons = prepPersons(settings, memberCount);
  const waterTarget = recommendedWaterLitres(persons, targetDays);
  const stocked = stockedWaterLitres(state.items, today);
  const known = new Set([...BUILTIN_PREP_SLOTS.map((s) => s.id), ...state.customChecklist.map((c) => c.id)]);
  const bySlot = new Map<string, PrepItem[]>();
  for (const item of state.items) {
    const wanted = foodSlotOf(item);
    const id = known.has(wanted) ? wanted : defaultSlotIdForCategory(item.category);
    bySlot.set(id, [...(bySlot.get(id) ?? []), item]);
  }
  const checked = new Set(state.checkedIds);
  const skips = new Set(state.skippedIds);
  const waterTicked = checked.has('chk-water-store') && !bySlot.get('chk-water-store')?.length && stocked === 0;
  const litres = waterTicked ? waterTarget : stocked;

  const slotOf = (
    slot: { id: string; category: PrepCategory; kind: PrepSlotKind; title?: string; tip?: string },
    ticked: boolean,
    own: { custom: boolean; official: boolean; partKeys?: readonly string[] },
  ): PrepAreaSlot => {
    const { id, category, kind, title, tip } = slot;
    const items = [...(bySlot.get(id) ?? [])].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const parts = (own.partKeys ?? []).map((key) => ({ id: key, done: checked.has(key) }));
    const partsDone = parts.filter((p) => p.done).length;
    const result = evaluatePrepSlot(slot, items, ticked, waterTarget, today, settings.expiryWarnDays);
    let slotState: PrepSlotState = result.ok ? 'have' : result.ratio > 0 ? 'part' : 'missing';
    let amount: PrepAreaSlot['amount'];
    if (id === 'chk-water-store') amount = { have: litres, need: waterTarget, unit: 'L' };
    else if (isPrepFoodGroup(id)) {
      const need = foodNeedGrams(id, persons, targetDays);
      const have = !items.length && ticked ? need : freshGrams(items, today);
      amount = { have: tenth(have / 1000), need: tenth(need / 1000), unit: 'kg' };
      slotState = have >= need ? 'have' : have > 0 ? 'part' : 'missing';
    } else if (parts.length && (ticked || partsDone)) {
      // A tick says “complete for us”. Otherwise the parts decide. Expired or used up things always show.
      const complete = ticked || partsDone === parts.length;
      slotState = complete && (!items.length || result.ok) ? 'have' : 'part';
    }
    return {
      id,
      category,
      kind,
      custom: own.custom,
      // What is there counts, even if somebody once said that it is not needed.
      official: own.official && (!skips.has(id) || items.length > 0),
      skipped: own.official && skips.has(id) && !items.length,
      title,
      tip,
      ticked,
      items,
      state: slotState,
      ...(amount ? { amount } : {}),
      parts,
    };
  };
  const all = [
    ...BUILTIN_PREP_SLOTS.map((s) => slotOf(s, checked.has(s.id), { custom: false, official: s.official, partKeys: s.partKeys })),
    ...state.customChecklist.map((c) => slotOf(c, c.done, { custom: true, official: false })),
  ];

  const waterDays = waterTicked ? targetDays : tenth(litres / (persons * 2));
  // Every group only counts up to its recommendation: a cellar full of rice does not replace the rest.
  // Ready meals contain a bit of everything and fill the gaps.
  let need = 0;
  let covered = freshGrams(bySlot.get(PREP_MEALS_SLOT) ?? [], today);
  for (const slot of all) {
    if (!isPrepFoodGroup(slot.id) || slot.skipped) continue;
    const grams = foodNeedGrams(slot.id, persons, targetDays);
    need += grams;
    covered += Math.min(grams, !slot.items.length && slot.ticked ? grams : freshGrams(slot.items, today));
  }
  const foodDays = need > 0 ? tenth(Math.min(1, covered / need) * targetDays) : 0;

  const areas = PREP_AREA_IDS.map((id): PrepArea => {
    const slots = all.filter((s) => areaOfCategory(s.category) === id);
    const official = slots.filter((s) => s.official);
    const have = official.filter((s) => s.state === 'have').length;
    const days = id === 'water' ? waterDays : id === 'food' ? foodDays : undefined;
    const some = days === undefined ? official.some((s) => s.state !== 'missing') : days > 0;
    return {
      id,
      slots,
      have,
      total: official.length,
      state: have === official.length || (days !== undefined && days >= targetDays) ? 'have' : some ? 'part' : 'missing',
      ...(days === undefined ? {} : { days: Math.floor(days) }),
    };
  });
  const official = all.filter((s) => s.official);
  return {
    areas,
    empty: state.items.length === 0 && all.every((s) => !s.ticked && s.parts.every((p) => !p.done)),
    days: Math.floor(Math.min(waterDays, foodDays)),
    first: waterDays <= foodDays ? 'water' : 'food',
    targetDays,
    persons,
    litres,
    waterDays,
    foodDays,
    have: official.filter((s) => s.state === 'have').length,
    part: official.filter((s) => s.state === 'part').length,
    total: official.length,
    waterReview: state.items.some((i) => waterNeedsReview(i, today)),
  };
}

/** What is left after `day` days without supplies, and what it would take to get that far. */
export function prepAfter(outlook: PrepOutlook, day: number) {
  const need = outlook.persons * 2 * day;
  return {
    litresLeft: Math.max(0, tenth(outlook.litres - need)),
    foodLeft: Math.max(0, Math.floor(outlook.foodDays - day)),
    litresShort: Math.max(0, Math.ceil(need - outlook.litres)),
    foodShort: Math.max(0, Math.ceil(day - outlook.foodDays)),
  };
}

/** The one thing that helps most right now: first what runs out, then what is missing altogether. */
export function nextPrepStep(outlook: PrepOutlook): { area: PrepAreaId; litres?: number } | null {
  const waterShort = outlook.waterDays < outlook.targetDays;
  if (waterShort && outlook.first === 'water') return { area: 'water', litres: prepAfter(outlook, outlook.targetDays).litresShort };
  if (outlook.foodDays < outlook.targetDays) return { area: 'food' };
  const order: PrepAreaId[] = ['light', 'care', 'warmth', 'papers', 'water', 'food'];
  const byId = new Map(outlook.areas.map((a) => [a.id, a]));
  const area = order.find((id) => byId.get(id)?.state === 'missing') ?? order.find((id) => byId.get(id)?.state === 'part');
  return area ? { area } : null;
}

/** The point where that step starts. */
export function nextPrepSlot(outlook: PrepOutlook): PrepAreaSlot | null {
  const step = nextPrepStep(outlook);
  const area = step && outlook.areas.find((a) => a.id === step.area);
  return area?.slots.find((s) => s.official && s.state !== 'have') ?? null;
}

/** Where the thing behind a recommendation is kept, as far as somebody wrote it down. */
export function placeOfSlot(state: PreppingState, slotId: string): { location?: PrepLocation; note?: string } | null {
  const item = state.items.find((i) => i.slotId === slotId && i.quantity > 0);
  if (item) return { location: item.location };
  const note = state.slotNotes?.[slotId];
  return note?.location || note?.note ? note : null;
}
