import type { PrepItem } from './prepping';

/**
 * Recommended food per person for 10 days in kilograms (2,200 kcal a day).
 * Source: supply table of the Federal Ministry of Food, ernaehrungsvorsorge.de, checked in January 2027.
 */
export const PREP_FOOD_KG = {
  'chk-food-grain': 3.3,
  'chk-food-veg': 4,
  'chk-food-fruit': 2.5,
  'chk-food-milk': 2.5,
  'chk-food-protein': 1.2,
  'chk-food-fat': 0.33,
} as const;
export type PrepFoodGroup = keyof typeof PREP_FOOD_KG;
export const PREP_FOOD_GROUPS = Object.keys(PREP_FOOD_KG) as PrepFoodGroup[];

/** Ready meals belong to several groups at once. They count as food, but are no recommendation of their own. */
export const PREP_MEALS_SLOT = 'chk-food-meals';
/** Until 2027 food only had these two points. */
export const OLD_FOOD_SLOTS: Record<string, readonly PrepFoodGroup[]> = {
  'chk-food-cold': ['chk-food-veg', 'chk-food-fruit', 'chk-food-milk'],
  'chk-food-staples': ['chk-food-grain', 'chk-food-protein', 'chk-food-fat'],
};

export const isPrepFoodGroup = (id: string): id is PrepFoodGroup => id in PREP_FOOD_KG;

export const foodNeedGrams = (group: PrepFoodGroup, persons: number, days: number) =>
  Math.round(PREP_FOOD_KG[group] * 1000 * persons * (days / 10));

/** The first hit wins: ready meals before their ingredients, biscuits before the butter in their name. */
const WORDS: readonly [string, RegExp][] = [
  [PREP_MEALS_SLOT, /eint(o|ö)pf|ravioli|fertig|suppe|gulasch|chili|stew|soup|meal|instant/],
  [
    'chk-food-grain',
    /nudel|pasta|spaghetti|reis(?!sverschluss)|haferflocken|müsli|brot|zwieback|keks|mehl|kartoffel|couscous|grieß|getreide|noodle|\brice|\boats|bread|cracker|biscuit|flour|potato|cereal/,
  ],
  ['chk-food-milk', /milch|käse|joghurt|haferdrink|sojadrink|milk|cheese|yog(h)?urt|oat drink/],
  ['chk-food-fat', /öl\b|margarine|butter|schmalz|\boil|fett/],
  [
    'chk-food-protein',
    /fisch|thun|hering|sardine|lachs|wurst|würst|fleisch|corned|schinken|\bei(er)?\b|tofu|tuna|fish|sausage|meat|\bham|\beggs?\b/,
  ],
  [
    'chk-food-veg',
    /gemüse|erbse|möhre|karotte|mais|bohne|linse|tomate|kraut|gurke|pilz|spinat|vegetable|veggies|\bpeas|carrot|corn|bean|lentil|tomato|cabbage|mushroom/,
  ],
  ['chk-food-fruit', /obst|apfel|ananas|pfirsich|birne|mandarine|rosine|nüsse|nuss|trockenfr|frucht|fruit|apple|peach|pear|raisin|\bnuts/],
];

/** Which group a name probably belongs to. */
export function guessFoodSlot(name: string): string | undefined {
  const text = name.toLocaleLowerCase();
  return WORDS.find(([, re]) => re.test(text))?.[0];
}

/** Where a food supply counts. Entries from before the food groups are sorted by their name. */
export const foodSlotOf = (item: Pick<PrepItem, 'slotId' | 'name'>): string =>
  item.slotId in OLD_FOOD_SLOTS ? (guessFoodSlot(item.name) ?? PREP_MEALS_SLOT) : item.slotId;

const WEIGHT_UNITS: Record<string, number> = { kg: 1000, g: 1, l: 1000, liter: 1000, litre: 1000, litres: 1000, liters: 1000, ml: 1 };
export const unitHasWeight = (unit: string) => unit.trim().toLowerCase() in WEIGHT_UNITS;

/** Typical weight of one pack, used until somebody enters the real one. */
export function typicalPackGrams(unit: string): number {
  if (/^(pack|pck|bag|tüte)/i.test(unit)) return 500;
  return 400;
}

/** Grams in stock, a litre counts as a kilogram. */
export function gramsOf(item: Pick<PrepItem, 'quantity' | 'unit' | 'packGrams'>): number {
  const perUnit = WEIGHT_UNITS[item.unit.trim().toLowerCase()] ?? item.packGrams ?? typicalPackGrams(item.unit);
  return Math.round(item.quantity * perUnit);
}

/** Reads “500 g” or “1,5 l” as printed on a pack. Multipacks like “6 x 200 g” count as a whole. */
export function parsePackGrams(text: string | undefined): number | undefined {
  const hit = /^(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)\b/i.exec(text?.trim() ?? '');
  if (!hit) return undefined;
  const size = Number(hit[2].replace(',', '.'));
  const factor = { kg: 1000, g: 1, l: 1000, cl: 10, ml: 1 }[hit[3].toLowerCase()] ?? 1;
  const grams = Math.round(Number(hit[1] ?? 1) * size * factor);
  return grams > 0 && grams <= 50_000 ? grams : undefined;
}
