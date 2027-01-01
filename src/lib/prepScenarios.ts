import { getLanguage } from '../i18n';
import type { PrepScenarioId, PrepStepPlace } from './preppingCatalog';

/** What the large picture of a step shows. */
export type PrepPic =
  | 'fuse'
  | 'tub'
  | 'fridge'
  | 'plug'
  | 'radio'
  | 'phone'
  | 'upstairs'
  | 'folder'
  | 'drain'
  | 'room'
  | 'door'
  | 'shutter'
  | 'warm'
  | 'tap'
  | 'bottles'
  | 'pot'
  | 'wipes'
  | 'exit'
  | 'call'
  | 'flag'
  | 'chair'
  | 'window'
  | 'inside'
  | 'battery';

/** `text` is read at a glance, `more` only when somebody asks for it. */
interface Said {
  text: string;
  more?: string;
}
export interface PrepStep extends Said {
  /** stays the same when the order changes, because the ticks are saved with it */
  id: string;
  pic: PrepPic;
  /** what the step needs at home, so that the guide can say where it is */
  at: readonly PrepStepPlace[];
  call?: string;
}
export interface PrepScenario {
  id: PrepScenarioId;
  color: string;
  title: string;
  steps: PrepStep[];
  warnings: Said[];
  tricks: string[];
}

type Text = readonly [text: string, more?: string];
interface Both {
  de: Text;
  en: Text;
}
interface Seed {
  id: PrepScenarioId;
  color: string;
  title: { de: string; en: string };
  steps: readonly (Both & { id: string; pic: PrepPic; at?: readonly PrepStepPlace[]; call?: string })[];
  warnings: readonly Both[];
  tricks: { de: readonly string[]; en: readonly string[] };
}

/** What cannot wait comes first. */
const SEEDS: readonly Seed[] = [
  {
    id: 'fireEvac',
    color: '#ef4444',
    title: { de: 'Brand, Rauch & Evakuierung', en: 'Fire, smoke & evacuation' },
    steps: [
      {
        id: 'out',
        pic: 'exit',
        de: ['Alle warnen und raus', 'Alle wecken und das Gebäude sofort über die Fluchtwege verlassen. Nichts mehr holen.'],
        en: ['Warn everyone and get out', 'Wake everybody and leave at once by the escape routes. Do not fetch anything.'],
      },
      {
        id: 'doors',
        pic: 'door',
        de: ['Türen hinter euch zuziehen', 'Nur schließen, nicht abschließen. Das hält Rauch und Feuer auf.'],
        en: ['Pull the doors shut behind you', 'Close them, do not lock them. That slows down smoke and fire.'],
      },
      {
        id: 'call',
        pic: 'call',
        call: '112',
        de: ['Von draußen die 112 rufen', 'Wo brennt es? Was ist passiert? Wie viele Menschen? Dann auf Rückfragen warten.'],
        en: ['Call 112 from outside', 'Where is it? What happened? How many people? Then wait for questions.'],
      },
      {
        id: 'meet',
        pic: 'flag',
        at: [{ spot: 'meetingPointNear' }],
        de: ['Am Treffpunkt durchzählen', 'Fehlt jemand, sagt es der Feuerwehr. Geht nicht selbst zurück.'],
        en: ['Count everyone at the meeting point', 'If someone is missing, tell the fire brigade. Do not go back yourselves.'],
      },
    ],
    warnings: [
      {
        de: ['Nie den Aufzug nehmen', 'Bei Feuer oder Stromausfall wird er zur tödlichen Falle.'],
        en: ['Never take the lift', 'In a fire or power cut it becomes a deadly trap.'],
      },
      {
        de: ['Brennendes Fett nie mit Wasser löschen', 'Mit einem passenden Deckel oder einer Löschdecke ersticken.'],
        en: ['Never pour water on burning fat', 'Smother it with a fitting lid or a fire blanket.'],
      },
      {
        de: ['Nicht ins brennende Haus zurück', 'Auch nicht für Tiere, Handy oder Papiere.'],
        en: ['Do not go back into a burning house', 'Not for pets, phones or papers either.'],
      },
    ],
    tricks: {
      de: [
        'Im Rauch tief am Boden kriechen. Dort ist die Luft klarer.',
        'Geschlossene Türen vor dem Öffnen mit dem Handrücken fühlen. Ist eine heiß, bleibt sie zu.',
        'Gasgeruch: kein Licht, keine Klingel, kein Handy im Raum. Fenster auf, rausgehen, von draußen anrufen.',
        'Nur wenn eine Räumung angekündigt ist und Zeit bleibt: Notrucksack, Medikamente, Ausweise, Bargeld und feste Schuhe mitnehmen.',
      ],
      en: [
        'Crawl low in smoke. The air is clearer near the floor.',
        'Feel closed doors with the back of your hand first. If one is hot, leave it shut.',
        'Smell of gas: no light switch, no doorbell, no phone inside. Open the windows, leave, call from outside.',
        'Only if an evacuation is announced and there is time: take the go-bag, medicine, IDs, cash and sturdy shoes.',
      ],
    },
  },
  {
    id: 'blackout',
    color: '#eab308',
    title: { de: 'Strom weg', en: 'Power cut' },
    steps: [
      {
        id: 'fuse',
        pic: 'fuse',
        at: [{ spot: 'fuseBox' }],
        de: [
          'Ist nur die eigene Sicherung raus?',
          'Schaut nach draußen: Haben Nachbarn und Straßenlaternen Licht? Dann liegt es am eigenen Sicherungskasten.',
        ],
        en: ['Is it only your own fuse?', 'Look outside: do neighbours and street lamps have light? Then it is your own fuse box.'],
      },
      {
        id: 'water',
        pic: 'tub',
        de: ['Wasser in die Wanne lassen', 'Solange noch Druck da ist. Auch Waschbecken, Töpfe und Kanister füllen.'],
        en: ['Run water into the bathtub', 'While there is still pressure. Fill sinks, pots and canisters too.'],
      },
      {
        id: 'unplug',
        pic: 'plug',
        de: [
          'Herd aus, Geräte ausstecken',
          'Auch Backofen, Bügeleisen, Fernseher und Computer. Kommt der Strom zurück, geht nichts unbemerkt an und nichts kaputt.',
        ],
        en: [
          'Cooker off, unplug devices',
          'Oven, iron, TV and computer too. When power returns, nothing starts unnoticed and nothing breaks.',
        ],
      },
      {
        id: 'fridge',
        pic: 'fridge',
        de: [
          'Kühlschrank zulassen',
          'Geschlossen bleibt er einige Stunden kalt, der Gefrierschrank oft ein bis zwei Tage. Leicht Verderbliches zuerst essen.',
        ],
        en: ['Keep the fridge shut', 'Closed it stays cold for some hours, a freezer often for one or two days. Eat what spoils first.'],
      },
      {
        id: 'phone',
        pic: 'phone',
        de: ['Handys auf Stromsparen stellen', 'Oder in den Flugmodus. Der Akku wird für Notrufe und Nachrichten gebraucht.'],
        en: ['Set phones to battery saving', 'Or to airplane mode. The battery is needed for emergency calls and news.'],
      },
      {
        id: 'radio',
        pic: 'radio',
        at: [{ spot: 'radioStation' }, { slot: 'chk-radio-crank' }],
        de: ['Radio anmachen', 'Mit Batterie oder Kurbel. Der örtliche Sender bringt die Durchsagen.'],
        en: ['Turn on the radio', 'With batteries or a crank. The local station broadcasts the announcements.'],
      },
    ],
    warnings: [
      {
        de: [
          'Nie drinnen grillen oder mit Gasstrahler heizen',
          'Auch kein Notstromaggregat in Keller oder Garage. Kohlenmonoxid riecht nicht und ist schnell tödlich.',
        ],
        en: [
          'Never use a grill or gas heater indoors',
          'No generator in the cellar or garage either. Carbon monoxide has no smell and kills quickly.',
        ],
      },
      {
        de: ['Kerzen nie allein lassen', 'Auf einen Teller oder in ein Glas stellen.'],
        en: ['Never leave candles alone', 'Put them on a plate or in a glass.'],
      },
      {
        de: ['112 nur bei Lebensgefahr', 'Für Fragen zum Stromausfall muss die Leitung frei bleiben.'],
        en: ['112 only when life is in danger', 'The line has to stay free of questions about the power cut.'],
      },
    ],
    tricks: {
      de: [
        'Wannenwasser ist für WC und Waschen da, Flaschenwasser zum Trinken.',
        'Taschenlampe unter eine volle, klare Wasserflasche stellen: Das leuchtet den ganzen Raum aus.',
        'Eine Lampe eingeschaltet lassen. Dann merkt ihr sofort, wenn der Strom wieder da ist.',
        'Im Winter alle in einem kleinen Zimmer sammeln.',
      ],
      en: [
        'Use tub water for the toilet and washing, bottled water for drinking.',
        'Put a torch under a full, clear water bottle: it lights up the whole room.',
        'Leave one lamp switched on. Then you notice at once when power is back.',
        'In winter gather in one small room.',
      ],
    },
  },
  {
    id: 'waterOutage',
    color: '#06b6d4',
    title: { de: 'Wasser weg oder nicht trinkbar', en: 'No water or unsafe water' },
    steps: [
      {
        id: 'taps',
        pic: 'tap',
        de: ['Alle Hähne zudrehen', 'Sonst läuft das Wasser über, wenn der Druck plötzlich wiederkommt.'],
        en: ['Turn off all taps', 'Otherwise it overflows when the pressure suddenly returns.'],
      },
      {
        id: 'ration',
        pic: 'bottles',
        at: [{ slot: 'chk-water-store' }],
        de: ['Zwei Liter pro Person und Tag einteilen', 'Zum Trinken und Kochen zusammen.'],
        en: ['Plan two litres per person and day', 'For drinking and cooking together.'],
      },
      {
        id: 'boil',
        pic: 'pot',
        de: ['Bei Abkochgebot: Wasser sprudelnd kochen', 'Mindestens drei Minuten. Gilt auch fürs Zähneputzen und Obstwaschen.'],
        en: ['Boil notice: bring water to a rolling boil', 'For at least three minutes. Also for brushing teeth and washing fruit.'],
      },
      {
        id: 'wipes',
        pic: 'wipes',
        at: [{ slot: 'chk-hygiene-kit' }],
        de: ['Mit Feuchttüchern waschen', 'Dazu Handdesinfektion und Einweggeschirr. So bleibt Wasser zum Trinken.'],
        en: ['Wash with wet wipes', 'Plus hand sanitizer and disposable dishes. That leaves water to drink.'],
      },
    ],
    warnings: [
      {
        de: ['Regen- und Flusswasser nie einfach trinken', 'Erst filtern und dann abkochen.'],
        en: ['Never just drink rain or river water', 'Filter it first, then boil it.'],
      },
      {
        de: ['Das erste Wasser danach nicht trinken', 'Laufen lassen, bis es klar und kühl kommt.'],
        en: ['Do not drink the first water afterwards', 'Let it run until it is clear and cool.'],
      },
    ],
    tricks: {
      de: [
        'Not-Toilette: festen Müllbeutel unter die Klobrille klemmen und etwas Katzenstreu hineingeben.',
        'Boiler und Spülkasten ohne WC-Stein enthalten noch sauberes Brauchwasser.',
        'Ein Spritzer Zitrone macht abgekochtes Wasser schmackhafter.',
      ],
      en: [
        'Emergency toilet: clamp a strong bin bag under the seat and add some cat litter.',
        'The boiler and a cistern without a toilet block still hold clean utility water.',
        'A splash of lemon makes boiled water taste better.',
      ],
    },
  },
  {
    id: 'flood',
    color: '#0ea5e9',
    title: { de: 'Hochwasser & Starkregen', en: 'Flood & heavy rain' },
    steps: [
      {
        id: 'up',
        pic: 'upstairs',
        de: ['Raus aus Keller und Tiefgarage', 'Alle gehen nach oben und niemand geht wieder hinunter.'],
        en: ['Leave the cellar and garage', 'Everyone goes upstairs and nobody goes down again.'],
      },
      {
        id: 'off',
        pic: 'fuse',
        at: [{ spot: 'fuseBox' }, { spot: 'gasShutoff' }],
        de: ['Strom und Gas unten abschalten', 'Nur, solange der Raum noch ganz trocken ist.'],
        en: ['Shut off power and gas downstairs', 'Only while the room is still completely dry.'],
      },
      {
        id: 'carry',
        pic: 'folder',
        at: [{ spot: 'documentsLocation' }, { slot: 'chk-grab-bag' }],
        de: ['Papiere und Medikamente nach oben', 'Auch Notrucksack und Wertsachen.'],
        en: ['Take papers and medicine upstairs', 'The go-bag and valuables too.'],
      },
      {
        id: 'listen',
        pic: 'radio',
        at: [{ spot: 'radioStation' }],
        de: ['Warnungen verfolgen', 'Radio oder Warn-App. Heißt es „Haus verlassen“, sofort gehen.'],
        en: ['Follow the warnings', 'Radio or warning app. If told to leave, go at once.'],
      },
      {
        id: 'drain',
        pic: 'drain',
        de: [
          'Abläufe prüfen, solange es sicher ist',
          'Rückstauklappen schließen und Heizöltanks sichern. Nicht mehr, wenn schon Wasser steht.',
        ],
        en: ['Check the drains while it is safe', 'Close backflow valves and secure oil tanks. Not once there is water.'],
      },
    ],
    warnings: [
      {
        de: ['Nie durch Wasser auf der Straße', 'Schon 30 cm Strömung können ein Auto wegreißen.'],
        en: ['Never go through water on the road', 'Just 30 cm of moving water can sweep a car away.'],
      },
      {
        de: ['Nicht in den nassen Keller', 'Der Druck hält Türen zu und es drohen Stromschläge.'],
        en: ['Do not enter a wet cellar', 'Pressure holds doors shut and there is a risk of electric shock.'],
      },
      {
        de: ['Leitungswasser erst nach Freigabe trinken', 'Auf die Ansage der Gemeinde warten.'],
        en: ['Drink tap water only once cleared', 'Wait for the announcement of your town.'],
      },
    ],
    tricks: {
      de: [
        'Papiere in verschließbare Gefrierbeutel stecken.',
        'Schäden vor dem Aufräumen für die Versicherung fotografieren.',
        'Geht ihr weg, hängt einen Zettel mit Ziel und Uhrzeit innen an die Tür.',
      ],
      en: [
        'Put papers into zip-lock freezer bags.',
        'Photograph the damage for the insurance before you clean up.',
        'If you leave, put a note with place and time on the inside of the door.',
      ],
    },
  },
  {
    id: 'storm',
    color: '#8b5cf6',
    title: { de: 'Sturm & Unwetter', en: 'Storm & severe weather' },
    steps: [
      {
        id: 'loose',
        pic: 'chair',
        de: ['Loses von draußen reinholen', 'Möbel, Blumentöpfe und Mülltonnen. Das Trampolin festmachen. Nur, solange es noch ruhig ist.'],
        en: ['Bring loose things inside', 'Furniture, flower pots and bins. Tie down the trampoline. Only while it is still calm.'],
      },
      {
        id: 'close',
        pic: 'window',
        de: ['Fenster und Türen schließen', 'Auch Dachfenster und Rollläden.'],
        en: ['Close windows and doors', 'Skylights and shutters too.'],
      },
      {
        id: 'inside',
        pic: 'inside',
        de: ['Drinnen bleiben, weg vom Glas', 'Abstand zu großen Fenstern halten.'],
        en: ['Stay inside, away from glass', 'Keep away from large windows.'],
      },
      {
        id: 'charge',
        pic: 'battery',
        at: [{ slot: 'chk-power-bank' }],
        de: ['Handys und Powerbank laden', 'Umstürzende Bäume können Leitungen treffen.'],
        en: ['Charge phones and power bank', 'Falling trees can hit power lines.'],
      },
    ],
    warnings: [
      {
        de: ['Nie an abgerissene Stromleitungen', 'Mindestens 20 Meter Abstand halten und die 112 rufen.'],
        en: ['Never go near torn power lines', 'Keep at least 20 metres away and call 112.'],
      },
      {
        de: ['Nicht im Sturm aufs Dach', 'Ziegel und Planen erst danach richten.'],
        en: ['Do not go on the roof in a storm', 'Fix tiles and covers afterwards.'],
      },
    ],
    tricks: {
      de: [
        'Das Auto nicht unter Bäumen oder an Gerüsten parken.',
        'Wald und Park auch ein bis zwei Tage danach meiden. Angebrochene Äste fallen oft später.',
      ],
      en: [
        'Do not park under trees or next to scaffolding.',
        'Avoid woods and parks for a day or two afterwards. Broken branches often fall later.',
      ],
    },
  },
  {
    id: 'coldWave',
    color: '#38bdf8',
    title: { de: 'Kälte & Heizungsausfall', en: 'Cold & no heating' },
    steps: [
      {
        id: 'room',
        pic: 'room',
        de: ['Alle in ein kleines Zimmer', 'Am besten eines in der Mitte der Wohnung. Zusammen bleibt es wärmer.'],
        en: ['Everyone into one small room', 'Ideally in the middle of the home. Together it stays warmer.'],
      },
      {
        id: 'doors',
        pic: 'door',
        de: ['Die anderen Türen schließen', 'Den Spalt unten mit einem gerollten Handtuch abdichten.'],
        en: ['Close the other doors', 'Block the gap below with a rolled towel.'],
      },
      {
        id: 'shutters',
        pic: 'shutter',
        de: ['Rollläden runter, Vorhänge zu', 'Das hält deutlich mehr Wärme im Raum.'],
        en: ['Shutters down, curtains closed', 'That keeps much more warmth in the room.'],
      },
      {
        id: 'dress',
        pic: 'warm',
        at: [{ slot: 'chk-cooking-warmth' }],
        de: ['Warm anziehen, Decken holen', 'Mehrere Schichten, Mütze und dicke Socken. Schlafsäcke bereitlegen.'],
        en: ['Dress warmly, fetch blankets', 'Several layers, a hat and thick socks. Get sleeping bags ready.'],
      },
      {
        id: 'pipes',
        pic: 'tap',
        at: [{ spot: 'waterShutoff' }],
        de: ['Leitungen vor Frost schützen', 'In kalten Räumen den Hahn zudrehen und die Leitung leeren, sonst kann sie platzen.'],
        en: ['Protect the pipes from frost', 'In cold rooms shut the valve and drain the pipe, otherwise it may burst.'],
      },
    ],
    warnings: [
      {
        de: ['Nie mit Gasherd oder Backofen heizen', 'Es drohen Brand und eine Vergiftung mit Kohlenmonoxid.'],
        en: ['Never heat with a gas cooker or oven', 'Risk of fire and carbon monoxide poisoning.'],
      },
      {
        de: ['Keine Teelichtöfen aus Tontöpfen', 'Sie wärmen kaum und das Wachs kann Feuer fangen.'],
        en: ['No tealight heaters made of clay pots', 'They hardly warm and the wax can catch fire.'],
      },
    ],
    tricks: {
      de: [
        'Ein kleines Zelt im Zimmer oder Decken über dem Tisch halten nachts die Wärme.',
        'Wärmflaschen in den Schlafsack legen.',
        'Trotzdem kurz lüften, zwei bis drei Minuten. Trockene Luft wird schneller warm.',
      ],
      en: [
        'A small tent indoors or blankets over a table keep the warmth at night.',
        'Put hot-water bottles into the sleeping bags.',
        'Still air the room for two or three minutes. Dry air warms up faster.',
      ],
    },
  },
];

const said = ([text, more]: Text): Said => ({ text, more });

export function getPrepScenarios(lang = getLanguage()): PrepScenario[] {
  const l = lang === 'de' ? 'de' : 'en';
  return SEEDS.map((s) => ({
    id: s.id,
    color: s.color,
    title: s.title[l],
    steps: s.steps.map((step) => ({ id: step.id, pic: step.pic, at: step.at ?? [], call: step.call, ...said(step[l]) })),
    warnings: s.warnings.map((w) => said(w[l])),
    tricks: [...s.tricks[l]],
  }));
}

/** Under this key a ticked step is saved. Ticks from before the steps had names simply no longer count. */
export const prepStepKey = (scenario: PrepScenarioId, step: Pick<PrepStep, 'id'>) => `${scenario}:${step.id}`;
