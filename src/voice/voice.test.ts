import { describe, expect, it, vi } from 'vitest';
import { reviewReminderCommand } from './reminderDraft';
import { buildPrompt, ACTION_ARGUMENTS, EVERYONE, isEmpty, isQuiet, parseCommand, resolveGameFromText, type Command } from './command';
import {
  applyCommand,
  fillWho,
  findInstalledApp,
  findItem,
  findMembers,
  healthVoiceMember,
  findTodo,
  joinAnd,
  missingWho,
  resolveShowMembers,
  whoOf,
  type ApplyDeps,
} from './apply';
import { activeApiKey, isVoiceConfigured } from './settings';
import { onCalendarRequest, requestCalendar } from '../lib/calendarNav';
import { onTimetableRequest, requestTimetable } from '../lib/timetableNav';
import { onGameRequest, requestGame } from '../lib/gamesNav';
import { GAME_IDS } from '../games/store';
import { BUILTIN, type ListEntry, type ShopItem } from '../lib/shopping';
import type { PinboardNote as Todo } from '../lib/pinboard';
import type { Member } from '../types';

it('routes each weather detail once before or after loading and ignores unrelated views', async () => {
  const { WEATHER_DETAILS, onWeatherDetailRequest, requestWeatherDetail } = await import('../lib/weatherNav');
  const received: string[] = [];
  requestWeatherDetail('wind');
  const stop = onWeatherDetailRequest((view) => received.push(view));
  for (const weatherView of WEATHER_DETAILS) {
    const view = parseCommand({ show: { module: 'weather', weatherView } }).show?.weatherView;
    expect(view).toBe(weatherView);
    if (view && view !== 'wind') requestWeatherDetail(view);
  }
  stop();
  onWeatherDetailRequest((view) => received.push(view))();
  expect(received).toEqual(WEATHER_DETAILS);
  expect(parseCommand({ show: { module: 'timer', weatherView: 'uv' } }).show?.weatherView).toBeUndefined();
  expect(parseCommand({ show: { module: 'weather', weatherView: 'storm' } }).show?.weatherView).toBeUndefined();
});

it('routes waste navigation once, including before lazy mount, without applying changes', async () => {
  const { WASTE_DESTINATIONS, onWasteRequest, requestWasteView } = await import('../lib/wasteNav');
  const got: string[] = [];
  requestWasteView('upcoming');
  const stop = onWasteRequest((v) => got.push(v));
  for (const wasteView of WASTE_DESTINATIONS) {
    const parsed = parseCommand({ show: { module: 'waste', wasteView } }).show;
    expect(parsed?.wasteView).toBe(wasteView);
    if (wasteView !== 'upcoming') requestWasteView(wasteView);
  }
  stop();
  onWasteRequest((v) => got.push(v))();
  expect(got).toEqual(WASTE_DESTINATIONS);
  expect(parseCommand({ show: { module: 'timer', wasteView: 'month' } }).show?.wasteView).toBeUndefined();
  expect(parseCommand({ show: { module: 'waste', wasteView: 'delete' } }).show?.wasteView).toBeUndefined();
});

const member = (id: string, name: string): Member => ({ id, name, color: '#000', avatar: { type: 'initials' } });
const todo = (id: string, text: string, memberIds: string[], done = false): Todo => ({ id, text, memberIds, done, createdAt: 0 });
const cmd = (patch: Partial<Command>): Command => ({ ...parseCommand({ transcript: 'x' }), ...patch });

describe('parseCommand', () => {
  it('keeps valid parts and drops broken ones', () => {
    const c = parseCommand({
      transcript: ' Pack drei Äpfel drauf ',
      addShopping: [{ name: 'Äpfel', qty: 3 }, { name: '', qty: 1 }, { name: 'Milch' }, { name: 'X', qty: 500, category: 'nope' }],
      checkShopping: ['Eier', '', 3],
      addTodos: [
        { text: 'Altpapier', members: ['Anna', 7], due: '2026-11-27' },
        { text: 'Müll', due: 'morgen' },
      ],
      checkTodos: [{ text: 'Müll' }, { text: '' }],
      askWeather: [{ date: '2026-11-23' }, { date: 'tomorrow' }],
      askEvents: [{ from: '2026-11-29', to: '2026-11-23' }],
      askShopping: true,
      askTodos: [{ members: ['Jan'] }, {}],
      askTimetable: [{ date: '2026-11-25', members: ['Jan'] }, { date: 'x' }],
      show: { module: 'none' },
    });
    expect(c.transcript).toBe('Pack drei Äpfel drauf');
    expect(c.addShopping).toEqual([
      { name: 'Äpfel', qty: 3, category: undefined },
      { name: 'Milch', qty: 1, category: undefined },
      { name: 'X', qty: 99, category: undefined },
    ]);
    expect(c.checkShopping).toEqual(['Eier']);
    expect(c.addTodos).toEqual([
      { text: 'Altpapier', members: ['Anna'], due: '2026-11-27' },
      { text: 'Müll', members: [], due: undefined },
    ]);
    expect(c.checkTodos).toEqual([{ text: 'Müll', members: [] }]);
    expect(c.askWeather).toHaveLength(1);
    expect(c.askEvents[0]).toMatchObject({ from: '2026-11-23', to: '2026-11-29' });
    expect(c.askShopping).toBe(true);
    expect(c.askTodos).toEqual([{ members: ['Jan'] }, { members: [] }]);
    expect(c.askTimetable).toEqual([{ date: '2026-11-25', members: ['Jan'] }]);
    expect(c.show).toBeUndefined();
  });

  it('survives garbage', () => {
    const c = parseCommand('nonsense');
    expect(c.transcript).toBe('');
    expect(isEmpty(c)).toBe(true);
    expect(parseCommand({ askShopping: 'yes' }).askShopping).toBe(false);
  });

  it('keeps calendar view and date only for the calendar', () => {
    expect(parseCommand({ show: { module: 'calendar', view: 'week', date: '2026-12-01', members: ['Jan', ''] } }).show).toEqual({
      module: 'calendar',
      members: ['Jan'],
      view: 'week',
      date: '2026-12-01',
    });
    expect(parseCommand({ show: { module: 'calendar', view: 'decade', date: 'soon' } }).show).toEqual({
      module: 'calendar',
      members: [],
      view: undefined,
      date: undefined,
    });
    expect(parseCommand({ show: { module: 'timetable', view: 'week', members: ['Jan'] } }).show).toEqual({
      module: 'timetable',
      members: ['Jan'],
      view: undefined,
      date: undefined,
    });
  });

  it('knows when a command only switches the screen or screensaver', () => {
    const show = { module: 'shopping' as const, members: [] };
    expect(isQuiet(cmd({ show }))).toBe(true);
    expect(isQuiet(cmd({ show, askShopping: true }))).toBe(false);
    expect(isQuiet(cmd({ askShopping: true }))).toBe(false);
    expect(isQuiet(cmd({ screensaver: 'start' }))).toBe(true);
    expect(isQuiet(cmd({ screensaver: 'stop' }))).toBe(true);
    expect(isQuiet(cmd({ screensaver: 'start', askShopping: true }))).toBe(false);
  });

  it('parses screensaver start/stop commands and ignores invalid values', () => {
    const start = parseCommand({ transcript: 'Starte den Bildschirmschoner', screensaver: 'start' });
    expect(start.screensaver).toBe('start');
    expect(isEmpty(start)).toBe(false);

    const stop = parseCommand({ transcript: 'Wach auf', screensaver: 'stop' });
    expect(stop.screensaver).toBe('stop');
    expect(isEmpty(stop)).toBe(false);

    expect(parseCommand({ transcript: 'x', screensaver: 'none' }).screensaver).toBeUndefined();
    expect(parseCommand({ transcript: 'x', screensaver: 'pause' }).screensaver).toBeUndefined();
  });

  it('documents screensaver start and wake commands in both German and English prompts', () => {
    const ctx = { now: new Date(2026, 10, 29, 10, 0), members: ['Jan'], places: ['Berlin'], pantry: [] };
    const de = buildPrompt(ctx, 'de');
    const en = buildPrompt(ctx, 'en');
    expect(de).toContain('screensaver');
    expect(de).toContain('schlaf ein');
    expect(de).toContain('wach auf');
    expect(en).toContain('screensaver');
    expect(en).toContain('go to sleep');
    expect(en).toContain('wake up');
  });

  it('parses launchApp commands and includes installed apps in prompts when provided', () => {
    const c = parseCommand({ transcript: 'Starte Netflix', launchApp: ' Netflix ' });
    expect(c.launchApp).toBe('Netflix');
    expect(isEmpty(c)).toBe(false);
    expect(isQuiet(c)).toBe(true);
    expect(parseCommand({ transcript: 'x', launchApp: '   ' }).launchApp).toBeUndefined();

    const ctx = {
      now: new Date(2026, 10, 29, 10, 0),
      members: ['Jan'],
      places: ['Berlin'],
      pantry: [],
      apps: ['Netflix', 'Spotify'],
    };
    expect(buildPrompt(ctx, 'de')).toContain('Installierte Apps auf diesem Gerät: Netflix, Spotify.');
    expect(buildPrompt(ctx, 'en')).toContain('Installed apps on this device: Netflix, Spotify.');
  });

  it('parses askHighscores and documents it in both German and English prompts', () => {
    const c = parseCommand({ transcript: 'Wer führt bei den Spielen?', askHighscores: true });
    expect(c.askHighscores).toBe(true);
    expect(isEmpty(c)).toBe(false);
    expect(isQuiet(c)).toBe(false);
    expect(parseCommand({ transcript: 'x', askHighscores: 'yes' }).askHighscores).toBe(false);

    const ctx = { now: new Date(2026, 10, 29, 10, 0), members: ['Jan'], places: ['Berlin'], pantry: [] };
    expect(buildPrompt(ctx, 'de')).toContain('askHighscores');
    expect(buildPrompt(ctx, 'en')).toContain('askHighscores');
  });

  it('parses show.game for every built-in game and lists all GAME_IDS in DE and EN prompts', () => {
    for (const id of GAME_IDS) {
      const direct = parseCommand({ transcript: `Starte ${id}`, show: { module: 'games', game: id } });
      expect(direct.show).toEqual({ module: 'games', members: [], view: undefined, date: undefined, game: id });
      expect(isQuiet(direct)).toBe(true);

      const implicit = parseCommand({ transcript: `Starte ${id}`, show: { module: 'none', game: id } });
      expect(implicit.show).toEqual({ module: 'games', members: [], view: undefined, date: undefined, game: id });
    }
    expect(parseCommand({ show: { module: 'games', game: 'chess' } }).show).toEqual({
      module: 'games',
      members: [],
      view: undefined,
      date: undefined,
      game: undefined,
    });
    expect(parseCommand({ show: { module: 'calendar', game: 'minigolf' } }).show).toEqual({
      module: 'calendar',
      members: [],
      view: undefined,
      date: undefined,
      game: undefined,
    });

    const ctx = { now: new Date(2026, 10, 29, 10, 0), members: ['Jan'], places: ['Berlin'], pantry: [] };
    const de = buildPrompt(ctx, 'de');
    const en = buildPrompt(ctx, 'en');
    for (const id of GAME_IDS) {
      expect(de).toContain(id);
      expect(en).toContain(id);
    }

    const got: (string | null)[] = [];
    requestGame('minigolf');
    const off = onGameRequest((id) => got.push(id));
    requestGame('pool');
    requestGame(null);
    off();
    expect(got).toEqual(['minigolf', 'pool', null]);
  });
});

describe('findInstalledApp', () => {
  const apps = [
    { label: 'Netflix', packageName: 'com.netflix.mediaclient', activity: 'a' },
    { label: 'Disney+', packageName: 'com.disney.disneyplus', activity: 'b' },
    { label: 'Prime Video', packageName: 'com.amazon.avod.thirdpartyclient', activity: 'c' },
    { label: 'Google Chrome', packageName: 'com.android.chrome', activity: 'd' },
    { label: 'Spotify', packageName: 'com.spotify.music', activity: 'e' },
  ];

  it('matches exact, spoken plus variants, prefixes, substrings and package segments', () => {
    expect(findInstalledApp(apps, 'netflix')?.packageName).toBe('com.netflix.mediaclient');
    expect(findInstalledApp(apps, 'Disney Plus')?.packageName).toBe('com.disney.disneyplus');
    expect(findInstalledApp(apps, 'Prime')?.packageName).toBe('com.amazon.avod.thirdpartyclient');
    expect(findInstalledApp(apps, 'Chrome')?.packageName).toBe('com.android.chrome');
    expect(findInstalledApp(apps, 'spotify')?.packageName).toBe('com.spotify.music');
  });

  it('returns undefined when not installed or query is too short', () => {
    expect(findInstalledApp(apps, 'TikTok')).toBeUndefined();
    expect(findInstalledApp(apps, 'a')).toBeUndefined();
    expect(findInstalledApp(apps, '   ')).toBeUndefined();
  });
});

describe('buildPrompt', () => {
  it('names today, the family, the pantry and the open to-dos', () => {
    const p = buildPrompt({
      now: new Date(2026, 10, 22, 9, 5),
      members: ['Anna'],
      places: [],
      pantry: ['Milch', 'Äpfel'],
      todos: ['Müll rausbringen'],
    });
    expect(p).toContain('2026-11-22, 09:05');
    expect(p).toContain('Familienmitglieder: Anna.');
    expect(p).toContain('Wetter-Orte (der erste ist Zuhause): keine.');
    expect(p).toContain('Milch, Äpfel');
    expect(p).toContain('Offene To-dos: "Müll rausbringen".');
    expect(p).toContain('ZEIGEN');
  });
});

describe('matching', () => {
  it('finds pantry items ignoring case, umlauts and singular', () => {
    expect(findItem(BUILTIN, 'Apfel')?.id).toBe('apples');
    expect(findItem(BUILTIN, 'milch')?.id).toBe('milk');
    expect(findItem(BUILTIN, 'Drachenfrucht')).toBeUndefined();
  });
  it('finds family members by first name', () => {
    const ms = [member('a', 'Anna Lenz'), member('b', 'Ben')];
    expect(findMembers(ms, ['anna', 'Ben', 'Carla']).map((m) => m.id)).toEqual(['a', 'b']);
    expect(whoOf(ms, [EVERYONE]).map((m) => m.id)).toEqual(['a', 'b']);
  });
  it('joins with "und"', () => {
    expect(joinAnd(['a', 'b', 'c'])).toBe('a, b und c');
    expect(joinAnd(['a'])).toBe('a');
  });
  it('finds the to-do that was meant', () => {
    const ms = [member('a', 'Anna'), member('b', 'Ben')];
    const list = [
      todo('1', 'Müll rausbringen', ['a']),
      todo('2', 'Altpapier rausbringen', ['b']),
      todo('3', 'Zahnarzt anrufen', ['a', 'b']),
      todo('4', 'Müll trennen', ['a'], true),
    ];
    expect(findTodo(list, { text: 'zahnarzt anrufen', members: [] }, ms)?.id).toBe('3');
    expect(findTodo(list, { text: 'den Müll', members: [] }, ms)?.id).toBe('1');
    // "rausbringen" fits two – unclear, unless a name decides
    expect(findTodo(list, { text: 'rausbringen', members: [] }, ms)).toBeUndefined();
    expect(findTodo(list, { text: 'rausbringen', members: ['Ben'] }, ms)?.id).toBe('2');
    expect(findTodo(list, { text: 'Fenster putzen', members: [] }, ms)).toBeUndefined();
  });
});

describe('für wen?', () => {
  const ms = [member('a', 'Anna'), member('b', 'Ben')];

  it('asks when a request about people names nobody of the family', () => {
    expect(missingWho(cmd({ askTodos: [{ members: [] }] }), ms)).toBe(true);
    expect(missingWho(cmd({ askTodos: [{ members: ['Oma'] }] }), ms)).toBe(true);
    expect(missingWho(cmd({ addTodos: [{ text: 'X', members: [] }] }), ms)).toBe(true);
    expect(missingWho(cmd({ askTimetable: [{ date: '2026-11-25', members: [] }] }), ms)).toBe(true);
    expect(missingWho(cmd({ askTodos: [{ members: ['anna'] }] }), ms)).toBe(false);
    expect(missingWho(cmd({ addTodos: [{ text: 'X', members: [EVERYONE] }] }), ms)).toBe(false);
    // events without a name mean the whole family
    expect(missingWho(cmd({ askEvents: [{ from: '2026-11-25', to: '2026-11-25', members: [] }] }), ms)).toBe(false);
    // without a family there is nobody to ask for
    expect(missingWho(cmd({ askTodos: [{ members: [] }] }), [])).toBe(false);
  });

  it('fills the answer into every request that had nobody', () => {
    const c = fillWho(
      cmd({
        addTodos: [
          { text: 'X', members: [] },
          { text: 'Y', members: ['Ben'] },
        ],
        askTodos: [{ members: [] }],
      }),
      ms,
      ['Anna'],
    );
    expect(c.addTodos.map((r) => r.members)).toEqual([['Anna'], ['Ben']]);
    expect(c.askTodos[0].members).toEqual(['Anna']);
    expect(missingWho(c, ms)).toBe(false);
  });
});

function fakeDeps(list: ListEntry[] = [], members: Member[] = [member('a', 'Anna'), member('b', 'Ben')], todos: Todo[] = []) {
  const state = { list: [...list], custom: [] as ShopItem[], todos: [...todos], bought: [] as string[] };
  const deps: ApplyDeps = {
    items: [...BUILTIN],
    list: [...list],
    add: (id, qty) => {
      const current = state.list.find((entry) => entry.itemId === id);
      if (current) state.list = state.list.map((entry) => (entry === current ? { ...entry, qty: Math.min(99, entry.qty + qty) } : entry));
      else state.list.push({ itemId: id, qty, addedAt: 0 });
    },
    setQty: (id, qty) => {
      state.list = qty <= 0 ? state.list.filter((e) => e.itemId !== id) : state.list.map((e) => (e.itemId === id ? { ...e, qty } : e));
    },
    createAndAdd: (name, emoji, cat, qty) => {
      const item = { id: `c-${name}`, name, emoji, cat, custom: true };
      state.custom.push(item);
      state.list.push({ itemId: item.id, qty, addedAt: 0 });
      return item;
    },
    removeItem: vi.fn((item: ShopItem) => {
      state.custom = state.custom.filter((c) => c.id !== item.id);
      state.list = state.list.filter((e) => e.itemId !== item.id);
    }),
    check: (id) => {
      state.list = state.list.filter((e) => e.itemId !== id);
      state.bought.push(id);
    },
    restore: (entry) => {
      state.list.push(entry);
      state.bought = state.bought.filter((id) => id !== entry.itemId);
    },
    members,
    todos: [...todos],
    upsertTodo: (t) => {
      state.todos = state.todos.some((x) => x.id === t.id) ? state.todos.map((x) => (x.id === t.id ? t : x)) : [...state.todos, t];
    },
    removeTodo: (id) => (state.todos = state.todos.filter((t) => t.id !== id)),
  };
  return { deps, state };
}

const changes = (patch: Partial<Command>) => ({ addShopping: [], checkShopping: [], addTodos: [], checkTodos: [], ...patch });

describe('applyCommand', () => {
  it('adds items with quantities, creates unknown ones and undoes everything', () => {
    const { deps, state } = fakeDeps([{ itemId: 'milk', qty: 1, addedAt: 0 }]);
    const res = applyCommand(
      changes({
        addShopping: [
          { name: 'Äpfel', qty: 3 },
          { name: 'Milch', qty: 1 },
          { name: 'grillkohle', qty: 1, category: 'household' },
        ],
      }),
      deps,
    );
    expect(state.list).toEqual([
      { itemId: 'milk', qty: 2, addedAt: 0 },
      { itemId: 'apples', qty: 3, addedAt: 0 },
      { itemId: 'c-Grillkohle', qty: 1, addedAt: 0 },
    ]);
    expect(state.custom[0]).toMatchObject({ name: 'Grillkohle', emoji: '🧻', cat: 'household' });
    expect(res.lines.map((l) => l.text)).toEqual(['3 × Äpfel', 'Milch (jetzt 2)', 'Grillkohle']);
    expect(res.speech[0]).toBe('drei Äpfel, Milch und Grillkohle stehen auf der Einkaufsliste.');

    res.undo!();
    expect(state.list).toEqual([{ itemId: 'milk', qty: 1, addedAt: 0 }]);
    expect(state.custom).toEqual([]);
  });

  it('adds the same item twice in one request', () => {
    const { deps, state } = fakeDeps();
    applyCommand(
      changes({
        addShopping: [
          { name: 'Milch', qty: 1 },
          { name: 'Milch', qty: 2 },
        ],
      }),
      deps,
    );
    expect(state.list).toEqual([{ itemId: 'milk', qty: 3, addedAt: 0 }]);
  });

  it('ticks off bought items that are on the list and undoes it', () => {
    const milk = { itemId: 'milk', qty: 2, addedAt: 5 };
    const { deps, state } = fakeDeps([milk]);
    const res = applyCommand(changes({ checkShopping: ['milch', 'Eier'] }), deps);
    expect(state.list).toEqual([]);
    expect(state.bought).toEqual(['milk']);
    expect(res.lines.map((l) => l.text)).toEqual(['Milch abgehakt', 'Eier steht nicht auf der Einkaufsliste']);
    expect(res.speech).toEqual(['Milch ist abgehakt.']);
    res.undo!();
    expect(state.list).toEqual([milk]);
  });

  it('creates to-dos for the named members or the whole family', () => {
    const { deps, state } = fakeDeps();
    const res = applyCommand(
      changes({
        addTodos: [
          { text: 'Turnsachen einpacken', members: ['anna'], due: '2026-11-23' },
          { text: 'Altpapier', members: [EVERYONE] },
        ],
      }),
      deps,
    );
    expect(state.todos.map((t) => [t.text, t.memberIds, t.due])).toEqual([
      ['Turnsachen einpacken', ['a'], '2026-11-23'],
      ['Altpapier', ['a', 'b'], undefined],
    ]);
    expect(res.lines[0].text).toMatch(/^„Turnsachen einpacken“ für Anna · bis /);
    expect(res.lines[1].text).toBe('„Altpapier“');
    res.undo!();
    expect(state.todos).toEqual([]);
  });

  it('checks off a to-do and undoes it', () => {
    const open = todo('1', 'Müll rausbringen', ['a']);
    const { deps, state } = fakeDeps([], undefined, [open]);
    const res = applyCommand(changes({ checkTodos: [{ text: 'Müll', members: [] }] }), deps);
    expect(state.todos[0]).toMatchObject({ id: '1', done: true });
    expect(res.speech).toEqual(['„Müll rausbringen“ ist erledigt.']);
    res.undo!();
    expect(state.todos).toEqual([open]);
  });

  it('does not create to-dos without a family', () => {
    const { deps, state } = fakeDeps([], []);
    const res = applyCommand(changes({ addTodos: [{ text: 'X', members: [] }] }), deps);
    expect(state.todos).toEqual([]);
    expect(res.undo).toBeUndefined();
    expect(res.lines[0].icon).toBe('⚠️');
  });

  it('adds and deletes local family calendar events with undo', () => {
    const { deps } = fakeDeps();
    const localState: { id: string; title: string; date: string; memberIds: string[]; repeat: string }[] = [];
    const localDeps = {
      ...deps,
      localCalendarEnabled: true,
      get localEvents() {
        return localState as never;
      },
      upsertLocalEvent: (ev: { id: string; title: string; date: string; memberIds: string[]; repeat: string }) => {
        const i = localState.findIndex((x) => x.id === ev.id);
        if (i >= 0) localState[i] = ev;
        else localState.push(ev);
      },
      removeLocalEvent: (id: string) => {
        const i = localState.findIndex((x) => x.id === id);
        if (i >= 0) localState.splice(i, 1);
      },
    };

    const parsed = parseCommand({
      transcript: 'Trag Dienstag 15 Uhr Fußball für Anna ein',
      addEvents: [{ title: 'Fußball', date: '2026-12-01', allDay: false, startTime: '15:00', repeat: 'weekly', members: ['Anna'] }],
    });
    expect(parsed.addEvents).toHaveLength(1);
    expect(missingWho(parsed, deps.members)).toBe(false);

    const added = applyCommand(parsed, localDeps);
    expect(localState).toHaveLength(1);
    expect(localState[0]).toMatchObject({ title: 'Fußball', date: '2026-12-01', memberIds: ['a'], repeat: 'weekly' });

    const blocked = applyCommand(
      parseCommand({ transcript: 'Lösch Fußball', deleteEvents: [{ title: 'Fußball', members: [] }] }),
      localDeps,
    );
    expect(blocked.lines[0].text).toContain('Serie');
    expect(localState).toHaveLength(1);
    localState[0].repeat = 'none';
    // delete via voice, then undo
    const deleted = applyCommand(
      parseCommand({ transcript: 'Lösch Fußball', deleteEvents: [{ title: 'Fußball', members: [] }] }),
      localDeps,
    );
    expect(localState).toHaveLength(0);
    deleted.undo!();
    expect(localState).toHaveLength(1);

    // undo the creation
    added.undo!();
    expect(localState).toHaveLength(0);

    // school-free local day via voice
    const freeParsed = parseCommand({
      transcript: 'Freitag hat Anna schulfrei wegen Lehrerausflug',
      addEvents: [{ title: 'Lehrerausflug', date: '2026-12-04', allDay: true, schoolFree: true, members: ['Anna'] }],
    });
    expect(freeParsed.addEvents[0].schoolFree).toBe(true);
    const freeApplied = applyCommand(freeParsed, localDeps);
    expect(freeApplied.lines[0].icon).toBe('🎒');
    expect(localState[0]).toMatchObject({ title: 'Lehrerausflug', schoolFree: true });
    freeApplied.undo!();
    expect(localState).toHaveLength(0);
  });

  it('asks "für wen?" when addEvents names nobody and warns when local calendar is disabled', () => {
    const { deps } = fakeDeps();
    const cmd = parseCommand({
      transcript: 'Trag morgen Zahnarzt ein',
      addEvents: [{ title: 'Zahnarzt', date: '2026-12-01', allDay: true, members: [] }],
    });
    expect(missingWho(cmd, deps.members)).toBe(true);
    const filled = fillWho(cmd, deps.members, ['Anna']);
    expect(missingWho(filled, deps.members)).toBe(false);

    const res = applyCommand(filled, { ...deps, localCalendarEnabled: false });
    expect(res.lines[0].icon).toBe('⚠️');
    expect(res.undo).toBeUndefined();
  });

  it('adds and deletes unassigned birthdays via voice without asking "für wen?"', () => {
    const { deps } = fakeDeps();
    const bdayState: { id: string; name: string; month: number; day: number; year?: number }[] = [];
    const bdayDeps = {
      ...deps,
      birthdaysCalendarEnabled: true,
      get birthdays() {
        return bdayState as never;
      },
      upsertBirthday: (b: { id: string; name: string; month: number; day: number; year?: number }) => {
        const i = bdayState.findIndex((x) => x.id === b.id);
        if (i >= 0) bdayState[i] = b;
        else bdayState.push(b);
      },
      removeBirthday: (id: string) => {
        const i = bdayState.findIndex((x) => x.id === id);
        if (i >= 0) bdayState.splice(i, 1);
      },
    };

    const parsed = parseCommand({
      transcript: 'Trag Omas Geburtstag am 14. Mai 1956 ein',
      addBirthdays: [{ name: 'Oma', day: 14, month: 5, year: 1956 }],
    });
    expect(parsed.addBirthdays).toHaveLength(1);
    // birthdays are never assigned to a family member → must never trigger "Für wen?"
    expect(missingWho(parsed, deps.members)).toBe(false);

    const added = applyCommand(parsed, bdayDeps);
    expect(bdayState).toHaveLength(1);
    expect(bdayState[0]).toMatchObject({ name: 'Oma', day: 14, month: 5, year: 1956 });
    expect(added.lines[0].icon).toBe('🎂');

    const deleted = applyCommand(
      parseCommand({ transcript: 'Lösch den Geburtstag von Oma', deleteBirthdays: [{ name: 'Oma' }] }),
      bdayDeps,
    );
    expect(bdayState).toHaveLength(0);
    deleted.undo!();
    expect(bdayState).toHaveLength(1);

    added.undo!();
    expect(bdayState).toHaveLength(0);
  });

  it('clears the shopping list via voice with undo, and handles already-empty list', () => {
    const { deps, state } = fakeDeps([
      { itemId: 'milk', qty: 2, addedAt: 1 },
      { itemId: 'apples', qty: 3, addedAt: 2 },
    ]);
    const clearDeps = {
      ...deps,
      clearShopping: () => {
        state.list = [];
      },
      restoreShopping: (entries: typeof state.list) => {
        state.list = [...state.list, ...entries];
      },
    };

    const cmd = parseCommand({ transcript: 'Leere die Einkaufsliste', clearShopping: true });
    expect(cmd.clearShopping).toBe(true);
    expect(isEmpty(cmd)).toBe(false);

    const res = applyCommand(cmd, clearDeps);
    expect(state.list).toHaveLength(0);
    expect(res.speech.join(' ')).toContain('leer');
    expect(res.undo).toBeDefined();

    // clearing again when already empty
    const emptyRes = applyCommand(cmd, { ...clearDeps, list: state.list });
    expect(emptyRes.speech.join(' ')).toContain('schon leer');

    // undo restores previous entries
    res.undo!();
    expect(state.list).toHaveLength(2);
  });
});

describe('calendar requests', () => {
  it('waits until the calendar listens, then arrives once', () => {
    const got: unknown[] = [];
    requestCalendar({ view: 'year' });
    const off = onCalendarRequest((r) => got.push(r));
    requestCalendar({ view: 'week', date: new Date(2026, 11, 1) });
    requestCalendar({});
    off();
    requestCalendar({ view: 'day' });
    expect(got).toEqual([{ view: 'year' }, { view: 'week', date: new Date(2026, 11, 1) }]);
    // the last one waits for the next calendar
    const later: unknown[] = [];
    onCalendarRequest((r) => later.push(r))();
    expect(later).toEqual([{ view: 'day' }]);
  });
});

it('restricts health answers to an explicitly open, allowed and unambiguous profile', () => {
  const family = [member('1', 'Jan'), member('2', 'Jana')];
  expect(healthVoiceMember(family, null, ['Jan'])).toBeUndefined();
  expect(healthVoiceMember(family, '1', ['Jana'])).toBeUndefined();
  expect(healthVoiceMember(family, '1', [], ['2'])).toBeUndefined();
  expect(healthVoiceMember([...family, member('3', 'Jan')], '1', ['Jan'])).toBeUndefined();
  expect(healthVoiceMember(family, '1', [], ['1'])).toBe(family[0]);
  expect(healthVoiceMember(family, '2', ['Jana'])).toBe(family[1]);
});

it('only accepts navigational training targets', () => {
  expect(parseCommand({ show: { module: 'training', trainingView: 'next' } }).show?.trainingView).toBe('next');
  expect(parseCommand({ show: { module: 'training', trainingView: 'complete' } }).show?.trainingView).toBeUndefined();
  expect(parseCommand({ show: { module: 'calendar', trainingView: 'next' } }).show?.trainingView).toBeUndefined();
});

it('allows only navigation to study views', () => {
  expect(parseCommand({ show: { module: 'pets', petView: 'profiles' } }).show?.petView).toBe('profiles');
  expect(parseCommand({ show: { module: 'study', petView: 'profiles' } }).show?.petView).toBeUndefined();
  expect(parseCommand({ show: { module: 'study', studyView: 'deadlines' } }).show?.studyView).toBe('deadlines');
  expect(parseCommand({ show: { module: 'study', studyView: 'start' } }).show?.studyView).toBeUndefined();
  expect(parseCommand({ show: { module: 'calendar', studyView: 'focus' } }).show?.studyView).toBeUndefined();
});

describe('timetable voice targeting & show-member fallback', () => {
  it('only accepts defined school views for school navigation', () => {
    expect(parseCommand({ show: { module: 'timetable', schoolView: 'subjects' } }).show?.schoolView).toBe('subjects');
    expect(parseCommand({ show: { module: 'timetable', schoolView: 'overview' } }).show?.schoolView).toBe('overview');
    expect(parseCommand({ show: { module: 'calendar', schoolView: 'subjects' } }).show?.schoolView).toBeUndefined();
    expect(parseCommand({ show: { module: 'timetable', schoolView: 'changeGrade' } }).show?.schoolView).toBeUndefined();
  });
  const family = [member('1', 'Papa'), member('2', 'Mama'), member('3', 'Jan'), member('4', 'Lena')];

  it('resolves explicit show.members and falls back to transcript names when the model omits them', () => {
    expect(
      resolveShowMembers(family, cmd({ transcript: 'Zeig den Stundenplan von Jan', show: { module: 'timetable', members: ['Jan'] } })).map(
        (m) => m.id,
      ),
    ).toEqual(['3']);

    // regression: model returned show.members=[] even though the transcript explicitly named Jan
    expect(
      resolveShowMembers(family, cmd({ transcript: 'Zeig den Stundenplan von ... Jan', show: { module: 'timetable', members: [] } })).map(
        (m) => m.id,
      ),
    ).toEqual(['3']);

    // German genitive ("Jans Stundenplan")
    expect(
      resolveShowMembers(family, cmd({ transcript: 'Zeig mir Jans Stundenplan', show: { module: 'timetable', members: [] } })).map(
        (m) => m.id,
      ),
    ).toEqual(['3']);

    // no member mentioned -> empty (leaves current filter untouched)
    expect(resolveShowMembers(family, cmd({ transcript: 'Zeig mir den Stundenplan', show: { module: 'timetable', members: [] } }))).toEqual(
      [],
    );

    // punctuation-only noise must not match any member
    expect(findMembers(family, ['...', ''])).toEqual([]);
  });

  it('queues timetable member selection before mount and delivers immediately while mounted', () => {
    const seen: string[][] = [];
    requestTimetable(['3']);
    const off = onTimetableRequest((r) => seen.push(r.memberIds));
    expect(seen).toEqual([['3']]);
    requestTimetable(['4']);
    expect(seen).toEqual([['3'], ['4']]);
    off();
  });
});

describe('provider selection and local actions', () => {
  it('resolves active key, model and defaults per selected provider', () => {
    const s = {
      provider: 'gemini' as const,
      apiKey: 'AIza-1',
      openaiApiKey: 'sk-2',
      model: 'gemini-3.5-flash-lite',
      openaiModel: 'gpt-4.1-mini',
    };
    expect(activeApiKey(s)).toBe('AIza-1');
    expect(isVoiceConfigured(s)).toBe(true);
    expect(isVoiceConfigured({ ...s, enabled: false })).toBe(false);
    expect(isVoiceConfigured({ ...s, enabled: true })).toBe(true);

    const open = { ...s, provider: 'openai' as const };
    expect(activeApiKey(open)).toBe('sk-2');
    expect(isVoiceConfigured({ ...open, openaiApiKey: '' })).toBe(false);
  });

  it('parses openMiniApp quietly and resolves game player from transcript fallback', () => {
    const c = parseCommand({ transcript: 'Öffne Müllkalender', openMiniApp: 'Müllkalender' });
    expect(c.openMiniApp).toBe('Müllkalender');
    expect(isEmpty(c)).toBe(false);
    expect(isQuiet(c)).toBe(true);

    const prompt = buildPrompt({
      now: new Date(2026, 10, 22, 9, 5),
      members: ['Max'],
      places: [],
      pantry: [],
      miniApps: ['Müllkalender'],
    });
    expect(prompt).toContain('Müllkalender');

    const ms = [member('m1', 'Max'), member('m2', 'Lena')];
    const resolved = resolveShowMembers(ms, {
      transcript: 'Starte Raketen-Duell für Max',
      show: { module: 'games', members: [], game: 'rockets' },
    });
    expect(resolved.map((m) => m.id)).toEqual(['m1']);
  });

  it('supports opening the Wapps Store as quiet navigation', () => {
    const command = parseCommand({ transcript: 'Öffne den Wapps Store', openWappStore: true });
    expect(ACTION_ARGUMENTS.openWappStore.type).toBe('boolean');
    expect(command.openWappStore).toBe(true);
    expect(isQuiet(command)).toBe(true);
    expect(isEmpty(command)).toBe(false);
  });

  it('steps through the visible dashboard only and gives explicit page names priority', async () => {
    const { requestDashboardScreen, onDashboardScreenRequest } = await import('../lib/dashboardNav');
    const step = (direction: string, module = 'dashboard', dashboardPage?: string) =>
      parseCommand({ show: { module, dashboardScreen: direction, dashboardPage } }).show?.dashboardScreen;
    expect(step('next')).toBe('next');
    expect(step('previous')).toBe('previous');
    expect(step('unknown')).toBeUndefined();
    expect(step('next', 'timer')).toBeUndefined();
    expect(step('next', 'dashboard', 'Home')).toBeUndefined();
    const stop = onDashboardScreenRequest((direction) => direction === 'next');
    try {
      expect(requestDashboardScreen('next')).toBe(true);
      expect(requestDashboardScreen('previous')).toBe(false);
    } finally {
      stop();
    }
    expect(requestDashboardScreen('next')).toBe(false);
  });

  it('opens a dashboard page by name or number without modifying the layout', async () => {
    const { dashboardLayout, addDashboardPage } = await import('../lib/dashboard');
    const { requestDashboardPage, onDashboardPageRequest } = await import('../lib/dashboardNav');
    const before = dashboardLayout.get();
    const id = addDashboardPage('Haushalt')!;
    const selected: string[] = [];
    const stop = onDashboardPageRequest((page) => selected.push(page));
    try {
      const request = parseCommand({ show: { module: 'dashboard', dashboardPage: ' Haushalt ' } });
      expect(request.show?.dashboardPage).toBe('Haushalt');
      expect(isQuiet(request)).toBe(true);
      expect(requestDashboardPage('haushalt')).toBe(true);
      expect(requestDashboardPage('2')).toBe(true);
      expect(requestDashboardPage('unknown')).toBe(false);
      expect(selected).toEqual([id, id]);
      expect(parseCommand({ show: { module: 'timer', dashboardPage: '2' } }).show?.dashboardPage).toBeUndefined();
    } finally {
      stop();
      dashboardLayout.set(before);
    }
  });

  it('routes flatshare lists on first load and on the open board, without accepting unrelated views', async () => {
    const { onFlatshareViewRequest, requestFlatshareView } = await import('../lib/flatshareNav');
    const views: string[] = [];
    const parse = (flatshareView: string, module = 'flatshare') => parseCommand({ show: { module, flatshareView } }).show?.flatshareView;
    expect(parse('supplies')).toBe('supplies');
    expect(parse('rules')).toBe('rules');
    expect(parse('rules', 'timer')).toBeUndefined();
    expect(parse('stock')).toBeUndefined();
    requestFlatshareView('supplies');
    const stop = onFlatshareViewRequest((view) => views.push(view));
    requestFlatshareView('rules');
    stop();
    onFlatshareViewRequest((view) => views.push(view))();
    expect(views).toEqual(['supplies', 'rules']);
  });

  it('routes medication navigation once, including while the Wapp is loading', async () => {
    const { requestMedView, onMedViewRequest } = await import('../lib/medsNav');
    const views: string[] = [];
    requestMedView('plan');
    const stop = onMedViewRequest((view) => views.push(view));
    for (const medView of ['today', 'plan', 'history'] as const) {
      const command = parseCommand({ show: { module: 'meds', medView } });
      expect(command.show?.medView).toBe(medView);
      expect(isQuiet(command)).toBe(true);
      requestMedView(medView);
    }
    stop();
    onMedViewRequest((view) => views.push(view))();
    expect(views).toEqual(['plan', 'today', 'plan', 'history']);
    expect(parseCommand({ show: { module: 'meds', medView: 'confirm' } }).show?.medView).toBeUndefined();
    expect(parseCommand({ show: { module: 'calendar', medView: 'plan' } }).show?.medView).toBeUndefined();
  });

  it('opens any finance tab without a spoken answer', () => {
    for (const financeTab of ['allowance', 'chores', 'expenses']) {
      const command = parseCommand({ transcript: 'Ausgaben öffnen', show: { module: 'finance', financeTab } });
      expect(command.show).toMatchObject({ module: 'finance', financeTab });
      expect(isQuiet(command)).toBe(true);
    }
    expect(parseCommand({ show: { module: 'calendar', financeTab: 'expenses' } }).show?.financeTab).toBeUndefined();
  });

  it('opens the prepping module without a spoken answer', () => {
    expect(parseCommand({ show: { module: 'prepping', prepView: 'blackout' } }).show?.prepView).toBe('blackout');
    expect(parseCommand({ show: { module: 'prepping', prepView: 'checklist' } }).show?.prepView).toBe('checklist');
    expect(parseCommand({ show: { module: 'prepping', prepView: 'drill' } }).show?.prepView).toBe('drill');
    expect(parseCommand({ show: { module: 'prepping', prepView: 'inventory' } }).show?.prepView).toBeUndefined();
    expect(parseCommand({ show: { module: 'health', prepView: 'blackout' } }).show?.prepView).toBeUndefined();
    const command = parseCommand({ transcript: 'Öffne die Notfallvorsorge', show: { module: 'prepping' } });
    expect(command.show).toMatchObject({ module: 'prepping' });
    expect(isQuiet(command)).toBe(true);
    expect(isEmpty(command)).toBe(false);
  });

  it('opens the flatshare board without a spoken answer', () => {
    const command = parseCommand({ transcript: 'Öffne die WG-Tafel', show: { module: 'flatshare' } });
    expect(command.show).toMatchObject({ module: 'flatshare' });
    expect(isQuiet(command)).toBe(true);
    expect(isEmpty(command)).toBe(false);
  });

  it('notes a needed chore for the named person and opens the records', () => {
    const show = (cleaningView: string, module = 'cleaning') => parseCommand({ show: { module, cleaningView } }).show?.cleaningView;
    expect(show('work')).toBe('work');
    expect(show('other')).toBeUndefined();
    expect(show('work', 'waste')).toBeUndefined();
    const cmd = parseCommand({ noteCleaning: [{ task: 'Fenster putzen', members: ['Anna'] }, { task: '' }] });
    expect(cmd.noteCleaning).toEqual([{ task: 'Fenster putzen', members: ['Anna'] }]);
    expect(isEmpty(cmd)).toBe(false);
  });

  it('opens the cleaning schedule, asks about due chores, and checks off chores with undo', () => {
    const open = parseCommand({ transcript: 'Zeig den Putzplan', show: { module: 'cleaning' } });
    expect(open.show).toMatchObject({ module: 'cleaning' });
    expect(isQuiet(open)).toBe(true);

    const ask = parseCommand({ transcript: 'Was muss heute geputzt werden?', askCleaning: [{ members: [] }] });
    expect(ask.askCleaning).toEqual([{ members: [] }]);
    expect(isEmpty(ask)).toBe(false);
    expect(isQuiet(ask)).toBe(false);

    const check = parseCommand({
      transcript: 'Küche ist geputzt',
      checkCleaning: [{ task: 'Küche', members: ['Anna'] }],
    });
    expect(check.checkCleaning).toEqual([{ task: 'Küche', members: ['Anna'] }]);

    const doneCalls: { taskId: string; byId: string }[] = [];
    const undoneLogs: string[] = [];
    const cleaningDeps: ApplyDeps = {
      items: BUILTIN,
      list: [],
      add: () => {},
      setQty: () => {},
      createAndAdd: (name, emoji, cat) => ({ id: name, name, emoji, cat }),
      removeItem: () => {},
      check: () => {},
      restore: () => {},
      members: [member('a', 'Anna')],
      todos: [],
      upsertTodo: () => {},
      removeTodo: () => {},
      cleaningEnabled: true,
      cleaningTasks: [
        {
          id: 'cl-kitchen',
          title: 'Küche & Arbeitsflächen',
          icon: 'kitchen',
          color: '#f97316',
          points: 3,
          frequency: 'weekly',
          dueDate: '2026-05-20',
          taskAssign: 'rotation',
          assigneeId: 'a',
          rotationOrder: ['a'],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 1,
        },
      ],
      completeCleaning: (taskId, byId) => {
        doneCalls.push({ taskId, byId });
        return {
          id: 'log-1',
          taskId,
          taskTitle: 'Küche & Arbeitsflächen',
          icon: 'kitchen',
          color: '#f97316',
          memberId: byId,
          points: 3,
          date: '2026-05-20',
          completedAt: 1,
        };
      },
      undoCleaning: (logId) => undoneLogs.push(logId),
    };
    const applied = applyCommand(check, cleaningDeps);

    expect(doneCalls).toEqual([{ taskId: 'cl-kitchen', byId: 'a' }]);
    expect(applied.lines[0]?.icon).toBe('🧽');
    expect(applied.speech[0]).toContain('Küche & Arbeitsflächen');
    applied.undo?.();
    expect(undoneLogs).toEqual(['log-1']);
    const ann = member('b', 'Ann');
    const scoped = { ...cleaningDeps, members: [...cleaningDeps.members, ann], cleaningMembers: [ann], cleaningScoped: true };
    for (const members of [['Anna'], [], ['Ann', 'Anna']]) {
      const denied = applyCommand({ ...check, checkCleaning: [{ task: 'Küche', members }] }, scoped);
      expect(denied.undo).toBeUndefined();
    }
    expect(doneCalls).toHaveLength(1);
  });

  it('lets people say that they leave or come home and never guesses who is meant', () => {
    const cmd = parseCommand({
      transcript: 'Ich bin dann mal weg',
      setPresence: [{ status: 'away' }, { status: 'moon' }],
      askPresence: true,
    });
    expect(cmd.setPresence).toEqual([{ status: 'away', members: [] }]);
    expect(isEmpty(parseCommand({ setPresence: [{ status: 'home' }] }))).toBe(false);
    expect(isEmpty(parseCommand({ askPresence: true }))).toBe(false);
    const said: unknown[] = [];
    const deps: ApplyDeps = {
      items: BUILTIN,
      list: [],
      add: () => {},
      setQty: () => {},
      createAndAdd: (name, emoji, cat) => ({ id: name, name, emoji, cat }),
      removeItem: () => {},
      check: () => {},
      restore: () => {},
      members: [member('a', 'Anna'), member('b', 'Ben')],
      todos: [],
      upsertTodo: () => {},
      removeTodo: () => {},
      presence: { a: { status: 'home' }, b: { status: 'home' } },
      setPresence: (...args) => said.push(args),
    };
    expect(applyCommand({ ...cmd, askPresence: false }, deps).undo).toBeUndefined();
    expect(said).toEqual([]);
    const applied = applyCommand(cmd, { ...deps, deviceMemberId: 'a' });
    expect(applied.speech.join(' ')).toContain('Nur Ben ist da');
    applied.undo?.();
    expect(said).toEqual([
      ['a', 'away'],
      ['a', 'home'],
    ]);
  });

  it('requires an unambiguous reminder and another turn to confirm the same dates', () => {
    const item = {
      id: 'r',
      entityId: 'e',
      title: 'Gasprüfung',
      dueDate: '2026-12-20',
      interval: '2y' as const,
      leadDays: 30,
      active: true,
      createdAt: 1,
    };
    const state = {
      entities: [{ id: 'e', name: 'Wohnwagen', color: '#123456', kind: 'caravan' as const, createdAt: 1 }],
      items: [item],
      logs: [],
    };
    const req = [{ query: 'Gasprüfung' }];
    const now = new Date(2026, 11, 22);
    const first = reviewReminderCommand(state, req, null, 1, now)!;
    expect(first.response).toMatchObject({ deadlines: [{ object: 'Wohnwagen', next: '2028-12-22' }] });
    expect(reviewReminderCommand(state, req, first.draft, 1, now)).not.toBeNull();
    expect(reviewReminderCommand(state, req, first.draft, 2, now)).toBeNull();
    expect(reviewReminderCommand({ ...state, items: [{ ...item, dueDate: '2027-01-01' }] }, req, first.draft, 2, now)).not.toBeNull();
    expect(reviewReminderCommand({ ...state, items: [item, { ...item, id: 'other' }] }, req, first.draft, 2, now)?.draft).toBeNull();
  });

  it('opens reminders, asks about due reminders, and checks off a reminder with undo', () => {
    const open = parseCommand({ transcript: 'Zeig meine Reminder', show: { module: 'reminders' } });
    expect(open.show).toMatchObject({ module: 'reminders' });
    expect(isQuiet(open)).toBe(true);

    const ask = parseCommand({
      transcript: 'Wann muss der Wohnwagen zur Gasprüfung?',
      askReminders: [{ query: 'Wohnwagen Gasprüfung', members: [] }],
    });
    expect(ask.askReminders).toEqual([{ query: 'Wohnwagen Gasprüfung', members: [] }]);
    expect(isEmpty(ask)).toBe(false);
    expect(isQuiet(ask)).toBe(false);

    const check = parseCommand({
      transcript: 'Wohnwagen Gasprüfung ist erledigt',
      checkReminders: [{ query: 'Wohnwagen Gasprüfung' }],
    });
    expect(check.checkReminders).toEqual([{ query: 'Wohnwagen Gasprüfung' }]);

    const doneIds: string[] = [];
    const undoneIds: string[] = [];
    const applied = applyCommand(check, {
      items: BUILTIN,
      list: [],
      add: () => {},
      setQty: () => {},
      createAndAdd: (name, emoji, cat) => ({ id: name, name, emoji, cat }),
      removeItem: () => {},
      check: () => {},
      restore: () => {},
      members: [member('a', 'Anna')],
      todos: [],
      upsertTodo: () => {},
      removeTodo: () => {},
      remindersEnabled: true,
      remindersState: {
        entities: [{ id: 'e1', kind: 'caravan', name: 'Wohnwagen', color: '#0d9488', createdAt: 1 }],
        items: [
          {
            id: 'r1',
            entityId: 'e1',
            title: 'Gasprüfung',
            dueDate: '2026-06-15',
            interval: '2y',
            leadDays: 60,
            active: true,
            createdAt: 1,
          },
        ],
        logs: [],
      },
      completeReminder: (id) => {
        doneIds.push(id);
        return {
          id: 'rl1',
          itemId: id,
          entityName: 'Wohnwagen',
          entityKind: 'caravan',
          title: 'Gasprüfung',
          color: '#0d9488',
          date: '2026-05-20',
          completedAt: 1,
        };
      },
      undoReminder: (logId) => undoneIds.push(logId),
    });

    expect(doneIds).toEqual(['r1']);
    expect(applied.lines[0]?.icon).toBe('🔔');
    expect(applied.speech[0]).toContain('Wohnwagen: Gasprüfung');
    applied.undo?.();
    expect(undoneIds).toEqual(['rl1']);
  });

  it('opens the timer module quietly and starts timers with undo', () => {
    const open = parseCommand({ transcript: 'Öffne den Timer', show: { module: 'timer' } });
    expect(open.show).toMatchObject({ module: 'timer' });
    expect(isQuiet(open)).toBe(true);

    const started = parseCommand({
      transcript: 'Stell einen Timer auf 10 Minuten Nudeln für Anna',
      startTimers: [{ minutes: 10, label: 'Nudeln', category: 'kitchen', members: ['Anna'] }],
    });
    expect(started.startTimers).toEqual([{ minutes: 10, label: 'Nudeln', category: 'kitchen', members: ['Anna'] }]);
    expect(isEmpty(started)).toBe(false);
    expect(isQuiet(started)).toBe(false);

    const created: { id: string; label: string; minutes: number }[] = [];
    const cancelled: string[] = [];
    const applied = applyCommand(started, {
      items: BUILTIN,
      list: [],
      add: () => {},
      setQty: () => {},
      createAndAdd: (name, emoji, cat) => ({ id: name, name, emoji, cat }),
      removeItem: () => {},
      check: () => {},
      restore: () => {},
      members: [member('a', 'Anna')],
      todos: [],
      upsertTodo: () => {},
      removeTodo: () => {},
      startTimer: (input) => {
        created.push({ id: 'tm-1', label: input.label, minutes: input.minutes });
        return {
          id: 'tm-1',
          label: input.label,
          icon: input.icon ?? '⏱️',
          category: input.category ?? 'kitchen',
          memberId: input.memberId ?? '',
          totalSec: input.minutes * 60,
          remainingSec: input.minutes * 60,
          endsAt: Date.now() + input.minutes * 60_000,
          paused: false,
          done: false,
        };
      },
      cancelTimer: (id) => cancelled.push(id),
    });
    expect(created).toEqual([{ id: 'tm-1', label: 'Nudeln', minutes: 10 }]);
    expect(applied.lines[0].text).toContain('Nudeln');
    expect(applied.speech[0]).toContain('10');
    applied.undo?.();
    expect(cancelled).toEqual(['tm-1']);
    const full = applyCommand(started, { ...fakeDeps().deps, startTimer: () => null });
    expect(full.lines[0].icon).toBe('⚠️');
    expect(full.speech).toEqual([full.lines[0].text]);
    expect(full.undo).toBeUndefined();
  });

  it('resolves built-in games from localized names, aliases and spoken transcripts', () => {
    expect(resolveGameFromText('Starte Minigolf')).toBe('minigolf');
    expect(resolveGameFromText('Starte das Spiel Minigolf')).toBe('minigolf');
    expect(resolveGameFromText('Öffne Billard')).toBe('pool');
    expect(resolveGameFromText('Starte Mahjong')).toBe('tiles');
    expect(resolveGameFromText('Ich will Minesweeper spielen')).toBe('mines');
    expect(resolveGameFromText('Starte Steinbrecher')).toBe('bricks');
    expect(resolveGameFromText('Spiele Raketenduell')).toBe('rockets');
    expect(resolveGameFromText('Starte Flipper')).toBe('pinball');
    expect(resolveGameFromText('Open Pinball')).toBe('pinball');
    expect(resolveGameFromText('Starte Wolkenhüpfer')).toBe('hopper');
    expect(resolveGameFromText('Doodle Jump spielen')).toBe('hopper');
    expect(resolveGameFromText('Starte Flatterflug')).toBe('flappy');
    expect(resolveGameFromText('Open Flappy Bird')).toBe('flappy');
    expect(resolveGameFromText('Starte Kleine Dinge')).toBe('things');
    expect(resolveGameFromText('Play Little Things Forever')).toBe('things');
    expect(resolveGameFromText('Wimmelbild spielen')).toBe('things');
    expect(resolveGameFromText('Zeig die Spielecke')).toBeUndefined();

    // Also normalizes capitalized/localized game names in parseShow
    const parsed = parseCommand({ transcript: 'Starte Minigolf', show: { module: 'games', game: 'Minigolf' } });
    expect(parsed.show?.game).toBe('minigolf');
  });

  it('maps first-person pronouns to deviceOwnerName in DE and EN prompts when assigned', () => {
    const base = { now: new Date('2026-12-18T10:00:00'), members: ['Papa', 'Mama'], places: [], pantry: [] };
    const deAll = buildPrompt(base, 'de');
    expect(deAll).toContain('"ich", "mich", "mir", "mein" sind KEINE Namen.');
    const deOwner = buildPrompt({ ...base, deviceOwnerName: 'Papa' }, 'de');
    expect(deOwner).toContain('Standardperson dieses Geräts: Papa.');
    expect(deOwner).toContain('"ich", "mich", "mir", "mein", "meine" → ["Papa"].');

    const enAll = buildPrompt(base, 'en');
    expect(enAll).toContain('"I", "me", "my" are NOT names.');
    const enOwner = buildPrompt({ ...base, deviceOwnerName: 'Papa' }, 'en');
    expect(enOwner).toContain('Default user of this device: Papa.');
    expect(enOwner).toContain('"I", "me", "my" → ["Papa"].');
  });

  it('parses and applies pets and health voice commands (show, askPets, checkPets, askHealth)', () => {
    const showPets = parseCommand({ transcript: 'Zeig die Haustiere', show: { module: 'pets', members: [] } });
    expect(showPets.show?.module).toBe('pets');
    const showHealth = parseCommand({ transcript: 'Öffne Gesundheit', show: { module: 'health', members: [] } });
    expect(showHealth.show?.module).toBe('health');

    const askP = parseCommand({ transcript: 'Wann braucht Bello seine Wurmkur?', askPets: [{ query: 'Bello Wurmkur' }] });
    expect(askP.askPets).toEqual([{ query: 'Bello Wurmkur' }]);
    expect(isEmpty(askP)).toBe(false);

    const askH = parseCommand({ transcript: 'Welche Impfungen laufen bei Anna ab?', askHealth: [{ members: ['Anna'] }] });
    expect(askH.askHealth).toEqual([{ members: ['Anna'] }]);
    expect(isEmpty(askH)).toBe(false);

    const checkP = parseCommand({ transcript: 'Kiwi Käfig gereinigt', checkPets: [{ query: 'Kiwi Käfig' }] });
    expect(checkP.checkPets).toEqual([{ query: 'Kiwi Käfig' }]);
    const completed: string[] = [];
    const undone: string[] = [];
    const res = applyCommand(checkP, {
      items: BUILTIN,
      list: [],
      add: () => {},
      setQty: () => {},
      createAndAdd: (name, emoji, cat) => ({ id: name, name, emoji, cat }),
      removeItem: () => {},
      check: () => {},
      restore: () => {},
      members: [member('a', 'Anna')],
      todos: [],
      upsertTodo: () => {},
      removeTodo: () => {},
      petsEnabled: true,
      petsState: {
        supplies: [],
        pets: [{ id: 'p1', name: 'Kiwi', species: 'bird', color: '#16a34a', createdAt: 1 }],
        tasks: [
          {
            id: 'pt1',
            petId: 'p1',
            title: 'Käfig gründlich reinigen',
            dueDate: '2026-12-18',
            interval: 'weekly',
            leadDays: 2,
            active: true,
            createdAt: 1,
          },
        ],
        logs: [],
      },
      completePetTask: (taskId) => {
        completed.push(taskId);
        return {
          id: 'plog-1',
          taskId,
          petId: 'p1',
          petName: 'Kiwi',
          species: 'bird',
          color: '#16a34a',
          title: 'Käfig gründlich reinigen',
          date: '2026-12-18',
          completedAt: 1,
        };
      },
      undoPetTask: (logId) => undone.push(logId),
    });
    expect(completed).toEqual(['pt1']);
    expect(res.lines[0].icon).toBe('🐾');
    expect(res.lines[0].text).toContain('Kiwi');
    res.undo?.();
    expect(undone).toEqual(['plog-1']);
  });
});
