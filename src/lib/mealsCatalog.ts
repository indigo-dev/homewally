import { getLanguage } from '../i18n';
import type { ShoppingCategoryId } from '../modules/shoppingProviders';

export type MealTag = 'quick' | 'veggie' | 'vegan' | 'kids' | 'oven' | 'pasta' | 'soup' | 'sweet' | 'bowl';

export const MEAL_TAGS: readonly MealTag[] = ['quick', 'veggie', 'vegan', 'kids', 'pasta', 'oven', 'soup', 'bowl', 'sweet'];

export interface MealIngredient {
  name: string;
  amount?: string;
  cat?: ShoppingCategoryId;
}

export interface CatalogSeed {
  id: string;
  emoji: string;
  color: string;
  prepMin: number;
  servings: number;
  tags: MealTag[];
  name: { de: string; en: string };
  notes?: { de: string; en: string };
  ingredients: { de: string; en: string; amount?: string; cat: ShoppingCategoryId }[];
}

/** Curated starter repository of 24 family-friendly meals so users never start from an empty screen. */
export const MEAL_CATALOG_SEEDS: readonly CatalogSeed[] = [
  {
    id: 'cat-bolognese',
    emoji: '🍝',
    color: '#ef4444',
    prepMin: 30,
    servings: 4,
    tags: ['pasta', 'kids'],
    name: { de: 'Spaghetti Bolognese', en: 'Spaghetti Bolognese' },
    notes: {
      de: 'Klassiker – lässt sich super mit Linsen als Veggie-Variante forken.',
      en: 'Classic – great to fork into a lentil veggie version.',
    },
    ingredients: [
      { de: 'Spaghetti', en: 'Spaghetti', amount: '500 g', cat: 'pantry' },
      { de: 'Hackfleisch', en: 'Minced beef', amount: '400 g', cat: 'meat' },
      { de: 'Passierte Tomaten', en: 'Passata', amount: '500 ml', cat: 'pantry' },
      { de: 'Karotten', en: 'Carrots', amount: '2', cat: 'produce' },
      { de: 'Zwiebeln', en: 'Onions', amount: '1', cat: 'produce' },
      { de: 'Parmesan', en: 'Parmesan', amount: '60 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-pesto-pasta',
    emoji: '🌿',
    color: '#16a34a',
    prepMin: 15,
    servings: 4,
    tags: ['quick', 'veggie', 'pasta', 'kids'],
    name: { de: 'Pasta mit Basilikum-Pesto & Kirschtomaten', en: 'Basil Pesto Pasta & Cherry Tomatoes' },
    ingredients: [
      { de: 'Penne', en: 'Penne', amount: '450 g', cat: 'pantry' },
      { de: 'Basilikum-Pesto', en: 'Basil pesto', amount: '1 Glas', cat: 'pantry' },
      { de: 'Kirschtomaten', en: 'Cherry tomatoes', amount: '250 g', cat: 'produce' },
      { de: 'Mozzarella', en: 'Mozzarella', amount: '125 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-pancakes',
    emoji: '🥞',
    color: '#f59e0b',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'veggie', 'kids', 'sweet'],
    name: { de: 'Pfannkuchen mit Apfelmus', en: 'Pancakes with Applesauce' },
    ingredients: [
      { de: 'Mehl', en: 'Flour', amount: '250 g', cat: 'pantry' },
      { de: 'Milch', en: 'Milk', amount: '400 ml', cat: 'dairy' },
      { de: 'Eier', en: 'Eggs', amount: '3', cat: 'dairy' },
      { de: 'Apfelmus', en: 'Applesauce', amount: '1 Glas', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-sheet-veggies',
    emoji: '🥕',
    color: '#f97316',
    prepMin: 35,
    servings: 4,
    tags: ['veggie', 'oven'],
    name: { de: 'Ofengemüse mit Feta & Kräuterquark', en: 'Roasted Sheet-Pan Veggies & Feta' },
    ingredients: [
      { de: 'Kartoffeln', en: 'Potatoes', amount: '700 g', cat: 'produce' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Zucchini', en: 'Courgette', amount: '2', cat: 'produce' },
      { de: 'Feta', en: 'Feta cheese', amount: '200 g', cat: 'dairy' },
      { de: 'Quark', en: 'Quark / Greek yoghurt', amount: '250 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-curry',
    emoji: '🍛',
    color: '#eab308',
    prepMin: 25,
    servings: 4,
    tags: ['veggie', 'vegan', 'bowl'],
    name: { de: 'Kichererbsen-Kokos-Curry mit Reis', en: 'Chickpea Coconut Curry with Rice' },
    ingredients: [
      { de: 'Kichererbsen', en: 'Chickpeas', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Kokosmilch', en: 'Coconut milk', amount: '400 ml', cat: 'pantry' },
      { de: 'Basmatireis', en: 'Basmati rice', amount: '300 g', cat: 'pantry' },
      { de: 'Spinat', en: 'Spinach', amount: '150 g', cat: 'produce' },
      { de: 'Currypaste', en: 'Curry paste', amount: '2 EL', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-pizza',
    emoji: '🍕',
    color: '#dc2626',
    prepMin: 30,
    servings: 4,
    tags: ['veggie', 'oven', 'kids'],
    name: { de: 'Selbstgemachte Blechpizza', en: 'Homemade Tray Pizza' },
    ingredients: [
      { de: 'Pizzateig', en: 'Pizza dough', amount: '2 Rollen', cat: 'dairy' },
      { de: 'Passierte Tomaten', en: 'Passata', amount: '300 ml', cat: 'pantry' },
      { de: 'Mozzarella', en: 'Mozzarella', amount: '250 g', cat: 'dairy' },
      { de: 'Champignons', en: 'Mushrooms', amount: '200 g', cat: 'produce' },
    ],
  },
  {
    id: 'cat-salmon-rice',
    emoji: '🐟',
    color: '#0ea5e9',
    prepMin: 25,
    servings: 4,
    tags: ['oven', 'bowl'],
    name: { de: 'Ofenlachs mit Brokkoli & Reis', en: 'Baked Salmon with Broccoli & Rice' },
    ingredients: [
      { de: 'Lachsfilet', en: 'Salmon fillets', amount: '500 g', cat: 'meat' },
      { de: 'Brokkoli', en: 'Broccoli', amount: '1 Kopf', cat: 'produce' },
      { de: 'Basmatireis', en: 'Basmati rice', amount: '300 g', cat: 'pantry' },
      { de: 'Zitrone', en: 'Lemon', amount: '1', cat: 'produce' },
    ],
  },
  {
    id: 'cat-tomato-soup',
    emoji: '🍅',
    color: '#e11d48',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'veggie', 'soup', 'kids'],
    name: { de: 'Cremige Tomatensuppe mit Baguette', en: 'Creamy Tomato Soup & Baguette' },
    ingredients: [
      { de: 'Passierte Tomaten', en: 'Passata', amount: '800 ml', cat: 'pantry' },
      { de: 'Zwiebeln', en: 'Onions', amount: '1', cat: 'produce' },
      { de: 'Sahne', en: 'Cream', amount: '100 ml', cat: 'dairy' },
      { de: 'Baguette', en: 'Baguette', amount: '1', cat: 'bakery' },
    ],
  },
  {
    id: 'cat-wraps',
    emoji: '🌯',
    color: '#10b981',
    prepMin: 15,
    servings: 4,
    tags: ['quick', 'kids', 'veggie'],
    name: { de: 'Bunte Wraps zum Selberrollen', en: 'Build-Your-Own Veggie Wraps' },
    ingredients: [
      { de: 'Tortilla-Wraps', en: 'Tortilla wraps', amount: '8', cat: 'bakery' },
      { de: 'Hummus', en: 'Hummus', amount: '200 g', cat: 'dairy' },
      { de: 'Gurke', en: 'Cucumber', amount: '1', cat: 'produce' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Mais', en: 'Sweetcorn', amount: '1 Dose', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-gnocchi-pan',
    emoji: '🥟',
    color: '#84cc16',
    prepMin: 15,
    servings: 4,
    tags: ['quick', 'veggie', 'kids'],
    name: { de: 'Gnocchi-Pfanne mit Spinat & Tomaten', en: 'Gnocchi Skillet with Spinach & Tomatoes' },
    ingredients: [
      { de: 'Gnocchi', en: 'Gnocchi', amount: '800 g', cat: 'dairy' },
      { de: 'Spinat', en: 'Spinach', amount: '200 g', cat: 'produce' },
      { de: 'Kirschtomaten', en: 'Cherry tomatoes', amount: '250 g', cat: 'produce' },
      { de: 'Frischkäse', en: 'Cream cheese', amount: '150 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-fish-fingers',
    emoji: '🥔',
    color: '#0284c7',
    prepMin: 25,
    servings: 4,
    tags: ['kids', 'oven'],
    name: { de: 'Fischstäbchen mit Kartoffelpüree & Spinat', en: 'Fish Fingers, Mash & Spinach' },
    ingredients: [
      { de: 'Fischstäbchen', en: 'Fish fingers', amount: '1 Packung', cat: 'frozen' },
      { de: 'Kartoffeln', en: 'Potatoes', amount: '800 g', cat: 'produce' },
      { de: 'Rahmspinat', en: 'Creamed spinach', amount: '450 g', cat: 'frozen' },
      { de: 'Milch', en: 'Milk', amount: '150 ml', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-lentil-soup',
    emoji: '🥣',
    color: '#b45309',
    prepMin: 30,
    servings: 4,
    tags: ['veggie', 'vegan', 'soup'],
    name: { de: 'Rote-Linsen-Suppe mit Zitrone', en: 'Red Lentil Lemon Soup' },
    ingredients: [
      { de: 'Rote Linsen', en: 'Red lentils', amount: '250 g', cat: 'pantry' },
      { de: 'Karotten', en: 'Carrots', amount: '3', cat: 'produce' },
      { de: 'Kartoffeln', en: 'Potatoes', amount: '300 g', cat: 'produce' },
      { de: 'Gemüsebrühe', en: 'Vegetable stock', amount: '1 L', cat: 'pantry' },
      { de: 'Zitrone', en: 'Lemon', amount: '1', cat: 'produce' },
    ],
  },
  {
    id: 'cat-lasagna',
    emoji: '🧀',
    color: '#d97706',
    prepMin: 50,
    servings: 4,
    tags: ['oven', 'pasta', 'kids'],
    name: { de: 'Gemüse-Lasagne', en: 'Vegetable Lasagna' },
    ingredients: [
      { de: 'Lasagneplatten', en: 'Lasagna sheets', amount: '250 g', cat: 'pantry' },
      { de: 'Zucchini', en: 'Courgette', amount: '2', cat: 'produce' },
      { de: 'Passierte Tomaten', en: 'Passata', amount: '500 ml', cat: 'pantry' },
      { de: 'Reibekäse', en: 'Grated cheese', amount: '200 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-fried-rice',
    emoji: '🍚',
    color: '#ea580c',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'veggie', 'bowl'],
    name: { de: 'Gebratener Gemüsereis mit Ei', en: 'Egg & Veggie Fried Rice' },
    ingredients: [
      { de: 'Basmatireis', en: 'Basmati rice', amount: '300 g', cat: 'pantry' },
      { de: 'Eier', en: 'Eggs', amount: '3', cat: 'dairy' },
      { de: 'Erbsen (TK)', en: 'Frozen peas', amount: '150 g', cat: 'frozen' },
      { de: 'Karotten', en: 'Carrots', amount: '2', cat: 'produce' },
      { de: 'Sojasauce', en: 'Soy sauce', amount: '3 EL', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-tacos',
    emoji: '🌮',
    color: '#f59e0b',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'kids'],
    name: { de: 'Familien-Tacos mit Bohnen & Avocado', en: 'Family Bean & Avocado Tacos' },
    ingredients: [
      { de: 'Taco-Shells', en: 'Taco shells', amount: '12', cat: 'pantry' },
      { de: 'Schwarze Bohnen', en: 'Black beans', amount: '1 Dose', cat: 'pantry' },
      { de: 'Avocado', en: 'Avocado', amount: '2', cat: 'produce' },
      { de: 'Tomaten', en: 'Tomatoes', amount: '3', cat: 'produce' },
      { de: 'Reibekäse', en: 'Grated cheese', amount: '150 g', cat: 'dairy' },
    ],
  },
  {
    id: 'cat-flammkuchen',
    emoji: '🫓',
    color: '#c2410c',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'oven'],
    name: { de: 'Flammkuchen (klassisch oder vegetarisch)', en: 'Tarte Flambée' },
    ingredients: [
      { de: 'Flammkuchenteig', en: 'Flammkuchen dough', amount: '2 Rollen', cat: 'dairy' },
      { de: 'Crème fraîche', en: 'Crème fraîche', amount: '200 g', cat: 'dairy' },
      { de: 'Zwiebeln', en: 'Onions', amount: '2', cat: 'produce' },
      { de: 'Schinkenwürfel', en: 'Diced ham', amount: '150 g', cat: 'meat' },
    ],
  },
  {
    id: 'cat-mac-cheese',
    emoji: '🫕',
    color: '#eab308',
    prepMin: 20,
    servings: 4,
    tags: ['quick', 'veggie', 'pasta', 'kids'],
    name: { de: 'Käsespätzle mit Röstzwiebeln', en: 'Cheesy Spätzle / Mac & Cheese' },
    ingredients: [
      { de: 'Spätzle', en: 'Spätzle / Macaroni', amount: '500 g', cat: 'dairy' },
      { de: 'Bergkäse', en: 'Cheddar / Alpine cheese', amount: '200 g', cat: 'dairy' },
      { de: 'Zwiebeln', en: 'Onions', amount: '2', cat: 'produce' },
      { de: 'Salat', en: 'Green salad', amount: '1 Kopf', cat: 'produce' },
    ],
  },
  {
    id: 'cat-chili',
    emoji: '🌶️',
    color: '#dc2626',
    prepMin: 35,
    servings: 4,
    tags: ['veggie', 'vegan', 'soup'],
    name: { de: 'Chili sin Carne mit Mais & Brot', en: 'Veggie Bean Chili & Bread' },
    ingredients: [
      { de: 'Kidneybohnen', en: 'Kidney beans', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Mais', en: 'Sweetcorn', amount: '1 Dose', cat: 'pantry' },
      { de: 'Gehackte Tomaten', en: 'Chopped tomatoes', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
    ],
  },
  {
    id: 'cat-rice-pudding',
    emoji: '🍨',
    color: '#ec4899',
    prepMin: 30,
    servings: 4,
    tags: ['veggie', 'kids', 'sweet'],
    name: { de: 'Milchreis mit Zimt & Kirschen', en: 'Rice Pudding with Cinnamon & Cherries' },
    ingredients: [
      { de: 'Milchreis', en: 'Pudding rice', amount: '250 g', cat: 'pantry' },
      { de: 'Milch', en: 'Milk', amount: '1 L', cat: 'dairy' },
      { de: 'Schattenmorellen', en: 'Morello cherries', amount: '1 Glas', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-buddha-bowl',
    emoji: '🥗',
    color: '#10b981',
    prepMin: 25,
    servings: 4,
    tags: ['veggie', 'vegan', 'bowl'],
    name: { de: 'Quinoa-Bowl mit Süßkartoffel & Avocado', en: 'Sweet Potato & Quinoa Bowl' },
    ingredients: [
      { de: 'Quinoa', en: 'Quinoa', amount: '250 g', cat: 'pantry' },
      { de: 'Süßkartoffeln', en: 'Sweet potatoes', amount: '2', cat: 'produce' },
      { de: 'Avocado', en: 'Avocado', amount: '2', cat: 'produce' },
      { de: 'Kichererbsen', en: 'Chickpeas', amount: '1 Dose', cat: 'pantry' },
    ],
  },
  {
    id: 'cat-shakshuka',
    emoji: '🍳',
    color: '#f97316',
    prepMin: 25,
    servings: 4,
    tags: ['veggie', 'quick'],
    name: { de: 'Shakshuka mit Fladenbrot', en: 'Shakshuka with Flatbread' },
    ingredients: [
      { de: 'Gehackte Tomaten', en: 'Chopped tomatoes', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Eier', en: 'Eggs', amount: '6', cat: 'dairy' },
      { de: 'Fladenbrot', en: 'Flatbread', amount: '1', cat: 'bakery' },
    ],
  },
  {
    id: 'cat-chicken-veggies',
    emoji: '🍗',
    color: '#ea580c',
    prepMin: 30,
    servings: 4,
    tags: ['kids'],
    name: { de: 'Hähnchen-Gemüse-Pfanne mit Kartoffeln', en: 'Chicken & Veggie Skillet' },
    ingredients: [
      { de: 'Hähnchenbrust', en: 'Chicken breast', amount: '500 g', cat: 'meat' },
      { de: 'Kartoffeln', en: 'Potatoes', amount: '600 g', cat: 'produce' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Brokkoli', en: 'Broccoli', amount: '1 Kopf', cat: 'produce' },
    ],
  },
  {
    id: 'cat-porridge',
    emoji: '🥣',
    color: '#8b5cf6',
    prepMin: 10,
    servings: 4,
    tags: ['quick', 'veggie', 'sweet', 'bowl'],
    name: { de: 'Beeren-Porridge mit Banane', en: 'Berry & Banana Porridge' },
    ingredients: [
      { de: 'Haferflocken', en: 'Rolled oats', amount: '200 g', cat: 'breakfast' },
      { de: 'Milch / Haferdrink', en: 'Milk / Oat drink', amount: '700 ml', cat: 'dairy' },
      { de: 'Bananen', en: 'Bananas', amount: '2', cat: 'produce' },
      { de: 'Beeren (TK)', en: 'Frozen berries', amount: '200 g', cat: 'frozen' },
    ],
  },
  {
    id: 'cat-bread-dinner',
    emoji: '🥖',
    color: '#78716c',
    prepMin: 10,
    servings: 4,
    tags: ['quick', 'kids'],
    name: { de: 'Gemütliches Abendbrot mit Rohkost', en: 'Bread, Cheese & Crudités Platter' },
    ingredients: [
      { de: 'Vollkornbrot', en: 'Wholegrain bread', amount: '1 Laib', cat: 'bakery' },
      { de: 'Käse', en: 'Cheese', amount: '200 g', cat: 'dairy' },
      { de: 'Gurke', en: 'Cucumber', amount: '1', cat: 'produce' },
      { de: 'Karotten', en: 'Carrots', amount: '3', cat: 'produce' },
      { de: 'Kirschtomaten', en: 'Cherry tomatoes', amount: '250 g', cat: 'produce' },
    ],
  },
];

export interface Recipe {
  id: string;
  name: string;
  emoji: string;
  color: string;
  prepMin: number;
  servings: number;
  tags: MealTag[];
  ingredients: MealIngredient[];
  notes?: string;
  /** True for built-in catalog recipes (can be forked into custom variants). */
  builtIn?: boolean;
  /** ID of the recipe this variant was forked from. */
  forkedFromId?: string;
  /** Original recipe name at fork time for display. */
  forkedFromName?: string;
  favorite?: boolean;
}

export function getBuiltInRecipes(lang = getLanguage()): Recipe[] {
  const isDe = lang === 'de';
  return MEAL_CATALOG_SEEDS.map((s) => ({
    id: s.id,
    name: isDe ? s.name.de : s.name.en,
    emoji: s.emoji,
    color: s.color,
    prepMin: s.prepMin,
    servings: s.servings,
    tags: [...s.tags],
    notes: s.notes ? (isDe ? s.notes.de : s.notes.en) : undefined,
    ingredients: s.ingredients.map((i) => ({
      name: isDe ? i.de : i.en,
      amount: i.amount,
      cat: i.cat,
    })),
    builtIn: true,
  }));
}
