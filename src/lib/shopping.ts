import { useSyncExternalStore } from 'react';
import { publicDemo } from './publicDemo';
import { validFamilyList, writable, type FamilyShopping, type FamilySnapshot } from './familyShopping';
import { reduceShopping, type ShoppingAction } from './shoppingActions';
import { uid } from './id';
import { arrayOf, isRecord, isString, persisted, storage } from './persisted';
import { playSound } from './sounds';
import { registerShoppingSink, shoppingCatalogExtras, type ShoppingCategoryId } from '../modules/shoppingProviders';
import { t, type Messages } from '../i18n';
import type { CategoryId, ListEntry, ShopItem, ShoppingState } from './shoppingTypes';

export type { CategoryId, ListEntry, ShopItem, ShoppingState } from './shoppingTypes';

const KEY = 'fc.shopping';

/** Order roughly follows a walk through a German supermarket. */
const CATEGORY_DATA: [CategoryId, string, string][] = [
  ['produce', '🥦', '#4caf50'],
  ['bakery', '🥐', '#c58b45'],
  ['dairy', '🧀', '#e3b72c'],
  ['meat', '🥩', '#d9534f'],
  ['pantry', '🍝', '#d98a3a'],
  ['breakfast', '🍯', '#a0673c'],
  ['drinks', '🥤', '#3b8fd9'],
  ['frozen', '🧊', '#5bb8d6'],
  ['care', '🧴', '#b06ad1'],
  ['household', '🧻', '#7d8a99'],
  ['other', '🛒', '#8a8f98'],
];

/** departments with name and chip label (`short`) in the active language */
export const CATEGORIES: { id: CategoryId; label: string; /** chip label */ short: string; icon: string; color: string }[] =
  CATEGORY_DATA.map(([id, icon, color]) => ({
    id,
    icon,
    color,
    get label() {
      return t(`shopping.categories.${id}.label`);
    },
    get short() {
      return t(`shopping.categories.${id}.short`);
    },
  }));

type ItemId = keyof Messages['shopping']['items'];

// [id, emoji] – the name comes from the language files (shopping.items.<id>)
const CATALOG: Record<Exclude<CategoryId, 'other'>, [ItemId, string][]> = {
  produce: [
    ['apples', '🍎'],
    ['bananas', '🍌'],
    ['pears', '🍐'],
    ['grapes', '🍇'],
    ['strawberries', '🍓'],
    ['blueberries', '🫐'],
    ['oranges', '🍊'],
    ['mandarins', '🍊'],
    ['lemons', '🍋'],
    ['kiwis', '🥝'],
    ['melon', '🍉'],
    ['pineapple', '🍍'],
    ['avocado', '🥑'],
    ['tomatoes', '🍅'],
    ['cucumber', '🥒'],
    ['peppers', '🫑'],
    ['lettuce', '🥬'],
    ['potatoes', '🥔'],
    ['sweetpotatoes', '🍠'],
    ['onions', '🧅'],
    ['garlic', '🧄'],
    ['carrots', '🥕'],
    ['kohlrabi', '🥬'],
    ['cauliflower', '🥦'],
    ['broccoli', '🥦'],
    ['zucchini', '🥒'],
    ['mushrooms', '🍄'],
    ['corn', '🌽'],
    ['herbs', '🌿'],
  ],
  bakery: [
    ['bread', '🍞'],
    ['toast', '🍞'],
    ['rolls', '🥖'],
    ['chocrolls', '🥐'],
    ['croissants', '🥐'],
    ['pretzels', '🥨'],
    ['crispbread', '🍘'],
    ['wraps', '🌯'],
  ],
  dairy: [
    ['milk', '🥛'],
    ['lfmilk', '🥛'],
    ['yogurt', '🥣'],
    ['quark', '🥣'],
    ['butter', '🧈'],
    ['saltbutter', '🧈'],
    ['cheeseslices', '🧀'],
    ['gouda', '🧀'],
    ['creamcheese', '🧀'],
    ['mozzarella', '🧀'],
    ['parmesan', '🧀'],
    ['cream', '🥛'],
    ['eggs', '🥚'],
    ['pudding', '🍮'],
  ],
  meat: [
    ['salami', '🍖'],
    ['mortadella', '🍖'],
    ['liverwurst', '🌭'],
    ['teewurst', '🥪'],
    ['ham', '🥓'],
    ['mince', '🥩'],
    ['chicken', '🍗'],
    ['schnitzel', '🥩'],
    ['sausages', '🌭'],
    ['salmon', '🐟'],
  ],
  pantry: [
    ['pasta', '🍝'],
    ['rice', '🍚'],
    ['flour', '🌾'],
    ['sugar', '🍬'],
    ['salt', '🧂'],
    ['pepper', '🌶️'],
    ['oil', '🫒'],
    ['vinegar', '🍶'],
    ['bakingpowder', '🧁'],
    ['tomatosauce', '🥫'],
    ['broth', '🍲'],
    ['ketchup', '🍅'],
    ['mustard', '🌭'],
    ['oats', '🌾'],
    ['lentils', '🫘'],
  ],
  breakfast: [
    ['muesli', '🥣'],
    ['cornflakes', '🥣'],
    ['honey', '🍯'],
    ['jam', '🍓'],
    ['nutella', '🌰'],
    ['cocoa', '🍫'],
    ['corny', '🍫'],
    ['chocolate', '🍫'],
    ['cookies', '🍪'],
    ['gummies', '🐻'],
    ['chips', '🍟'],
    ['popcorn', '🍿'],
    ['espresso', '☕'],
    ['coffee', '☕'],
    ['tea', '🍵'],
  ],
  drinks: [
    ['water', '💧'],
    ['smallwater', '💧'],
    ['applespritzer', '🧃'],
    ['applejuice', '🧃'],
    ['orangejuice', '🧃'],
    ['cola', '🥤'],
    ['sprite', '🥤'],
    ['fanta', '🥤'],
    ['sodastream', '🫧'],
    ['beer', '🍺'],
    ['wine', '🍷'],
  ],
  frozen: [
    ['pizza', '🍕'],
    ['fries', '🍟'],
    ['fishsticks', '🐟'],
    ['frozenveg', '🥦'],
    ['icecream', '🍦'],
  ],
  care: [
    ['toothpaste', '🪥'],
    ['kidstoothpaste', '🪥'],
    ['toothbrushes', '🪥'],
    ['shampoo', '🧴'],
    ['showergel', '🧴'],
    ['conditioner', '🧴'],
    ['soap', '🧼'],
    ['deo', '🧴'],
    ['cottonbuds', '👂'],
    ['cottonpads', '☁️'],
    ['sunscreen', '☀️'],
    ['plasters', '🩹'],
    ['razor', '🪒'],
  ],
  household: [
    ['toiletpaper', '🧻'],
    ['tissues', '🤧'],
    ['kitchenroll', '🧻'],
    ['dishsoap', '🧽'],
    ['dishtabs', '🫧'],
    ['detergent', '🧺'],
    ['softener', '🧺'],
    ['bins', '🗑️'],
    ['foil', '📜'],
    ['bakingpaper', '📜'],
    ['sponges', '🧽'],
    ['cleaner', '🧴'],
    ['batteries', '🔋'],
  ],
};

/** the built-in catalogue; names in the active language (ids stay the same in every language) */
export const BUILTIN: ShopItem[] = Object.entries(CATALOG).flatMap(([cat, items]) =>
  items.map(([id, emoji]) => ({
    id,
    emoji,
    cat: cat as CategoryId,
    get name() {
      return t(`shopping.items.${id}`);
    },
  })),
);

/** Emoji offered when the family adds their own item. */
export const EMOJI_CHOICES = [
  '🛒',
  '🍎',
  '🥕',
  '🥬',
  '🍞',
  '🥛',
  '🧀',
  '🥩',
  '🐟',
  '🍝',
  '🥫',
  '🧂',
  '🍯',
  '🍫',
  '🍪',
  '☕',
  '🥤',
  '🧃',
  '🍺',
  '🧊',
  '🧴',
  '🧼',
  '🪥',
  '🧻',
  '🧽',
  '🧺',
  '🔋',
  '💊',
  '🐶',
  '🐱',
  '🎁',
  '🌷',
];

const EMPTY: ShoppingState = { list: [], custom: [], hidden: [], bought: {} };

const isEntry = (e: unknown): e is ListEntry => isRecord(e) && typeof e.itemId === 'string' && typeof e.qty === 'number';
const isItem = (i: unknown): i is ShopItem => isRecord(i) && typeof i.id === 'string' && typeof i.name === 'string';

function parseState(raw: unknown): ShoppingState {
  if (!isRecord(raw)) return EMPTY;
  const bought: Record<string, number> = {};
  if (isRecord(raw.bought)) for (const [k, v] of Object.entries(raw.bought)) if (typeof v === 'number') bought[k] = v;
  return {
    list: arrayOf(raw.list, isEntry),
    custom: arrayOf(raw.custom, isItem),
    hidden: arrayOf(raw.hidden, isString),
    bought,
  };
}

/** the stored list and pantry (demo data and resets use it directly; components use `useShopping`) */
export const shopping = persisted<ShoppingState>(KEY, parseState);

const listeners = new Set<() => void>();
let family: { adapter: FamilyShopping; snapshot: FamilySnapshot; view: ShoppingState; off: () => void } | undefined;
let scope = 0;
export function isFamilyShopping() {
  return !!family;
}
function canWrite() {
  return !family || writable(family.snapshot.role);
}
export function currentShopping() {
  return family?.view ?? shopping.get();
}
export function subscribeShopping(listener: () => void) {
  listeners.add(listener);
  const off = shopping.subscribe(() => {
    if (!family) listener();
  });
  return () => {
    listeners.delete(listener);
    off();
  };
}
function publish(changedScope: boolean) {
  if (changedScope) shoppingActions = actionsFor(++scope);
  listeners.forEach((fn) => fn());
}
const FAMILY_BOUGHT_KEY = 'fc.shopping.familyBought';

function readFamilyBought(): Record<string, number> {
  const raw = storage.read(FAMILY_BOUGHT_KEY);
  const out: Record<string, number> = {};
  if (isRecord(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      if (!k.startsWith('f-') && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
    }
  }
  return out;
}

function familyView(snapshot: FamilySnapshot): ShoppingState {
  return {
    list: snapshot.list,
    custom: snapshot.list.flatMap((e) =>
      e.label ? [{ id: e.itemId, name: e.label, cat: 'other' as const, emoji: '🛒', custom: true }] : [],
    ),
    hidden: [],
    bought: readFamilyBought(),
  };
}

/** Only an explicit local connection selects a family. A stale teardown cannot disconnect its successor. */
export function connectShopping(adapter: FamilyShopping) {
  if (publicDemo) throw Error('Family shopping unavailable in demo');
  const snapshot = adapter.get();
  if (!validFamilyList(snapshot.list)) throw Error('Invalid family list');
  const connection = { adapter, snapshot, view: familyView(snapshot), off: () => {} };
  connection.off = adapter.subscribe(() => {
    if (family !== connection) return;
    const next = adapter.get();
    if (next === connection.snapshot) return;
    const changed = next.role !== connection.snapshot.role;
    connection.snapshot = next;
    connection.view = familyView(next);
    publish(changed);
  });
  family?.off();
  family = connection;
  publish(true);
  return () => {
    if (family !== connection) return;
    connection.off();
    family = undefined;
    publish(true);
  };
}

export function shoppingSaved() {
  const active = family;
  return active?.adapter.saved?.().then((ok) => ok && family === active) ?? Promise.resolve(true);
}

function commit(owner: number, action: ShoppingAction): boolean {
  if (owner !== scope || !canWrite()) return false;
  const staged = family?.adapter.draft?.();
  const before = staged ? { ...currentShopping(), list: staged } : currentShopping();
  if (family) {
    if (action.type === 'removeItem' || action.type === 'unhideAll') return false;
    if (action.type === 'add' && (action.custom || (before.list.find((e) => e.itemId === action.itemId)?.qty ?? 0) + action.qty > 99))
      return false;
    if (action.type === 'setQty' && action.qty < 0) return false;
  }
  const after = reduceShopping(before, action);
  if (before === after) return false;
  if (family) {
    if (!validFamilyList(after.list)) return false;
    try {
      if (family.adapter.commit(family.snapshot, after.list) !== true) return false;
    } catch {
      return false;
    }
  } else shopping.set(after);
  if (action.type === 'check') {
    const prev = before.list.find((e) => e.itemId === action.itemId);
    if (prev) {
      if (family && !prev.itemId.startsWith('f-')) {
        const nextBought = readFamilyBought();
        nextBought[prev.itemId] = (nextBought[prev.itemId] ?? 0) + 1;
        storage.write(FAMILY_BOUGHT_KEY, nextBought);
        family.view = familyView(family.snapshot);
      }
      checkedListeners.forEach((fn) => fn(prev.itemId, prev.qty));
    }
  } else if (action.type === 'restore') {
    restoredListeners.forEach((fn) => fn(action.entry.itemId, action.entry.qty));
  }
  if (
    action.type === 'check' ||
    action.type === 'clear' ||
    (action.type === 'add' && (action.source === 'pantry' || before.list.length < after.list.length))
  )
    if (family?.adapter.saved)
      void shoppingSaved().then((ok) => {
        if (ok) playSound('shopPop');
      });
    else playSound('shopPop');
  return true;
}

export function visibleShoppingEntries() {
  const { list, custom } = currentShopping();
  const ids = new Set([...BUILTIN, ...custom, ...shoppingCatalogExtras()].map((item) => item.id));
  return list.filter((entry) => ids.has(entry.itemId));
}

function actionsFor(owner: number) {
  const dispatch = (action: ShoppingAction) => commit(owner, action);
  function add(itemId: string, qty = 1, source: 'pantry' | 'voice' | 'wapp' = 'pantry') {
    return dispatch({ type: 'add', itemId, qty, addedAt: Date.now(), source });
  }

  function createAndAdd(name: string, emoji: string, cat: CategoryId, qty = 1): ShopItem | undefined {
    const item: ShopItem = { id: 'c-' + uid(), name, emoji, cat, custom: true };
    const saved = dispatch({ type: 'add', itemId: item.id, qty, custom: item, addedAt: Date.now(), source: 'pantry' });
    return saved ? item : undefined;
  }

  function clearList(entries = visibleShoppingEntries()) {
    return dispatch({ type: 'clear', entries });
  }
  function restoreList(entries: ListEntry[]) {
    return dispatch({ type: 'restoreList', entries });
  }

  /** Stable methods shared by the module, dashboard, voice commands and shopping sink. */
  return {
    add,
    addFamilyProduct(value: string) {
      const label = value.trim();
      if (!family || !label || label.length > 80 || /\p{Cc}/u.test(label)) return false;
      return dispatch({
        type: 'add',
        itemId: 'f-' + crypto.randomUUID().replaceAll('-', ''),
        qty: 1,
        addedAt: Date.now(),
        source: 'pantry',
        label,
      });
    },
    createAndAdd,
    clearList,
    restoreList,
    setQty(itemId: string, qty: number, expected?: number) {
      if (family && expected !== undefined && currentShopping().list.find((e) => e.itemId === itemId)?.qty !== expected) return false;
      return dispatch({ type: 'setQty', itemId, qty });
    },
    check(itemId: string, expected?: ListEntry) {
      return dispatch({ type: 'check', itemId, expected });
    },
    restore(entry: ListEntry) {
      return dispatch({ type: 'restore', entry });
    },
    removeItem(item: ShopItem) {
      return dispatch({ type: 'removeItem', item });
    },
    unhideAll() {
      return dispatch({ type: 'unhideAll' });
    },
  };
}
export let shoppingActions = actionsFor(scope);
export const clearList = () => shoppingActions.clearList();
export const restoreList = (entries: ListEntry[]) => shoppingActions.restoreList(entries);
export function useShopping() {
  const state = useSyncExternalStore(subscribeShopping, currentShopping);
  return { ...state, ...shoppingActions, scope, family: isFamilyShopping(), canWrite: canWrite() };
}

const checkedListeners = new Set<(itemId: string, qty: number) => void>();
const restoredListeners = new Set<(itemId: string, qty: number) => void>();

/** Adds a named item to the active family shopping list (or creates a local custom item) and returns its ID. */
function addNamedItemViaSink(name: string, qty = 1, meta?: { emoji?: string; cat?: ShoppingCategoryId }): string | null {
  const clean = name.trim().slice(0, 80);
  if (!clean || /\p{Cc}/u.test(clean) || !Number.isSafeInteger(qty) || qty < 1) return null;
  if (family) {
    const existing = currentShopping().list.find((e) => e.label && norm(e.label) === norm(clean));
    if (existing) {
      const ok = commit(scope, { type: 'add', itemId: existing.itemId, qty, addedAt: Date.now(), source: 'wapp', label: existing.label });
      return ok ? existing.itemId : null;
    }
    const id = 'f-' + crypto.randomUUID().replaceAll('-', '');
    const ok = commit(scope, { type: 'add', itemId: id, qty: Math.min(99, qty), addedAt: Date.now(), source: 'wapp', label: clean });
    return ok ? id : null;
  }
  const created = shoppingActions.createAndAdd(clean, meta?.emoji || '🛒', (meta?.cat as CategoryId) || 'other', qty);
  return created ? created.id : null;
}

/** Case- and umlaut-insensitive compare for the search box. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

/** Common German/English grocery aliases & singular forms mapped to core catalog IDs. */
const GROCERY_ALIASES: Record<string, ItemId> = {
  milch: 'milk',
  vollmilch: 'milk',
  frischmilch: 'milk',
  milk: 'milk',
  wholemilk: 'milk',
  sahne: 'cream',
  schlagsahne: 'cream',
  kochcreme: 'cream',
  cream: 'cream',
  ei: 'eggs',
  eier: 'eggs',
  egg: 'eggs',
  eggs: 'eggs',
  kartoffel: 'potatoes',
  kartoffeln: 'potatoes',
  potato: 'potatoes',
  potatoes: 'potatoes',
  tomate: 'tomatoes',
  tomaten: 'tomatoes',
  kirschtomaten: 'tomatoes',
  cherrytomaten: 'tomatoes',
  tomato: 'tomatoes',
  tomatoes: 'tomatoes',
  zwiebel: 'onions',
  zwiebeln: 'onions',
  onion: 'onions',
  onions: 'onions',
  knoblauch: 'garlic',
  knoblauchzehe: 'garlic',
  knoblauchzehen: 'garlic',
  garlic: 'garlic',
  karotte: 'carrots',
  karotten: 'carrots',
  mohre: 'carrots',
  mohren: 'carrots',
  carrot: 'carrots',
  carrots: 'carrots',
  paprika: 'peppers',
  pepper: 'peppers',
  peppers: 'peppers',
  gurke: 'cucumber',
  salatgurke: 'cucumber',
  cucumber: 'cucumber',
  salat: 'lettuce',
  blattsalat: 'lettuce',
  lettuce: 'lettuce',
  champignons: 'mushrooms',
  pilze: 'mushrooms',
  mushrooms: 'mushrooms',
  apfel: 'apples',
  apples: 'apples',
  banane: 'bananas',
  bananen: 'bananas',
  bananas: 'bananas',
  zitrone: 'lemons',
  zitronen: 'lemons',
  lemons: 'lemons',
  kase: 'cheeseslices',
  reibekase: 'cheeseslices',
  geriebenerkase: 'cheeseslices',
  cheese: 'cheeseslices',
  spaghetti: 'pasta',
  penne: 'pasta',
  fusilli: 'pasta',
  tagliatelle: 'pasta',
  nudeln: 'pasta',
  pasta: 'pasta',
  reis: 'rice',
  basmatireis: 'rice',
  rice: 'rice',
  hackfleisch: 'mince',
  rinderhack: 'mince',
  hack: 'mince',
  mince: 'mince',
  hahnchen: 'chicken',
  hahnchenbrust: 'chicken',
  huhnchen: 'chicken',
  chicken: 'chicken',
  schinken: 'ham',
  ham: 'ham',
  mehl: 'flour',
  weizenmehl: 'flour',
  flour: 'flour',
  zucker: 'sugar',
  sugar: 'sugar',
  salz: 'salt',
  salt: 'salt',
  butter: 'butter',
  olivenol: 'oil',
  oliveoil: 'oil',
  brot: 'bread',
  bread: 'bread',
  brotchen: 'rolls',
  rolls: 'rolls',
  joghurt: 'yogurt',
  yogurt: 'yogurt',
  parmesan: 'parmesan',
  mozzarella: 'mozzarella',
  frischkase: 'creamcheese',
  creamcheese: 'creamcheese',
  passiertetomaten: 'tomatosauce',
  dosentomaten: 'tomatosauce',
  cannedtomatoes: 'tomatosauce',
  trinkwasser: 'water',
  mineralwasser: 'water',
  wasser: 'water',
  water: 'water',
  stilldrinkingwater: 'water',
  drinkingwater: 'water',
  hmilch: 'milk',
  uhtmilk: 'milk',
  hafermilch: 'milk',
  haferdrink: 'milk',
  pflanzendrink: 'milk',
  oatdrink: 'milk',
  haferflocken: 'oats',
  oats: 'oats',
  linsen: 'lentils',
  lentils: 'lentils',
  bohnen: 'lentils',
  beans: 'lentils',
  knackebrot: 'crispbread',
  crispbread: 'crispbread',
  honig: 'honey',
  honey: 'honey',
  marmelade: 'jam',
  jam: 'jam',
  kaffee: 'coffee',
  coffee: 'coffee',
  tee: 'tea',
  tea: 'tea',
  seife: 'soap',
  soap: 'soap',
  pflaster: 'plasters',
  plasters: 'plasters',
  toilettenpapier: 'toiletpaper',
  klopapier: 'toiletpaper',
  toiletpaper: 'toiletpaper',
  taschentucher: 'tissues',
  tissues: 'tissues',
  kuchenrolle: 'kitchenroll',
  kitchenroll: 'kitchenroll',
  mullbeutel: 'bins',
  trashbags: 'bins',
  batterien: 'batteries',
  ersatzbatterien: 'batteries',
  batteries: 'batteries',
  sparebatteries: 'batteries',
};

function matchSingleCatalogTerm(term: string): string | null {
  const n = norm(term);
  if (!n) return null;
  const builtinExact = BUILTIN.find((i) => norm(i.name) === n);
  if (builtinExact) return builtinExact.id;
  const alias = GROCERY_ALIASES[n];
  if (alias) return alias;
  const customExact = currentShopping().custom.find((i) => norm(i.name) === n);
  if (customExact) return customExact.id;
  return null;
}

/** Resolves a grocery name to an existing core/custom Shopping catalog item ID (prevents duplicates & keeps exact icons). */
export function resolveCatalogItemId(name: string): string | null {
  const direct = matchSingleCatalogTerm(name);
  if (direct) return direct;
  const stripped = name.replace(/\([^)]*\)/g, '').trim();
  if (stripped && stripped !== name) {
    const hit = matchSingleCatalogTerm(stripped);
    if (hit) return hit;
  }
  const parts = (stripped || name)
    .split(/[/&,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    for (const part of parts) {
      const hit = matchSingleCatalogTerm(part);
      if (hit) return hit;
    }
  }
  return null;
}

registerShoppingSink({
  moduleId: 'shopping',
  saved: shoppingSaved,
  canWrite,
  subscribe: subscribeShopping,
  acceptsExternal: () => !family,
  addItem: (itemId, qty = 1) => shoppingActions.add(itemId, qty, 'wapp'),
  addNamedItem: addNamedItemViaSink,
  removeItem: (itemId) => shoppingActions.setQty(itemId, 0),
  isOnList: (itemId) => currentShopping().list.some((entry) => entry.itemId === itemId),
  describeItem: (itemId, cat) => {
    const { list, custom } = currentShopping();
    const item = BUILTIN.find((i) => i.id === itemId) ?? custom.find((i) => i.id === itemId);
    return {
      emoji: item?.emoji,
      cat: CATEGORIES.find((c) => c.id === (item?.cat ?? cat)),
      qty: list.find((e) => e.itemId === itemId)?.qty ?? 0,
    };
  },
  resolveItemId: resolveCatalogItemId,
  onItemChecked: (listener) => {
    checkedListeners.add(listener);
    return () => {
      checkedListeners.delete(listener);
    };
  },
  onItemRestored: (listener) => {
    restoredListeners.add(listener);
    return () => {
      restoredListeners.delete(listener);
    };
  },
});
