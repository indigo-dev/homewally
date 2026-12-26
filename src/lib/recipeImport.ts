import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import type { CoreShoppingCategoryId } from '../modules/shoppingProviders';
import { uid } from './id';
import type { MealIngredient, MealTag, Recipe } from './mealsCatalog';
import { isRecord } from './persisted';

export type RecipeImportErrorCode = 'invalid_url' | 'cors_blocked' | 'unreachable' | 'http_error' | 'no_recipe';

export class RecipeImportError extends Error {
  readonly code: RecipeImportErrorCode;
  readonly status?: number;
  constructor(code: RecipeImportErrorCode, status?: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** Validates and normalizes an http/https recipe URL. */
export function normalizeRecipeUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

/** Extracts the first http/https URL from shared text (e.g. Android ACTION_SEND EXTRA_TEXT). */
export function extractFirstUrl(text: string): string | undefined {
  const match = /https?:\/\/[^\s<>"'`]+/i.exec(text);
  if (!match) return undefined;
  const cleaned = match[0].replace(/[),.;!?]+$/, '');
  return normalizeRecipeUrl(cleaned);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  deg: '°',
};

const isValidUnicodeScalar = (code: number) => Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (full, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return isValidUnicodeScalar(code) ? String.fromCodePoint(code) : full;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return isValidUnicodeScalar(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[body] ?? full;
  });
}

function cleanText(raw: string): string {
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parses ISO-8601 durations such as PT15M, PT1H30M, P0DT0H45M into rounded minutes. */
export function parseIsoDurationMinutes(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.round(value);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const iso = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(trimmed);
  if (iso && (iso[1] || iso[2] || iso[3] || iso[4])) {
    const days = Number(iso[1] ?? 0);
    const hours = Number(iso[2] ?? 0);
    const mins = Number(iso[3] ?? 0);
    const secs = Number(iso[4] ?? 0);
    const total = days * 1440 + hours * 60 + mins + Math.round(secs / 60);
    return total > 0 ? total : undefined;
  }
  const plain = /^(\d+)\s*(min|m\b|minuten|minutes)/i.exec(trimmed);
  if (plain) {
    const n = Number(plain[1]);
    return n > 0 ? n : undefined;
  }
  return undefined;
}

/** Extracts a reasonable servings count (1..16) from Schema.org recipeYield. */
export function parseServings(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const n = Math.round(value);
    return n >= 1 ? Math.min(16, n) : undefined;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseServings(item);
      if (parsed !== undefined) return parsed;
    }
    return undefined;
  }
  if (typeof value === 'string') {
    const match = /\d+/.exec(value);
    if (!match) return undefined;
    const n = Number(match[0]);
    return n >= 1 ? Math.min(16, n) : undefined;
  }
  return undefined;
}

const UNITS_RE =
  /^(?:kg|g|mg|ml|cl|dl|l|el|tl|esslöffel|teelöffel|tbsp|tsp|cup|cups|oz|lb|lbs|stück|stk\.?|st\.?|prise|prisen|pinch|bund|zehe|zehen|clove|cloves|dose|dosen|can|cans|glas|gläser|jar|packung|packungen|pck\.?|pkg\.?|becher|scheibe|scheiben|slice|slices|handvoll|tasse|tassen|zweig|zweige|sprig|sprigs|würfel|stange|stangen|knolle|kopf|rolle|rollen|blatt|blätter)\b\.?/i;

const AMOUNT_PREFIX_RE = /^((?:ca\.?|etwa|approx\.?)\s*)?(\d+(?:[.,/]\d+)?(?:\s*[-–]\s*\d+(?:[.,/]\d+)?)?|[¼½¾⅓⅔⅛])\s*/i;

const CAT_PATTERNS: [CoreShoppingCategoryId, RegExp][] = [
  [
    'meat',
    /(hackfleisch|rind|schwein|hähnchen|huhn|pute|speck|schinken|wurst|salami|lachs|fisch|thunfisch|garnelen|beef|pork|chicken|turkey|bacon|ham|sausage|salmon|fish|tuna|shrimp|prawn)/i,
  ],
  [
    'dairy',
    /(milch|sahne|schmand|crème|creme|joghurt|quark|butter|käse|parmesan|mozzarella|feta|gouda|frischkäse|ricotta|mascarpone|ei\b|eier|milk|cream|yogurt|yoghurt|cheese|butter|egg|eggs)/i,
  ],
  [
    'bakery',
    /(brot|brötchen|toast|baguette|ciabatta|tortilla|wrap|pita|fladenbrot|pizzateig|blätterteig|hefeteig|bread|bun|buns|roll|baguette|tortilla|dough)/i,
  ],
  ['frozen', /(tiefkühl|\btk\b|tk-|gefroren|frozen|erbsen\s*\(tk\)|spinat\s*\(tk\))/i],
  [
    'produce',
    /(tomate|zwiebel|knoblauch|karotte|möhre|paprika|gurke|zucchini|aubergine|brokkoli|blumenkohl|spinat|salat|rucola|kartoffel|süßkartoffel|champignon|pilz|lauch|porree|sellerie|ingwer|zitrone|limette|orange|apfel|banane|beere|avocado|basilikum|petersilie|koriander|schnittlauch|rosmarin|thymian|chili|kohl|erbse|bohne|mais|kürbis|tomato|onion|garlic|carrot|pepper|cucumber|zucchini|courgette|eggplant|broccoli|cauliflower|spinach|lettuce|potato|mushroom|leek|celery|ginger|lemon|lime|apple|banana|berry|avocado|basil|parsley|cilantro|chive|rosemary|thyme|cabbage|pumpkin)/i,
  ],
];

export function guessIngredientCategory(name: string): CoreShoppingCategoryId {
  for (const [cat, re] of CAT_PATTERNS) {
    if (re.test(name)) return cat;
  }
  return 'pantry';
}

/** Splits a free-form ingredient string (e.g. "500 g Spaghetti" or "2 EL Olivenöl") into name, amount and shopping category. */
export function parseIngredientLine(raw: string): MealIngredient | null {
  const cleaned = cleanText(raw);
  if (!cleaned) return null;

  let amount: string | undefined;
  let rest = cleaned;
  const numMatch = AMOUNT_PREFIX_RE.exec(rest);
  if (numMatch) {
    let amt = numMatch[0].trim();
    rest = rest.slice(numMatch[0].length).trim();
    const unitMatch = UNITS_RE.exec(rest);
    if (unitMatch) {
      amt = `${amt} ${unitMatch[0].replace(/\.$/, '')}`.trim();
      rest = rest.slice(unitMatch[0].length).trim();
    }
    rest = rest.replace(/^(?:of|von)\s+/i, '').trim();
    if (rest.length > 0) {
      amount = amt;
    } else {
      rest = cleaned;
    }
  }

  return {
    name: rest,
    ...(amount ? { amount } : {}),
    cat: guessIngredientCategory(rest),
  };
}

function extractInstructions(raw: unknown): string[] {
  const steps: string[] = [];
  const push = (text: string) => {
    const cleaned = cleanText(text);
    if (cleaned) steps.push(cleaned);
  };

  const walk = (node: unknown) => {
    if (typeof node === 'string') {
      const lines = node
        .split(/\r?\n+/)
        .map((s) => cleanText(s))
        .filter(Boolean);
      for (const line of lines) steps.push(line);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (isRecord(node)) {
      if (Array.isArray(node.itemListElement)) {
        walk(node.itemListElement);
        return;
      }
      if (typeof node.text === 'string') {
        push(node.text);
        return;
      }
      if (typeof node.name === 'string' && !node.itemListElement) {
        push(node.name);
      }
    }
  };

  walk(raw);
  return steps;
}

function isRecipeType(rawType: unknown): boolean {
  const check = (v: unknown) => {
    if (typeof v !== 'string') return false;
    const lower = v.trim().toLowerCase();
    return lower === 'recipe' || lower.endsWith('/recipe') || lower.endsWith(':recipe');
  };
  if (Array.isArray(rawType)) return rawType.some(check);
  return check(rawType);
}

function findRecipeNode(node: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNode(item);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(node)) return null;
  if (isRecipeType(node['@type'])) return node;
  if (Array.isArray(node['@graph'])) {
    const found = findRecipeNode(node['@graph']);
    if (found) return found;
  }
  if (node.mainEntity) {
    const found = findRecipeNode(node.mainEntity);
    if (found) return found;
  }
  return null;
}

function extractJsonLdBlocks(input: string): unknown[] {
  const results: unknown[] = [];
  const re = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(input)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    try {
      results.push(JSON.parse(raw));
    } catch {
      // Ignore malformed JSON-LD blocks and continue checking subsequent scripts
    }
  }
  if (results.length === 0) {
    const trimmed = input.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        results.push(JSON.parse(trimmed));
      } catch {
        // Not valid JSON
      }
    }
  }
  return results;
}

function inferTagsAndStyle(
  name: string,
  metaText: string,
  ingredients: MealIngredient[],
  totalMin: number,
): { tags: MealTag[]; emoji: string; color: string } {
  const corpus = `${name} ${metaText}`.toLowerCase();
  const tags = new Set<MealTag>();
  if (totalMin > 0 && totalMin <= 25) tags.add('quick');
  if (/(vegan)/i.test(corpus)) {
    tags.add('vegan');
    tags.add('veggie');
  } else if (/(vegetar|veggie|meatless)/i.test(corpus)) {
    tags.add('veggie');
  }
  if (/(pasta|spaghetti|penne|lasagne|nudel|gnocchi|macaroni|tortellini|ravioli)/i.test(corpus)) tags.add('pasta');
  if (/(suppe|eintopf|curry|chili|ramen|soup|stew|broth)/i.test(corpus)) tags.add('soup');
  if (/(ofen|auflauf|backen|blech|pizza|quiche|oven|bake|baked|casserole|roast)/i.test(corpus)) tags.add('oven');
  if (/(bowl|salat|salad|poke|buddha)/i.test(corpus)) tags.add('bowl');
  if (/(kuchen|torte|pfannkuchen|waffel|dessert|süß|muffin|kekse|cookie|cake|pancake|sweet|brownie)/i.test(corpus)) tags.add('sweet');
  if (/(kinder|familie|kids|family)/i.test(corpus)) tags.add('kids');

  // Avoid tagging as veggie if meat/fish ingredients were detected
  if (ingredients.some((i) => i.cat === 'meat')) {
    tags.delete('vegan');
    tags.delete('veggie');
  }

  let emoji = '🍽️';
  let color = '#f97316';
  if (tags.has('pasta')) {
    emoji = '🍝';
    color = '#ef4444';
  } else if (/(pizza)/i.test(corpus)) {
    emoji = '🍕';
    color = '#ef4444';
  } else if (tags.has('soup')) {
    emoji = '🍲';
    color = '#f59e0b';
  } else if (tags.has('bowl')) {
    emoji = '🥗';
    color = '#16a34a';
  } else if (tags.has('sweet')) {
    emoji = '🍰';
    color = '#ec4899';
  } else if (/(curry|thai|indisch|asian|wok)/i.test(corpus)) {
    emoji = '🍛';
    color = '#f59e0b';
  } else if (/(taco|burrito|fajita|wrap)/i.test(corpus)) {
    emoji = '🌮';
    color = '#f97316';
  } else if (/(fisch|lachs|fish|salmon)/i.test(corpus)) {
    emoji = '🐟';
    color = '#0ea5e9';
  } else if (tags.has('vegan') || tags.has('veggie')) {
    emoji = '🥕';
    color = '#10b981';
  }

  return { tags: [...tags], emoji, color };
}

function collectMetaStrings(node: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const key of ['recipeCategory', 'recipeCuisine', 'keywords']) {
    const val = node[key];
    if (typeof val === 'string') parts.push(val);
    else if (Array.isArray(val)) {
      for (const item of val) if (typeof item === 'string') parts.push(item);
    }
  }
  return parts.join(' ');
}

/**
 * Extracts a HomeWally `Recipe` draft from HTML containing `Schema.org/Recipe` JSON-LD
 * (or directly pasted JSON-LD). Returns `null` if no recipe metadata is present.
 */
export function parseRecipeFromText(input: string, sourceUrl?: string): Recipe | null {
  const blocks = extractJsonLdBlocks(input);
  let recipeNode: Record<string, unknown> | null = null;
  for (const block of blocks) {
    recipeNode = findRecipeNode(block);
    if (recipeNode) break;
  }
  if (!recipeNode) return null;

  const rawName = typeof recipeNode.name === 'string' ? cleanText(recipeNode.name) : '';
  if (!rawName) return null;

  const prep = parseIsoDurationMinutes(recipeNode.prepTime);
  const cook = parseIsoDurationMinutes(recipeNode.cookTime);
  const total = parseIsoDurationMinutes(recipeNode.totalTime);

  let prepMin = prep ?? 15;
  let cookMin = cook ?? 0;
  if (prep === undefined && cook === undefined && total !== undefined) {
    prepMin = Math.min(240, Math.max(1, total));
    cookMin = 0;
  } else if (prep === undefined && cook !== undefined && total !== undefined && total > cook) {
    prepMin = Math.min(240, Math.max(1, total - cook));
  }
  prepMin = Math.max(1, Math.min(240, prepMin));
  cookMin = Math.max(0, Math.min(360, cookMin));

  const servings = parseServings(recipeNode.recipeYield) ?? 4;

  const rawIngs = Array.isArray(recipeNode.recipeIngredient)
    ? recipeNode.recipeIngredient
    : Array.isArray(recipeNode.ingredients)
      ? recipeNode.ingredients
      : [];
  const ingredients = rawIngs
    .filter((x): x is string => typeof x === 'string')
    .map(parseIngredientLine)
    .filter((x): x is MealIngredient => Boolean(x));

  const steps = extractInstructions(recipeNode.recipeInstructions);
  const { tags, emoji, color } = inferTagsAndStyle(rawName, collectMetaStrings(recipeNode), ingredients, prepMin + cookMin);

  const noteParts: string[] = [];
  if (typeof recipeNode.description === 'string') {
    const desc = cleanText(recipeNode.description);
    if (desc && desc.toLowerCase() !== rawName.toLowerCase()) {
      noteParts.push(desc.length > 260 ? `${desc.slice(0, 257).trimEnd()}…` : desc);
    }
  }
  if (sourceUrl) {
    noteParts.push(sourceUrl);
  }

  return {
    id: uid(),
    name: rawName,
    emoji,
    color,
    prepMin,
    cookMin,
    servings,
    tags,
    ingredients,
    ...(steps.length > 0 ? { steps } : {}),
    ...(noteParts.length > 0 ? { notes: noteParts.join('\n') } : {}),
    builtIn: false,
  };
}

/**
 * Fetches a recipe webpage (directly via native HTTP on Android; direct fetch on web) and parses
 * its embedded `Schema.org/Recipe` JSON-LD metadata.
 */
const MAX_RECIPE_HTML_BYTES = 2 * 1024 * 1024;

export async function fetchRecipeFromUrl(rawUrl: string): Promise<Recipe> {
  const url = normalizeRecipeUrl(rawUrl);
  if (!url) throw new RecipeImportError('invalid_url');

  let html: string;
  if (capabilities.nativeHttp) {
    let res: { status: number; data: unknown };
    try {
      res = await nativeRequest('get', {
        url,
        responseType: 'text',
        headers: {
          Accept: 'text/html, application/xhtml+xml, application/json, */*',
          'Accept-Language': 'de,en;q=0.8',
        },
        connectTimeout: 12_000,
        readTimeout: 12_000,
      });
    } catch {
      throw new RecipeImportError('unreachable');
    }
    if (res.status < 200 || res.status >= 300) throw new RecipeImportError('http_error', res.status);
    html = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  } else {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Accept: 'text/html, application/xhtml+xml, application/json, */*' },
        signal: AbortSignal.timeout(12_000),
      });
    } catch (err) {
      if (err instanceof TypeError) throw new RecipeImportError('cors_blocked');
      throw new RecipeImportError('unreachable');
    }
    if (!res.ok) throw new RecipeImportError('http_error', res.status);
    const len = Number(res.headers.get('Content-Length') || 0);
    if (len > MAX_RECIPE_HTML_BYTES) throw new RecipeImportError('no_recipe');
    html = await res.text();
  }
  if (html.length > MAX_RECIPE_HTML_BYTES) html = html.slice(0, MAX_RECIPE_HTML_BYTES);

  const recipe = parseRecipeFromText(html, url);
  if (!recipe) throw new RecipeImportError('no_recipe');
  return recipe;
}
