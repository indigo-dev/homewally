import { getLanguage } from '../i18n';
import type { ShoppingCategoryId } from '../modules/shoppingProviders';

export type MealTag = 'quick' | 'veggie' | 'vegan' | 'kids' | 'oven' | 'pasta' | 'soup' | 'sweet' | 'bowl';

export const MEAL_TAGS: readonly MealTag[] = ['quick', 'veggie', 'vegan', 'kids', 'pasta', 'oven', 'soup', 'bowl', 'sweet'];

export type MealCategory = 'pasta' | 'oven' | 'pan' | 'soup' | 'quickCold' | 'sweet';

export const MEAL_CATEGORIES: readonly MealCategory[] = ['pasta', 'oven', 'pan', 'soup', 'quickCold', 'sweet'];

export const MEAL_CATEGORY_EMOJI: Record<MealCategory, string> = {
  pasta: '🍝',
  oven: '🔥',
  pan: '🍳',
  soup: '🥣',
  quickCold: '🌯',
  sweet: '🥞',
};

const MEAL_CATEGORY_SET = new Set<string>(MEAL_CATEGORIES);

export interface MealIngredient {
  name: string;
  amount?: string;
  cat?: ShoppingCategoryId;
}

export interface CatalogSeed {
  id: string;
  category: MealCategory;
  emoji: string;
  color: string;
  /** Active preparation time in minutes (chopping, mixing). */
  prepMin: number;
  /** Passive or active cooking/baking time in minutes. */
  cookMin: number;
  servings: number;
  tags: MealTag[];
  name: { de: string; en: string };
  notes?: { de: string; en: string };
  ingredients: { de: string; en: string; amount?: string; cat: ShoppingCategoryId }[];
  steps: { de: string[]; en: string[] };
}

/** Curated starter repository of 24 family-friendly meals so users never start from an empty screen. */
export const MEAL_CATALOG_SEEDS: readonly CatalogSeed[] = [
  {
    id: 'cat-bolognese',
    category: 'pasta',
    emoji: '🍝',
    color: '#ef4444',
    prepMin: 10,
    cookMin: 25,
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
    steps: {
      de: [
        'Zwiebel fein würfeln und Karotten schälen sowie fein raspeln oder würfeln.',
        'Etwas Öl in einer großen Pfanne erhitzen, Hackfleisch krümelig anbraten und Zwiebeln sowie Karotten 3–4 Minuten mitdünsten.',
        'Passierte Tomaten angießen, mit Salz, Pfeffer und italienischen Kräutern würzen und 15–20 Minuten sanft köcheln lassen.',
        'Spaghetti in reichlich Salzwasser al dente kochen, abgießen und mit der Soße sowie frisch geriebenem Parmesan servieren.',
      ],
      en: [
        'Finely dice the onion; peel and finely grate or dice the carrots.',
        'Heat a little oil in a large pan, brown the minced beef, then sauté onion and carrots for 3–4 minutes.',
        'Pour in the passata, season with salt, pepper, and Italian herbs, and simmer gently for 15–20 minutes.',
        'Cook spaghetti in salted boiling water until al dente, drain, and serve with the sauce and grated Parmesan.',
      ],
    },
  },
  {
    id: 'cat-pesto-pasta',
    category: 'pasta',
    emoji: '🌿',
    color: '#16a34a',
    prepMin: 5,
    cookMin: 12,
    servings: 4,
    tags: ['quick', 'veggie', 'pasta', 'kids'],
    name: { de: 'Pasta mit Basilikum-Pesto & Kirschtomaten', en: 'Basil Pesto Pasta & Cherry Tomatoes' },
    ingredients: [
      { de: 'Penne', en: 'Penne', amount: '450 g', cat: 'pantry' },
      { de: 'Basilikum-Pesto', en: 'Basil pesto', amount: '1 Glas', cat: 'pantry' },
      { de: 'Kirschtomaten', en: 'Cherry tomatoes', amount: '250 g', cat: 'produce' },
      { de: 'Mozzarella', en: 'Mozzarella', amount: '125 g', cat: 'dairy' },
    ],
    steps: {
      de: [
        'Penne in reichlich Salzwasser nach Packungsangabe bissfest kochen.',
        'Währenddessen Kirschtomaten waschen und halbieren, Mozzarella in kleine Würfel oder Stücke zupfen.',
        'Eine halbe Tasse Nudelwasser abschöpfen, Pasta abgießen und sofort mit Pesto sowie etwas Nudelwasser cremig verrühren.',
        'Kirschtomaten und Mozzarella unterheben, kurz durchwärmen und nach Geschmack mit Pfeffer abschmecken.',
      ],
      en: [
        'Boil the penne in salted water according to package directions until al dente.',
        'Meanwhile wash and halve the cherry tomatoes and tear or cube the mozzarella.',
        'Reserve half a cup of pasta water, drain the pasta, and toss immediately with pesto and a splash of pasta water.',
        'Fold in the cherry tomatoes and mozzarella, warm briefly, and finish with freshly ground pepper.',
      ],
    },
  },
  {
    id: 'cat-pancakes',
    category: 'sweet',
    emoji: '🥞',
    color: '#f59e0b',
    prepMin: 8,
    cookMin: 15,
    servings: 4,
    tags: ['quick', 'veggie', 'kids', 'sweet'],
    name: { de: 'Pfannkuchen mit Apfelmus', en: 'Pancakes with Applesauce' },
    ingredients: [
      { de: 'Mehl', en: 'Flour', amount: '250 g', cat: 'pantry' },
      { de: 'Milch', en: 'Milk', amount: '400 ml', cat: 'dairy' },
      { de: 'Eier', en: 'Eggs', amount: '3', cat: 'dairy' },
      { de: 'Apfelmus', en: 'Applesauce', amount: '1 Glas', cat: 'pantry' },
    ],
    steps: {
      de: [
        'Mehl, Milch, Eier und eine Prise Salz in einer Schüssel zu einem glatten, klümpchenfreien Teig verrühren.',
        'Den Teig etwa 5 Minuten quellen lassen.',
        'Eine beschichtete Pfanne mit etwas Butter oder Öl auf mittlerer Stufe erhitzen und eine Kelle Teig dünn verteilen.',
        'Pfannkuchen von beiden Seiten 1–2 Minuten goldbraun backen, warm halten und mit Apfelmus servieren.',
      ],
      en: [
        'Whisk flour, milk, eggs, and a pinch of salt in a bowl until completely smooth.',
        'Let the batter rest for about 5 minutes.',
        'Heat a non-stick skillet over medium heat with a little butter or oil and pour in a ladle of batter.',
        'Cook 1–2 minutes per side until golden brown, stack warm, and serve with applesauce.',
      ],
    },
  },
  {
    id: 'cat-sheet-veggies',
    category: 'oven',
    emoji: '🥕',
    color: '#f97316',
    prepMin: 15,
    cookMin: 25,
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
    steps: {
      de: [
        'Backofen auf 200 °C Umluft vorheizen und ein Backblech mit Backpapier auslegen.',
        'Kartoffeln in mundgerechte Spalten, Paprika und Zucchini in grobe Stücke schneiden.',
        'Gemüse mit 2–3 EL Olivenöl, Salz, Pfeffer und Rosmarin oder Paprikapulver mischen und auf dem Blech verteilen; 15 Minuten backen.',
        'Feta grob darüberbröckeln und weitere 10 Minuten backen, bis alles leicht gebräunt ist. Quark mit Kräutern und Salz glattrühren und dazu reichen.',
      ],
      en: [
        'Preheat the oven to 200 °C (fan) and line a large baking tray with parchment paper.',
        'Cut potatoes into bite-sized wedges and chop bell peppers and courgette into chunky pieces.',
        'Toss vegetables with 2–3 tbsp olive oil, salt, pepper, and herbs; spread on the tray and roast for 15 minutes.',
        'Crumble feta over the vegetables and roast another 10 minutes until golden. Mix quark with herbs and a pinch of salt to serve alongside.',
      ],
    },
  },
  {
    id: 'cat-curry',
    category: 'pan',
    emoji: '🍛',
    color: '#eab308',
    prepMin: 10,
    cookMin: 20,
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
    steps: {
      de: [
        'Basmatireis gründlich waschen und in leicht gesalzenem Wasser in etwa 12–15 Minuten gar kochen.',
        'Kichererbsen abgießen und abspülen; Spinat waschen.',
        'Currypaste in einem Topf mit etwas Öl 1 Minute duftend anrösten, dann Kokosmilch und Kichererbsen zugeben und 10–12 Minuten sanft köcheln lassen.',
        'Spinat in den letzten 2 Minuten unterrühren, bis er zusammenfällt, mit Salz abschmecken und mit Reis anrichten.',
      ],
      en: [
        'Rinse the basmati rice thoroughly and simmer in salted water for 12–15 minutes until tender.',
        'Drain and rinse the chickpeas and wash the spinach.',
        'Fry the curry paste in a little oil for 1 minute until fragrant, stir in coconut milk and chickpeas, and simmer for 10–12 minutes.',
        'Stir in the spinach for the final 2 minutes until wilted, season to taste, and serve over the rice.',
      ],
    },
  },
  {
    id: 'cat-pizza',
    category: 'oven',
    emoji: '🍕',
    color: '#dc2626',
    prepMin: 15,
    cookMin: 18,
    servings: 4,
    tags: ['veggie', 'oven', 'kids'],
    name: { de: 'Selbstgemachte Blechpizza', en: 'Homemade Tray Pizza' },
    ingredients: [
      { de: 'Pizzateig', en: 'Pizza dough', amount: '2 Rollen', cat: 'dairy' },
      { de: 'Passierte Tomaten', en: 'Passata', amount: '300 ml', cat: 'pantry' },
      { de: 'Mozzarella', en: 'Mozzarella', amount: '250 g', cat: 'dairy' },
      { de: 'Champignons', en: 'Mushrooms', amount: '200 g', cat: 'produce' },
    ],
    steps: {
      de: [
        'Backofen auf 220 °C Ober-/Unterhitze vorheizen und die Pizzateige auf zwei Backblechen ausrollen.',
        'Passierte Tomaten mit Salz, Oregano und etwas Olivenöl verrühren und dünn auf dem Teig verstreichen.',
        'Champignons putzen und in Scheiben schneiden, Mozzarella zupfen und beides nach Wunsch auf den Blechen verteilen.',
        'Im heißen Ofen 15–18 Minuten knusprig backen, in Stücke schneiden und sofort servieren.',
      ],
      en: [
        'Preheat the oven to 220 °C and unroll the pizza dough onto two baking trays.',
        'Season the passata with salt, oregano, and a drizzle of olive oil, then spread thinly over the dough.',
        'Slice the mushrooms and tear the mozzarella; scatter both over the trays.',
        'Bake for 15–18 minutes until crisp and bubbly, slice, and serve hot.',
      ],
    },
  },
  {
    id: 'cat-salmon-rice',
    category: 'oven',
    emoji: '🐟',
    color: '#0ea5e9',
    prepMin: 10,
    cookMin: 18,
    servings: 4,
    tags: ['oven', 'bowl'],
    name: { de: 'Ofenlachs mit Brokkoli & Reis', en: 'Baked Salmon with Broccoli & Rice' },
    ingredients: [
      { de: 'Lachsfilet', en: 'Salmon fillets', amount: '500 g', cat: 'meat' },
      { de: 'Brokkoli', en: 'Broccoli', amount: '1 Kopf', cat: 'produce' },
      { de: 'Basmatireis', en: 'Basmati rice', amount: '300 g', cat: 'pantry' },
      { de: 'Zitrone', en: 'Lemon', amount: '1', cat: 'produce' },
    ],
    steps: {
      de: [
        'Backofen auf 190 °C Umluft vorheizen und Basmatireis nach Packungsangabe aufsetzen.',
        'Brokkoli in Röschen teilen, mit etwas Öl und Salz mischen und auf einem Backblech verteilen.',
        'Lachsfilets trocken tupfen, neben den Brokkoli legen, mit Salz, Pfeffer und Zitronensaft würzen und Zitronenscheiben darauflegen.',
        'Alles zusammen 15–18 Minuten backen, bis der Lachs saftig gar ist, und mit dem Reis servieren.',
      ],
      en: [
        'Preheat the oven to 190 °C (fan) and start cooking the basmati rice.',
        'Cut broccoli into florets, toss with a little oil and salt, and spread onto a baking tray.',
        'Pat salmon fillets dry, place beside the broccoli, season with salt, pepper, and lemon juice, and top with lemon slices.',
        'Bake everything for 15–18 minutes until the salmon flakes easily, then serve alongside the rice.',
      ],
    },
  },
  {
    id: 'cat-tomato-soup',
    category: 'soup',
    emoji: '🍅',
    color: '#e11d48',
    prepMin: 8,
    cookMin: 15,
    servings: 4,
    tags: ['quick', 'veggie', 'soup', 'kids'],
    name: { de: 'Cremige Tomatensuppe mit Baguette', en: 'Creamy Tomato Soup & Baguette' },
    ingredients: [
      { de: 'Passierte Tomaten', en: 'Passata', amount: '800 ml', cat: 'pantry' },
      { de: 'Zwiebeln', en: 'Onions', amount: '1', cat: 'produce' },
      { de: 'Sahne', en: 'Cream', amount: '100 ml', cat: 'dairy' },
      { de: 'Baguette', en: 'Baguette', amount: '1', cat: 'bakery' },
    ],
    steps: {
      de: [
        'Zwiebel fein würfeln und in einem Topf mit etwas Butter oder Olivenöl glasig dünsten.',
        'Passierte Tomaten und etwa 200 ml Wasser oder Brühe angießen, mit Salz, Pfeffer und einer Prise Zucker würzen.',
        'Suppe 12–15 Minuten leise köcheln lassen, anschließend fein pürieren und die Sahne unterrühren.',
        'Baguette in Scheiben schneiden (auf Wunsch kurz rösten) und zur heißen Suppe reichen.',
      ],
      en: [
        'Finely dice the onion and sauté gently in butter or olive oil until translucent.',
        'Add the passata and about 200 ml water or stock; season with salt, pepper, and a pinch of sugar.',
        'Simmer for 12–15 minutes, blend until smooth, and stir in the cream.',
        'Slice the baguette (toast lightly if you like) and serve with the warm soup.',
      ],
    },
  },
  {
    id: 'cat-wraps',
    category: 'quickCold',
    emoji: '🌯',
    color: '#10b981',
    prepMin: 15,
    cookMin: 0,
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
    steps: {
      de: [
        'Gurke und Paprika waschen und in schmale Streifen schneiden; Mais abgießen.',
        'Alle Zutaten und den Hummus in kleinen Schalen mitten auf den Tisch stellen.',
        'Tortilla-Wraps kurz in einer trockenen Pfanne oder Mikrowelle anwärmen, damit sie sich weich rollen lassen.',
        'Jeder bestreicht seinen Wrap mit Hummus, belegt ihn nach Lust und Laune und rollt ihn fest zusammen.',
      ],
      en: [
        'Wash and slice cucumber and bell peppers into thin strips; drain the sweetcorn.',
        'Arrange all toppings and hummus in small bowls in the center of the table.',
        'Warm the tortilla wraps briefly in a dry pan or microwave so they roll without cracking.',
        'Everyone spreads hummus on their wrap, piles on toppings, and rolls it up tightly.',
      ],
    },
  },
  {
    id: 'cat-gnocchi-pan',
    category: 'pan',
    emoji: '🥟',
    color: '#84cc16',
    prepMin: 5,
    cookMin: 12,
    servings: 4,
    tags: ['quick', 'veggie', 'kids'],
    name: { de: 'Gnocchi-Pfanne mit Spinat & Tomaten', en: 'Gnocchi Skillet with Spinach & Tomatoes' },
    ingredients: [
      { de: 'Gnocchi', en: 'Gnocchi', amount: '800 g', cat: 'dairy' },
      { de: 'Spinat', en: 'Spinach', amount: '200 g', cat: 'produce' },
      { de: 'Kirschtomaten', en: 'Cherry tomatoes', amount: '250 g', cat: 'produce' },
      { de: 'Frischkäse', en: 'Cream cheese', amount: '150 g', cat: 'dairy' },
    ],
    steps: {
      de: [
        'Kirschtomaten halbieren und Spinat gründlich waschen.',
        'Gnocchi in einer großen Pfanne mit etwas Öl bei mittlerer Hitze 5–6 Minuten goldbraun anbraten.',
        'Kirschtomaten und Spinat zugeben und 2–3 Minuten mitschwenken, bis der Spinat zusammenfällt.',
        'Frischkäse mit 3–4 EL Wasser einrühren, kurz cremig aufkochen und mit Salz und Pfeffer abschmecken.',
      ],
      en: [
        'Halve the cherry tomatoes and wash the spinach well.',
        'Pan-fry the gnocchi in a little oil over medium heat for 5–6 minutes until lightly golden.',
        'Add cherry tomatoes and spinach and toss for 2–3 minutes until the spinach wilts.',
        'Stir in cream cheese with 3–4 tbsp water until creamy, season with salt and pepper, and serve.',
      ],
    },
  },
  {
    id: 'cat-fish-fingers',
    category: 'oven',
    emoji: '🥔',
    color: '#0284c7',
    prepMin: 10,
    cookMin: 20,
    servings: 4,
    tags: ['kids', 'oven'],
    name: { de: 'Fischstäbchen mit Kartoffelpüree & Spinat', en: 'Fish Fingers, Mash & Spinach' },
    ingredients: [
      { de: 'Fischstäbchen', en: 'Fish fingers', amount: '1 Packung', cat: 'frozen' },
      { de: 'Kartoffeln', en: 'Potatoes', amount: '800 g', cat: 'produce' },
      { de: 'Rahmspinat', en: 'Creamed spinach', amount: '450 g', cat: 'frozen' },
      { de: 'Milch', en: 'Milk', amount: '150 ml', cat: 'dairy' },
    ],
    steps: {
      de: [
        'Backofen auf 200 °C Umluft vorheizen. Kartoffeln schälen, würfeln und in Salzwasser 15–18 Minuten weich kochen.',
        'Fischstäbchen auf ein mit Backpapier ausgelegtes Blech legen und nach Packungsangabe ca. 15 Minuten knusprig backen.',
        'Rahmspinat in einem kleinen Topf bei niedriger Hitze langsam erwärmen.',
        'Kartoffeln abgießen, mit warmer Milch, etwas Butter, Salz und Muskat zu Püree stampfen und alles zusammen anrichten.',
      ],
      en: [
        'Preheat the oven to 200 °C (fan). Peel and dice the potatoes and boil in salted water for 15–18 minutes until tender.',
        'Arrange the fish fingers on a lined baking tray and bake for about 15 minutes until crisp.',
        'Gently heat the creamed spinach in a small saucepan over low heat.',
        'Drain the potatoes, mash with warm milk, a knob of butter, salt, and nutmeg, and plate together.',
      ],
    },
  },
  {
    id: 'cat-lentil-soup',
    category: 'soup',
    emoji: '🥣',
    color: '#b45309',
    prepMin: 10,
    cookMin: 22,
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
    steps: {
      de: [
        'Karotten und Kartoffeln schälen und in kleine Würfel schneiden; rote Linsen in einem Sieb abspülen.',
        'Gemüse und Linsen mit etwas Öl in einem Topf 2 Minuten andünsten (optional mit etwas Kreuzkümmel).',
        'Gemüsebrühe angießen, aufkochen und zugedeckt etwa 18–20 Minuten weich köcheln lassen.',
        'Suppe cremig oder leicht stückig pürieren und mit frischem Zitronensaft, Salz und Pfeffer abschmecken.',
      ],
      en: [
        'Peel and dice the carrots and potatoes; rinse the red lentils in a sieve.',
        'Sauté vegetables and lentils in a pot with a little oil for 2 minutes (with a pinch of cumin if desired).',
        'Pour in the vegetable stock, bring to a boil, and simmer covered for 18–20 minutes until tender.',
        'Blend smooth or partially chunky, then brighten with fresh lemon juice, salt, and pepper.',
      ],
    },
  },
  {
    id: 'cat-lasagna',
    category: 'pasta',
    emoji: '🧀',
    color: '#d97706',
    prepMin: 20,
    cookMin: 35,
    servings: 4,
    tags: ['oven', 'pasta', 'kids'],
    name: { de: 'Gemüse-Lasagne', en: 'Vegetable Lasagna' },
    ingredients: [
      { de: 'Lasagneplatten', en: 'Lasagna sheets', amount: '250 g', cat: 'pantry' },
      { de: 'Zucchini', en: 'Courgette', amount: '2', cat: 'produce' },
      { de: 'Passierte Tomaten', en: 'Passata', amount: '500 ml', cat: 'pantry' },
      { de: 'Reibekäse', en: 'Grated cheese', amount: '200 g', cat: 'dairy' },
    ],
    steps: {
      de: [
        'Backofen auf 190 °C Umluft vorheizen. Zucchini waschen und in feine Scheiben oder kleine Würfel schneiden.',
        'Zucchini in einer Pfanne kurz anbraten, passierte Tomaten zugeben, würzen und 5 Minuten einkochen lassen.',
        'In einer Auflaufform abwechselnd Tomaten-Gemüsesoße, Lasagneplatten und etwas Reibekäse schichten – mit Soße und reichlich Käse abschließen.',
        '30–35 Minuten goldbraun backen und vor dem Anschneiden 5 Minuten ruhen lassen.',
      ],
      en: [
        'Preheat the oven to 190 °C (fan). Wash and thinly slice or dice the courgette.',
        'Sauté courgette briefly in a pan, pour in the passata, season well, and simmer for 5 minutes.',
        'Layer tomato-veggie sauce, lasagna sheets, and cheese in a baking dish, finishing with sauce and plenty of cheese.',
        'Bake for 30–35 minutes until golden and bubbling; let rest 5 minutes before slicing.',
      ],
    },
  },
  {
    id: 'cat-fried-rice',
    category: 'pan',
    emoji: '🍚',
    color: '#ea580c',
    prepMin: 10,
    cookMin: 15,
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
    steps: {
      de: [
        'Reis vorkochen und kurz abdampfen lassen (ideal ist auch Reis vom Vortag).',
        'Karotten fein würfeln und zusammen mit den tiefgekühlten Erbsen in einer großen Pfanne oder im Wok 4 Minuten anbraten.',
        'Gemüse an den Rand schieben, Eier aufschlagen, direkt in der Pfanne zu Rührei stocken lassen und zerpflücken.',
        'Reis zugeben, 3–4 Minuten kräftig mitbraten, mit Sojasauce ablöschen und heiß servieren.',
      ],
      en: [
        'Cook the rice and let steam dry briefly (day-old cooked rice works even better).',
        'Finely dice the carrots and stir-fry with frozen peas in a large skillet or wok for 4 minutes.',
        'Push veggies to one side, crack in the eggs, and scramble directly in the pan.',
        'Toss in the rice, fry for 3–4 minutes over high heat, season with soy sauce, and serve hot.',
      ],
    },
  },
  {
    id: 'cat-tacos',
    category: 'quickCold',
    emoji: '🌮',
    color: '#f59e0b',
    prepMin: 12,
    cookMin: 8,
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
    steps: {
      de: [
        'Schwarze Bohnen abspülen und in einem kleinen Topf mit etwas Kreuzkümmel und Salz 5 Minuten erwärmen.',
        'Tomaten würfeln; Avocados halbieren, entkernen und in Scheiben schneiden oder mit Zitrone und Salz zerdrücken.',
        'Taco-Shells im Ofen bei 180 °C 3–4 Minuten knusprig aufwärmen.',
        'Alle Schalen auf den Tisch stellen, sodass jeder seine Tacos selbst mit Bohnen, Tomaten, Avocado und Käse füllen kann.',
      ],
      en: [
        'Rinse the black beans and warm in a small pot with a pinch of cumin and salt for 5 minutes.',
        'Dice the tomatoes; slice the avocados or mash them with lemon juice and salt.',
        'Crisp the taco shells in a 180 °C oven for 3–4 minutes.',
        'Serve all bowls at the table so everyone can fill their own tacos with beans, tomatoes, avocado, and cheese.',
      ],
    },
  },
  {
    id: 'cat-flammkuchen',
    category: 'oven',
    emoji: '🫓',
    color: '#c2410c',
    prepMin: 10,
    cookMin: 14,
    servings: 4,
    tags: ['quick', 'oven'],
    name: { de: 'Flammkuchen (klassisch oder vegetarisch)', en: 'Tarte Flambée' },
    ingredients: [
      { de: 'Flammkuchenteig', en: 'Flammkuchen dough', amount: '2 Rollen', cat: 'dairy' },
      { de: 'Crème fraîche', en: 'Crème fraîche', amount: '200 g', cat: 'dairy' },
      { de: 'Zwiebeln', en: 'Onions', amount: '2', cat: 'produce' },
      { de: 'Schinkenwürfel', en: 'Diced ham', amount: '150 g', cat: 'meat' },
    ],
    steps: {
      de: [
        'Backofen auf 220 °C Ober-/Unterhitze vorheizen und beide Flammkuchenteige auf Backblechen ausrollen.',
        'Crème fraîche mit Salz, Pfeffer und etwas Muskat verrühren und gleichmäßig dünn auf den Teigen verstreichen.',
        'Zwiebeln schälen, in hauchdünne Ringe schneiden und zusammen mit den Schinkenwürfeln (oder vegetarisch ohne) verteilen.',
        '12–14 Minuten backen, bis der Rand knusprig gebräunt ist, in Stücke schneiden und sofort genießen.',
      ],
      en: [
        'Preheat the oven to 220 °C and unroll both Flammkuchen dough sheets onto baking trays.',
        'Season crème fraîche with salt, pepper, and a pinch of nutmeg, then spread thinly over the dough.',
        'Peel and slice onions paper-thin and scatter over the top along with diced ham (or omit for veggie).',
        'Bake 12–14 minutes until the edges turn crisp and golden, slice, and serve immediately.',
      ],
    },
  },
  {
    id: 'cat-mac-cheese',
    category: 'pasta',
    emoji: '🫕',
    color: '#eab308',
    prepMin: 8,
    cookMin: 15,
    servings: 4,
    tags: ['quick', 'veggie', 'pasta', 'kids'],
    name: { de: 'Käsespätzle mit Röstzwiebeln', en: 'Cheesy Spätzle / Mac & Cheese' },
    ingredients: [
      { de: 'Spätzle', en: 'Spätzle / Macaroni', amount: '500 g', cat: 'dairy' },
      { de: 'Bergkäse', en: 'Cheddar / Alpine cheese', amount: '200 g', cat: 'dairy' },
      { de: 'Zwiebeln', en: 'Onions', amount: '2', cat: 'produce' },
      { de: 'Salat', en: 'Green salad', amount: '1 Kopf', cat: 'produce' },
    ],
    steps: {
      de: [
        'Zwiebeln in feine Ringe schneiden und in etwas Butter bei mittlerer Hitze 8–10 Minuten langsam goldbraun rösten; beiseitestellen.',
        'Salat waschen, zupfen und mit einem schnellen Dressing anmachen.',
        'Spätzle in derselben Pfanne mit einem Schuss Wasser oder Milch erwärmen, geriebenen Bergkäse unterheben und schmelzen lassen.',
        'Mit Pfeffer abschmecken, mit den knusprigen Röstzwiebeln toppen und mit dem grünen Salat servieren.',
      ],
      en: [
        'Thinly slice the onions and caramelize gently in butter over medium heat for 8–10 minutes; set aside.',
        'Wash and tear the green salad and toss with a simple vinaigrette.',
        'Warm the spätzle or cooked macaroni in the pan with a splash of milk or water, then fold in grated cheese until melted.',
        'Season with black pepper, top with crispy onions, and serve alongside the salad.',
      ],
    },
  },
  {
    id: 'cat-chili',
    category: 'soup',
    emoji: '🌶️',
    color: '#dc2626',
    prepMin: 10,
    cookMin: 25,
    servings: 4,
    tags: ['veggie', 'vegan', 'soup'],
    name: { de: 'Chili sin Carne mit Mais & Brot', en: 'Veggie Bean Chili & Bread' },
    ingredients: [
      { de: 'Kidneybohnen', en: 'Kidney beans', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Mais', en: 'Sweetcorn', amount: '1 Dose', cat: 'pantry' },
      { de: 'Gehackte Tomaten', en: 'Chopped tomatoes', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
    ],
    steps: {
      de: [
        'Paprika waschen und würfeln; Kidneybohnen und Mais abgießen und kurz abspülen.',
        'Paprika in einem großen Topf mit etwas Öl 3 Minuten anbraten, mit Paprikapulver, Kreuzkümmel und nach Wunsch etwas Chili würzen.',
        'Gehackte Tomaten, Bohnen und Mais zugeben und das Chili 20 Minuten bei mittlerer Hitze einköcheln lassen.',
        'Mit Salz, Pfeffer und optional einer Prise Kakao abschmecken und mit frischem Brot servieren.',
      ],
      en: [
        'Wash and dice the bell peppers; drain and rinse the kidney beans and sweetcorn.',
        'Sauté peppers in a large pot with oil for 3 minutes, then stir in paprika, cumin, and mild chili.',
        'Add chopped tomatoes, beans, and corn and simmer uncovered for 20 minutes until thickened.',
        'Season with salt and pepper and serve warm with crusty bread.',
      ],
    },
  },
  {
    id: 'cat-rice-pudding',
    category: 'sweet',
    emoji: '🍨',
    color: '#ec4899',
    prepMin: 5,
    cookMin: 30,
    servings: 4,
    tags: ['veggie', 'kids', 'sweet'],
    name: { de: 'Milchreis mit Zimt & Kirschen', en: 'Rice Pudding with Cinnamon & Cherries' },
    ingredients: [
      { de: 'Milchreis', en: 'Pudding rice', amount: '250 g', cat: 'pantry' },
      { de: 'Milch', en: 'Milk', amount: '1 L', cat: 'dairy' },
      { de: 'Schattenmorellen', en: 'Morello cherries', amount: '1 Glas', cat: 'pantry' },
    ],
    steps: {
      de: [
        'Milch mit einer Prise Salz und nach Geschmack 2 EL Zucker in einem Topf mit dickem Boden aufkochen.',
        'Milchreis einrühren, Hitze sofort auf kleinste Stufe stellen und zugedeckt 25–30 Minuten sanft ausquellen lassen.',
        'Zwischendurch regelmäßig umrühren, damit nichts am Boden ansetzt.',
        'Schattenmorellen nach Wunsch leicht erwärmen und den cremigen Milchreis mit Zimt, Zucker und Kirschen servieren.',
      ],
      en: [
        'Bring milk with a pinch of salt and 2 tbsp sugar (to taste) to a gentle boil in a heavy-bottomed saucepan.',
        'Stir in the pudding rice, immediately reduce heat to the lowest setting, cover, and simmer for 25–30 minutes.',
        'Stir every few minutes so the rice stays creamy and does not stick.',
        'Warm the cherries if desired and serve over the rice pudding with a dusting of cinnamon.',
      ],
    },
  },
  {
    id: 'cat-buddha-bowl',
    category: 'pan',
    emoji: '🥗',
    color: '#10b981',
    prepMin: 12,
    cookMin: 20,
    servings: 4,
    tags: ['veggie', 'vegan', 'bowl'],
    name: { de: 'Quinoa-Bowl mit Süßkartoffel & Avocado', en: 'Sweet Potato & Quinoa Bowl' },
    ingredients: [
      { de: 'Quinoa', en: 'Quinoa', amount: '250 g', cat: 'pantry' },
      { de: 'Süßkartoffeln', en: 'Sweet potatoes', amount: '2', cat: 'produce' },
      { de: 'Avocado', en: 'Avocado', amount: '2', cat: 'produce' },
      { de: 'Kichererbsen', en: 'Chickpeas', amount: '1 Dose', cat: 'pantry' },
    ],
    steps: {
      de: [
        'Backofen auf 200 °C vorheizen. Süßkartoffeln würfeln, Kichererbsen abspülen, beides mit Öl und Gewürzen mischen und 20 Minuten rösten.',
        'Quinoa heiß abspülen und in der doppelten Menge Salzwasser ca. 15 Minuten gar köcheln.',
        'Avocados halbieren, entkernen und in Fächer schneiden.',
        'Quinoa, geröstete Süßkartoffeln, knusprige Kichererbsen und Avocado nebeneinander in Schalen anrichten und mit Dressing beträufeln.',
      ],
      en: [
        'Preheat the oven to 200 °C. Cube sweet potatoes and rinse chickpeas; toss with olive oil and spices and roast for 20 minutes.',
        'Rinse quinoa well and simmer in double its volume of salted water for about 15 minutes.',
        'Halve, pit, and slice the avocados.',
        'Arrange quinoa, roasted sweet potatoes, chickpeas, and avocado in bowls and drizzle with your favorite dressing.',
      ],
    },
  },
  {
    id: 'cat-shakshuka',
    category: 'pan',
    emoji: '🍳',
    color: '#f97316',
    prepMin: 10,
    cookMin: 18,
    servings: 4,
    tags: ['veggie', 'quick'],
    name: { de: 'Shakshuka mit Fladenbrot', en: 'Shakshuka with Flatbread' },
    ingredients: [
      { de: 'Gehackte Tomaten', en: 'Chopped tomatoes', amount: '2 Dosen', cat: 'pantry' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Eier', en: 'Eggs', amount: '6', cat: 'dairy' },
      { de: 'Fladenbrot', en: 'Flatbread', amount: '1', cat: 'bakery' },
    ],
    steps: {
      de: [
        'Paprika würfeln und in einer großen Pfanne mit Olivenöl 4–5 Minuten weich dünsten.',
        'Gehackte Tomaten zugeben, mit Kreuzkümmel, Paprikapulver, Salz und Pfeffer würzen und 8 Minuten einkochen lassen.',
        'Mit einem Löffel 6 kleine Mulden in die Soße drücken, je ein Ei hineinschlagen und zugedeckt 5–7 Minuten stocken lassen.',
        'Fladenbrot kurz anwärmen und die Pfanne direkt zum Dippen in die Tischmitte stellen.',
      ],
      en: [
        'Dice the bell peppers and sauté in olive oil in a large skillet for 4–5 minutes until soft.',
        'Add chopped tomatoes, season with cumin, paprika, salt, and pepper, and simmer for 8 minutes.',
        'Make 6 small wells in the sauce with a spoon, crack an egg into each, cover, and cook 5–7 minutes until the whites set.',
        'Warm the flatbread and serve the skillet right in the center of the table for dipping.',
      ],
    },
  },
  {
    id: 'cat-chicken-veggies',
    category: 'pan',
    emoji: '🍗',
    color: '#ea580c',
    prepMin: 12,
    cookMin: 20,
    servings: 4,
    tags: ['kids'],
    name: { de: 'Hähnchen-Gemüse-Pfanne mit Kartoffeln', en: 'Chicken & Veggie Skillet' },
    ingredients: [
      { de: 'Hähnchenbrust', en: 'Chicken breast', amount: '500 g', cat: 'meat' },
      { de: 'Kartoffeln', en: 'Potatoes', amount: '600 g', cat: 'produce' },
      { de: 'Paprika', en: 'Bell peppers', amount: '2', cat: 'produce' },
      { de: 'Brokkoli', en: 'Broccoli', amount: '1 Kopf', cat: 'produce' },
    ],
    steps: {
      de: [
        'Kartoffeln in kleine Würfel, Hähnchenbrust in mundgerechte Stücke, Paprika in Streifen und Brokkoli in kleine Röschen teilen.',
        'Kartoffeln in einer großen Pfanne mit Öl bei mittlerer Hitze 8–10 Minuten goldbraun vorbraten.',
        'Hähnchen zugeben, rundherum 5 Minuten kräftig anbraten und mit Salz, Pfeffer und Paprika würzen.',
        'Paprika, Brokkoli und 4 EL Wasser zugeben, zugedeckt 5–6 Minuten bissfest garen und heiß servieren.',
      ],
      en: [
        'Cut potatoes into small cubes, chicken breast into bite-sized pieces, peppers into strips, and broccoli into small florets.',
        'Pan-fry the potatoes in a little oil over medium heat for 8–10 minutes until lightly golden.',
        'Add the chicken, sear for 5 minutes until browned, and season with salt, pepper, and paprika.',
        'Add peppers, broccoli, and 4 tbsp water; cover and cook 5–6 minutes until tender-crisp.',
      ],
    },
  },
  {
    id: 'cat-porridge',
    category: 'sweet',
    emoji: '🥣',
    color: '#8b5cf6',
    prepMin: 3,
    cookMin: 7,
    servings: 4,
    tags: ['quick', 'veggie', 'sweet', 'bowl'],
    name: { de: 'Beeren-Porridge mit Banane', en: 'Berry & Banana Porridge' },
    ingredients: [
      { de: 'Haferflocken', en: 'Rolled oats', amount: '200 g', cat: 'breakfast' },
      { de: 'Milch / Haferdrink', en: 'Milk / Oat drink', amount: '700 ml', cat: 'dairy' },
      { de: 'Bananen', en: 'Bananas', amount: '2', cat: 'produce' },
      { de: 'Beeren (TK)', en: 'Frozen berries', amount: '200 g', cat: 'frozen' },
    ],
    steps: {
      de: [
        'Haferflocken mit Milch oder Haferdrink und einer Prise Salz in einem Topf aufkochen.',
        'Bei niedriger Hitze unter Rühren 5 Minuten cremig köcheln lassen.',
        'Beeren in den letzten 2 Minuten erwärmen oder als kaltes Topping bereitlegen; Bananen in Scheiben schneiden.',
        'Porridge auf Schalen verteilen, mit Banane und Beeren toppen und nach Wunsch mit etwas Zimt oder Honig verfeinern.',
      ],
      en: [
        'Combine rolled oats, milk or oat drink, and a pinch of salt in a saucepan and bring to a simmer.',
        'Cook over low heat for 5 minutes, stirring often until thick and creamy.',
        'Warm the frozen berries during the last 2 minutes (or use as a cool topping) and slice the bananas.',
        'Spoon into bowls, top with banana and berries, and finish with a sprinkle of cinnamon if you like.',
      ],
    },
  },
  {
    id: 'cat-bread-dinner',
    category: 'quickCold',
    emoji: '🥖',
    color: '#78716c',
    prepMin: 10,
    cookMin: 0,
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
    steps: {
      de: [
        'Gurke, Karotten und Kirschtomaten waschen; Gurke in Scheiben und Karotten in knackige Sticks schneiden.',
        'Vollkornbrot in Scheiben schneiden und auf einem großen Holzbrett anrichten.',
        'Käse, Butter, Aufstriche nach Wahl und die bunten Rohkost-Sticks dekorativ dazulegen.',
        'Alles gemeinsam in die Tischmitte stellen und gemütlich zugreifen.',
      ],
      en: [
        'Wash cucumber, carrots, and cherry tomatoes; slice cucumber and cut carrots into crunchy sticks.',
        'Slice the wholegrain bread and arrange it on a large wooden board.',
        'Add cheese, butter, favorite spreads, and the colorful veggies onto the platter.',
        'Place in the middle of the table for a relaxed family dinner.',
      ],
    },
  },
];

export interface Recipe {
  id: string;
  name: string;
  /** Primary dish category for structured recipe book grouping & filtering (optional for legacy saved recipes). */
  category?: MealCategory;
  emoji: string;
  color: string;
  /** Preparation time in minutes. */
  prepMin: number;
  /** Cooking / baking time in minutes (optional for older saved recipes). */
  cookMin?: number;
  servings: number;
  tags: MealTag[];
  ingredients: MealIngredient[];
  /** Ordered step-by-step cooking instructions. */
  steps?: string[];
  notes?: string;
  /** True for built-in catalog recipes (can be forked into custom variants). */
  builtIn?: boolean;
  /** ID of the recipe this variant was forked from. */
  forkedFromId?: string;
  /** Original recipe name at fork time for display. */
  forkedFromName?: string;
  favorite?: boolean;
}

/** Total approximate duration (prep + cook) in minutes. */
export function recipeTotalMin(r: Pick<Recipe, 'prepMin' | 'cookMin'>): number {
  return r.prepMin + (r.cookMin ?? 0);
}

/** Resolves a recipe's category with a smart tag-based fallback for custom or legacy recipes. */
export function recipeCategoryOf(r: Pick<Recipe, 'category' | 'tags'>): MealCategory {
  if (r.category && MEAL_CATEGORY_SET.has(r.category)) return r.category;
  if (r.tags.includes('sweet')) return 'sweet';
  if (r.tags.includes('soup')) return 'soup';
  if (r.tags.includes('pasta')) return 'pasta';
  if (r.tags.includes('oven')) return 'oven';
  return 'pan';
}

export function getBuiltInRecipes(lang = getLanguage()): Recipe[] {
  const isDe = lang === 'de';
  return MEAL_CATALOG_SEEDS.map((s) => ({
    id: s.id,
    name: isDe ? s.name.de : s.name.en,
    category: s.category,
    emoji: s.emoji,
    color: s.color,
    prepMin: s.prepMin,
    cookMin: s.cookMin,
    servings: s.servings,
    tags: [...s.tags],
    notes: s.notes ? (isDe ? s.notes.de : s.notes.en) : undefined,
    ingredients: s.ingredients.map((i) => ({
      name: isDe ? i.de : i.en,
      amount: i.amount,
      cat: i.cat,
    })),
    steps: isDe ? [...s.steps.de] : [...s.steps.en],
    builtIn: true,
  }));
}
