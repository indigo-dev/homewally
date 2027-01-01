import { FAMILY_PRESENCES, type PresenceStatus } from '../modules/presence';
import { WASTE_DESTINATIONS, type WasteDestination } from '../lib/wasteNav';
import { WEATHER_DETAILS, weatherDetail, type WeatherDetail } from '../lib/weatherNav';
import { CATEGORIES, type CategoryId } from '../lib/shopping';
import { RECURRENCES, type Recurrence } from '../lib/localEvents';
import { MODULES, type ModuleId } from '../components/ModuleNav';
import { GAME_IDS, type GameId } from '../games/store';
import { isRecord } from '../lib/persisted';
import { getLanguage, type Language } from '../i18n';
import type { ViewMode } from '../types';

/*
 * What the model returns for one spoken request – independent of the provider. The speech part
 * (audio → this structure) can be swapped without touching the rest.
 *
 * Three kinds of request, kept apart on purpose:
 *  - change: put on / check off the shopping list and the to-dos
 *  - ask:    questions; the answer is shown on the card and read aloud, the screen behind stays
 *  - show:   switch the screen (section, people, calendar view and date) – nothing is read aloud
 */

/** stands for the whole family in a list of names ("alle", "wir", "uns") */
export const EVERYONE = '*';

export interface ShopRequest {
  name: string;
  qty: number;
  /** only for items that are not in the pantry yet */
  category?: CategoryId;
}

export interface TodoRequest {
  text: string;
  /** names as spoken, or EVERYONE; empty = nobody named → the app asks "für wen?" */
  members: string[];
  /** YYYY-MM-DD */
  due?: string;
}

/** "Mathe Seite 42 Nummer 1 bis 4" */
export interface HomeworkRequest {
  subject: string;
  /** what to do, without the subject */
  task: string;
  /** names as spoken, or EVERYONE; empty = nobody named */
  members: string[];
  /** YYYY-MM-DD, only if a day was named – otherwise the timetable knows */
  due?: string;
}

/** "Müll rausbringen ist erledigt" */
export interface CheckTodoRequest {
  text: string;
  members: string[];
}

/** "Küche ist geputzt" / "Bad putzen als erledigt markieren" */
export interface CheckCleaningRequest {
  task: string;
  members: string[];
}

/** "Es muss mal wieder gesaugt werden" / "Papa soll die Fenster putzen" */
export interface NoteCleaningRequest {
  task: string;
  members: string[];
}

/** "Was muss heute geputzt werden?" / "Wer muss putzen?" */
export interface CleaningQuestion {
  members: string[];
}

/** "Zahnreinigung ist erledigt" / "Wohnwagen Gasprüfung als erledigt markieren" */
export interface CheckReminderRequest {
  query: string;
}

/** "Wann muss das Auto zum TÜV?" / "Was steht bald bei den Remindern an?" */
export interface ReminderQuestion {
  query?: string;
  members: string[];
}

/** "Kiwi Käfig gereinigt" / "Bello Wurmkur als erledigt markieren" */
export interface CheckPetRequest {
  query: string;
}

/** "Was steht bei den Haustieren an?" / "Wann braucht Bello seine Wurmkur?" */
export interface PetQuestion {
  query?: string;
}

/** "Welche Arzttermine stehen an?" / "Welche Impfungen laufen bei Jan bald ab?" */
export interface HealthQuestion {
  members: string[];
}

/** "Trag Dienstag um 15 Uhr Fußball für Jan ein" */
export interface AddEventRequest {
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** inclusive YYYY-MM-DD for multi-day all-day events */
  endDate?: string;
  allDay: boolean;
  /** HH:MM when allDay is false */
  startTime?: string;
  /** HH:MM when allDay is false */
  endTime?: string;
  repeat: Recurrence;
  /** names as spoken, or EVERYONE; empty = nobody named → the app asks "für wen?" */
  members: string[];
  /** true when an all-day event marks a school-free day (e.g. movable holiday, teacher outing) */
  schoolFree?: boolean;
  location?: string;
}

/** "Lösch den Termin Fußball am Dienstag" */
export interface DeleteEventRequest {
  title: string;
  /** optional YYYY-MM-DD */
  date?: string;
  members: string[];
}

/** "Trag Omas Geburtstag am 14. Mai 1956 ein" */
export interface AddBirthdayRequest {
  name: string;
  /** 1..12 */
  month: number;
  /** 1..31 */
  day: number;
  /** optional 4-digit birth year */
  year?: number;
}

/** "Lösch den Geburtstag von Paul" */
export interface DeleteBirthdayRequest {
  name: string;
}

/** "Stell einen Timer auf 10 Minuten Nudeln" */
export interface StartTimerRequest {
  minutes: number;
  label?: string;
  category?: 'kitchen' | 'focus' | 'family';
  members: string[];
}

export interface WeatherRequest {
  /** YYYY-MM-DD */
  date: string;
  /** place name as spoken; empty = home */
  place?: string;
}

export interface EventsRequest {
  /** YYYY-MM-DD, both inclusive */
  from: string;
  to: string;
  /** empty = the whole family */
  members: string[];
}

/** "Welche Aufgaben hat Jan?" */
export interface TodosQuestion {
  /** names or EVERYONE; empty → the app asks */
  members: string[];
}

/** "Was hat Jan morgen?" */
export interface TimetableQuestion {
  /** YYYY-MM-DD */
  date: string;
  /** names or EVERYONE; empty → the app asks */
  members: string[];
}

const PREP_VIEWS = ['days', 'checklist', 'places', 'blackout', 'drill'] as const;

export interface ShowRequest {
  module: ModuleId;
  /** person filter; empty = leave it as it is */
  members: string[];
  /** calendar only */
  view?: ViewMode;
  /** calendar only: a day inside the period to show, YYYY-MM-DD */
  date?: string;
  /** games only: specific game to start directly */
  game?: GameId;
  medView?: import('../lib/medsNav').MedView;
  wasteView?: WasteDestination;
  weatherView?: WeatherDetail;
  flatshareView?: import('../lib/flatshareNav').BoardView;
  cleaningView?: import('../lib/cleaningNav').CleaningView;
  dashboardPage?: string;
  dashboardScreen?: 'previous' | 'next';
  financeTab?: 'allowance' | 'chores' | 'expenses';
  prepView?: (typeof PREP_VIEWS)[number];
  schoolView?: 'overview' | 'subjects' | 'tasks' | 'pack' | 'supplies' | 'timetable';
  trainingView?: 'plan' | 'next';
  petView?: 'care' | 'profiles';
  studyView?: 'schedule' | 'deadlines' | 'focus';
}

/** "Ich bin dann mal weg" / "Lena ist wieder da" / "Papa ist einkaufen" */
export interface PresenceRequest {
  status: PresenceStatus;
  /** empty = the person speaking */
  members: string[];
}

export type ScreensaverAction = 'start' | 'stop';

export interface Command {
  /** what was understood, shown to the user */
  transcript: string;
  addShopping: ShopRequest[];
  /** item names that were bought */
  checkShopping: string[];
  /** empty the whole shopping list */
  clearShopping: boolean;
  addTodos: TodoRequest[];
  addHomework: HomeworkRequest[];
  checkTodos: CheckTodoRequest[];
  checkCleaning: CheckCleaningRequest[];
  noteCleaning: NoteCleaningRequest[];
  checkReminders: CheckReminderRequest[];
  checkPets: CheckPetRequest[];
  setPresence: PresenceRequest[];
  addEvents: AddEventRequest[];
  deleteEvents: DeleteEventRequest[];
  addBirthdays: AddBirthdayRequest[];
  deleteBirthdays: DeleteBirthdayRequest[];
  startTimers: StartTimerRequest[];
  askWeather: WeatherRequest[];
  askEvents: EventsRequest[];
  askShopping: boolean;
  /** who is at home and who is out */
  askPresence: boolean;
  askTodos: TodosQuestion[];
  askCleaning: CleaningQuestion[];
  askReminders: ReminderQuestion[];
  askPets: PetQuestion[];
  askHealth: HealthQuestion[];
  askTimetable: TimetableQuestion[];
  /** ask for the family games highscores / leaderboard */
  askHighscores: boolean;
  /** ask for the next public transit departures */
  askDepartures: boolean;
  /** ask for travel time on a saved route (destination/label or "*" for primary) */
  askRoute?: string;
  show?: ShowRequest;
  /** start or stop/wake from the photo frame screensaver */
  screensaver?: ScreensaverAction;
  /** name of an installed Android app to launch (e.g. "Netflix", "Spotify") */
  launchApp?: string;
  /** installed external `.wapp` Wapp name to open */
  openMiniApp?: string;
  openWappStore?: boolean;
  /** short message when nothing else fits */
  reply?: string;
}

/** What the model needs to know about the app to map a request. */
export interface VoiceContext {
  now: Date;
  members: string[];
  places: string[];
  pantry: string[];
  /** texts of the open to-dos (to check one off by name) */
  todos?: string[];
  /** subjects in the children's timetables; missing while the homework book is off */
  schoolSubjects?: string[];
  /** titles of active cleaning chores (to check one off by name) */
  cleaningTasks?: string[];
  /** active long-term reminders (e.g. "Wohnwagen: Gasprüfung (2026-06-15)") */
  reminders?: string[];
  /** active pet care tasks (e.g. "Bello: Wurmkur (2026-06-15)") */
  petTasks?: string[];
  /** titles/dates of local family calendar events (to delete one by name) */
  localEvents?: string[];
  /** whether the local family calendar is enabled */
  localCalendarEnabled?: boolean;
  /** stored birthdays (to delete one by name) */
  birthdays?: string[];
  /** whether the birthdays calendar is enabled */
  birthdaysCalendarEnabled?: boolean;
  /** labels of installed Android apps (native app only, empty in browser PWA) */
  apps?: string[];
  /** names of installed external HomeWally Wally Apps (Wapps) */
  miniApps?: string[];
  /** optional name of the person assigned as this device's owner (maps "ich / I / my" automatically) */
  deviceOwnerName?: string;
}

const CAT_IDS = CATEGORIES.map((c) => c.id);
const MODULE_IDS = MODULES.map((m) => m.id);
export const VIEW_IDS: ViewMode[] = ['day', 'days', 'week', 'month', 'year', 'agenda'];

const NAMES = { type: 'array', items: { type: 'string' } } as const;
const DATE = { type: 'string', description: 'YYYY-MM-DD' } as const;
const TIME = { type: 'string', description: 'HH:MM' } as const;

/** Argument schemas for individual live tools (standard JSON Schema). */
export const ACTION_ARGUMENTS = {
  addShopping: {
    type: 'array',
    items: {
      type: 'object',
      properties: { name: { type: 'string' }, qty: { type: 'integer' }, category: { type: 'string', enum: CAT_IDS } },
      required: ['name', 'qty'],
    },
  },
  checkShopping: { type: 'array', items: { type: 'string' } },
  clearShopping: { type: 'boolean' },
  addTodos: {
    type: 'array',
    items: {
      type: 'object',
      properties: { text: { type: 'string' }, members: NAMES, due: DATE },
      required: ['text'],
    },
  },
  addHomework: {
    type: 'array',
    items: {
      type: 'object',
      properties: { subject: { type: 'string' }, task: { type: 'string' }, members: NAMES, due: DATE },
      required: ['subject', 'task'],
    },
  },
  checkTodos: {
    type: 'array',
    items: { type: 'object', properties: { text: { type: 'string' }, members: NAMES }, required: ['text'] },
  },
  checkCleaning: {
    type: 'array',
    items: { type: 'object', properties: { task: { type: 'string' }, members: NAMES }, required: ['task'] },
  },
  noteCleaning: {
    type: 'array',
    items: { type: 'object', properties: { task: { type: 'string' }, members: NAMES }, required: ['task'] },
  },
  setPresence: {
    type: 'array',
    items: {
      type: 'object',
      properties: { status: { type: 'string', enum: [...FAMILY_PRESENCES] }, members: NAMES },
      required: ['status'],
    },
  },
  askPresence: { type: 'boolean' },
  checkReminders: {
    type: 'array',
    items: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  checkPets: {
    type: 'array',
    items: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  addEvents: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        date: DATE,
        endDate: DATE,
        allDay: { type: 'boolean' },
        startTime: TIME,
        endTime: TIME,
        repeat: { type: 'string', enum: [...RECURRENCES] },
        members: NAMES,
        schoolFree: { type: 'boolean' },
        location: { type: 'string' },
      },
      required: ['title', 'date'],
    },
  },
  deleteEvents: {
    type: 'array',
    items: {
      type: 'object',
      properties: { title: { type: 'string' }, date: DATE, members: NAMES },
      required: ['title'],
    },
  },
  addBirthdays: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        day: { type: 'integer' },
        month: { type: 'integer' },
        year: { type: 'integer' },
      },
      required: ['name', 'day', 'month'],
    },
  },
  deleteBirthdays: {
    type: 'array',
    items: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
  },
  startTimers: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        minutes: { type: 'integer' },
        label: { type: 'string' },
        category: { type: 'string', enum: ['kitchen', 'focus', 'family'] },
        members: NAMES,
      },
      required: ['minutes'],
    },
  },
  askWeather: {
    type: 'array',
    items: { type: 'object', properties: { date: DATE, place: { type: 'string' } }, required: ['date'] },
  },
  askEvents: {
    type: 'array',
    items: { type: 'object', properties: { from: DATE, to: DATE, members: NAMES }, required: ['from', 'to'] },
  },
  askShopping: { type: 'boolean' },
  askTodos: { type: 'array', items: { type: 'object', properties: { members: NAMES } } },
  askCleaning: { type: 'array', items: { type: 'object', properties: { members: NAMES } } },
  askReminders: { type: 'array', items: { type: 'object', properties: { query: { type: 'string' }, members: NAMES } } },
  askPets: { type: 'array', items: { type: 'object', properties: { query: { type: 'string' } } } },
  askHealth: { type: 'array', items: { type: 'object', properties: { members: NAMES } } },
  askTimetable: {
    type: 'array',
    items: { type: 'object', properties: { date: DATE, members: NAMES }, required: ['date'] },
  },
  askHighscores: { type: 'boolean' },
  askDepartures: { type: 'boolean' },
  askRoute: { type: 'string' },
  show: {
    type: 'object',
    properties: {
      module: { type: 'string', enum: [...MODULE_IDS, 'none'] },
      wasteView: { type: 'string', enum: [...WASTE_DESTINATIONS], description: 'Waste calendar navigation only' },
      weatherView: {
        type: 'string',
        enum: [...WEATHER_DETAILS],
        description: 'Only when explicitly opening weather details, not for forecast questions',
      },
      cleaningView: {
        type: 'string',
        enum: ['todo', 'work'],
        description: 'Cleaning only: what needs doing, or what has been done with records',
      },
      flatshareView: {
        type: 'string',
        enum: ['supplies', 'rules'],
        description: 'Flatshare only: explicitly requested shared supplies or house rules',
      },
      medView: {
        type: 'string',
        enum: ['today', 'plan', 'history'],
        description: 'Medications only: open daily pillbox, plan and stock, or history dialog',
      },
      dashboardPage: { type: 'string', description: 'Dashboard only: explicitly named page, or a one-based page number as digits' },
      dashboardScreen: {
        type: 'string',
        enum: ['previous', 'next'],
        description: 'Step through widgets on the current dashboard page only',
      },
      financeTab: { type: 'string', enum: ['allowance', 'chores', 'expenses'], description: 'Expenses module only: tab to open' },
      prepView: {
        type: 'string',
        enum: [...PREP_VIEWS],
        description: 'Emergency prep only: days it lasts, official checklist, supplies by place, guide or practice run',
      },
      petView: { type: 'string', enum: ['care', 'profiles'], description: 'Pets only. Open today’s care or pet records.' },
      studyView: {
        type: 'string',
        enum: ['schedule', 'deadlines', 'focus'],
        description: 'Study only. deadlines = outlook over the whole term, schedule = timetable. Navigate only, change nothing.',
      },
      trainingView: {
        type: 'string',
        enum: ['plan', 'next'],
        description: 'Training only: weekly plan or next open workout. Navigation only.',
      },
      schoolView: {
        type: 'string',
        enum: ['overview', 'subjects', 'tasks', 'pack', 'supplies', 'timetable'],
        description: 'School only: overview of the school day, subjects and grades, tasks and exams, packing, school supplies or timetable',
      },
      members: {
        ...NAMES,
        description: 'Family member names to filter by when a specific person is named (e.g. timetable, calendar or to-dos of one person)',
      },
      view: { type: 'string', enum: VIEW_IDS },
      date: DATE,
      game: {
        type: 'string',
        enum: [...GAME_IDS, 'none'],
        description: 'Games only: specific built-in game to launch directly ("none" to show the game list)',
      },
    },
  },
  screensaver: {
    type: 'string',
    enum: ['start', 'stop', 'none'],
    description: 'Start or stop/wake from the screensaver / photo frame slideshow ("none" otherwise)',
  },
  launchApp: {
    type: 'string',
    description: 'Name of an installed Android app to launch (e.g. "Netflix", "Spotify"). Empty if none.',
  },
  openMiniApp: {
    type: 'string',
    description: 'Name of an installed HomeWally Wally App (Wapp) to open. Empty if none.',
  },
  openWappStore: { type: 'boolean', description: 'Open the HomeWally Wapps Store.' },
} as const;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Instructions for the model. The app language decides the language of the prompt, of the texts the model
 * writes (to-dos, reply) and of the item names it is given; it still understands a request in the other language.
 */
export function buildPrompt(ctx: VoiceContext, lang: Language = getLanguage()): string {
  return lang === 'de' ? germanPrompt(ctx) : englishPrompt(ctx);
}

const list = (xs: string[], none: string) => (xs.length ? xs.join(', ') : none);
const quoted = (xs: string[], none: string) => (xs.length ? xs.map((x) => `"${x}"`).join(', ') : none);

function germanPrompt(ctx: VoiceContext): string {
  const weekday = ctx.now.toLocaleDateString('de-DE', { weekday: 'long' });
  return [
    'Du bist die Sprachsteuerung einer Familien-App (Kalender, Mein Tag, Einkaufsliste, Pinnwand/To-dos, Geburtstage, Medikamente, Müllkalender, Zyklus, Essensplan, Training, Studium, Timer, Abfahrtsmonitor, Ausgaben, Notfallvorsorge/Prepping, Putzplan, Reminder, Haustiere, Gesundheit, WG-Tafel, Wetter, Stundenplan, Fotos, Spiele).',
    'Führe ein natürliches Live-Gespräch. Nutze die passenden Funktionen und warte auf ihre Ergebnisse.',
    '',
    `Heute ist ${weekday}, der ${ymd(ctx.now)}, ${pad(ctx.now.getHours())}:${pad(ctx.now.getMinutes())} Uhr.`,
    `Familienmitglieder: ${list(ctx.members, 'keine')}.`,
    `Wetter-Orte (der erste ist Zuhause): ${list(ctx.places, 'keine')}.`,
    `Artikel im Vorrat der Einkaufsliste: ${list(ctx.pantry, 'keine')}.`,
    `Offene To-dos: ${quoted(ctx.todos ?? [], 'keine')}.`,
    ...(ctx.schoolSubjects?.length ? [`Schulfächer: ${list(ctx.schoolSubjects, 'keine')}.`] : []),
    ...(ctx.cleaningTasks?.length ? [`Putzplan-Aufgaben: ${quoted(ctx.cleaningTasks, 'keine')}.`] : []),
    ...(ctx.reminders?.length ? [`Langfristige Reminder: ${quoted(ctx.reminders, 'keine')}.`] : []),
    ...(ctx.petTasks?.length ? [`Haustier-Pflegeaufgaben: ${quoted(ctx.petTasks, 'keine')}.`] : []),
    `Lokale Termine: ${quoted(ctx.localEvents ?? [], 'keine')}.`,
    `Geburtstage: ${quoted(ctx.birthdays ?? [], 'keine')}.`,
    ...(ctx.apps?.length ? [`Installierte Apps auf diesem Gerät: ${list(ctx.apps, 'keine')}.`] : []),
    ...(ctx.miniApps?.length ? [`Installierte HomeWally Wally Apps (Wapps): ${list(ctx.miniApps, 'keine')}.`] : []),
    '',
    'Es gibt drei Arten von Bitten – halte sie streng auseinander:',
    '1. ÄNDERN (Einkaufsliste, Pinnwand/To-dos, Hausaufgabenheft, lokaler Familienkalender, Geburtstagskalender, Timer starten)',
    '2. FRAGEN ("was steht …", "welche …", "wie wird …", "lies … vor", "was hat …"): Antwort wird vorgelesen, nichts geöffnet.',
    '3. ZEIGEN ("zeig …", "öffne …", "geh in …", "wechsle zu …", "starte <Spiel>", "spiel …"): nur die Anzeige wechseln, nichts vorlesen.',
    'Nur wenn ausdrücklich beides verlangt wird ("zeig mir die Einkaufsliste und lies sie vor"), FRAGEN und ZEIGEN füllen.',
    '',
    'Namen (members): nur Namen aus der Familie, so wie sie oben stehen.',
    ...(ctx.deviceOwnerName
      ? [
          `Standardperson dieses Geräts: ${ctx.deviceOwnerName}.`,
          `"alle", "wir", "uns", "die ganze Familie" → ["${EVERYONE}"]. "ich", "mich", "mir", "mein", "meine" → ["${ctx.deviceOwnerName}"].`,
        ]
      : [`"alle", "wir", "uns", "die ganze Familie" → ["${EVERYONE}"]. "ich", "mich", "mir", "mein" sind KEINE Namen.`]),
    'Wurde bei addTodos, addEvents, askTodos oder askTimetable niemand genannt, members leer lassen – die App fragt dann nach.',
    '',
    'Regeln:',
    '- addShopping: Dinge auf die Einkaufsliste setzen. Passt ein Artikel aus dem Vorrat, nimm genau dessen Schreibweise',
    '  (auch bei Singular/Plural oder Umgangssprache, z. B. "ne Milch" → "Milch", "Apfel" → "Äpfel").',
    '  qty ist die Anzahl (ohne Angabe 1). Nur für neue Artikel category setzen.',
    '- checkShopping: gekaufte Dinge abhaken ("Milch ist gekauft", "hab die Eier") – Namen wie im Vorrat.',
    '- clearShopping: true, wenn die gesamte Einkaufsliste geleert werden soll ("leere die Einkaufsliste", "lösch alles von der Einkaufsliste").',
    '- addTodos: neue Aufgaben und Zettel für die Pinnwand ("erinnere Jan …", "auf die Pinnwand", "auf die To-do-Liste"). text kurz und als Aufgabe formuliert.',
    '  due nur bei genanntem Tag.',
    '- addHomework: Hausaufgaben ins Hausaufgabenheft eintragen ("Mathe Seite 42 Nummer 1 bis 4", "Lena hat in Englisch Vokabeln Seite 12 auf", "Deutsch Arbeitsblatt fertig machen bis Montag"). NICHT addTodos verwenden.',
    '  subject = Schulfach, möglichst in der Schreibweise oben. task = kurz, ohne Fach und ohne Person; Seiten und Nummern so: "S. 42 Nr. 1–4". Mehrere Seiten oder Nummern eines Fachs bleiben ein Eintrag.',
    '  members nur, wenn ein Kind genannt wurde. due nur bei ausdrücklich genanntem Tag, NIE selbst ausrechnen oder erfragen – ohne due nimmt die App die nächste Stunde des Fachs. Fehlt Fach oder Aufgabe, nachfragen.',
    '- checkTodos: erledigte Aufgaben ("Müll rausbringen ist erledigt") – text möglichst genau wie bei den offenen To-dos.',
    '- checkCleaning: erledigte Putzplan-Aufgaben ("Küche ist geputzt", "Bad putzen als erledigt markieren", "Ich habe gestaubsaugt") – task möglichst wie bei den Putzplan-Aufgaben, members falls genannt.',
    '- noteCleaning: Hausarbeit, die wieder nötig ist oder in den Putzplan soll ("es muss mal wieder gesaugt werden", "trag Fenster putzen in den Putzplan ein", "Papa soll das Bad putzen"). Nicht addTodos verwenden, außer die Pinnwand wird genannt. task möglichst wie bei den Putzplan-Aufgaben, sonst kurz. members nur, wenn genannt.',
    '- checkReminders: erledigte langfristige Reminder ("Zahnreinigung ist erledigt", "Wohnwagen Gasprüfung abhaken", "TÜV ist gemacht") – query möglichst wie bei den Remindern.',
    '- checkPets: erledigte Haustier-Pflegeaufgaben ("Kiwi Käfig gereinigt", "Bello Wurmkur als erledigt markieren") – query aus genanntem Tiernamen und Aufgabentitel ohne Datum. Niemals das Tier erraten oder einen genannten Namen ersetzen. Bei Mehrdeutigkeit nachfragen.',
    '- setPresence: jemand sagt, dass er geht, zurück ist oder wo er gerade ist ("ich bin dann mal weg", "Lena ist wieder da", "Papa ist einkaufen"). status: home (zuhause), away (weg ohne Ziel), school, work, shopping, sport, friends. members leer bei "ich". Nur für jetzt – Pläne für später sind addEvents, Einkäufe selbst addShopping.',
    '- addEvents: neue Termine im lokalen Familienkalender ("trag Dienstag 15 Uhr Fußball für Jan ein", "jeden Montag Schwimmen").',
    '  allDay true ohne Uhrzeit (endDate bei mehrtägigen Terminen); mit Uhrzeit allDay false, startTime/endTime als HH:MM.',
    '  schoolFree true bei schulfreien Tagen (z. B. "am Freitag hat Jan schulfrei wegen Lehrerausflug", "Montag ist beweglicher Ferientag für Jan und Lena") – dabei allDay true setzen.',
    '  repeat: none (Standard), weekly, monthly oder yearly.',
    '- deleteEvents: lokale Termine löschen ("lösch den Termin Fußball", "sag Zahnarzt am Freitag ab") – title wie bei den lokalen Terminen.',
    '- addBirthdays: Geburtstage in den eigenen Geburtstagskalender eintragen ("Oma Hilde hat am 14. Mai Geburtstag", "trag Pauls Geburtstag am 3.10.1988 ein").',
    '  Immer ganztägig und keiner Familienperson zugeordnet – NICHT addEvents verwenden! name = Name der Person, day (1–31), month (1–12), optional year (4-stellig).',
    '- deleteBirthdays: Geburtstag aus dem Geburtstagskalender löschen ("lösch den Geburtstag von Paul") – name wie bei den Geburtstagen.',
    '- startTimers: Timer stellen/starten ("stell einen Timer auf 10 Minuten Nudeln", "starte einen 25 Minuten Pomodoro für Max", "Eieruhr auf 6 Minuten"). minutes (1–180), optional label, category (kitchen, focus, family) und members.',
    '- askWeather: Fragen zum Wetter, ein Eintrag pro Tag. place nur, wenn ein Ort genannt wird.',
    '- askEvents: Fragen zu Terminen ("was steht morgen an?"). Zeiträume als from/to, z. B. "diese Woche" = heute bis Sonntag.',
    '  members nur, wenn nach bestimmten Personen gefragt wird, sonst leer (= ganze Familie).',
    '- askShopping: true bei Fragen nach dem Inhalt der Einkaufsliste ("was steht auf der Einkaufsliste?", "was müssen wir kaufen?").',
    '- askPresence: true bei der Frage, wer zuhause oder unterwegs ist ("wer ist zuhause?", "wo ist Lena?").',
    '- askTodos: Fragen nach offenen Aufgaben ("welche Aufgaben hat Lena?").',
    '- askCleaning: Fragen nach dem Putzplan ("was muss heute geputzt werden?", "wer muss putzen?", "welche Putzaufgaben hat Max?"). members nur wenn nach einer Person gefragt wird, sonst leer (= alle).',
    '- askReminders: Fragen nach langfristigen Remindern/Fristen ("wann muss das Auto zum TÜV?" → query "Auto TÜV", "was steht bald an Remindern oder Verträgen an?" → query leer).',
    '- askPets: Fragen nach Haustier-Pflegeaufgaben ("wann braucht Bello seine Wurmkur?" → query "Bello Wurmkur", "was steht bei den Haustieren an?" → query leer).',
    '- askHealth: Fragen nach Arztterminen, Vorsorge-Untersuchungen oder Impferinnerungen ("welche Arzttermine stehen an?", "welche Impfungen laufen bei Jan bald ab?"). members nur wenn nach einer Person gefragt wird, sonst leer (= geöffnete Akte).',
    '- askTimetable: Fragen nach Schulstunden ("was hat Jan morgen?", "wann hat Lena heute Schluss?"). date ohne Angabe = heute.',
    '- askHighscores: true bei Fragen nach den Familien-Highscores oder Rekorden in der Spielecke ("wer führt bei den Highscores?", "wer hat die meisten Rekorde?", "welche Rekorde gibt es?").',
    '- askDepartures: true bei Fragen nach den nächsten Bus- oder Bahn-Abfahrten ("wann fährt der nächste Bus?", "wann kommt die nächste S-Bahn?", "nächste Abfahrten").',
    '- askRoute: Zielname bei Fragen nach der aktuellen Fahrzeit einer gespeicherten Route ("wie lange brauche ich zur Arbeit?" → "Arbeit", "wann muss ich zur Schule los?" → "Schule", allgemein → "*").',
    '- show: nur bei ZEIGEN, sonst module "none". module ist der Bereich, members der Personenfilter:',
    '  Wird bei "zeig den Stundenplan / Kalender / die Pinnwand / die Aufgaben von <Name>" eine Person genannt, IMMER members füllen',
    '  ("zeig mir den Stundenplan von Jan" → module "timetable", members ["Jan"]).',
    '  Studium: show.module "study", studyView "deadlines" für den Weitblick (ganzes Semester, Klausuren, Abgaben, Fristen), "schedule" für den Stundenplan im Studium oder "focus" für Lernfokus. Nur öffnen, nichts abschließen oder starten.',
    '  Training: show.module "training", trainingView "plan" für Wochenplan, "next" für nächste Einheit. Nur öffnen, keine Messwerte vorlesen oder Einheiten abschließen.',
    '  Schule: show.module "timetable", schoolView "overview" für den Schul-Überblick, "subjects" für Fächer, Lehrer und Noten, "tasks" für Hausaufgabenheft und Arbeiten, "pack" für Ranzen und Packliste, "supplies" für Schulmittel, "timetable" für den Stundenplan der Woche. Nur öffnen, keine Noten vorlesen oder ändern.',
    '  Kalender: view day (Tag), days (mehrere Tage), week (Woche), month (Monat), year (Jahr), agenda (Liste);',
    '  date = ein Tag im gewünschten Zeitraum ("geh zum nächsten Monat" → view "month", date im nächsten Monat).',
    '  Ohne genannte Ansicht oder Datum view/date weglassen.',
    '  Spiele: um ein bestimmtes eingebautes Spiel direkt zu starten ("starte Minigolf", "öffne Billard", "ich will Steinebrecher spielen"),',
    '  „Öffne die Spiele-Rekorde“: show mit module "games" ohne einzelnes Spiel, nicht askHighscores.',
    '  module "games" und game setzen: mines (Minenfeld), tiles (Steinpaare), gems (Juwelenreihe), paddle (Paddel-Duell),',
    '  bricks (Steinebrecher), rockets (Raketen-Duell), pool (Billard), minigolf (Minigolf), pinball (Flipper), hopper (Wolkenhüpfer), flappy (Flatterflug), things (Kleine Dinge). Ohne Spielwunsch game "none".',
    '- screensaver: "start" zum Starten von Standby / Bildschirmschoner / Fotorahmen ("starte Standby", "starte den Bildschirmschoner", "Bildschirmschoner an", "mach den Fotorahmen an", "Diashow starten", "schlaf ein", "geh schlafen").',
    '  "stop" zum Aufwecken oder Beenden von Standby / Bildschirmschoner ("wach auf", "aufwachen", "beende Standby", "beende den Bildschirmschoner", "Bildschirmschoner aus", "Fotorahmen schließen").',
    '  Sonst "none". Zum Starten/Beenden von Standby NICHT show.module "frame" nutzen (das öffnet nur die Standby-Verwaltung).',
    '- launchApp: Name einer Android-App, die gestartet werden soll ("starte Netflix", "öffne Spotify", "mach YouTube auf").',
    '  Passt eine App aus den installierten Apps oben, nimm genau deren Schreibweise. Nicht für HomeWally-Bereiche oder eingebaute Spiele (Minenfeld, Steinpaare, Juwelenreihe, Paddel-Duell, Steinebrecher, Raketen-Duell, Billard, Minigolf, Flipper, Wolkenhüpfer, Flatterflug, Kleine Dinge) nutzen – dafür gilt show.',
    '- openMiniApp: Name einer installierten HomeWally Wally App (Wapp) aus der Liste oben, wenn sie geöffnet werden soll (sonst leer).',
    '- openWappStore: true bei „Öffne den HomeWally Store“ oder „Öffne den Wapps Store“.',
    '  „Zeig das Taschengeld“, „Zeig die Hausarbeiten“ oder „Öffne die Ausgaben“ → show.module "finance", financeTab "allowance", "chores" bzw. "expenses".',
    '  „Öffne die Notfallvorsorge“ → show.module "prepping". „Wie lange reichen unsere Vorräte?“ → zusätzlich prepView "days", „Zeig die Vorsorge-Checkliste“, „Was empfiehlt der Bund?“ → prepView "checklist", „Was liegt wo?“, „Zeig unsere Vorräte“ → prepView "places", „Starte einen Probealarm“ → prepView "drill", „Was tun bei Stromausfall?“ → prepView "blackout". Nur öffnen.',
    '  „Öffne Mein Tag“, „Zeig meinen Tag“, „Zeig Mias Tag“ → show.module "myday" (mit members falls eine Person genannt wird).',
    '  „Zeig den Putzplan“, „Öffne den Putzplan“ → show.module "cleaning", cleaningView "todo". „Zeig, was wir geschafft haben“, „Zeig unsere Putzrekorde“ → cleaningView "work", mit members, wenn eine Person genannt wird.',
    '  „Zeig meine Reminder“, „Öffne die Reminder“, „Zeig Verträge & Fristen“ → show.module "reminders".',
    '  „Zeig die Haustiere“, „Öffne Haustiere“ → show.module "pets". Für „Zeige die Tierakten“ petView "profiles", für die Tagespflege "care".',
    '  „Zeig die Gesundheit“, „Öffne den Impfpass“, „Zeig die Arzttermine“ → show.module "health".',
    '  „Öffne die WG-Tafel“, „Zeig die WG“ → show.module "flatshare".',
    '  „Zeig die nächste Müllabholung / alle Abholtermine / den Müllmonat / meine Tonnen / den Müllimport / Mülltermin verschieben“ → show.module "waste", wasteView "upcoming" / "list" / "month" / "bins" / "import" / "shift". Nur öffnen, nie selbst verschieben oder importieren.',
    '  „Öffne Wind / Niederschlag / Luftfeuchte / Sonnenlauf / UV-Index / Luftqualität“ → show.module "weather", weatherView "wind" / "precip" / "air" / "sun" / "uv" / "quality". Nur zur Navigation.',
    '  „Zeig die WG-Vorräte“, „Öffne die WG-Abmachungen“ → show.module "flatshare", flatshareView "supplies" bzw. "rules".',
    '  „Zeig die Tageskassette“, „Öffne den Medikamentenplan“, „Zeig den Medikamentenverlauf“ → show.module "meds", medView "today", "plan" bzw. "history". Nur öffnen.',
    '  „Zeig die Dashboard-Seite Haushalt“, „Öffne Seite zwei der Übersicht“ → show.module "dashboard", dashboardPage "Haushalt" bzw. "2". Nur bei ausdrücklich genannter Seite setzen.',
    '  „Zeig die nächsten Widgets“, „Zeig die vorherigen Widgets“ → show.module "dashboard", dashboardScreen "next" bzw. "previous".',
    '  „Öffne den Timer“, „Zeig meine Timer“ → show.module "timer".',
    '- Relative Angaben wie "morgen", "übermorgen", "nächsten Dienstag" in Daten (YYYY-MM-DD) umrechnen.',
    '- Abonnierte externe Kalender können nicht geändert oder gelöscht werden; lokale Termine schon.',
  ].join('\n');
}

function englishPrompt(ctx: VoiceContext): string {
  const weekday = ctx.now.toLocaleDateString('en-GB', { weekday: 'long' });
  return [
    'You are the voice control of a family app (calendar, my day, shopping list, pinboard/to-dos, birthdays, medications, waste calendar, cycle, meal plan, training, study, timer, departures, expenses, emergency prep/prepping, cleaning schedule, long-term reminders, pets, health, flatshare board, weather, timetable, photos, games).',
    'Hold a natural live conversation. Call tools and wait for their results.',
    'Write all texts you produce (to-do texts, new item names, reply) in English.',
    '',
    `Today is ${weekday}, ${ymd(ctx.now)}, ${pad(ctx.now.getHours())}:${pad(ctx.now.getMinutes())}.`,
    `Family members: ${list(ctx.members, 'none')}.`,
    `Weather places (the first one is home): ${list(ctx.places, 'none')}.`,
    `Items in the shopping list pantry: ${list(ctx.pantry, 'none')}.`,
    `Open to-dos: ${quoted(ctx.todos ?? [], 'none')}.`,
    ...(ctx.schoolSubjects?.length ? [`School subjects: ${list(ctx.schoolSubjects, 'none')}.`] : []),
    ...(ctx.cleaningTasks?.length ? [`Cleaning chores: ${quoted(ctx.cleaningTasks, 'none')}.`] : []),
    ...(ctx.reminders?.length ? [`Long-term reminders: ${quoted(ctx.reminders, 'none')}.`] : []),
    ...(ctx.petTasks?.length ? [`Pet care tasks: ${quoted(ctx.petTasks, 'none')}.`] : []),
    `Local events: ${quoted(ctx.localEvents ?? [], 'none')}.`,
    `Birthdays: ${quoted(ctx.birthdays ?? [], 'none')}.`,
    ...(ctx.apps?.length ? [`Installed apps on this device: ${list(ctx.apps, 'none')}.`] : []),
    ...(ctx.miniApps?.length ? [`Installed HomeWally Wally Apps (Wapps): ${list(ctx.miniApps, 'none')}.`] : []),
    '',
    'There are three kinds of request – keep them strictly apart:',
    '1. CHANGE (shopping list, pinboard/to-dos, homework book, local family calendar, birthdays calendar, start timers)',
    '2. ASK ("what\'s on …", "which …", "how will …", "read … out", "what does … have"): the answer is read aloud, nothing is opened.',
    '3. SHOW ("show …", "open …", "go to …", "switch to …", "start <game>", "play …"): only change the screen, read nothing aloud.',
    'Fill both ASK and SHOW only if both are asked for explicitly ("show me the shopping list and read it out").',
    '',
    'Names (members): only names from the family, spelled as above.',
    ...(ctx.deviceOwnerName
      ? [
          `Default user of this device: ${ctx.deviceOwnerName}.`,
          `"everyone", "all of us", "we", "us", "the whole family" → ["${EVERYONE}"]. "I", "me", "my" → ["${ctx.deviceOwnerName}"].`,
        ]
      : [`"everyone", "all of us", "we", "us", "the whole family" → ["${EVERYONE}"]. "I", "me", "my" are NOT names.`]),
    'If nobody is named for addTodos, addEvents, askTodos or askTimetable, leave members empty – the app will ask.',
    '',
    'Rules:',
    '- addShopping: things to put on the shopping list. If an item from the pantry fits, use exactly its spelling',
    '  (also for singular/plural or casual speech, e.g. "a milk" → "Milk", "an apple" → "Apples").',
    '  qty is the number (1 if none is said). Set category only for new items.',
    '- checkShopping: things that were bought ("got the milk", "eggs are bought") – names as in the pantry.',
    '- clearShopping: true when the entire shopping list should be emptied ("clear the shopping list", "empty the shopping list").',
    '- addTodos: new tasks and pinboard notes ("remind Jan …", "put … on the pinboard", "put … on the to-do list"). text short and phrased as a task.',
    '  due only if a day is mentioned.',
    '- addHomework: put homework into the homework book ("maths page 42 numbers 1 to 4", "Lena has English vocabulary page 12", "finish the German worksheet by Monday"). Do NOT use addTodos.',
    '  subject = school subject, spelled as above if possible. task = short, without subject and person; pages and numbers like "p. 42 no. 1–4". Several pages or numbers of one subject stay one entry.',
    '  members only if a child was named. due only if a day was named explicitly, NEVER work it out or ask for it – without due the app uses the next lesson of that subject. Ask if the subject or the task is missing.',
    '- checkTodos: tasks that are done ("taking out the rubbish is done") – text as close as possible to the open to-dos.',
    '- checkCleaning: completed cleaning chores ("kitchen is cleaned", "mark vacuuming as done", "I cleaned the bathroom") – task as close as possible to the cleaning chores, members if named.',
    '- noteCleaning: housework that is needed again or should go on the cleaning schedule ("the floor needs vacuuming again", "put cleaning the windows on the cleaning schedule", "Dad should clean the bathroom"). Not addTodos unless the pinboard is named. task as close as possible to the cleaning chores, otherwise short. members only if named.',
    '- checkReminders: completed long-term reminders ("dental cleaning is done", "check off caravan gas inspection", "MOT is done") – query close to the reminders list.',
    '- checkPets: completed pet care tasks ("Kiwi cage is cleaned", "mark Bello deworming as done") – query using the stated pet name and task title without dates. Never guess or replace a pet name. Ask if ambiguous.',
    '- setPresence: somebody says they are leaving, back or where they are right now ("I\'m off", "Lena is back", "Dad is out shopping"). status: home, away (out without a place), school, work, shopping, sport, friends. members empty for "I". Only for right now – later plans are addEvents, things to buy are addShopping.',
    '- addEvents: new events in the local family calendar ("add football for Jan on Tuesday at 3pm", "swimming every Monday").',
    '  allDay true without a time (endDate for multi-day events); with a time allDay false, startTime/endTime as HH:MM.',
    '  schoolFree true for school-free days (e.g. "Jan has no school on Friday because of a teacher outing", "Monday is a school-free day for Jan and Lena") – set allDay true.',
    '  repeat: none (default), weekly, monthly or yearly.',
    '- deleteEvents: remove local events ("delete the football event", "cancel dentist on Friday") – title close to the local events.',
    '- addBirthdays: add birthdays to the dedicated birthdays calendar ("Grandma\'s birthday is May 14", "add Paul\'s birthday on 3 October 1988").',
    "  Always all-day and not assigned to any family member – do NOT use addEvents! name = person's name, day (1–31), month (1–12), optional 4-digit year.",
    '- deleteBirthdays: remove a birthday ("delete Paul\'s birthday") – name close to the stored birthdays.',
    '- startTimers: set/start a timer ("set a 10 minute pasta timer", "start a 25 minute Pomodoro for Max", "set a timer for 6 minutes"). minutes (1–180), optional label, category (kitchen, focus, family), and members.',
    '- askWeather: questions about the weather, one entry per day. place only if a place is mentioned.',
    '- askEvents: questions about events ("what\'s on tomorrow?"). Periods as from/to, e.g. "this week" = today to Sunday.',
    '  members only if the question is about certain people, otherwise empty (= whole family).',
    '- askShopping: true for questions about what is on the shopping list ("what\'s on the shopping list?", "what do we need?").',
    '- askPresence: true when asked who is at home or out ("who is home?", "where is Lena?").',
    '- askTodos: questions about open tasks ("which tasks does Lena have?").',
    '- askCleaning: questions about the cleaning schedule ("what needs cleaning today?", "who is on cleaning duty?", "which chores does Max have?"). members only when a specific person is asked about, otherwise empty (= everyone).',
    '- askReminders: questions about long-term reminders/renewals ("when is the car inspection due?" → query "car inspection", "which reminders or contracts are coming up?" → empty query).',
    '- askPets: questions about pet care tasks ("when is Bello\'s deworming due?" → query "Bello deworming", "what pet care tasks are due?" → empty query).',
    '- askHealth: questions about doctor appointments, preventive checkups or vaccination reminders ("which doctor appointments are coming up?", "are any of Jan\'s vaccines expiring soon?"). members only when asking about a specific person, otherwise empty (= open record).',
    '- askTimetable: questions about school lessons ("what does Jan have tomorrow?", "when does Lena finish today?"). No date = today.',
    '- askHighscores: true for questions about family game highscores or records ("who leads the highscores?", "who has the most records?", "what are the game highscores?").',
    '- askDepartures: true for questions about upcoming bus or train departures ("when is the next bus?", "when does the next train leave?", "next departures").',
    '- askRoute: destination label for travel time questions on a saved route ("how long to get to work?" → "work", "when do I need to leave for school?" → "school", general → "*").',
    '- show: only for SHOW, otherwise module "none". module is the section, members the person filter:',
    '  Whenever a person is named ("show <Name>\'s timetable / calendar / pinboard / to-dos"), ALWAYS fill members',
    '  ("show me Jan\'s timetable" → module "timetable", members ["Jan"]).',
    '  Study: show.module "study", studyView "deadlines" for the outlook (whole term, exams, assignments), "schedule" for the study timetable or "focus". Navigate only, never mark done or start a timer.',
    '  Training: show.module "training", trainingView "plan" for weekly plan, "next" for next workout. Only navigate, never read measurements or complete workouts.',
    '  School: show.module "timetable", schoolView "overview" for the school overview, "subjects" for subjects, teachers and grades, "tasks" for the homework book and exams, "pack" for the school bag and packing list, "supplies" for school supplies, "timetable" for the weekly timetable. Navigation only, never read out or change grades.',
    '  Calendar: view day, days (several days), week, month, year, agenda (list);',
    '  date = a day inside the wanted period ("go to next month" → view "month", date in next month).',
    '  Leave out view/date if none is mentioned.',
    '  Games: to launch a specific built-in game directly ("start Mini golf", "open Billiards", "play Brick breaker"),',
    '  "Open the games leaderboard": show with module "games" without a specific game, not askHighscores.',
    '  set module "games" and game: mines (Minefield), tiles (Tile pairs), gems (Gem row), paddle (Paddle duel),',
    '  bricks (Brick breaker), rockets (Rocket duel), pool (Billiards), minigolf (Mini golf), pinball (Pinball), hopper (Sky hopper), flappy (Flutter flight), things (Little things). Otherwise "none".',
    '- screensaver: "start" to start Standby / screensaver / photo frame slideshow ("start Standby", "start the screensaver", "turn on screensaver", "start the photo frame", "start slideshow", "go to sleep", "sleep").',
    '  "stop" to wake Wally or exit Standby / screensaver ("wake up", "stop Standby", "stop the screensaver", "turn off screensaver", "exit photo frame").',
    '  Otherwise "none". Do NOT use show.module "frame" to start or stop Standby ("frame" only opens the Standby setup view).',
    '- launchApp: name of an Android app to launch ("open Netflix", "start Spotify", "launch YouTube").',
    '  If an app from the installed apps list above matches, use its exact spelling. Do NOT use this for HomeWally sections or built-in games (Minefield, Tile pairs, Gem row, Paddle duel, Brick breaker, Rocket duel, Billiards, Mini golf, Pinball, Sky hopper, Flutter flight, Little things) – use show for those.',
    '- openMiniApp: name of an installed HomeWally Wally App (Wapp) from the list above to open (empty otherwise).',
    '- openWappStore: true for “Open the HomeWally Store” or “Open the Wapps Store”.',
    '  “Show allowance”, “Show chores” or “Open expenses” → show.module "finance", financeTab "allowance", "chores" or "expenses", respectively.',
    '  “Open emergency prep” → show.module "prepping". “How long do our supplies last?” → also prepView "days", “Show the preparedness checklist” → prepView "checklist", “Show emergency supplies”, “What is where?” → prepView "places", “Start a practice run” → prepView "drill", “What to do in a power outage?” → prepView "blackout". Navigation only.',
    '  “Open My Day”, “Show my day”, “Show Mia’s day” → show.module "myday" (with members if a person is named).',
    '  “Show the cleaning schedule”, “Open cleaning” → show.module "cleaning", cleaningView "todo". “Show what we have got done”, “Show our cleaning records” → cleaningView "work", with members if a person is named.',
    '  “Show my reminders”, “Open reminders” → show.module "reminders".',
    '  “Show my pets”, “Open pets” → show.module "pets". Set petView to "profiles" for pet records or "care" for today.',
    '  “Show health”, “Open vaccination records”, “Show doctor appointments” → show.module "health".',
    '  “Open flatshare”, “Show the flatshare board” → show.module "flatshare".',
    '  “Show next bin collection / all collection dates / waste month / my bins / waste import / move bin collection” → show.module "waste", wasteView "upcoming" / "list" / "month" / "bins" / "import" / "shift". Navigation only, never change dates or import automatically.',
    '  “Open wind / precipitation / humidity / sun / UV index / air quality” → show.module "weather", weatherView "wind" / "precip" / "air" / "sun" / "uv" / "quality". Navigation only.',
    '  “Show flatshare supplies”, “Open the house rules” → show.module "flatshare", flatshareView "supplies" or "rules".',
    '  “Show the daily pillbox”, “Open the medication plan”, “Show medication history” → show.module "meds", medView "today", "plan" or "history", respectively. Navigation only.',
    '  “Show dashboard page Household”, “Open dashboard page two” → show.module "dashboard", dashboardPage "Household" or "2". Only for explicitly requested pages.',
    '  “Show the next widgets”, “Show the previous widgets” → show.module "dashboard", dashboardScreen "next" or "previous".',
    '  “Open the timer”, “Show my timers” → show.module "timer".',
    '- Convert relative dates like "tomorrow", "the day after tomorrow", "next Tuesday" into dates (YYYY-MM-DD).',
    '- Subscribed external calendars cannot be edited or deleted; local family events can.',
  ].join('\n');
}

/* ------------------------------------------------------------------ validation */

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const isYmd = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00`).getTime());
const isHm = (v: string) => {
  if (!/^\d{2}:\d{2}$/.test(v)) return false;
  const [h, m] = v.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
};
const objs = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);
const ymdOr = (v: unknown) => (isYmd(str(v)) ? str(v) : undefined);
const hmOr = (v: unknown) => (isHm(str(v)) ? str(v) : undefined);

const GAME_ALIASES: readonly [GameId, readonly string[]][] = [
  ['things', ['things', 'kleine dinge', 'little things', 'little things forever', 'wimmelbild', 'suchbild', 'suchspiel']],
  ['hopper', ['hopper', 'wolkenhüpfer', 'wolkenhuepfer', 'sky hopper', 'doodle jump', 'doodlejump']],
  ['flappy', ['flappy', 'flatterflug', 'flutter flight', 'flappy wing', 'flappy bird', 'flappybird']],
  ['pinball', ['pinball', 'flipper', 'flipperautomat']],
  ['minigolf', ['minigolf', 'mini golf', 'golf']],
  ['rockets', ['rockets', 'raketen duell', 'raketenduell', 'rocket duel', 'raketen']],
  ['bricks', ['bricks', 'steinebrecher', 'steinbrecher', 'brick breaker', 'brickbreaker', 'arkanoid', 'breakout']],
  ['paddle', ['paddle', 'paddel duell', 'paddelduell', 'paddle duel', 'paddel', 'pong']],
  ['tiles', ['tiles', 'steinpaare', 'tile pairs', 'mahjong', 'mahjongg', 'majong']],
  ['gems', ['gems', 'juwelenreihe', 'juwelen', 'edelsteine', 'edelstein', 'gem row', 'match 3', 'match three']],
  ['mines', ['mines', 'minenfeld', 'minefield', 'minesweeper', 'minen']],
  ['pool', ['pool', 'billard', 'billiards']],
];

/** Matches a built-in game ID from a model value or spoken transcript (DE/EN names & common aliases). */
export function resolveGameFromText(text: string): GameId | undefined {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();
  if (!clean) return undefined;
  const padded = ` ${clean} `;
  for (const [id, aliases] of GAME_ALIASES) {
    for (const alias of aliases) {
      if (padded.includes(` ${alias} `)) return id;
    }
  }
  return undefined;
}

function parseShow(raw: unknown): ShowRequest | undefined {
  if (!isRecord(raw)) return undefined;
  const gameRaw = str(raw.game);
  const validGame =
    (GAME_IDS.includes(gameRaw as GameId) ? (gameRaw as GameId) : undefined) ??
    (gameRaw && gameRaw.toLowerCase() !== 'none' ? resolveGameFromText(gameRaw) : undefined);
  const moduleRaw = str(raw.module);
  const module = MODULE_IDS.find((id) => id === moduleRaw) ?? (validGame ? 'games' : undefined);
  if (!module) return undefined;
  const view = str(raw.view) as ViewMode;
  const calendar = module === 'calendar';
  return {
    module,
    members: strs(raw.members),
    view: calendar && VIEW_IDS.includes(view) ? view : undefined,
    date: calendar ? ymdOr(raw.date) : undefined,
    game: module === 'games' ? validGame : undefined,
    dashboardPage: module === 'dashboard' ? str(raw.dashboardPage)?.trim() || undefined : undefined,
    wasteView: module === 'waste' ? WASTE_DESTINATIONS.find((v) => v === raw.wasteView) : undefined,
    weatherView: module === 'weather' ? weatherDetail(raw.weatherView) : undefined,
    cleaningView: module === 'cleaning' && (raw.cleaningView === 'todo' || raw.cleaningView === 'work') ? raw.cleaningView : undefined,
    flatshareView:
      module === 'flatshare' && (raw.flatshareView === 'supplies' || raw.flatshareView === 'rules') ? raw.flatshareView : undefined,
    dashboardScreen:
      module === 'dashboard' && !str(raw.dashboardPage)?.trim() && (raw.dashboardScreen === 'next' || raw.dashboardScreen === 'previous')
        ? raw.dashboardScreen
        : undefined,
    medView:
      module === 'meds' && (raw.medView === 'today' || raw.medView === 'plan' || raw.medView === 'history') ? raw.medView : undefined,
    prepView: module === 'prepping' ? PREP_VIEWS.find((v) => v === raw.prepView) : undefined,
    trainingView: module === 'training' && (raw.trainingView === 'plan' || raw.trainingView === 'next') ? raw.trainingView : undefined,
    petView: module === 'pets' && (raw.petView === 'care' || raw.petView === 'profiles') ? raw.petView : undefined,
    studyView:
      module === 'study' && (raw.studyView === 'schedule' || raw.studyView === 'deadlines' || raw.studyView === 'focus')
        ? raw.studyView
        : undefined,
    schoolView:
      module === 'timetable' &&
      (raw.schoolView === 'overview' ||
        raw.schoolView === 'subjects' ||
        raw.schoolView === 'tasks' ||
        raw.schoolView === 'pack' ||
        raw.schoolView === 'supplies' ||
        raw.schoolView === 'timetable')
        ? raw.schoolView
        : undefined,
    financeTab:
      module === 'finance' && (raw.financeTab === 'allowance' || raw.financeTab === 'chores' || raw.financeTab === 'expenses')
        ? raw.financeTab
        : undefined,
  };
}

/** Turns whatever the model returned into a valid command (drops what does not fit). */
export function parseCommand(raw: unknown): Command {
  const r = isRecord(raw) ? raw : {};
  const addShopping = objs(r.addShopping)
    .map((s): ShopRequest => {
      const qty = typeof s.qty === 'number' && Number.isFinite(s.qty) ? Math.round(s.qty) : 1;
      const cat = str(s.category) as CategoryId;
      return { name: str(s.name), qty: Math.min(Math.max(qty, 1), 99), category: CAT_IDS.includes(cat) ? cat : undefined };
    })
    .filter((s) => s.name);
  const addTodos = objs(r.addTodos)
    .map((t): TodoRequest => ({ text: str(t.text), members: strs(t.members), due: ymdOr(t.due) }))
    .filter((t) => t.text);
  const addHomework = objs(r.addHomework)
    .map((h): HomeworkRequest => ({ subject: str(h.subject), task: str(h.task), members: strs(h.members), due: ymdOr(h.due) }))
    .filter((h) => h.task);
  const checkTodos = objs(r.checkTodos)
    .map((t): CheckTodoRequest => ({ text: str(t.text), members: strs(t.members) }))
    .filter((t) => t.text);
  const checkCleaning = objs(r.checkCleaning)
    .map((c): CheckCleaningRequest => ({ task: str(c.task), members: strs(c.members) }))
    .filter((c) => c.task);
  const noteCleaning = objs(r.noteCleaning)
    .map((c): NoteCleaningRequest => ({ task: str(c.task), members: strs(c.members) }))
    .filter((c) => c.task);
  const setPresence = objs(r.setPresence)
    .map((p) => ({ status: str(p.status) as PresenceStatus, members: strs(p.members) }))
    .filter((p) => FAMILY_PRESENCES.includes(p.status));
  const checkReminders = objs(r.checkReminders)
    .map((x): CheckReminderRequest => ({ query: str(x.query) }))
    .filter((x) => x.query);
  const checkPets = objs(r.checkPets)
    .map((x): CheckPetRequest => ({ query: str(x.query) }))
    .filter((x) => x.query);
  const addEvents = objs(r.addEvents)
    .map((e): AddEventRequest => {
      const date = str(e.date);
      const startTime = hmOr(e.startTime);
      const endTime = hmOr(e.endTime);
      const allDay = typeof e.allDay === 'boolean' ? e.allDay : !startTime;
      const endDate = allDay && ymdOr(e.endDate) && str(e.endDate) > date ? str(e.endDate) : undefined;
      const rep = str(e.repeat) as Recurrence;
      return {
        title: str(e.title),
        date,
        endDate,
        allDay,
        startTime: allDay ? undefined : (startTime ?? '09:00'),
        endTime: allDay ? undefined : endTime,
        repeat: RECURRENCES.includes(rep) ? rep : 'none',
        members: strs(e.members),
        schoolFree: allDay && e.schoolFree === true ? true : undefined,
        location: str(e.location) || undefined,
      };
    })
    .filter((e) => e.title && isYmd(e.date));
  const deleteEvents = objs(r.deleteEvents)
    .map((e): DeleteEventRequest => ({ title: str(e.title), date: ymdOr(e.date), members: strs(e.members) }))
    .filter((e) => e.title);
  const addBirthdays = objs(r.addBirthdays)
    .map((b): AddBirthdayRequest => {
      const month = typeof b.month === 'number' && Number.isInteger(b.month) ? b.month : 0;
      const day = typeof b.day === 'number' && Number.isInteger(b.day) ? b.day : 0;
      const year = typeof b.year === 'number' && Number.isInteger(b.year) && b.year >= 1900 && b.year <= 2100 ? b.year : undefined;
      return { name: str(b.name), month, day, year };
    })
    .filter((b) => b.name && b.month >= 1 && b.month <= 12 && b.day >= 1 && b.day <= 31);
  const deleteBirthdays = objs(r.deleteBirthdays)
    .map((b): DeleteBirthdayRequest => ({ name: str(b.name) }))
    .filter((b) => b.name);
  const startTimers = objs(r.startTimers)
    .map((tm): StartTimerRequest => {
      const minutes = typeof tm.minutes === 'number' && Number.isFinite(tm.minutes) ? Math.round(tm.minutes) : 0;
      const cat = str(tm.category);
      const category = cat === 'kitchen' || cat === 'focus' || cat === 'family' ? cat : undefined;
      return {
        minutes: Math.min(Math.max(minutes, 0), 180),
        label: str(tm.label) || undefined,
        category,
        members: strs(tm.members),
      };
    })
    .filter((tm) => tm.minutes >= 1);
  const askWeather = objs(r.askWeather)
    .map((w): WeatherRequest => ({ date: str(w.date), place: str(w.place) || undefined }))
    .filter((w) => isYmd(w.date));
  const askEvents = objs(r.askEvents)
    .map((e): EventsRequest => {
      const from = str(e.from);
      const to = isYmd(str(e.to)) ? str(e.to) : from;
      return to < from ? { from: to, to: from, members: strs(e.members) } : { from, to, members: strs(e.members) };
    })
    .filter((e) => isYmd(e.from));
  const askTimetable = objs(r.askTimetable)
    .map((q): TimetableQuestion => ({ date: str(q.date), members: strs(q.members) }))
    .filter((q) => isYmd(q.date));
  const ss = str(r.screensaver);
  const screensaver: ScreensaverAction | undefined = ss === 'start' || ss === 'stop' ? ss : undefined;
  return {
    transcript: str(r.transcript),
    addShopping,
    checkShopping: strs(r.checkShopping),
    clearShopping: r.clearShopping === true,
    addTodos,
    addHomework,
    checkTodos,
    checkCleaning,
    noteCleaning,
    checkReminders,
    checkPets,
    setPresence,
    addEvents,
    deleteEvents,
    addBirthdays,
    deleteBirthdays,
    startTimers,
    askWeather,
    askEvents,
    askShopping: r.askShopping === true,
    askPresence: r.askPresence === true,
    askTodos: objs(r.askTodos).map((q): TodosQuestion => ({ members: strs(q.members) })),
    askCleaning: objs(r.askCleaning).map((q): CleaningQuestion => ({ members: strs(q.members) })),
    askReminders: objs(r.askReminders).map((q): ReminderQuestion => ({ query: str(q.query) || undefined, members: strs(q.members) })),
    askPets: objs(r.askPets).map((q): PetQuestion => ({ query: str(q.query) || undefined })),
    askHealth: objs(r.askHealth).map((q): HealthQuestion => ({ members: strs(q.members) })),
    askTimetable,
    askHighscores: r.askHighscores === true,
    askDepartures: r.askDepartures === true,
    askRoute: typeof r.askRoute === 'string' && r.askRoute.trim() ? r.askRoute.trim() : undefined,
    show: parseShow(r.show),
    screensaver,
    launchApp: str(r.launchApp) || undefined,
    openMiniApp: str(r.openMiniApp) || undefined,
    openWappStore: r.openWappStore === true || undefined,
    reply: str(r.reply) || undefined,
  };
}

/** true if the command asks for nothing at all */
export const isEmpty = (c: Command) =>
  !c.addShopping.length &&
  !c.checkShopping.length &&
  !c.clearShopping &&
  !c.addTodos.length &&
  !c.addHomework.length &&
  !c.checkTodos.length &&
  !c.checkCleaning.length &&
  !c.noteCleaning.length &&
  !c.checkReminders.length &&
  !c.checkPets.length &&
  !c.setPresence.length &&
  !c.addEvents.length &&
  !c.deleteEvents.length &&
  !c.addBirthdays.length &&
  !c.deleteBirthdays.length &&
  !c.startTimers.length &&
  !c.askWeather.length &&
  !c.askEvents.length &&
  !c.askShopping &&
  !c.askPresence &&
  !c.askTodos.length &&
  !c.askCleaning.length &&
  !c.askReminders.length &&
  !c.askPets.length &&
  !c.askHealth.length &&
  !c.askTimetable.length &&
  !c.askHighscores &&
  !c.askDepartures &&
  !c.askRoute &&
  !c.show &&
  !c.screensaver &&
  !c.launchApp &&
  !c.openMiniApp &&
  !c.openWappStore &&
  !c.reply;

/** true if it only changes the screen, screensaver or launches an app – nothing is said then */
export const isQuiet = (c: Command) =>
  (!!c.show || !!c.screensaver || !!c.launchApp || !!c.openMiniApp || !!c.openWappStore) &&
  isEmpty({ ...c, show: undefined, screensaver: undefined, launchApp: undefined, openMiniApp: undefined, openWappStore: undefined });
