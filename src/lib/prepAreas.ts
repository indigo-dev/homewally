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
  computeReadiness,
  evaluatePrepSlot,
  expiryStatusOf,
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
  custom: boolean;
  /** only own points carry their text, the others come from the catalog */
  title?: string;
  tip?: string;
  state: PrepSlotState;
  /** ticked by hand, without a tracked supply */
  ticked: boolean;
  items: PrepItem[];
}

export interface PrepArea {
  id: PrepAreaId;
  slots: PrepAreaSlot[];
  /** recommended things that are there */
  have: number;
  /** recommended things altogether (own points are not part of the recommendation) */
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

/**
 * Days of food, estimated from the household's own target amounts, which stand for the target days.
 * Both recommendations (edible cold, staples) count for half, so a single full shelf never looks like enough.
 */
function estimateFoodDays(slots: readonly PrepAreaSlot[], targetDays: number, today: Date): number {
  const official = slots.filter((s) => !s.custom);
  if (!official.length) return 0;
  const share = official.reduce((sum, slot) => {
    if (!slot.items.length) return sum + (slot.ticked ? 1 : 0);
    const ratio = slot.items.reduce(
      (acc, item) => acc + (expiryStatusOf(item, today) === 'expired' ? 0 : Math.min(1, item.quantity / Math.max(0.5, item.target))),
      0,
    );
    return sum + ratio / slot.items.length;
  }, 0);
  return tenth((share / official.length) * targetDays);
}

export function prepOutlook(state: PreppingState, settings: PreppingSettings, memberCount: number, today = new Date()): PrepOutlook {
  const { targetDays } = settings;
  const persons = settings.householdOverride > 0 ? settings.householdOverride : Math.max(1, memberCount);
  const { waterLitres: litres, waterTargetLitres } = computeReadiness(state, settings, memberCount, today);
  const known = new Set([...BUILTIN_PREP_SLOTS.map((s) => s.id), ...state.customChecklist.map((c) => c.id)]);
  const bySlot = new Map<string, PrepItem[]>();
  for (const item of state.items) {
    const id = known.has(item.slotId) ? item.slotId : defaultSlotIdForCategory(item.category);
    bySlot.set(id, [...(bySlot.get(id) ?? []), item]);
  }
  const slotOf = (
    slot: { id: string; category: PrepCategory; kind: PrepSlotKind; title?: string; tip?: string },
    ticked: boolean,
    custom: boolean,
  ): PrepAreaSlot => {
    const items = bySlot.get(slot.id) ?? [];
    const result = evaluatePrepSlot(slot, items, ticked, waterTargetLitres, today, settings.expiryWarnDays);
    const { id, category, kind, title, tip } = slot;
    return {
      id,
      category,
      kind,
      custom,
      title,
      tip,
      ticked,
      items: items.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      state: result.ok ? 'have' : result.ratio > 0 ? 'part' : 'missing',
    };
  };
  const checked = new Set(state.checkedIds);
  const all = [
    ...BUILTIN_PREP_SLOTS.map((s) => slotOf(s, checked.has(s.id), false)),
    ...state.customChecklist.map((c) => slotOf(c, c.done, true)),
  ];

  const waterTicked = checked.has('chk-water-store') && !bySlot.get('chk-water-store')?.length && litres === 0;
  const waterDays = waterTicked ? targetDays : tenth(litres / (persons * 2));
  const foodDays = estimateFoodDays(
    all.filter((s) => s.category === 'food'),
    targetDays,
    today,
  );

  const areas = PREP_AREA_IDS.map((id): PrepArea => {
    const slots = all.filter((s) => areaOfCategory(s.category) === id);
    const official = slots.filter((s) => !s.custom);
    const have = official.filter((s) => s.state === 'have').length;
    const days = id === 'water' ? waterDays : id === 'food' ? foodDays : undefined;
    const some = days === undefined ? official.some((s) => s.state !== 'missing') : days > 0;
    return {
      id,
      slots,
      have,
      total: official.length,
      state: have === official.length ? 'have' : some ? 'part' : 'missing',
      ...(days === undefined ? {} : { days: Math.floor(days) }),
    };
  });
  const official = all.filter((s) => !s.custom);
  return {
    areas,
    empty: state.items.length === 0 && all.every((s) => !s.ticked),
    days: Math.floor(Math.min(waterDays, foodDays)),
    first: waterDays <= foodDays ? 'water' : 'food',
    targetDays,
    persons,
    litres: waterTicked ? waterTargetLitres : litres,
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
  if (outlook.waterDays < outlook.targetDays) return { area: 'water', litres: prepAfter(outlook, outlook.targetDays).litresShort };
  if (outlook.foodDays < outlook.targetDays) return { area: 'food' };
  const order: PrepAreaId[] = ['light', 'care', 'warmth', 'papers', 'water', 'food'];
  const byId = new Map(outlook.areas.map((a) => [a.id, a]));
  const area = order.find((id) => byId.get(id)?.state === 'missing') ?? order.find((id) => byId.get(id)?.state === 'part');
  return area ? { area } : null;
}

/** Where the thing behind a recommendation is kept, as far as somebody wrote it down. */
export function placeOfSlot(state: PreppingState, slotId: string): { location?: PrepLocation; note?: string } | null {
  const item = state.items.find((i) => i.slotId === slotId && i.quantity > 0);
  if (item) return { location: item.location };
  const note = state.slotNotes?.[slotId];
  return note?.location || note?.note ? note : null;
}
