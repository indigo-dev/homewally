import type { ReminderEntityKind } from './reminders';

/** What a reminder looks like: the thing itself, and small at the corner what it is about. */
export type ReminderSymbol = readonly [main: string, badge?: string];

const KIND: Record<ReminderEntityKind, ReminderSymbol> = {
  car: ['🚗'],
  caravan: ['🚐'],
  trailer: ['🛻'],
  bike: ['🚲'],
  home: ['🏠'],
  health: ['🩺'],
  documents: ['🪪'],
  contracts: ['📝'],
  insurance: ['📄', '🛡️'],
  pet: ['🐾'],
  custom: ['🔔'],
};

/** An insurance is a paper plus what it covers. */
const INSURANCE: [RegExp, string][] = [
  [/rechtsschutz|legal/, '⚖️'],
  [/wohnwagen|wohnmobil|camper|caravan/, '🚐'],
  [/anhänger|trailer/, '🛻'],
  [/fahrrad|motorrad|rad\b|bike|moped|roller|kennzeichen|plate/, '🚲'],
  [/kfz|auto|\bcar\b|motor|kasko|vehicle/, '🚗'],
  [/tier|hund|katze|\bpet\b|\bdog\b|\bcat\b/, '🐾'],
  [/hausrat|contents/, '🛋️'],
  [/gebäude|elementar|building|homeowner/, '🏠'],
  [/zahn|dental/, '🦷'],
  [/kranken|hospital|health|pflege|care/, '🏥'],
  [/reise|travel/, '🧳'],
  [/unfall|unfähig|accident|disability|income/, '🩹'],
  [/leben|life|sterbe/, '❤️'],
  [/haftpflicht|liability/, '☂️'],
];
const isInsurance = /versicherung|haftpflicht|rechtsschutz|hausrat|kasko|unfähigkeit|insurance|liability|legal protection|disability/;

/** First match wins, so the more specific line stands first. Titles are compared in lower case. */
const TOPICS: [RegExp, ReminderSymbol][] = [
  [/gasprüfung|gas safety|g 607/, ['🔥', '✅']],
  [/reifen|\bt[iy]re/, ['🛞']],
  [/heizöl|heating oil|öltank/, ['🛢️']],
  [/schornstein|kamin|chimney/, ['🏠', '🧹']],
  [/rauchmelder|smoke/, ['🚨']],
  [/wasserfilter|entkalk|water filter|descal/, ['🚰']],
  [/heizung|therme|boiler|wärmepumpe|heating|heat pump/, ['🌡️', '🔧']],
  [/reisepass|passport|visum|\bvisa\b/, ['🪪', '✈️']],
  [/führerschein|driver|driving licen/, ['🪪', '🚗']],
  [/ausweis|aufenthaltstitel|\bid\b|id card|residence permit/, ['🪪']],
  [/kreditkarte|bankkarte|girocard|credit card|bank card|debit/, ['💳']],
  [/strom|electric|photovoltaik|solar/, ['🔌']],
  [/\bgas|fernwärme/, ['🔥']],
  [/handy|mobilfunk|mobile|phone plan|\bsim\b/, ['📱']],
  [/internet|festnetz|dsl|glasfaser|wlan|landline|broadband|fibre|fiber/, ['🌐']],
  [/fernseh|streaming|rundfunk|\btv\b|kino|netflix|disney/, ['📺']],
  [/fitness|gym|sportverein|sports club/, ['🏋️']],
  [/bahn|deutschlandticket|\brail|\btrain\b/, ['🚆']],
  [/miete|mietvertrag|\brent\b|lease|tenancy/, ['🔑']],
  [/zeitung|zeitschrift|magazin|newspaper/, ['📰']],
  [/steuer|\btax/, ['🧾']],
  [/garantie|gewährleistung|warranty|guarantee/, ['📦', '🛡️']],
  [/wurm|zecken|worm|\btick\b/, ['🐾', '💊']],
  [/tierarzt|\bvet\b/, ['🐾', '🩺']],
  [/impf|vaccin|booster/, ['💉']],
  [/zahn|dental|dentist/, ['🦷']],
  [/augen|brille|\beye|glasses/, ['👁️']],
];
const INSPECTION = /tüv|hauptuntersuchung|\bhu\b|\bau\b|\bmot\b|technical inspection/;
const SERVICE = /inspektion|ölwechsel|wartung|service|werkstatt|oil change|maintenance|workshop|dichtigkeit|watertight/;
const VEHICLES = new Set<ReminderEntityKind>(['car', 'caravan', 'trailer', 'bike']);

/** Picks the picture from the title, otherwise from what the reminder belongs to. */
export function reminderSymbol(kind: ReminderEntityKind, title = '', chosen?: string): ReminderSymbol {
  const own = chosen && parseReminderSymbol(chosen);
  if (own) return own;
  const text = title.toLowerCase();
  const vehicle = VEHICLES.has(kind) ? KIND[kind][0] : undefined;
  const about = INSURANCE.find(([re]) => re.test(text))?.[1];
  if (isInsurance.test(text)) return ['📄', about ?? vehicle ?? (kind === 'pet' ? '🐾' : '🛡️')];
  if (INSPECTION.test(text)) return [vehicle ?? '🚗', '✅'];
  const topic = TOPICS.find(([re]) => re.test(text));
  if (topic) return topic[1];
  if (kind === 'insurance' && about) return ['📄', about];
  if (SERVICE.test(text)) return [KIND[kind][0], '🔧'];
  return KIND[kind];
}

export const reminderSymbolId = ([main, badge]: ReminderSymbol) => (badge ? `${main} ${badge}` : main);

/** All pictures to choose from, each once. */
export const REMINDER_SYMBOLS: readonly ReminderSymbol[] = [
  ...new Map(
    [
      ['🚗', '✅'] as const,
      ['🚗', '🔧'] as const,
      ...Object.values(KIND),
      ...TOPICS.map(([, symbol]) => symbol),
      ...INSURANCE.map(([, badge]) => ['📄', badge] as const),
    ].map((s) => [reminderSymbolId(s), s] as const),
  ).values(),
];

const BY_ID = new Map(REMINDER_SYMBOLS.map((s) => [reminderSymbolId(s), s]));
/** Only pictures from the list; anything else from a backup or an older device counts as "automatic". */
export const parseReminderSymbol = (id: unknown): ReminderSymbol | undefined => (typeof id === 'string' ? BY_ID.get(id) : undefined);
