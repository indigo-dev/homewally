import { t } from '../../src/i18n';
import { type Id, type Row, type Person, day, time, money, phrase as p } from './model';

export function groups() {
  return [
    [p('Familie', 'Family'), ['myday', 'todos', 'birthdays', 'finance', 'health', 'games']],
    [
      p('Zuhause', 'Home'),
      ['shopping', 'meds', 'waste', 'cycle', 'meals', 'prepping', 'cleaning', 'reminders', 'pets', 'flatshare', 'frame'],
    ],
    [p('Lernen & Fokus', 'Learning & focus'), ['timetable', 'training', 'study', 'timer']],
    [p('Werkzeuge', 'Tools'), ['departures', 'weather', 'apps']],
  ] as [string, Id[]][];
}

export const tabs = () => [p('Aufgaben', 'Tasks'), p('Routinen', 'Routines'), p('Checklisten', 'Checklists')];
export const checklistName = () => p('Packliste fürs Wochenende', 'Weekend packing list');

function item(label: string, meta = '', owner?: Person, picture?: string): Row {
  return { label, meta, owner, picture };
}

export function lists(tab: number) {
  const today = t('common.today'),
    tomorrow = t('common.tomorrow');
  const friday = day(2, { weekday: 'long' });
  const todos = [
    [
      item(p('Blumen gießen', 'Water the plants'), time(15, 30), 'Mia', '1f337'),
      item(p('Mit Bruno rausgehen', 'Walk Bruno'), time(16), 'Finn', '1f436'),
      item(p('Wäsche aufhängen', 'Hang up the laundry'), time(17, 30), 'Ben', '1f9fa'),
      item(p('Abendessen vorbereiten', 'Prepare dinner'), time(18), 'Lina', '1f35d'),
      item(p('Papiermüll rausbringen', 'Take out the recycling'), p('Abends', 'Evening'), 'Ben', '1f5d1'),
      item(p('Brot holen', 'Pick up bread'), time(8), 'Mia', '1f956'),
      item(p('Katze füttern', 'Feed the cat'), time(9), 'Lina', '1f431'),
    ],
    [
      item(p('Frühstück vorbereiten', 'Prepare breakfast'), p('Jeden Morgen', 'Every morning'), 'Ben', '1f950'),
      item(p('Trinkflasche auffüllen', 'Fill water bottle'), p('An Schultagen', 'School days'), 'Lina', '1f4a7'),
      item(p('Futternapf reinigen', 'Wash the dog bowl'), p('Jeden Abend', 'Every evening'), 'Finn', '1f436'),
      item(p('Bad aufräumen', 'Tidy the bathroom'), p('Jeden Abend', 'Every evening'), 'Mia', '1f9fc'),
    ],
    [
      item(p('Zahnbürsten', 'Toothbrushes'), p('Kulturbeutel', 'Wash bag'), 'Lina', '1faa5'),
      item(p('Proviant einpacken', 'Pack snacks'), p('Kühltasche', 'Cool bag'), 'Ben', '1f96a'),
      item(p('Medikamente', 'Medication'), p('Handgepäck', 'Hand luggage'), 'Mia', '1f48a'),
      item(p('Brunos Decke', 'Bruno’s blanket'), p('Kofferraum', 'Boot'), 'Finn', '1f436'),
    ],
  ][tab];
  return {
    myday: {
      heading: today,
      action: p('Aufgabe', 'Task'),
      rows: todos,
      side: p('Morgen', 'Tomorrow'),
      next: [
        item(p('Muffins backen', 'Bake muffins'), tomorrow, 'Lina'),
        item(p('Fahrrad zur Werkstatt', 'Take bike to the shop'), friday, 'Ben'),
      ],
    },
    todos: {
      heading: [today, p('Täglich', 'Daily'), checklistName()][tab],
      action: [p('Aufgabe', 'Task'), p('Routine', 'Routine'), p('Eintrag', 'Item')][tab],
      rows: todos,
      side: p('Demnächst', 'Coming up'),
      next: [
        item(p('Muffins backen', 'Bake muffins'), tomorrow, 'Lina'),
        item(p('Fahrrad zur Werkstatt', 'Take bike to the shop'), friday, 'Ben'),
        item(p('Geschenk besorgen', 'Pick up a gift'), day(3, { weekday: 'long' }), 'Mia'),
      ],
    },
    shopping: {
      heading: p('Einkaufsliste', 'Shopping list'),
      action: p('Artikel', 'Item'),
      rows: [
        item(p('Äpfel', 'Apples'), '1 kg', undefined, '1f34e'),
        item(p('Brokkoli', 'Broccoli'), '500 g', undefined, '1f966'),
        item(p('Milch', 'Milk'), '2 l', undefined, '1f95b'),
        item(p('Eier', 'Eggs'), '6', undefined, '1f95a'),
        item('Baguette', '1', undefined, '1f956'),
      ],
      side: p('Im Vorrat', 'In stock'),
      next: [
        item(p('Käse', 'Cheese'), '200 g', undefined, '1f9c0'),
        item(p('Butter', 'Butter'), '250 g', undefined, '1f9c8'),
        item(p('Suppengemüse', 'Soup vegetables'), '500 g', undefined, '1f955'),
      ],
    },
    meds: {
      heading: p('Einnahmen heute', 'Today’s medication'),
      action: p('Medikament', 'Medication'),
      rows: [
        item(p('Augentropfen', 'Eye drops'), time(15), 'Finn', '1f4a7'),
        item(p('Allergietablette', 'Allergy tablet'), time(18), 'Mia', '1f48a'),
        item(p('Augentropfen', 'Eye drops'), time(20), 'Finn', '1f4a7'),
      ],
      side: p('Hausapotheke', 'Medicine cabinet'),
      next: [
        item(p('Augentropfen', 'Eye drops'), p('Nachkaufen', 'Restock'), 'Finn'),
        item(p('Allergietabletten', 'Allergy tablets'), p('12 Stück', '12 left'), 'Mia'),
      ],
    },
    reminders: {
      heading: p('Diesen Monat', 'This month'),
      action: p('Erinnerung', 'Reminder'),
      rows: [
        item(p('Auto zur Inspektion', 'Car service'), tomorrow, 'Mia'),
        item(p('Reisepass verlängern', 'Renew passport'), day(6), 'Ben'),
        item(p('Heizung warten lassen', 'Book boiler service'), day(8), 'Mia'),
      ],
      side: p('Später', 'Later'),
      next: [
        item(p('Haftpflicht prüfen', 'Review insurance'), day(23), 'Ben'),
        item(p('Reitpass erneuern', 'Renew riding pass'), day(35), 'Lina'),
      ],
    },
    prepping: {
      heading: p('Vorräte prüfen', 'Check supplies'),
      action: p('Vorrat', 'Supply'),
      rows: [
        item(p('Trinkwasser', 'Drinking water'), '12 l', undefined, '1f4a7'),
        item(p('Bohnen', 'Beans'), '4 × 400 g', undefined, '1f96b'),
        item(p('Batterien', 'Batteries'), '8 × AA', undefined, '1f50b'),
      ],
      side: p('Notfallplan', 'Emergency plan'),
      next: [
        item(p('Treffpunkt', 'Meeting point'), p('Schulhof', 'School yard')),
        item(p('Notfallordner', 'Emergency documents'), p('Im Flur', 'In the hall')),
      ],
    },
  };
}

export function week(id: Id) {
  const dinners = [
    p('Pasta', 'Pasta'),
    p('Eintopf', 'Stew'),
    'Pizza',
    p('Salat', 'Salad'),
    'Curry',
    p('Wraps', 'Wraps'),
    p('Suppe', 'Soup'),
  ];
  const chores = [
    p('Böden', 'Floors'),
    p('Küche', 'Kitchen'),
    p('Bad', 'Bathroom'),
    p('Fenster', 'Windows'),
    p('Wäsche', 'Laundry'),
    p('Flur', 'Hallway'),
    p('Pflanzen', 'Plants'),
  ];
  const subjects = [
    p('Mathe', 'Maths'),
    p('Deutsch', 'German'),
    p('Sport', 'PE'),
    p('Kunst', 'Art'),
    p('Englisch', 'English'),
    p('Biologie', 'Biology'),
    p('Musik', 'Music'),
  ];
  const courses = [p('Entwurf', 'Design'), p('Statik', 'Statics'), 'CAD', p('Seminar', 'Seminar'), p('Modellbau', 'Models')];
  return Array.from({ length: 7 }, (_, i): Row[] => {
    switch (id) {
      case 'meals':
        return [item(dinners[i], time(18), undefined, ['1f35d', '1f372', '1f355', '1f96c', '1f35a', '1f32f', '1f963'][i])];
      case 'cleaning':
        return [
          item(
            chores[i],
            i < 5 ? time(17) : time(11),
            (['Mia', 'Ben', 'Finn', 'Lina'] as Person[])[i % 4],
            ['1f9fd', '1f9fc', '1f9f4', '1fae7', '1f9fa', '1f9fd', '1f33f'][i],
          ),
        ];
      case 'study':
        return i < 5 ? [item(courses[i], time(9), 'Ben'), item(p('Fokuszeit', 'Focus time'), time(14), 'Ben')] : [];
      default:
        return i < 5 ? Array.from({ length: 4 }, (_, j) => item(subjects[(i * 3 + j) % 7], time(8 + j), j % 2 ? 'Finn' : 'Lina')) : [];
    }
  });
}

export function highlights() {
  return {
    birthdays: {
      label: p('Nächster Geburtstag', 'Next birthday'),
      rows: [
        item(p('Wird 11', 'Turns 11'), day(3), 'Finn', '1f9c1'),
        item(p('Wird 39', 'Turns 39'), day(40), 'Mia', '1f381'),
        item(p('Wird 14', 'Turns 14'), day(82), 'Lina', '1f9c1'),
        item(p('Wird 40', 'Turns 40'), day(116), 'Ben', '1f381'),
      ],
      side: p('Geschenkideen', 'Gift ideas'),
      next: [
        item('Skateboard', p('Sportladen', 'Sports shop'), 'Finn'),
        item(p('Konzertkarten', 'Concert tickets'), p('Im August', 'In August'), 'Mia'),
      ],
    },
    waste: {
      label: p('Nächste Abholung', 'Next collection'),
      rows: [
        item(p('Papiertonne', 'Paper bin'), t('common.tomorrow') + ' · ' + time(7), undefined, '1f5d1'),
        item(p('Biomüll', 'Organic waste'), day(6)),
        item(p('Restmüll', 'General waste'), day(9)),
        item(p('Verpackungen', 'Packaging'), day(11)),
      ],
      side: p('Herausstellen', 'Put out'),
      next: [
        item(p('Papiertonne', 'Paper bin'), t('common.today') + ' · ' + time(19)),
        item(p('Biotonne', 'Organic waste'), day(5) + ' · ' + time(19)),
      ],
    },
    finance: {
      label: p('Letzte Ausgabe', 'Latest expense'),
      rows: [
        item(money(46.8), p('Wocheneinkauf', 'Groceries'), 'Mia', '1f6d2'),
        item(money(8.5), p('Bäckerei', 'Bakery'), 'Ben', '1f950'),
        item(money(12), p('Buch', 'Book'), 'Lina'),
        item(money(5), p('Eisdiele', 'Ice cream'), 'Finn', '1f366'),
      ],
      side: p('Taschengeld', 'Pocket money'),
      next: [item(money(15), p('Monatlich', 'Monthly'), 'Lina'), item(money(3), p('Bonus fürs Autowaschen', 'Car wash bonus'), 'Finn')],
    },
    training: {
      label: p('Nächstes Training', 'Next workout'),
      rows: [
        item(p('Laufen', 'Running'), time(17) + ' · 5 km', 'Mia'),
        item('Yoga', day(1) + ' · 30 min', 'Ben'),
        item(p('Schwimmen', 'Swimming'), day(2), 'Mia'),
      ],
      side: p('Letzte Aktivitäten', 'Recent activities'),
      next: [item(p('Wanderung', 'Hike'), '8 km', 'Ben'), item(p('Laufen', 'Running'), '4 km', 'Mia')],
    },
    timer: {
      label: p('Nächster Timer', 'Next timer'),
      rows: [
        item('04:32', p('Nudeln', 'Pasta'), 'Ben', '1f35d'),
        item('12:04', p('Lesezeit', 'Reading'), 'Finn'),
        item('24:08', p('Fokus', 'Focus'), 'Lina'),
      ],
      side: p('Vorlagen', 'Presets'),
      next: [
        item(p('Tee', 'Tea'), '03:00', undefined, '1f375'),
        item('Pomodoro', '25:00'),
        item(p('Waschmaschine', 'Washing machine'), '60:00', undefined, '1f9fa'),
      ],
    },
    departures: {
      label: p('Hauptbahnhof · Gleis 4', 'Central station · Platform 4'),
      rows: [item('14:36', 'S1 · Flughafen'), item('14:44', 'RE 3 · Hamburg'), item('14:51', 'S2 · Altona')],
      side: p('Verbindungen', 'Routes'),
      next: [item(p('Zur Schule', 'To school'), '21 min · S1'), item(p('Ins Büro', 'To work'), '34 min · RE 3')],
    },
    weather: {
      label: p('Hamburg · Jetzt', 'Hamburg · Now'),
      rows: [
        item('22°', p('Leicht bewölkt', 'Partly cloudy'), undefined, 'partly-cloudy-day'),
        item('23°', time(15), undefined, 'clear-day'),
        item('21°', time(18), undefined, 'partly-cloudy-day'),
        item('17°', time(21), undefined, 'overcast'),
      ],
      side: p('Vorhersage', 'Forecast'),
      next: [
        item('18° – 24°', day(1, { weekday: 'long' }), undefined, 'clear-day'),
        item('16° – 21°', day(2, { weekday: 'long' }), undefined, 'rain'),
        item('15° – 20°', day(3, { weekday: 'long' }), undefined, 'overcast'),
      ],
    },
    frame: {
      label: p('Vorschau', 'Preview'),
      rows: [item(time(14, 32), day(0))],
      side: p('Standby', 'Standby'),
      next: [
        item(p('Bilderrahmen mit Uhr', 'Photos with clock'), p('Familienalbum', 'Family album')),
        item(p('Automatischer Start', 'Automatic start'), p('Nach 10 Minuten', 'After 10 minutes')),
      ],
    },
  };
}

export function tiles() {
  return {
    games: [
      item('Minigolf', p('3 Bahnen', '3 holes')),
      item(p('Paare', 'Pairs'), p('6 Paare', '6 pairs')),
      item('Pinball', p('Stufe 1', 'Level 1')),
      item(p('Edelsteine', 'Gems'), p('Stufe 1', 'Level 1')),
      item(p('Billard', 'Pool'), p('6 Kugeln', '6 balls')),
      item(p('Minenfeld', 'Minefield'), p('Leicht', 'Easy')),
    ],
    apps: [
      item(p('Kamera', 'Camera'), p('Fotos', 'Photos')),
      item(p('Karten', 'Maps'), 'GPS'),
      item(p('Uhr', 'Clock'), p('Wecker', 'Alarm')),
      item(p('Musik', 'Music'), 'Audio'),
      item(p('Fotos', 'Photos'), p('Galerie', 'Gallery')),
      item(p('Rechner', 'Calculator'), p('Werkzeuge', 'Tools')),
    ],
    flatshare: [
      item(p('Bin da', 'At home'), p('Koche heute!', 'Cooking tonight!'), 'Ben'),
      item(p('Unterwegs', 'Out'), p('Zurück um 18 Uhr', 'Back at six'), 'Mia'),
      item(p('Bin da', 'At home'), p('Bitte leise', 'Quiet please'), 'Lina'),
      item(p('Unterwegs', 'Out'), p('Beim Training', 'At training'), 'Finn'),
    ],
  };
}
