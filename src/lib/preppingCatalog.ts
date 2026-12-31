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

/** What a step of a guide needs at home, so that the guide can say where it is. Index = position of the step. */
export const PREP_STEP_PLACES: Record<PrepScenarioId, Readonly<Record<number, readonly PrepStepPlace[]>>> = {
  blackout: { 3: [{ spot: 'fuseBox' }], 4: [{ spot: 'radioStation' }, { slot: 'chk-radio-crank' }] },
  flood: {
    1: [{ spot: 'fuseBox' }, { spot: 'gasShutoff' }],
    2: [{ spot: 'documentsLocation' }, { slot: 'chk-grab-bag' }],
    3: [{ spot: 'radioStation' }],
  },
  coldWave: { 3: [{ slot: 'chk-cooking-warmth' }], 4: [{ spot: 'waterShutoff' }] },
  waterOutage: { 1: [{ slot: 'chk-water-store' }], 3: [{ slot: 'chk-hygiene-kit' }] },
  fireEvac: { 3: [{ spot: 'documentsLocation' }, { slot: 'chk-grab-bag' }], 4: [{ spot: 'meetingPointNear' }] },
  storm: { 3: [{ slot: 'chk-power-bank' }] },
};

export interface PrepScenario {
  id: PrepScenarioId;
  color: string;
  severity: 'high' | 'medium';
  title: string;
  subtitle: string;
  immediateSteps: string[];
  tricks: string[];
  warnings: string[];
}

export interface PrepGuideCheck {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  title: string;
  tip: string;
}

interface BilingualScenario {
  id: PrepScenarioId;
  color: string;
  severity: 'high' | 'medium';
  title: { de: string; en: string };
  subtitle: { de: string; en: string };
  immediateSteps: { de: string[]; en: string[] };
  tricks: { de: string[]; en: string[] };
  warnings: { de: string[]; en: string[] };
}

interface BilingualCheck {
  id: string;
  category: PrepCategory;
  kind: PrepSlotKind;
  title: { de: string; en: string };
  tip: { de: string; en: string };
}

const SCENARIO_SEEDS: readonly BilingualScenario[] = [
  {
    id: 'blackout',
    color: '#eab308',
    severity: 'high',
    title: { de: 'Stromausfall (Blackout)', en: 'Power outage (Blackout)' },
    subtitle: {
      de: 'Flächendeckender Ausfall von Strom, Mobilfunk, Heizung und bald auch Wasserpumpen.',
      en: 'Widespread loss of electricity, mobile networks, heating, and eventually water pumps.',
    },
    immediateSteps: {
      de: [
        'Badewanne, Waschbecken, Töpfe & Kanister sofort mit Wasser füllen, solange noch Leitungsdruck besteht!',
        'Kühl- und Gefrierschrank strikt geschlossen halten (hält 24–48 Stunden kalt; erst leicht Verderbliches verbrauchen).',
        'Herd, Backofen, Bügeleisen und empfindliche Elektronik (TV/PC) ausstecken – schützt vor Spannungsspitzen bei Wiederkehr.',
        'Prüfen, ob nur die eigene Sicherung gefallen ist oder auch Nachbarn/Straßenlaternen dunkel sind.',
        'Batterie- oder Kurbelradio (UKW) auf den lokalen Warnsender stellen und Durchsagen abwarten.',
        'Smartphones sofort in Stromspar- oder Flugmodus versetzen, um Akku für Notrufe und Infos zu schonen.',
      ],
      en: [
        'Immediately fill the bathtub, sinks, pots, and canisters with water while water pressure is still available!',
        'Keep fridge and freezer doors tightly shut (stays cold 24–48 hours; eat perishable items first).',
        'Switch off stove, oven, irons, and unplug sensitive electronics to prevent surge damage when power returns.',
        'Check your fuse box and look outside to see if neighbours or streetlights are also affected.',
        'Turn on your battery or hand-crank FM radio to the local emergency broadcast station.',
        'Put phones into low-power or airplane mode right away to preserve battery for emergency updates.',
      ],
    },
    tricks: {
      de: [
        'Wasser-Trick: Badewannenwasser dient als Brauchwasser für WC-Spülung (mit Eimer nachgießen) und zum Waschen – Trinkwasser aus Flaschen sparen.',
        'Licht-Verstärker: Eine LED-Taschenlampe unter eine volle, klare Wasserflasche gestellt leuchtet als Laterne den ganzen Raum aus.',
        'Eine einzelne Lampe am Schalter eingeschaltet lassen – so merkst du sofort, wenn der Strom wieder da ist.',
        'Wärme im Winter: Alle Personen in einem kleinen, innenliegenden Raum sammeln (Ein-Raum-Prinzip).',
      ],
      en: [
        'Bathtub trick: Use tub water as utility water for flushing toilets (pour with a bucket) and washing — save bottled water for drinking.',
        'Instant lantern: Place a clear water bottle on top of an upright LED flashlight to softly illuminate the whole room.',
        'Leave one lamp switched on so you immediately notice when power is restored.',
        'Winter warmth: Gather the whole family in one small interior room to conserve body heat.',
      ],
    },
    warnings: {
      de: [
        'NIEMALS Holzkohlegrill, Gas-Heizstrahler oder Notstromaggregat in Innenräumen, Keller oder Garage betreiben – akute Lebensgefahr durch geruchloses Kohlenmonoxid!',
        'Kerzen nie unbeaufsichtigt lassen und nur auf feuerfesten Unterlagen (Teller/Glas) verwenden.',
        'Notruf 112 nicht für Stromausfall-Nachfragen blockieren – nur für echte Lebensgefahr nutzen.',
      ],
      en: [
        'NEVER operate charcoal grills, outdoor gas heaters, or generators indoors, in basements, or garages — deadly carbon monoxide risk!',
        'Never leave candles unattended; always place them on fireproof plates or inside glass jars.',
        'Keep emergency numbers (112/911) clear for real life-threatening emergencies — do not call just to ask when power returns.',
      ],
    },
  },
  {
    id: 'flood',
    color: '#0ea5e9',
    severity: 'high',
    title: { de: 'Hochwasser & Starkregen', en: 'Flood & heavy rain' },
    subtitle: {
      de: 'Schnell steigendes Wasser in Kellern, Straßen und Unterführungen.',
      en: 'Rapidly rising water in basements, streets, and underpasses.',
    },
    immediateSteps: {
      de: [
        'Keller, Tiefgaragen und Souterrain-Räume sofort verlassen und nicht mehr betreten!',
        'Strom und Gas für gefährdete, untere Stockwerke rechtzeitig abschalten (nur solange der Raum noch trocken ist).',
        'Wichtige Dokumente, Medikamente, Notrucksack und Wertgegenstände in obere Stockwerke bringen.',
        'Warn-Apps (NINA/Katwarn) und Radio verfolgen; Evakuierungsanweisungen sofort befolgen.',
        'Bei Rückstaugefahr Bodenabläufe und Rückstauklappen prüfen, Heizöltanks sichern.',
      ],
      en: [
        'Leave basements, underground garages, and ground-level cellars immediately and do not re-enter!',
        'Shut off electricity and gas for lower floors while the area is still completely dry.',
        'Move important documents, medications, grab bag, and valuables to upper floors.',
        'Follow official warnings on radio/apps and evacuate immediately if ordered.',
        'Check backflow valves on floor drains and secure fuel tanks if applicable.',
      ],
    },
    tricks: {
      de: [
        'Dokumente wasserdicht in wiederverschließbaren Gefrierbeuteln (Zip-Beutel) verpacken.',
        'Schäden vor dem Aufräumen ausführlich mit Fotos für die Versicherung dokumentieren.',
        'Bei Evakuierung einen Zettel mit Ziel und Uhrzeit gut sichtbar an die Innenseite der Tür kleben.',
      ],
      en: [
        'Seal paper documents inside zip-lock freezer bags to keep them waterproof.',
        'Take detailed photos of any water damage before starting cleanup for insurance.',
        'If evacuating, leave a visible note inside the door stating where you went and when.',
      ],
    },
    warnings: {
      de: [
        'Niemals durch überflutete Straßen oder Unterführungen fahren – schon 30 cm strömendes Wasser können ein Auto wegreißen!',
        'Überflutete Keller nicht betreten: Wasserdruck blockiert Türen und es droht Lebensgefahr durch Stromschläge.',
        'Leitungswasser nach Hochwasser erst nach offizieller Freigabe trinken (Abkochgebot beachten).',
      ],
      en: [
        'Never drive or walk through flooded roads — just 30 cm of moving water can sweep away a car!',
        'Never enter a flooded basement: water pressure traps doors and energized wiring can be fatal.',
        'Do not drink tap water after a flood until authorities confirm it is safe.',
      ],
    },
  },
  {
    id: 'coldWave',
    color: '#38bdf8',
    severity: 'medium',
    title: { de: 'Kältewelle & Heizungsausfall', en: 'Cold wave & heating outage' },
    subtitle: {
      de: 'Ausfall der Zentralheizung oder Fernwärme bei Minusgraden.',
      en: 'Loss of home heating or district heat during freezing temperatures.',
    },
    immediateSteps: {
      de: [
        'Ein-Raum-Prinzip aktivieren: Kleinstes, möglichst mittig gelegenes Zimmer als gemeinsamen Wärmeraum wählen.',
        'Alle anderen Zimmertüren schließen, Türspalten mit aufgerollten Handtüchern oder Decken abdichten.',
        'Rollläden herunterlassen und Vorhänge zuziehen – hält deutlich mehr Wärme im Raum.',
        'Zwiebellook anziehen (Wolle/Fleece, Mütze, dicke Socken) und Schlafsäcke bzw. Deckenlager vorbereiten.',
        'Wasserleitungen in ungeheizten Räumen vor Frost schützen (Absperrhahn schließen & Leitungen entleeren oder kontrolliert leicht laufen lassen).',
      ],
      en: [
        'Switch to the one-room strategy: pick one small interior room for the whole family to share.',
        'Close all unused room doors and block drafts under doors with rolled towels or blankets.',
        'Lower shutters and draw heavy curtains to retain indoor heat.',
        'Dress in warm layers (wool/fleece, beanie, thick socks) and set up sleeping bags or a blanket fort.',
        'Protect pipes in unheated areas from freezing (shut off & drain or keep a slow trickle).',
      ],
    },
    tricks: {
      de: [
        'Zelt-Trick: Ein kleines Campingzelt oder Decken über den Esstisch im Wohnzimmer hält Körperwärme nachts erstaunlich effektiv zusammen.',
        'Wärmflaschen (mit heißem Wasser vom Gaskocher draußen/am offenen Fenster) in den Schlafsack legen.',
        'Stoßlüften (2–3 Min.) auch bei Kälte nicht vergessen, damit die Luft trocken bleibt – trockene Luft erwärmt sich leichter als feuchte.',
      ],
      en: [
        'Indoor tent trick: Pitching a small dome tent or draping blankets over a table traps body heat remarkably well overnight.',
        'Place hot-water bottles inside sleeping bags before bedtime.',
        'Still ventilate briefly (2–3 min) once or twice a day — dry air feels warmer and prevents dampness.',
      ],
    },
    warnings: {
      de: [
        'Gasherd oder Backofen NIEMALS zum Heizen der Wohnung benutzen (Brand-, Erstickungs- und CO-Gefahr)!',
        'Auf sogenannte „Teelichtöfen“ aus Tontöpfen verzichten – hohe Brandgefahr durch Wachsbrand und kaum reale Heizleistung.',
      ],
      en: [
        'NEVER use a gas stove or oven to heat your home — severe fire and carbon monoxide hazard!',
        'Avoid DIY terracotta tealight heaters — wax flare-ups cause house fires while delivering negligible heat.',
      ],
    },
  },
  {
    id: 'waterOutage',
    color: '#06b6d4',
    severity: 'medium',
    title: { de: 'Wasserausfall & Abkochgebot', en: 'Water outage & boil advisory' },
    subtitle: {
      de: 'Kein Leitungswasser oder verunreinigtes Trinkwasser nach Rohrbruch/Störung.',
      en: 'No tap water or contaminated supply after main break or incident.',
    },
    immediateSteps: {
      de: [
        'Alle Wasserhähne schließen (damit es bei plötzlicher Rückkehr des Drucks keine Überschwemmung gibt).',
        'Trinkwasser rationieren: Mindestens 2 Liter pro Person und Tag zum Trinken und Kochen einplanen.',
        'Bei Abkochgebot: Wasser mindestens 3 Minuten sprudelnd aufkochen (auch zum Zähneputzen & Obstwaschen!).',
        'Notfall-Hygiene auf Feuchttücher, Hand-Desinfektionsmittel und Einweg-Geschirr umstellen, um Wasser zu sparen.',
      ],
      en: [
        'Turn off all taps so water returning unexpectedly does not flood sinks.',
        'Ration drinking water: plan at least 2 litres per person per day for drinking and cooking.',
        'During a boil advisory: bring water to a rolling boil for at least 3 minutes (also for brushing teeth & washing fruit!).',
        'Switch to wet wipes, hand sanitizer, and minimal dishwashing to save clean water.',
      ],
    },
    tricks: {
      de: [
        'Not-Toilette: Reißfesten Müllbeutel unter die Klobrille klemmen, etwas Katzenstreu/Sägespäne hinein – spart literweise Spülwasser und bleibt hygienisch.',
        'Warmwasserboiler / Spülkasten (ohne WC-Stein!) enthalten im äußersten Notfall noch sauberes Reserve-Brauchwasser.',
        'Zitronensaft oder ein paar Tropfen Vitamin-C-Pulver machen abgestandenes abgekochtes Wasser wieder schmackhafter.',
      ],
      en: [
        'Emergency toilet trick: Line the toilet bowl with a heavy-duty trash bag and a scoop of cat litter/sawdust — saves dozens of litres of flush water.',
        'Hot water tanks and clean toilet cisterns (if no chemical blocks are used) hold reserve utility water.',
        'A pinch of salt or splash of lemon improves the flat taste of boiled water.',
      ],
    },
    warnings: {
      de: [
        'Regenwasser oder Flusswasser niemals ungefiltert und unabgekocht trinken.',
        'Nach Wiederherstellung der Wasserversorgung Leitungen zuerst kurz ablaufen lassen, bis das Wasser klar und kühl kommt.',
      ],
      en: [
        'Never drink rainwater or stream water without proper filtration and boiling/purification.',
        'When water returns, flush taps briefly until the water runs clear and cool.',
      ],
    },
  },
  {
    id: 'fireEvac',
    color: '#ef4444',
    severity: 'high',
    title: { de: 'Brand, Rauch & Evakuierung', en: 'Fire, smoke & evacuation' },
    subtitle: {
      de: 'Schnelles, sicheres Verlassen des Gebäudes bei Feuer, Gasgeruch oder Räumung.',
      en: 'Fast, safe evacuation during fire, gas leak, or emergency clearance.',
    },
    immediateSteps: {
      de: [
        'Ruhe bewahren, alle Familienmitglieder wecken/warnen und Gebäude sofort über Fluchtwege verlassen.',
        'Türen zum Brandraum schließen (nicht abschließen!), um Rauch und Feuer einzudämmen.',
        'Aus sicherer Entfernung Notruf 112 wählen (Wo? Was? Wie viele? Warten auf Rückfragen!).',
        'Bei geplanter Evakuierung: Notrucksack, Medikamente, Ausweise/Dokumentenmappe, Bargeld & feste Schuhe mitnehmen.',
        'Zum vereinbarten Familien-Treffpunkt gehen und Vollzähligkeit prüfen.',
      ],
      en: [
        'Stay calm, alert every family member, and exit the building immediately via escape routes.',
        'Close doors behind you (do not lock) to slow fire and smoke spread.',
        'Call emergency services (112/911) from a safe location outside.',
        'For planned evacuation: take grab bag, essential meds, IDs/documents, cash, and sturdy shoes.',
        'Meet at your pre-agreed family meeting point and account for everyone.',
      ],
    },
    tricks: {
      de: [
        'Rauch steigt nach oben: In verrauchten Fluren tief am Boden kriechen, wo die Luft kühler und klarer ist.',
        'Vor dem Öffnen einer geschlossenen Tür mit dem Handrücken fühlen, ob sie heiß ist.',
        'Bei Gasgeruch: Keine Lichtschalter, Klingeln oder Handys im Raum betätigen – Fenster auf, rausgehen, von draußen anrufen.',
      ],
      en: [
        'Smoke rises: crawl low on the floor in smoky hallways where air is cooler and clearer.',
        'Test closed doors with the back of your hand for heat before opening.',
        'If you smell gas: touch NO light switches, doorbells, or phones inside — open windows, leave immediately, and call from outside.',
      ],
    },
    warnings: {
      de: [
        'NIEMALS den Aufzug benutzen – bei Feuer oder Stromausfall wird er zur tödlichen Falle!',
        'Fettbrände in der Küche NIEMALS mit Wasser löschen – sofort mit passendem Deckel oder Löschdecke ersticken!',
        'Niemals für Sachwerte ins brennende Gebäude zurückkehren.',
      ],
      en: [
        'NEVER use an elevator during a fire or evacuation!',
        'NEVER pour water on a grease/oil kitchen fire — smother it with a pot lid or fire blanket!',
        'Never re-enter a burning building for belongings.',
      ],
    },
  },
  {
    id: 'storm',
    color: '#8b5cf6',
    severity: 'medium',
    title: { de: 'Sturm, Orkan & Unwetter', en: 'Storm, gale & severe weather' },
    subtitle: {
      de: 'Schutz vor herumfliegenden Gegenständen, Blitzschlag und herabstürzenden Ästen.',
      en: 'Staying safe from flying debris, lightning, and falling branches.',
    },
    immediateSteps: {
      de: [
        'Lose Gegenstände auf Balkon, Terrasse und im Garten (Möbel, Blumentöpfe, Trampolin) sichern oder reinholen.',
        'Fenster, Dachfenster, Türen und Rollläden fest schließen.',
        'Abstand von großen Glasflächen halten und Aufenthalt im Freien vermeiden.',
        'Handys und Powerbanks vorsorglich voll aufladen, falls Leitungen durch umstürzende Bäume beschädigt werden.',
      ],
      en: [
        'Secure or bring inside loose outdoor items (furniture, plant pots, trampolines, bins).',
        'Firmly close all windows, skylights, doors, and shutters.',
        'Stay away from large glass windows and remain indoors.',
        'Charge phones and power banks early in case falling trees knock out power lines.',
      ],
    },
    tricks: {
      de: [
        'Auto nicht unter Bäumen oder neben Baugerüsten parken.',
        'Auch 1–2 Tage nach einem schweren Sturm Wälder und Parks meiden – angebrochene Äste („Witwenmacher“) fallen oft zeitverzögert.',
      ],
      en: [
        'Avoid parking cars under trees or next to scaffolding.',
        'Avoid forests and parks for 1–2 days after a severe storm — hanging broken branches often fall later.',
      ],
    },
    warnings: {
      de: [
        'Heruntergerissene Stromleitungen niemals berühren – mindestens 20 Meter Abstand halten und 112 rufen!',
        'Während des Sturms keine losen Dachziegel oder Planen selbst reparieren.',
      ],
      en: [
        'Never approach or touch downed power lines — keep at least 20 metres away and call emergency services!',
        'Never climb onto roofs or secure tarps while gale-force winds are blowing.',
      ],
    },
  },
];

const CHECKLIST_SEEDS: readonly BilingualCheck[] = [
  {
    id: 'chk-water-store',
    category: 'water',
    kind: 'supply',
    title: { de: 'Trinkwasser-Vorrat (mind. 2 L pro Person & Tag)', en: 'Drinking water supply (min. 2 L per person & day)' },
    tip: {
      de: 'Stilles Mineralwasser in Kästen oder lebensmittelechte Kanister kühl & dunkel lagern.',
      en: 'Store still bottled water or food-grade canisters in a cool, dark place.',
    },
  },
  {
    id: 'chk-water-filter',
    category: 'water',
    kind: 'supply',
    title: { de: 'Wasserfilter oder Entkeimungstabletten', en: 'Water filter or purification tablets' },
    tip: {
      de: 'Macht im Notfall auch Brauch- oder Regenwasser nach Abkochen nutzbar.',
      en: 'Turns backup water safe in prolonged outages.',
    },
  },
  {
    id: 'chk-food-cold',
    category: 'food',
    kind: 'supply',
    title: { de: 'Vorräte, die auch kalt essbar sind', en: 'Ready-to-eat foods requiring no cooking' },
    tip: {
      de: 'Knäckebrot, Nüsse, Trockenobst, Müsliriegel, Aufstriche, Obst- & Gemüsekonserven.',
      en: 'Crispbread, nuts, dried fruit, energy bars, spreads, canned fruit & veggies.',
    },
  },
  {
    id: 'chk-food-staples',
    category: 'food',
    kind: 'supply',
    title: { de: 'Grundnahrungsmittel & „lebender Vorrat“', en: 'Staple foods & pantry rotation' },
    tip: {
      de: 'Nur lagern, was die Familie auch im Alltag isst – regelmäßig rotieren (FIFO-Prinzip).',
      en: 'Stock what your family actually eats and rotate regularly (first-in, first-out).',
    },
  },
  {
    id: 'chk-light-led',
    category: 'light',
    kind: 'gear',
    title: { de: 'LED-Taschenlampen & Stirnlampen griffbereit', en: 'LED flashlights & headlamps within reach' },
    tip: {
      de: 'Stirnlampen lassen beide Hände frei (z. B. beim Gang in den Keller).',
      en: 'Headlamps keep both hands free when moving around in the dark.',
    },
  },
  {
    id: 'chk-light-candles',
    category: 'light',
    kind: 'supply',
    title: { de: 'Teelichter, Stumpenkerzen & Feuerzeuge/Streichhölzer', en: 'Candles, matches & lighters' },
    tip: {
      de: 'Streichhölzer wasserdicht verpacken und mehrere Gasfeuerzeuge bereitlegen.',
      en: 'Keep matches waterproofed plus several reliable lighters.',
    },
  },
  {
    id: 'chk-radio-crank',
    category: 'radio',
    kind: 'gear',
    title: { de: 'Kurbel- oder Batterieradio (UKW / DAB+)', en: 'Hand-crank or battery radio (FM / DAB+)' },
    tip: {
      de: 'Wenn Mobilfunk & Internet ausfallen, bleiben UKW-Rundfunksender oft die einzige offizielle Infoquelle.',
      en: 'When mobile networks and internet fail, FM radio remains the most reliable official broadcast.',
    },
  },
  {
    id: 'chk-radio-apps',
    category: 'radio',
    kind: 'check',
    title: {
      de: 'Warn-Apps installiert (NINA / Katwarn) & Sirenen-Signale bekannt',
      en: 'Emergency alert apps installed & siren signals known',
    },
    tip: {
      de: '1 Min. auf- und abschwellender Heulton = Gefahr → Radio einschalten, Fenster schließen.',
      en: 'Know your local siren tones and keep official emergency alert notifications enabled.',
    },
  },
  {
    id: 'chk-power-bank',
    category: 'power',
    kind: 'gear',
    title: { de: 'Geladene Powerbanks & Solar-Faltpanel', en: 'Charged power banks & folding solar charger' },
    tip: {
      de: 'Powerbanks alle 3 Monate prüfen und nachladen; passende Ladekabel (USB-C/Lightning) dazulegen.',
      en: 'Top up power banks every 3 months and store spare USB cables with them.',
    },
  },
  {
    id: 'chk-power-batteries',
    category: 'power',
    kind: 'supply',
    title: { de: 'Ersatzbatterien (AA / AAA / Knopfzellen) auf Vorrat', en: 'Spare batteries (AA / AAA / coin cells)' },
    tip: {
      de: 'Geräte möglichst auf einheitliche Batteriegrößen (AA/AAA) abstimmen.',
      en: 'Standardize flashlights and radios on AA/AAA cells whenever possible.',
    },
  },
  {
    id: 'chk-cooking-stove',
    category: 'cooking',
    kind: 'supply',
    title: { de: 'Camping-Gaskocher mit Reserve-Kartuschen', en: 'Camping gas stove & spare cartridges' },
    tip: {
      de: 'Nur draußen oder direkt am weit geöffneten Fenster betreiben; manueller Dosenöffner nicht vergessen!',
      en: 'Operate outdoors or right next to a wide-open window; keep a manual can opener handy!',
    },
  },
  {
    id: 'chk-cooking-warmth',
    category: 'cooking',
    kind: 'gear',
    title: { de: 'Wolldecken, Schlafsäcke & Rettungsdecken (Gold/Silber)', en: 'Warm blankets, sleeping bags & thermal foil blankets' },
    tip: {
      de: 'Rettungsdecke: Silberne Seite zum Körper hält Wärme im Körper.',
      en: 'Thermal blanket: silver side facing inward reflects body heat.',
    },
  },
  {
    id: 'chk-tools-basic',
    category: 'tools',
    kind: 'gear',
    title: {
      de: 'Notfall-Werkzeug (Multitool, Panzertape, Handschuhe, Feuerlöscher)',
      en: 'Emergency tools (multitool, duct tape, work gloves, extinguisher)',
    },
    tip: {
      de: 'Manueller Dosenöffner, Taschenmesser, Klebeband, Kabelbinder, Arbeitshandschuhe, FFP2-Masken & Löschdecke.',
      en: 'Manual can opener, pocket knife, duct tape, zip ties, sturdy gloves, FFP2 masks, and a fire blanket.',
    },
  },
  {
    id: 'chk-firstaid-kit',
    category: 'firstAid',
    kind: 'supply',
    title: { de: 'DIN-Verbandkasten & persönliche Medikamente (Vorrat)', en: 'First-aid kit & essential personal medications' },
    tip: {
      de: 'Schmerz-/Fiebermittel, Desinfektionsspray, Fieberthermometer, Wundsalbe, Zeckenzange & Reserve wichtiger Dauermedikamente.',
      en: 'Include pain/fever relief, antiseptic, thermometer, bandages, and spare supply of regular prescriptions.',
    },
  },
  {
    id: 'chk-hygiene-kit',
    category: 'hygiene',
    kind: 'supply',
    title: {
      de: 'Hygiene ohne fließend Wasser (Feuchttücher, Desinfektion, Müllbeutel)',
      en: 'Waterless hygiene (wet wipes, sanitizer, heavy trash bags)',
    },
    tip: {
      de: 'Dazu Toilettenpapier, Seife, Zahnbürsten, Damenhygiene und stabile 60-L-Müllbeutel für den Toiletten-Notbetrieb.',
      en: 'Add toilet paper, soap, period products, and sturdy trash bags for emergency toilet use.',
    },
  },
  {
    id: 'chk-docs-folder',
    category: 'documents',
    kind: 'gear',
    title: { de: 'Dokumentenmappe (Kopien + verschlüsselter USB-Stick)', en: 'Emergency document folder (copies + encrypted USB drive)' },
    tip: {
      de: 'Ausweise, Geburts-/Heiratsurkunden, Impfpässe, Versicherungen, Grundbuch/Mietvertrag, Zeugnisse – griffbereit an einem Ort.',
      en: 'IDs, birth certificates, vaccination cards, insurance policies, deeds/leases in one grab-and-go folder.',
    },
  },
  {
    id: 'chk-docs-cash',
    category: 'documents',
    kind: 'gear',
    title: { de: 'Bargeld-Reserve in kleinen Scheinen & Münzen', en: 'Cash reserve in small bills & coins' },
    tip: {
      de: 'Bei Stromausfall funktionieren weder Geldautomaten noch Kartenzahlung – 5-, 10- und 20-€-Scheine bereithalten.',
      en: 'ATMs and card terminals fail during blackouts — keep small denominations ready.',
    },
  },
  {
    id: 'chk-grab-bag',
    category: 'grabBag',
    kind: 'gear',
    title: { de: 'Notrucksack (Grab-Bag) pro Person gepackt', en: 'Go-bag / emergency backpack packed' },
    tip: {
      de: 'Wechselkleidung, Regenjacke, feste Schuhe, Trinkflasche, Snacks, Kopie der Ausweise & kleine Taschenlampe.',
      en: 'Change of clothes, rain jacket, sturdy shoes, water bottle, snacks, ID copies & compact flashlight.',
    },
  },
];

export const BUILTIN_PREP_SLOTS: readonly { id: string; category: PrepCategory; kind: PrepSlotKind }[] = CHECKLIST_SEEDS.map(
  ({ id, category, kind }) => ({ id, category, kind }),
);

export const BUILTIN_PREP_CHECKLIST_COUNT = CHECKLIST_SEEDS.length;

const DEFAULT_SLOT_BY_CATEGORY: Record<PrepCategory, string> = {
  water: 'chk-water-store',
  food: 'chk-food-staples',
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

export function getPrepScenarios(lang = getLanguage()): PrepScenario[] {
  const isDe = lang === 'de';
  return SCENARIO_SEEDS.map((s) => ({
    id: s.id,
    color: s.color,
    severity: s.severity,
    title: isDe ? s.title.de : s.title.en,
    subtitle: isDe ? s.subtitle.de : s.subtitle.en,
    immediateSteps: isDe ? [...s.immediateSteps.de] : [...s.immediateSteps.en],
    tricks: isDe ? [...s.tricks.de] : [...s.tricks.en],
    warnings: isDe ? [...s.warnings.de] : [...s.warnings.en],
  }));
}

export function getPrepGuideChecklist(lang = getLanguage()): PrepGuideCheck[] {
  const isDe = lang === 'de';
  return CHECKLIST_SEEDS.map((c) => ({
    id: c.id,
    category: c.category,
    kind: c.kind,
    title: isDe ? c.title.de : c.title.en,
    tip: isDe ? c.tip.de : c.tip.en,
  }));
}
