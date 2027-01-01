import { getLanguage } from '../i18n';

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

export type PrepSlotKind = 'supply' | 'gear' | 'check';

/** The six areas a household has to cover. Each one is a room in the house on the start view. */
export const PREP_AREA_IDS = ['water', 'food', 'light', 'warmth', 'care', 'papers'] as const;
export type PrepAreaId = (typeof PREP_AREA_IDS)[number];

export const PREP_AREA_CATEGORIES: Record<PrepAreaId, readonly PrepCategory[]> = {
  water: ['water'],
  food: ['food'],
  light: ['light', 'radio', 'power'],
  warmth: ['cooking', 'tools'],
  care: ['firstAid', 'hygiene', 'familyCare'],
  papers: ['documents', 'grabBag'],
};

export function areaOfCategory(cat: PrepCategory): PrepAreaId {
  return PREP_AREA_IDS.find((id) => PREP_AREA_CATEGORIES[id].includes(cat)) ?? 'papers';
}

export type PrepScenarioId = 'blackout' | 'flood' | 'coldWave' | 'waterOutage' | 'fireEvac' | 'storm';

/** Places at home that a household can write down (`PrepEmergencyPlan`). */
export type PrepSpotId =
  | 'waterShutoff'
  | 'fuseBox'
  | 'gasShutoff'
  | 'fireExtinguisher'
  | 'firstAidLocation'
  | 'documentsLocation'
  | 'meetingPointNear'
  | 'meetingPointFar'
  | 'radioStation';

export type PrepStepSlot =
  'chk-radio-crank' | 'chk-grab-bag' | 'chk-cooking-warmth' | 'chk-water-store' | 'chk-hygiene-kit' | 'chk-power-bank';
export type PrepStepPlace = { spot: PrepSpotId } | { slot: PrepStepSlot };

type Bilingual = { de: string; en: string };

interface PrepSeed {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  /** practical, but not on the official list: does not count towards the recommendation */
  extra?: true;
  title: Bilingual;
  tip: Bilingual;
  /** what the shopping list calls it */
  product?: Bilingual;
  /** things that make up this point, each with its own tick (`slot:part` in `checkedIds`) */
  parts?: readonly { id: string; title: Bilingual }[];
  /** the parts are something to buy, not something to pack */
  shopParts?: true;
  /** usual packs, so that nobody has to weigh anything */
  packs?: readonly { name: Bilingual; unit: Bilingual; grams: number }[];
}

export interface PrepGuideCheck {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  title: string;
  tip: string;
  product?: string;
  parts: { id: string; title: string }[];
  shopParts: boolean;
  packs: { name: string; unit: string; grams: number }[];
}

/** Where the recommendations come from and when they were last compared with the source. */
export const PREP_SOURCES = {
  checklist: 'https://www.bbk.bund.de/DE/Warnung-Vorsorge/Vorsorge/Ratgeber-Checkliste/ratgeber-checkliste_node.html',
  food: 'https://www.ernaehrungsvorsorge.de/private-vorsorge/notvorrat/vorratstabelle',
  checkedOn: '2027-01-01',
} as const;

/**
 * The checklist of the Federal Office of Civil Protection (BBK), sorted by our six areas.
 * Ids stay as they are: ticks and supplies of the household hang on them.
 */
const CHECKLIST_SEEDS: readonly PrepSeed[] = [
  {
    id: 'chk-water-store',
    category: 'water',
    kind: 'supply',
    title: { de: 'Trinkwasser', en: 'Drinking water' },
    tip: {
      de: '2 Liter pro Person und Tag, davon ein halber zum Kochen. Saft und andere Getränke zählen mit. Kühl und dunkel lagern.',
      en: '2 litres per person and day, half a litre of it for cooking. Juice and other drinks count too. Store cool and dark.',
    },
    product: { de: 'Mineralwasser', en: 'Mineral water' },
  },
  {
    id: 'chk-water-filter',
    category: 'water',
    kind: 'supply',
    extra: true,
    title: { de: 'Wasserfilter oder Entkeimungstabletten', en: 'Water filter or purification tablets' },
    tip: {
      de: 'Hilft, wenn der Vorrat zu Ende geht und nur Regen- oder Bachwasser da ist.',
      en: 'Helps when the supply runs out and only rain or stream water is left.',
    },
    product: { de: 'Wasserfilter', en: 'Water filter' },
  },
  {
    id: 'chk-food-grain',
    category: 'food',
    kind: 'supply',
    title: { de: 'Brot, Nudeln, Reis, Kartoffeln', en: 'Bread, pasta, rice, potatoes' },
    tip: {
      de: 'Ein Teil sollte ohne Kochen essbar sein, zum Beispiel Knäckebrot oder Zwieback.',
      en: 'Some of it should be edible without cooking, such as crispbread or rusks.',
    },
    product: { de: 'Nudeln', en: 'Pasta' },
    packs: [
      { name: { de: 'Nudeln', en: 'Pasta' }, unit: { de: 'Pack', en: 'packs' }, grams: 500 },
      { name: { de: 'Reis', en: 'Rice' }, unit: { de: 'Pack', en: 'packs' }, grams: 1000 },
      { name: { de: 'Knäckebrot', en: 'Crispbread' }, unit: { de: 'Pack', en: 'packs' }, grams: 250 },
      { name: { de: 'Haferflocken', en: 'Oats' }, unit: { de: 'Pack', en: 'packs' }, grams: 500 },
    ],
  },
  {
    id: 'chk-food-veg',
    category: 'food',
    kind: 'supply',
    title: { de: 'Gemüse und Hülsenfrüchte', en: 'Vegetables and pulses' },
    tip: {
      de: 'In Dosen und Gläsern ist es vorgekocht und auch kalt essbar.',
      en: 'From cans and jars it is precooked and can be eaten cold.',
    },
    product: { de: 'Gemüse in Dosen', en: 'Canned vegetables' },
    packs: [
      { name: { de: 'Erbsen und Möhren', en: 'Peas and carrots' }, unit: { de: 'Dosen', en: 'cans' }, grams: 400 },
      { name: { de: 'Bohnen', en: 'Beans' }, unit: { de: 'Dosen', en: 'cans' }, grams: 400 },
      { name: { de: 'Mais', en: 'Sweetcorn' }, unit: { de: 'Dosen', en: 'cans' }, grams: 300 },
      { name: { de: 'Tomaten', en: 'Tomatoes' }, unit: { de: 'Dosen', en: 'cans' }, grams: 400 },
      { name: { de: 'Sauerkraut', en: 'Sauerkraut' }, unit: { de: 'Gläser', en: 'jars' }, grams: 700 },
    ],
  },
  {
    id: 'chk-food-fruit',
    category: 'food',
    kind: 'supply',
    title: { de: 'Obst und Nüsse', en: 'Fruit and nuts' },
    tip: {
      de: 'Obst aus Dose oder Glas, Trockenobst und Nüsse halten lange.',
      en: 'Canned fruit, dried fruit and nuts keep for a long time.',
    },
    product: { de: 'Obst in Dosen', en: 'Canned fruit' },
    packs: [
      { name: { de: 'Pfirsiche', en: 'Peaches' }, unit: { de: 'Dosen', en: 'cans' }, grams: 800 },
      { name: { de: 'Apfelmus', en: 'Apple sauce' }, unit: { de: 'Gläser', en: 'jars' }, grams: 700 },
      { name: { de: 'Rosinen', en: 'Raisins' }, unit: { de: 'Pack', en: 'packs' }, grams: 250 },
      { name: { de: 'Nüsse', en: 'Nuts' }, unit: { de: 'Pack', en: 'packs' }, grams: 200 },
    ],
  },
  {
    id: 'chk-food-milk',
    category: 'food',
    kind: 'supply',
    title: { de: 'Milch und Käse', en: 'Milk and cheese' },
    tip: {
      de: 'H-Milch und Hartkäse halten auch ohne Kühlschrank eine Weile. Pflanzliche Drinks zählen mit.',
      en: 'UHT milk and hard cheese keep for a while without a fridge. Plant drinks count too.',
    },
    product: { de: 'H-Milch', en: 'UHT milk' },
    packs: [
      { name: { de: 'H-Milch', en: 'UHT milk' }, unit: { de: 'L', en: 'L' }, grams: 1000 },
      { name: { de: 'Haferdrink', en: 'Oat drink' }, unit: { de: 'L', en: 'L' }, grams: 1000 },
      { name: { de: 'Hartkäse', en: 'Hard cheese' }, unit: { de: 'Pack', en: 'packs' }, grams: 200 },
      { name: { de: 'Kondensmilch', en: 'Condensed milk' }, unit: { de: 'Dosen', en: 'cans' }, grams: 340 },
    ],
  },
  {
    id: 'chk-food-protein',
    category: 'food',
    kind: 'supply',
    title: { de: 'Fisch, Fleisch, Eier', en: 'Fish, meat, eggs' },
    tip: {
      de: 'Ohne Fleisch gehen auch Eier, Tofu im Glas oder mehr Hülsenfrüchte.',
      en: 'Without meat, eggs, tofu in jars or more pulses work too.',
    },
    product: { de: 'Thunfisch', en: 'Tuna' },
    packs: [
      { name: { de: 'Thunfisch', en: 'Tuna' }, unit: { de: 'Dosen', en: 'cans' }, grams: 150 },
      { name: { de: 'Würstchen', en: 'Sausages' }, unit: { de: 'Gläser', en: 'jars' }, grams: 250 },
      { name: { de: 'Corned Beef', en: 'Corned beef' }, unit: { de: 'Dosen', en: 'cans' }, grams: 340 },
    ],
  },
  {
    id: 'chk-food-fat',
    category: 'food',
    kind: 'supply',
    title: { de: 'Öl und Fett', en: 'Oil and fat' },
    tip: { de: 'Ein paar Flaschen Öl reichen für alle.', en: 'A few bottles of oil are enough for everybody.' },
    product: { de: 'Pflanzenöl', en: 'Vegetable oil' },
    packs: [
      { name: { de: 'Pflanzenöl', en: 'Vegetable oil' }, unit: { de: 'Flaschen', en: 'bottles' }, grams: 690 },
      { name: { de: 'Margarine', en: 'Margarine' }, unit: { de: 'Pack', en: 'packs' }, grams: 500 },
    ],
  },
  {
    id: 'chk-food-meals',
    category: 'food',
    kind: 'supply',
    extra: true,
    title: { de: 'Fertiggerichte und Gemischtes', en: 'Ready meals and mixed food' },
    tip: {
      de: 'Eintopf oder Ravioli passen in keine Gruppe allein. Sie zählen bei den Tagen mit.',
      en: 'Stew or ravioli do not fit a single group. They count towards the days.',
    },
    product: { de: 'Eintopf', en: 'Stew' },
    packs: [
      { name: { de: 'Eintopf', en: 'Stew' }, unit: { de: 'Dosen', en: 'cans' }, grams: 800 },
      { name: { de: 'Ravioli', en: 'Ravioli' }, unit: { de: 'Dosen', en: 'cans' }, grams: 800 },
    ],
  },
  {
    id: 'chk-light-led',
    category: 'light',
    kind: 'gear',
    title: { de: 'Taschenlampen', en: 'Torches' },
    tip: { de: 'Stirnlampen lassen beide Hände frei.', en: 'Headlamps keep both hands free.' },
    product: { de: 'Taschenlampe', en: 'Torch' },
  },
  {
    id: 'chk-power-batteries',
    category: 'power',
    kind: 'supply',
    title: { de: 'Ersatzbatterien', en: 'Spare batteries' },
    tip: {
      de: 'Passend zu Lampen und Radio. Am einfachsten ist überall die gleiche Größe.',
      en: 'To fit torches and radio. The same size everywhere is easiest.',
    },
    product: { de: 'Batterien', en: 'Batteries' },
  },
  {
    id: 'chk-light-candles',
    category: 'light',
    kind: 'supply',
    title: { de: 'Kerzen und Feuerzeug', en: 'Candles and lighter' },
    tip: { de: 'Nie unbeaufsichtigt brennen lassen.', en: 'Never leave them burning unattended.' },
    product: { de: 'Kerzen', en: 'Candles' },
  },
  {
    id: 'chk-radio-crank',
    category: 'radio',
    kind: 'gear',
    title: { de: 'Radio mit Kurbel, Solar oder Batterien', en: 'Radio with crank, solar or batteries' },
    tip: {
      de: 'Fallen Handynetz und Internet aus, kommen Durchsagen über UKW und DAB+.',
      en: 'When mobile networks and internet fail, announcements come by radio.',
    },
    product: { de: 'Kurbelradio', en: 'Crank radio' },
  },
  {
    id: 'chk-radio-apps',
    category: 'radio',
    kind: 'check',
    title: { de: 'Warn-App auf den Handys', en: 'Warning app on the phones' },
    tip: {
      de: 'Zum Beispiel NINA. Ein auf- und abschwellender Heulton heißt: Radio einschalten und informieren.',
      en: 'For example NINA in Germany. A rising and falling siren means: switch on the radio and get informed.',
    },
  },
  {
    id: 'chk-power-bank',
    category: 'power',
    kind: 'gear',
    title: { de: 'Geladene Powerbank', en: 'Charged power bank' },
    tip: {
      de: 'Alle drei Monate nachladen, passende Kabel dazulegen.',
      en: 'Recharge every three months and keep fitting cables with it.',
    },
    product: { de: 'Powerbank', en: 'Power bank' },
  },
  {
    id: 'chk-cooking-stove',
    category: 'cooking',
    kind: 'gear',
    title: { de: 'Kochen ohne Strom', en: 'Cooking without power' },
    tip: {
      de: 'Campingkocher oder Gasgrill, nur im Freien benutzen. Ein Dosenöffner zum Drehen gehört dazu.',
      en: 'Camping stove or gas grill, for outdoor use only. Keep a manual can opener with it.',
    },
    product: { de: 'Campingkocher', en: 'Camping stove' },
  },
  {
    id: 'chk-cooking-fuel',
    category: 'cooking',
    kind: 'supply',
    title: { de: 'Brennstoff zum Kochen', en: 'Fuel for cooking' },
    tip: { de: 'Zum Beispiel Gaskartuschen, die zum Kocher passen.', en: 'For example gas cartridges that fit the stove.' },
    product: { de: 'Gaskartuschen', en: 'Gas cartridges' },
  },
  {
    id: 'chk-cooking-warmth',
    category: 'cooking',
    kind: 'gear',
    title: { de: 'Warme Kleidung, Decken, Schlafsäcke', en: 'Warm clothes, blankets, sleeping bags' },
    tip: { de: 'Bleibt die Heizung kalt, zieht alle in einen Raum.', en: 'If the heating stays cold, move into one room together.' },
    product: { de: 'Wolldecke', en: 'Blanket' },
  },
  {
    id: 'chk-heat-source',
    category: 'cooking',
    kind: 'gear',
    title: { de: 'Heizen ohne Strom, mit Brennstoff', en: 'Heating without power, with fuel' },
    tip: {
      de: 'Nur Geräte, die für Innenräume zugelassen sind, und nie ohne Kohlenmonoxid-Melder.',
      en: 'Only devices approved for indoor use, and never without a carbon monoxide alarm.',
    },
  },
  {
    id: 'chk-fire-safety',
    category: 'tools',
    kind: 'gear',
    title: { de: 'Brandschutz', en: 'Fire safety' },
    tip: {
      de: 'Rauchmelder gehören in Schlafzimmer, Kinderzimmer und Flure.',
      en: 'Smoke alarms belong in bedrooms, children’s rooms and hallways.',
    },
    shopParts: true,
    parts: [
      { id: 'smoke', title: { de: 'Rauchmelder', en: 'Smoke alarms' } },
      { id: 'extinguisher', title: { de: 'Feuerlöscher oder Löschspray', en: 'Fire extinguisher or spray' } },
      { id: 'co', title: { de: 'Kohlenmonoxid-Melder', en: 'Carbon monoxide alarm' } },
    ],
  },
  {
    id: 'chk-extras',
    category: 'tools',
    kind: 'gear',
    title: { de: 'Schutz und Wasserbehälter', en: 'Protection and water containers' },
    tip: {
      de: 'Behälter sind für Löschwasser und Brauchwasser gedacht, nicht zum Trinken.',
      en: 'Containers are meant for firefighting and utility water, not for drinking.',
    },
    shopParts: true,
    parts: [
      { id: 'container', title: { de: 'Wasserbehälter für Brauchwasser', en: 'Containers for utility water' } },
      { id: 'mask', title: { de: 'FFP2-Masken', en: 'FFP2 masks' } },
      { id: 'helmet', title: { de: 'Schutzhelm', en: 'Safety helmet' } },
    ],
  },
  {
    id: 'chk-tools-basic',
    category: 'tools',
    kind: 'gear',
    extra: true,
    title: { de: 'Werkzeug und Klebeband', en: 'Tools and tape' },
    tip: {
      de: 'Multitool, Panzertape, Kabelbinder und feste Handschuhe lösen viele kleine Probleme.',
      en: 'A multitool, duct tape, zip ties and sturdy gloves solve many small problems.',
    },
    product: { de: 'Panzertape', en: 'Duct tape' },
  },
  {
    id: 'chk-firstaid-kit',
    category: 'firstAid',
    kind: 'supply',
    title: { de: 'Hausapotheke', en: 'Medicine cabinet' },
    tip: { de: 'Trocken und kühl lagern, für Kinder unerreichbar.', en: 'Store dry and cool, out of reach of children.' },
    shopParts: true,
    parts: [
      { id: 'pain', title: { de: 'Schmerzmittel', en: 'Pain relief' } },
      { id: 'fever', title: { de: 'Fiebersenkendes Mittel', en: 'Fever medicine' } },
      { id: 'thermometer', title: { de: 'Fieberthermometer', en: 'Thermometer' } },
      { id: 'wound', title: { de: 'Wunddesinfektion', en: 'Wound disinfectant' } },
      { id: 'skin', title: { de: 'Hautdesinfektion', en: 'Skin disinfectant' } },
      { id: 'plaster', title: { de: 'Pflaster und Verbandsmaterial', en: 'Plasters and bandages' } },
      { id: 'burn', title: { de: 'Verbandtuch für Brandwunden', en: 'Burn dressing' } },
      { id: 'gloves', title: { de: 'Einmalhandschuhe', en: 'Disposable gloves' } },
      { id: 'cold', title: { de: 'Kühlkompresse', en: 'Cold pack' } },
      { id: 'tweezers', title: { de: 'Pinzette', en: 'Tweezers' } },
      { id: 'scissors', title: { de: 'Schere', en: 'Scissors' } },
      { id: 'ointment', title: { de: 'Brand- und Wundsalbe', en: 'Burn and wound ointment' } },
      { id: 'stomach', title: { de: 'Mittel gegen Durchfall und Übelkeit', en: 'Remedy for diarrhoea and nausea' } },
      { id: 'flu', title: { de: 'Mittel gegen Erkältung', en: 'Cold remedy' } },
      { id: 'electrolytes', title: { de: 'Elektrolyte', en: 'Electrolytes' } },
      { id: 'sun', title: { de: 'Mittel gegen Sonnenbrand und Insektenstiche', en: 'Remedy for sunburn and insect bites' } },
      { id: 'gel', title: { de: 'Kühlendes Gel für Sportverletzungen', en: 'Cooling gel for sports injuries' } },
      { id: 'nose', title: { de: 'Abschwellendes Nasenspray', en: 'Decongestant nasal spray' } },
    ],
  },
  {
    id: 'chk-meds-own',
    category: 'firstAid',
    kind: 'check',
    title: { de: 'Persönliche Medikamente', en: 'Personal medicine' },
    tip: {
      de: 'Was jemand regelmäßig braucht. Den Vorrat mit der Arztpraxis absprechen.',
      en: 'What somebody needs regularly. Agree on the supply with your doctor.',
    },
  },
  {
    id: 'chk-hygiene-kit',
    category: 'hygiene',
    kind: 'supply',
    title: { de: 'Hygiene', en: 'Hygiene' },
    tip: { de: 'Auch für Tage, an denen kein Wasser aus dem Hahn kommt.', en: 'Also for days without running water.' },
    shopParts: true,
    parts: [
      { id: 'teeth', title: { de: 'Zahnpasta und Zahnbürsten', en: 'Toothpaste and toothbrushes' } },
      { id: 'soap', title: { de: 'Seife', en: 'Soap' } },
      { id: 'personal', title: { de: 'Monatshygiene, Windeln', en: 'Period products, nappies' } },
      { id: 'bags', title: { de: 'Müllbeutel, auch große für die Toilette', en: 'Bin bags, also large ones for the toilet' } },
      { id: 'paper', title: { de: 'Toilettenpapier', en: 'Toilet paper' } },
      { id: 'disinfectant', title: { de: 'Desinfektionsmittel', en: 'Disinfectant' } },
      { id: 'laundry', title: { de: 'Waschmittel', en: 'Detergent' } },
      { id: 'wipes', title: { de: 'Feuchttücher', en: 'Wet wipes' } },
      { id: 'towels', title: { de: 'Haushaltspapier', en: 'Kitchen roll' } },
      { id: 'gloves', title: { de: 'Haushaltshandschuhe', en: 'Rubber gloves' } },
      { id: 'toilet', title: { de: 'Campingtoilette', en: 'Camping toilet' } },
    ],
  },
  {
    id: 'chk-pet-food',
    category: 'familyCare',
    kind: 'supply',
    title: { de: 'Futter für Haustiere', en: 'Food for pets' },
    tip: { de: 'Reicht es so lange wie euer eigenes Essen?', en: 'Does it last as long as your own food?' },
    product: { de: 'Tierfutter', en: 'Pet food' },
  },
  {
    id: 'chk-docs-folder',
    category: 'documents',
    kind: 'gear',
    title: { de: 'Mappe mit wichtigen Dokumenten', en: 'Folder with important documents' },
    tip: {
      de: 'Ausweise, Urkunden, Versicherungen und Verträge an einem Ort, zum Mitnehmen.',
      en: 'IDs, certificates, insurance and contracts in one place, ready to take along.',
    },
    product: { de: 'Dokumentenmappe', en: 'Document folder' },
  },
  {
    id: 'chk-docs-phones',
    category: 'documents',
    kind: 'check',
    title: { de: 'Wichtige Telefonnummern auf Papier', en: 'Important phone numbers on paper' },
    tip: { de: 'Ist der Akku leer, hilft nur ein Zettel.', en: 'When the battery is empty, only paper helps.' },
  },
  {
    id: 'chk-docs-cash',
    category: 'documents',
    kind: 'check',
    title: { de: 'Bargeld', en: 'Cash' },
    tip: {
      de: 'In kleinen Scheinen und Münzen. Ohne Strom gehen Automaten und Karten nicht.',
      en: 'In small notes and coins. Without power, cash machines and cards do not work.',
    },
  },
  {
    id: 'chk-grab-bag',
    category: 'grabBag',
    kind: 'gear',
    title: { de: 'Notgepäck', en: 'Go-bag' },
    tip: {
      de: 'Ein Rucksack pro Person, fertig gepackt. So bleiben die Hände frei.',
      en: 'One backpack per person, ready to go. That keeps your hands free.',
    },
    parts: [
      { id: 'clothes', title: { de: 'Warme Kleidung, Regenschutz, feste Schuhe', en: 'Warm clothes, rain protection, sturdy shoes' } },
      { id: 'change', title: { de: 'Wechselkleidung', en: 'Change of clothes' } },
      { id: 'firstaid', title: { de: 'Erste-Hilfe-Material', en: 'First-aid material' } },
      { id: 'meds', title: { de: 'Persönliche Medikamente', en: 'Personal medicine' } },
      { id: 'power', title: { de: 'Geladene Powerbank', en: 'Charged power bank' } },
      { id: 'hygiene', title: { de: 'Hygieneartikel', en: 'Hygiene items' } },
      { id: 'food', title: { de: 'Haltbares Essen und Trinkflasche', en: 'Long-life food and a water bottle' } },
      { id: 'docs', title: { de: 'Mappe mit Dokumenten', en: 'Folder with documents' } },
      { id: 'blanket', title: { de: 'Schlafsack oder Decke', en: 'Sleeping bag or blanket' } },
      { id: 'dishes', title: { de: 'Essgeschirr', en: 'Dishes' } },
      { id: 'knife', title: { de: 'Taschenmesser und Dosenöffner', en: 'Pocket knife and can opener' } },
      { id: 'torch', title: { de: 'Taschenlampe', en: 'Torch' } },
      { id: 'radio', title: { de: 'Radio', en: 'Radio' } },
      { id: 'lighter', title: { de: 'Feuerzeug oder Streichhölzer', en: 'Lighter or matches' } },
      { id: 'sun', title: { de: 'Sonnencreme und Kopfbedeckung', en: 'Sun cream and hat' } },
      { id: 'notes', title: { de: 'Notizblock und Stift', en: 'Notepad and pen' } },
      { id: 'gloves', title: { de: 'Arbeitshandschuhe', en: 'Work gloves' } },
      { id: 'aids', title: { de: 'Ersatzbrille oder Hörgerät', en: 'Spare glasses or hearing aid' } },
      { id: 'cash', title: { de: 'Bargeld', en: 'Cash' } },
    ],
  },
];

export interface PrepSlotDef {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  official: boolean;
  /** keys of the parts as stored in `checkedIds` */
  partKeys: readonly string[];
}

export const prepPartKey = (slotId: string, partId: string) => `${slotId}:${partId}`;

export const BUILTIN_PREP_SLOTS: readonly PrepSlotDef[] = CHECKLIST_SEEDS.map(({ id, category, kind, extra, parts }) => ({
  id,
  category,
  kind,
  official: !extra,
  partKeys: (parts ?? []).map((p) => prepPartKey(id, p.id)),
}));

/** Number of official recommendations. */
export const BUILTIN_PREP_CHECKLIST_COUNT = BUILTIN_PREP_SLOTS.filter((s) => s.official).length;

const DEFAULT_SLOT_BY_CATEGORY: Record<PrepCategory, string> = {
  water: 'chk-water-store',
  food: 'chk-food-meals',
  light: 'chk-light-led',
  radio: 'chk-radio-crank',
  power: 'chk-power-batteries',
  cooking: 'chk-cooking-stove',
  tools: 'chk-tools-basic',
  firstAid: 'chk-firstaid-kit',
  familyCare: 'chk-firstaid-kit',
  hygiene: 'chk-hygiene-kit',
  documents: 'chk-docs-folder',
  grabBag: 'chk-grab-bag',
};

export function defaultSlotIdForCategory(cat: PrepCategory): string {
  return DEFAULT_SLOT_BY_CATEGORY[cat];
}

export function getPrepGuideChecklist(lang = getLanguage()): PrepGuideCheck[] {
  const say = (text: Bilingual) => (lang === 'de' ? text.de : text.en);
  return CHECKLIST_SEEDS.map((c) => ({
    id: c.id,
    category: c.category,
    kind: c.kind,
    title: say(c.title),
    tip: say(c.tip),
    ...(c.product ? { product: say(c.product) } : {}),
    parts: (c.parts ?? []).map((p) => ({ id: prepPartKey(c.id, p.id), title: say(p.title) })),
    shopParts: c.shopParts === true,
    packs: (c.packs ?? []).map((p) => ({ name: say(p.name), unit: say(p.unit), grams: p.grams })),
  }));
}
