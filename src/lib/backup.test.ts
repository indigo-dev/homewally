import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { defaultConfig } from './config';
import { DEFAULT_PERIODS } from './school';

async function loadModules() {
  vi.resetModules();
  vi.stubGlobal('localStorage', fakeStorage());
  const [
    backup,
    todosMod,
    localMod,
    bdayMod,
    shoppingMod,
    weatherMod,
    dashMod,
    frameMod,
    gamesMod,
    soundsMod,
    powerMod,
    navMod,
    voiceMod,
    miniAppsMod,
    timerMod,
  ] = await Promise.all([
    import('./backup'),
    import('./pinboard'),
    import('./localEvents'),
    import('./birthdays'),
    import('./shopping'),
    import('./weather'),
    import('./dashboard'),
    import('./frame'),
    import('../games/store'),
    import('./sounds'),
    import('./power'),
    import('../components/ModuleNav'),
    import('../voice/settings'),
    import('../modules/miniAppsStore'),
    import('../timer/store'),
  ]);
  return {
    backup,
    todosMod,
    localMod,
    bdayMod,
    shoppingMod,
    weatherMod,
    dashMod,
    frameMod,
    gamesMod,
    soundsMod,
    powerMod,
    navMod,
    voiceMod,
    miniAppsMod,
    timerMod,
  };
}

describe('backup destination', () => {
  afterEach(() => {
    vi.doUnmock('../native/launcher');
    vi.doUnmock('../native/platform');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('restores named dashboard pages, empty pages and hand-placed widgets from a JSON backup', async () => {
    const { backup, dashMod } = await loadModules();
    dashMod.dashboardLayout.restore([{ id: 'm', type: 'meds', size: 'm', pos: { 6: { x: 2, y: 1 } } }]);
    dashMod.setPositions('6x3', { m: { x: 0, y: 4 } });
    dashMod.setPositions('4x5', { m: { x: 2, y: 3 } });
    dashMod.addDashboardPage('Haushalt');
    const expected = dashMod.pagesOf();
    const saved = JSON.parse(JSON.stringify(backup.buildBackup(defaultConfig())));
    dashMod.dashboardLayout.restore([]);
    backup.applyBackup(backup.parseBackup(saved), vi.fn());
    expect(dashMod.pagesOf()).toEqual(expected);
    expect(dashMod.pagesOf()[0].widgets[0].pos).toEqual({ 6: { x: 2, y: 1 }, '6x3': { x: 0, y: 4 }, '4x5': { x: 2, y: 3 } });
    expect(dashMod.pagesOf()[1]).toMatchObject({ name: 'Haushalt', widgets: [] });
  });

  it('keeps local waste subscriptions out of backups and ignores links from older files', async () => {
    const { backup } = await loadModules();
    const { wasteSettingsStore } = await import('./waste');
    const local = {
      icsUrl: 'https://example.invalid/local-token',
      icsLastSyncedAt: 12345,
      icsDates: { url: 'https://example.invalid/local-token', bins: {} },
    };
    wasteSettingsStore.restore({ ...local, remindTime: '17:00' });
    const file = backup.buildBackup(defaultConfig());
    expect(JSON.stringify(file)).not.toContain('local-token');
    expect(file.data.wasteSettings).not.toHaveProperty('icsLastSyncedAt');
    const old = {
      ...file,
      data: {
        wasteSettings: { ...file.data.wasteSettings, icsUrl: 'https://example.invalid/other', icsLastSyncedAt: 42, remindTime: '18:00' },
      },
    };
    const parsed = backup.parseBackup(old);
    expect(parsed.data?.wasteSettings).not.toHaveProperty('icsUrl');
    backup.applyBackup(parsed, vi.fn());
    const link = { icsUrl: local.icsUrl, icsLastSyncedAt: local.icsLastSyncedAt };
    expect(wasteSettingsStore.get()).toMatchObject({ ...link, remindTime: '18:00' });
    // restored bins may differ, so dates remembered for the old ones must not remove anything
    expect(wasteSettingsStore.get()).not.toHaveProperty('icsDates');
    wasteSettingsStore.restore({});
    backup.applyBackup(parsed, vi.fn());
    expect(wasteSettingsStore.get()).not.toHaveProperty('icsUrl');
  });

  it('keeps pilot binding and the separate family copy outside private backups and imports', async () => {
    const { backup, shoppingMod } = await loadModules();
    const privateState = { list: [{ itemId: 'bread', qty: 4, addedAt: 20 }], hidden: [], custom: [], bought: {} };
    shoppingMod.shopping.set(privateState);
    const binding = 'fc.family.pilot.binding',
      copy = 'fc.family.pilot.restored';
    localStorage.setItem(binding, 'local-device-only');
    localStorage.setItem(copy, 'separate-family-copy');
    const file = JSON.stringify(backup.buildBackup(defaultConfig()));
    expect(() => backup.parseBackup({ format: 'homewally-family-shopping', version: 1, list: [] })).toThrow();
    expect(file).not.toContain('local-device-only');
    expect(file).not.toContain('separate-family-copy');
    shoppingMod.shopping.set({ ...privateState, list: [] });
    backup.applyBackup(backup.parseBackup(JSON.parse(file)), vi.fn());
    expect(shoppingMod.shopping.get()).toEqual(privateState);
    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(localStorage.getItem(binding)).toBe('local-device-only');
    expect(localStorage.getItem(copy)).toBe('separate-family-copy');
  });

  it('opens the browser picker immediately and writes JSON to the selected file', async () => {
    const { backup } = await loadModules();
    const write = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: async () => ({ write, close }) });
    vi.stubGlobal('window', { showSaveFilePicker });

    const saving = backup.exportBackup(defaultConfig());
    expect(showSaveFilePicker).toHaveBeenCalledWith({
      suggestedName: expect.stringMatching(/-\d{4}-\d{2}-\d{2}\.json$/),
      types: [{ accept: { 'application/json': ['.json'] } }],
    });
    await expect(saving).resolves.toBe(true);
    expect(JSON.parse(write.mock.calls[0][0])).toMatchObject({ app: 'family-calendar', data: expect.any(Object) });
    expect(close).toHaveBeenCalledOnce();
  });

  it('treats dismissing the browser picker as cancellation', async () => {
    const { backup } = await loadModules();
    vi.stubGlobal('window', { showSaveFilePicker: vi.fn().mockRejectedValue(new DOMException('Dismissed', 'AbortError')) });
    await expect(backup.exportBackup(defaultConfig())).resolves.toBe(false);
  });

  it('aborts a failed write and preserves the failure for the caller', async () => {
    const { backup } = await loadModules();
    const error = new DOMException('Disk full', 'QuotaExceededError');
    const abort = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn();
    vi.stubGlobal('window', {
      showSaveFilePicker: async () => ({ createWritable: async () => ({ write: vi.fn().mockRejectedValue(error), close, abort }) }),
    });
    await expect(backup.exportBackup(defaultConfig())).rejects.toBe(error);
    expect(close).not.toHaveBeenCalled();
    expect(abort).toHaveBeenCalledOnce();
  });

  it('uses the standard download when the browser has no save picker', async () => {
    const { backup } = await loadModules();
    vi.useFakeTimers();
    const anchor = { style: {}, click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { createElement: () => anchor, body: { appendChild: vi.fn() } });
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:backup');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    await expect(backup.exportBackup(defaultConfig())).resolves.toBe(true);
    expect(createUrl.mock.calls[0][0]).toMatchObject({ type: 'application/json' });
    expect(anchor).toMatchObject({ href: 'blob:backup', download: expect.stringMatching(/\.json$/) });
    expect(anchor.click).toHaveBeenCalledOnce();
    vi.runAllTimers();
    expect(revokeUrl).toHaveBeenCalledWith('blob:backup');
  });

  it('passes the JSON to the Android document picker and preserves cancellation and errors', async () => {
    const saveTextFile = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('Write failed'));
    vi.doMock('../native/platform', () => ({ capabilities: { nativeFilePicker: true } }));
    vi.doMock('../native/launcher', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../native/launcher')>()),

      saveTextFile,
    }));
    const { backup } = await loadModules();
    await expect(backup.exportBackup(defaultConfig())).resolves.toBe(true);
    expect(saveTextFile).toHaveBeenCalledWith(
      expect.stringMatching(/\.json$/),
      expect.stringContaining('family-calendar'),
      'application/json',
    );
    await expect(backup.exportBackup(defaultConfig())).resolves.toBe(false);
    await expect(backup.exportBackup(defaultConfig())).rejects.toThrow('Write failed');
  });
});

describe('full backup export & import', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rolls back config, orphan cleanup and store changes when localStorage refuses the import', async () => {
    const { backup, todosMod, miniAppsMod } = await loadModules();
    const { configStore } = await import('./config');
    const before = configStore.get();
    configStore.restore(before);
    const old = [{ ...todosMod.newPinboardNote(['m']), text: 'existing' }];
    todosMod.pinboardNotes.set(old);
    miniAppsMod.writeMiniAppStateKey('orphan-app', 'keep', true);
    const changes = vi.fn();
    const unsubscribe = todosMod.pinboardNotes.subscribe(changes);
    const write = localStorage.setItem.bind(localStorage);
    const fail = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'fc.pinboard') throw new DOMException('Full', 'QuotaExceededError');
      write(key, value);
    });
    const incoming = { ...before, settings: { ...before.settings, style: 'clear' as const } };
    const payload = { config: incoming, data: { pinboard: [{ ...old[0], text: 'imported'.repeat(150) }], miniAppStates: {} } };
    expect(() => backup.applyBackup(payload, configStore.set)).toThrow();
    expect(changes).not.toHaveBeenCalled();
    expect(configStore.get()).toEqual(before);
    expect(todosMod.pinboardNotes.get()).toEqual(old);
    configStore.reload();
    todosMod.pinboardNotes.reload();
    expect(configStore.get()).toEqual(before);
    expect(todosMod.pinboardNotes.get()).toEqual(old);
    expect(miniAppsMod.readMiniAppState('orphan-app')).toEqual({ keep: true });
    fail.mockRestore();
    backup.applyBackup(payload, configStore.set);
    expect(todosMod.pinboardNotes.get()).toEqual(payload.data.pinboard);
    unsubscribe();
  });

  it('round-trips family finances and accepts older backups without finance data', async () => {
    const { backup } = await loadModules();
    const { financeSettingsStore, financeStore } = await import('./finance');
    const plan = { memberId: 'child', cents: 800, firstDate: '2026-12-05', frequency: 'monthly' as const };
    const paid = { memberId: 'child', cents: 800, date: '2026-12-05', paidOn: '2026-12-06', period: 'month:2026-12' };
    const chore = { id: 'c1', title: 'Müll rausbringen', cents: 100, icon: '🗑️' };
    const choreLog = { id: 'l1', choreId: 'c1', title: 'Müll rausbringen', icon: '🗑️', memberId: 'child', cents: 100, date: '2026-12-06' };
    const splidGroup = { inviteCode: 'PWJE2BP7A', groupId: 'g1', groupName: 'Urlaub', lastSync: '2026-12-06T10:00:00.000Z' };
    const group = { id: 'grp-1', name: 'Haushalt', icon: '🏠', memberIds: ['child'] };
    const allowanceTx = {
      id: 'tx-1',
      memberId: 'child',
      date: '2026-12-06',
      cents: 500,
      kind: 'credit' as const,
      note: 'Oma',
      createdAt: 1000,
    };
    financeStore.restore({
      plans: [plan],
      paid: [paid],
      expenses: [],
      groups: [{ ...group, splidInviteCode: splidGroup.inviteCode }],
      chores: [chore],
      choreLogs: [choreLog],
      allowanceTxs: [allowanceTx],
      splidGroups: [splidGroup],
    });
    financeSettingsStore.set({
      showInCalendar: false,
      choresEnabled: true,
      featureOrder: ['expenses', 'allowance'],
      enabledFeatures: { expenses: true, allowance: true },
    });
    const exported = backup.buildBackup(defaultConfig());
    expect(JSON.stringify(exported)).not.toContain(splidGroup.inviteCode);
    const payload = backup.parseBackup(exported);
    financeStore.restore({});
    financeSettingsStore.restore({});
    backup.applyBackup(payload, vi.fn());
    expect(financeStore.get()).toEqual({
      plans: [plan],
      paid: [paid],
      expenses: [],
      groups: [group, { id: 'legacy:g1', groupId: 'g1', name: 'Urlaub', icon: '✈️', memberIds: [] }],
      chores: [chore],
      choreLogs: [choreLog],
      allowanceTxs: [allowanceTx],
    });
    expect(financeSettingsStore.get()).toEqual({
      showInCalendar: false,
      choresEnabled: true,
      featureOrder: ['expenses', 'allowance'],
      enabledFeatures: { expenses: true, allowance: true },
    });
    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(financeStore.get().paid).toEqual([paid]);
  });

  it('round-trips prepping supplies and settings and accepts older backups without prepping data', async () => {
    const { backup } = await loadModules();
    const { defaultPreppingState, preppingSettingsStore, preppingStore } = await import('./prepping');
    const item = {
      id: 'prep-1',
      slotId: 'chk-water-store',
      name: 'Trinkwasser',
      category: 'water' as const,
      quantity: 40,
      target: 60,
      unit: 'L',
      location: 'cellar' as const,
      expiresAt: '2027-06-01',
      createdAt: 1000,
    };
    const nextState = {
      ...defaultPreppingState(),
      items: [item],
      checkedIds: ['chk-light-led'],
      skippedIds: ['chk-pet-food'],
      slotNotes: { 'chk-light-led': { location: 'kitchen' as const, note: 'Flurschrank' } },
      plan: { ...defaultPreppingState().plan, meetingPointNear: 'Park', radioStation: '94,3 MHz' },
      drilledOn: '2026-11-08',
    };
    const nextSettings = {
      targetDays: 14,
      householdOverride: 3,
      expiryWarnDays: 60,
      showInCalendar: false,
      features: { stock: true, list: false },
      featureOrder: ['emergency' as const, 'list' as const, 'stock' as const],
    };
    preppingStore.set(nextState);
    preppingSettingsStore.set(nextSettings);

    const payload = backup.parseBackup(backup.buildBackup(defaultConfig()));
    preppingStore.restore({});
    preppingSettingsStore.restore({});
    backup.applyBackup(payload, vi.fn());
    expect(preppingStore.get()).toEqual(nextState);
    expect(preppingSettingsStore.get()).toEqual(nextSettings);

    // Older backup without prepping leaves existing prepping state intact
    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(preppingStore.get().items).toEqual([item]);
  });

  it('round-trips cleaning schedule & flatshare board and migrates legacy flatshare cleaning backups', async () => {
    const { backup } = await loadModules();
    const { defaultCleaningState, cleaningSettingsStore, cleaningStore } = await import('./cleaning');
    const { defaultFlatshareState, flatshareStore } = await import('./flatshare');
    const { presenceStore } = await import('./presence');
    const task = {
      id: 'cl-t1',
      title: 'Bad & WC',
      icon: 'bath' as const,
      color: '#0ea5e9',
      points: 4,
      frequency: 'weekly' as const,
      weekday: 6,
      dueDate: '2026-05-24',
      taskAssign: 'rotation' as const,
      assigneeId: 'm1',
      rotationOrder: ['m1', 'm2'],
      steps: ['Spiegel', 'Dusche'],
      stepsDone: [0],
      active: true,
      createdAt: 1,
    };
    const noticed = { ...task, id: 'cl-t2', frequency: 'demand' as const, weekday: undefined, noticedAt: 5 };
    const log = {
      id: 'cl-l1',
      taskId: 'cl-t1',
      taskTitle: 'Bad & WC',
      icon: 'bath' as const,
      color: '#0ea5e9',
      memberId: 'm1',
      points: 4,
      date: '2026-05-17',
      completedAt: 3,
      thanked: true,
    };
    const nextCleaning = { ...defaultCleaningState(), tasks: [task, noticed], logs: [log] };
    const nextCleaningSettings = { showInCalendar: false };
    const nextFlatshare = {
      ...defaultFlatshareState(),
      supplies: [{ id: 'wg-s1', name: 'Toilettenpapier', emoji: '🧻', status: 'low' as const, claimedBy: 'm1' }],
      rules: [{ id: 'wg-r1', title: 'Ruhe', body: '', emoji: '🤫', quiet: { from: '22:00', to: '07:00', weekdays: true } }],
      notes: [
        { id: 'wg-n1', text: 'Paket im Flur', color: 'amber' as const, authorId: 'm1', pinned: true, createdAt: 100 },
        {
          id: 'wg-n2',
          text: 'Party',
          color: 'amber' as const,
          authorId: 'm1',
          pinned: false,
          createdAt: 200,
          from: Date.now() + 3_600_000,
          to: Date.now() + 7_200_000,
          level: 'loud' as const,
        },
      ],
      replies: { 'wg-n2': { m2: 'join' as const } },
    };
    cleaningStore.set(nextCleaning);
    cleaningSettingsStore.set(nextCleaningSettings);
    flatshareStore.set(nextFlatshare);

    const payload = backup.parseBackup(backup.buildBackup(defaultConfig()));
    cleaningStore.restore({});
    cleaningSettingsStore.restore({});
    flatshareStore.restore({});
    backup.applyBackup(payload, vi.fn());
    expect(cleaningStore.get()).toEqual(nextCleaning);
    expect(cleaningSettingsStore.get()).toEqual(nextCleaningSettings);
    expect(flatshareStore.get()).toEqual(nextFlatshare);

    // Older backup without cleaning/flatshare leaves existing state intact
    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(cleaningStore.get().tasks).toEqual([task, noticed]);

    // Legacy backup that still stored tasks inside `flatshare` migrates them cleanly into `cleaning`
    cleaningStore.restore({});
    const legacy = {
      ...backup.buildBackup(defaultConfig()),
      data: { flatshare: { tasks: [task], logs: [], supplies: nextFlatshare.supplies, rules: [], notes: [], presence: { m1: 'home' } } },
    };
    backup.applyBackup(backup.parseBackup(legacy), vi.fn());
    expect(cleaningStore.get().tasks).toEqual([task]);
    expect(flatshareStore.get().supplies).toEqual(nextFlatshare.supplies);
    // … and who is at home, which the board kept as well
    expect(presenceStore.get()).toEqual({ m1: { status: 'home' } });
    presenceStore.set({ m2: { status: 'school', since: 5 } });
    const own = backup.parseBackup(backup.buildBackup(defaultConfig()));
    presenceStore.restore({});
    backup.applyBackup(own, vi.fn());
    expect(presenceStore.get()).toEqual({ m2: { status: 'school', since: 5 } });
  });

  it('round-trips long-term reminders and settings and accepts older backups without reminders', async () => {
    const { backup } = await loadModules();
    const { defaultRemindersState, remindersSettingsStore, remindersStore } = await import('./reminders');
    const nextState = {
      ...defaultRemindersState(),
      entities: [{ id: 'rm-e1', kind: 'caravan' as const, name: 'Wohnwagen', color: '#0d9488', createdAt: 1 }],
      items: [
        {
          id: 'rm-i1',
          entityId: 'rm-e1',
          title: 'Gasprüfung',
          dueDate: '2027-05-15',
          interval: '2y' as const,
          leadDays: 60,
          active: true,
          createdAt: 1,
        },
      ],
    };
    const nextSettings = { showInCalendar: false, nudgesEnabled: true, nudgeHour: 18, costsEnabled: true };
    remindersStore.set(nextState);
    remindersSettingsStore.set(nextSettings);

    const payload = backup.parseBackup(backup.buildBackup(defaultConfig()));
    remindersStore.restore({});
    remindersSettingsStore.restore({});
    backup.applyBackup(payload, vi.fn());
    expect(remindersStore.get()).toEqual(nextState);
    expect(remindersSettingsStore.get()).toEqual(nextSettings);

    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(remindersStore.get().entities).toEqual(nextState.entities);
  });

  it('exports and restores settings, timetables, and all module data while keeping the voice API key private', async () => {
    const m = await loadModules();

    const cfg = defaultConfig();
    cfg.settings.installedStyles = ['wally', 'aurora'];
    cfg.settings.style = 'aurora';
    cfg.members = [
      {
        id: 'm1',
        name: 'Lena',
        color: '#a855f7',
        avatar: { type: 'emoji', value: '🦄' },
        timetable: {
          schoolType: 'gymnasium',
          subjectRooms: { ma: '204', de: '' },
          periods: DEFAULT_PERIODS.map((p) => ({ ...p })),
          cells: [
            ['de', 'ma', null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null],
          ],
        },
      },
    ];
    cfg.calendars = [{ id: 'c1', name: 'Familie', url: 'https://example.com/a.ics', memberIds: ['m1'], enabled: true }];
    cfg.school = { colors: { ma: '#ff0000' }, custom: [{ id: 'ag', name: 'Robotik', short: 'Rob', color: '#00aa88' }] };

    m.todosMod.pinboardNotes.set([
      {
        id: 't1',
        text: 'Milch kaufen',
        memberIds: ['m1'],
        done: false,
        createdAt: 1000,
        x: 40,
        y: 60,
        boards: { wide: { x: 40, y: 60, size: 1.2 }, 'phone:m1': { x: 10, y: 15, size: 0.75 } },
      },
    ]);
    m.localMod.localEvents.set([
      {
        id: 'le1',
        title: 'Fußballtraining',
        date: '2026-11-10',
        allDay: false,
        startTime: '15:00',
        endTime: '16:30',
        repeat: 'weekly',
        memberIds: ['m1'],
        createdAt: 1000,
      },
    ]);
    m.bdayMod.birthdays.set([{ id: 'bd1', name: 'Oma Hilde', month: 5, day: 14, year: 1956, createdAt: 1000 }]);
    m.shoppingMod.shopping.set({
      list: [{ itemId: 'milk', qty: 2, addedAt: 1000 }],
      custom: [{ id: 'custom-1', name: 'Hafermilch', cat: 'dairy', emoji: '🥛', custom: true }],
      hidden: ['butter'],
      bought: { milk: 5 },
    });
    m.weatherMod.weatherSettings.set({
      places: [{ id: 'p1', name: 'Berlin', lat: 52.52, lon: 13.4 }],
      activeId: 'p1',
    });
    m.dashMod.dashboardLayout.set([{ id: 'w1', type: 'pinboard', size: 'l' }]);
    m.frameMod.frameSettings.set({ ...m.frameMod.frameSettings.get(), intervalSec: 300, clockFace: 'a-minimal', motion: false });
    m.gamesMod.gamesSettingsStore.set({ enabled: true, dailyMinutes: 30, from: 14, to: 19 });
    m.gamesMod.gamesRecordsStore.set({ 'mines:easy': { m1: 42 } });
    m.gamesMod.gamesThemesStore.set({
      mines: 'ocean',
      tiles: 'ocean',
      gems: 'space',
      paddle: 'retro',
      bricks: 'neon',
      rockets: 'desert',
      pool: 'slate',
      minigolf: 'night',
      pinball: 'neon',
      hopper: 'space',
      flappy: 'sunset',
      things: 'midnight',
    });
    m.soundsMod.updateSoundSettings({ volume: 0.75, reminderMinutes: 10, reminderSpeak: true, quietFrom: 22 });
    m.powerMod.updatePowerSettings({ sleepEnabled: true, sleepMinutes: 8, trigger: 'silence', method: 'dim', wakeOnSound: true });
    m.navMod.moduleOrderStore.set(['pinboard', 'shopping', 'calendar', 'timetable', 'weather', 'frame', 'games', 'apps']);
    m.miniAppsMod.setBuiltInMiniAppEnabled('weather', false);
    m.miniAppsMod.setBuiltInMiniAppEnabled('timer', true);
    m.miniAppsMod.writeMiniAppStateKey('demo-ext', 'minutesToday', 45);
    m.timerMod.toggleTimer(m.timerMod.startTimer({ label: 'Nudeln', icon: '🍝', category: 'kitchen', minutes: 10 }).id);
    m.timerMod.saveTimerFavorite({ label: 'Stoßlüften', icon: '🪟', minutes: 8 });
    m.timerMod.updateTimerSettings({ defaultCategory: 'own', announceOnFinish: false });
    m.voiceMod.updateVoiceSettings({
      provider: 'openai',
      enabled: true,
      apiKey: 'SECRET-KEY-123',
      openaiApiKey: 'sk-SECRET-OPENAI-999',
      speak: false,
      conversationLanguage: 'en',
      geminiVoice: 'Kore',
      openaiVoice: 'cedar',
      ttsVoice: 'de-de-x-deb-local',
      wakeWord: true,
    });

    const raw = JSON.parse(JSON.stringify(m.backup.buildBackup(cfg)));

    // API keys must never appear in the exported JSON
    expect(JSON.stringify(raw)).not.toContain('SECRET-KEY-123');
    expect(JSON.stringify(raw)).not.toContain('sk-SECRET-OPENAI-999');
    expect(raw.data.voice).toEqual({
      enabled: true,
      provider: 'openai',
      speak: false,
      conversationLanguage: 'en',
      geminiVoice: 'Kore',
      openaiVoice: 'cedar',
      ttsVoice: 'de-de-x-deb-local',
      wakeWord: true,
    });

    // Import onto a fresh device that already has its own local API keys and a stale mini-app state
    const target = await loadModules();
    target.voiceMod.updateVoiceSettings({ apiKey: 'LOCAL-DEVICE-KEY', openaiApiKey: 'sk-LOCAL-OPENAI' });
    target.miniAppsMod.writeMiniAppStateKey('orphan-app', 'stale', true);

    const parsed = target.backup.parseBackup(raw);
    let appliedConfig = defaultConfig();
    target.backup.applyBackup(parsed, (c) => {
      appliedConfig = c;
    });

    expect(target.miniAppsMod.readMiniAppState('orphan-app')).toEqual({});

    expect(appliedConfig.settings.style).toBe('aurora');
    expect(appliedConfig.settings.installedStyles).toEqual(['wally', 'aurora']);
    expect(appliedConfig.members[0].timetable?.cells[0][0]).toBe('de');
    expect(appliedConfig.members[0].timetable?.subjectRooms).toEqual({ ma: '204', de: '' });
    expect(appliedConfig.school.custom[0].name).toBe('Robotik');
    expect(target.todosMod.pinboardNotes.get()).toHaveLength(1);
    expect(target.todosMod.pinboardNotes.get()[0].text).toBe('Milch kaufen');
    expect(target.todosMod.pinboardNotes.get()[0].boards).toEqual({
      wide: { x: 40, y: 60, size: 1.2 },
      'phone:m1': { x: 10, y: 15, size: 0.75 },
    });
    expect(target.localMod.localEvents.get()).toHaveLength(1);
    expect(target.localMod.localEvents.get()[0]).toMatchObject({ title: 'Fußballtraining', repeat: 'weekly', startTime: '15:00' });
    expect(target.bdayMod.birthdays.get()).toHaveLength(1);
    expect(target.bdayMod.birthdays.get()[0]).toMatchObject({ name: 'Oma Hilde', month: 5, day: 14, year: 1956 });
    expect(target.shoppingMod.shopping.get().list[0].qty).toBe(2);
    expect(target.shoppingMod.shopping.get().custom[0].name).toBe('Hafermilch');
    expect(target.weatherMod.weatherSettings.get().places[0].name).toBe('Berlin');
    expect(target.dashMod.dashboardLayout.get()).toEqual([{ id: 'w1', type: 'pinboard', size: 'l' }]);
    expect(target.frameMod.frameSettings.get().intervalSec).toBe(300);
    expect(target.frameMod.frameSettings.get().clockFace).toBe('a-minimal');
    expect(target.gamesMod.gamesSettingsStore.get()).toEqual({ enabled: true, dailyMinutes: 30, from: 14, to: 19 });
    expect(target.gamesMod.gamesRecordsStore.get()).toEqual({ 'mines:easy': { m1: 42 } });
    expect(target.gamesMod.gamesThemesStore.get()).toEqual({
      mines: 'ocean',
      tiles: 'ocean',
      gems: 'space',
      paddle: 'retro',
      bricks: 'neon',
      rockets: 'desert',
      pool: 'slate',
      minigolf: 'night',
      pinball: 'neon',
      hopper: 'space',
      flappy: 'sunset',
      things: 'midnight',
    });
    expect(target.soundsMod.soundSettings.get()).toMatchObject({ volume: 0.75, reminderMinutes: 10, reminderSpeak: true, quietFrom: 22 });
    expect(target.powerMod.powerSettings.get()).toMatchObject({
      sleepEnabled: true,
      sleepMinutes: 8,
      trigger: 'silence',
      method: 'dim',
      wakeOnSound: true,
    });
    expect(target.navMod.moduleOrderStore.get().slice(0, 2)).toEqual(['pinboard', 'shopping']);
    expect(target.miniAppsMod.miniAppsStore.get().builtInEnabled.weather).toBe(false);
    expect(target.miniAppsMod.miniAppsStore.get().builtInEnabled.timer).toBe(true);
    expect(target.miniAppsMod.readMiniAppState('demo-ext')).toEqual({ minutesToday: 45 });
    expect(target.timerMod.timerStore.get().activeTimers).toHaveLength(1);
    expect(target.timerMod.timerStore.get().activeTimers[0].label).toBe('Nudeln');
    expect(target.timerMod.timerStore.get().favorites).toMatchObject([{ label: 'Stoßlüften', icon: '🪟', minutes: 8 }]);
    expect(target.timerMod.timerSettingsStore.get()).toEqual({
      defaultCategory: 'own',
      announceOnFinish: false,
    });
    expect(target.voiceMod.getVoiceSettings()).toEqual({
      enabled: true,
      provider: 'openai',
      apiKey: 'LOCAL-DEVICE-KEY',
      openaiApiKey: 'sk-LOCAL-OPENAI',
      speak: false,
      conversationLanguage: 'en',
      geminiVoice: 'Kore',
      openaiVoice: 'cedar',
      ttsVoice: 'de-de-x-deb-local',
      wakeWord: true,
    });
  });

  it('stays backward-compatible with older config-only backups without data', async () => {
    const m = await loadModules();
    m.todosMod.pinboardNotes.set([{ id: 'existing', text: 'Bleibt erhalten', memberIds: ['m1'], done: false, createdAt: 1 }]);

    const legacy = { ...defaultConfig(), members: [{ id: 'm1', name: 'Max', color: '#22a06b', avatar: { type: 'initials' } }] };
    const parsed = m.backup.parseBackup(legacy);
    let applied = defaultConfig();
    m.backup.applyBackup(parsed, (c) => {
      applied = c;
    });

    expect(applied.members[0].name).toBe('Max');
    expect(m.todosMod.pinboardNotes.get()[0].id).toBe('existing');
  });

  it('backs up mini-app storage states across backup/restore without reinstalling external apps', async () => {
    const source = await loadModules();
    source.miniAppsMod.writeMiniAppStateKey('sample-wapp', 'minutesToday', 30);
    const raw = JSON.parse(JSON.stringify(source.backup.buildBackup(defaultConfig())));

    const target = await loadModules();
    target.backup.applyBackup(target.backup.parseBackup(raw), () => {});
    expect(target.miniAppsMod.miniAppsStore.get().installed).toEqual([]);
    expect(target.miniAppsMod.readMiniAppState('sample-wapp')).toEqual({ minutesToday: 30 });
  });

  it('stays backward-compatible with older data backups and migrates legacy study-timer installs to built-in timer', async () => {
    const m = await loadModules();
    m.voiceMod.updateVoiceSettings({ apiKey: 'KEEP-KEY', wakeWord: true });
    m.powerMod.updatePowerSettings({ sleepEnabled: true, sleepMinutes: 10 });

    const older = {
      ...defaultConfig(),
      data: {
        games: { themes: { tiles: 'night' } },
        voice: { model: 'gemini-3.5-flash', speak: false },
        miniApps: {
          installed: [{ manifest: { schemaVersion: 1, id: 'study-timer', name: 'Study Timer' } }],
        },
      },
    };
    const parsed = m.backup.parseBackup(older);
    m.backup.applyBackup(parsed, () => {});
    expect(m.miniAppsMod.miniAppsStore.get().builtInEnabled.timer).toBe(true);
    expect(m.miniAppsMod.miniAppsStore.get().installed).toEqual([]);

    // missing fields must not crash or wipe existing device defaults/settings
    expect(m.gamesMod.gamesThemesStore.get()).toEqual({
      mines: 'classic',
      tiles: 'night',
      gems: 'jewels',
      paddle: 'midnight',
      bricks: 'arcade',
      rockets: 'night',
      pool: 'emerald',
      minigolf: 'modern',
      pinball: 'arcade',
      hopper: 'meadow',
      flappy: 'day',
      things: 'paper',
    });
    expect(m.voiceMod.getVoiceSettings()).toEqual({
      enabled: false,
      provider: 'gemini',
      apiKey: 'KEEP-KEY',
      openaiApiKey: '',
      speak: false,
      conversationLanguage: 'auto',
      geminiVoice: '',
      openaiVoice: '',
      ttsVoice: '',
      wakeWord: true,
    });
    expect(m.powerMod.powerSettings.get()).toMatchObject({ sleepEnabled: true, sleepMinutes: 10 });
  });

  it('round-trips built-in Wapp stores, birthday settings, todo settings, and apps settings', async () => {
    const { backup } = await loadModules();
    const [
      { pinboardSettingsStore, pinboardFacts },
      { birthdaySettingsStore },
      { medsStore },
      { schoolExtrasStore, schoolSettingsStore },
      { wasteStore, wasteSettingsStore },
      { cycleStore, cycleSettingsStore },
      { mealsStore, mealsSettingsStore },
      { trainingStore, trainingSettingsStore },
      { studyStore, studySettingsStore },
      { studyFocusStore },
      { departuresStore },
      { appsSettingsStore },
      { petsStore, petsSettingsStore },
      { healthStore, healthSettingsStore },
    ] = await Promise.all([
      import('./pinboard'),
      import('./birthdays'),
      import('./meds'),
      import('./schoolExtras'),
      import('./waste'),
      import('./cycle'),
      import('./meals'),
      import('./training'),
      import('./study'),
      import('./studyFocus'),
      import('./departures'),
      import('../apps/categories'),
      import('./pets'),
      import('./health'),
    ]);

    pinboardSettingsStore.set({ showInCalendar: false, remindMorning: false, remindTime: '08:00' });
    pinboardFacts.set([
      {
        id: 'fact-1',
        category: 'sizes',
        title: 'Sitzknochenabstand',
        value: '13 cm',
        memberIds: ['m1'],
        createdAt: 1,
      },
    ]);
    birthdaySettingsStore.set({
      showInCalendar: false,
      featureOrder: ['year', 'upcoming'],
      enabledFeatures: { upcoming: true, year: true },
    });
    medsStore.set({
      medications: [
        {
          id: 'med1',
          name: 'Vitamin C',
          dosage: '500 mg',
          active: true,
          schedule: { kind: 'daily', slots: ['morning'] },
          createdAt: 1,
          scheduleFrom: 12345,
        },
      ],
      logs: [],
      settings: {
        showInCalendar: false,
        remind: false,
        calendarMode: 'individual',
        featureOrder: ['plan', 'today'],
        enabledFeatures: { today: true, plan: true, history: false },
      },
    });
    schoolExtrasStore.set({
      supplies: [{ id: 'sup1', name: 'Heft A4', status: 'needed', createdAt: 1 }],
      exams: [{ id: 'ex1', title: 'Bio', date: '2026-12-10', kind: 'exam', createdAt: 1 }],
      homework: [{ id: 'hw1', title: 'S. 12', dueDate: '2026-12-11', done: false, createdAt: 1 }],
      teachers: [{ id: 't1', memberId: 'm1', name: 'Frau Weber', subjectIds: ['ma'], isClassTeacher: true }],
      grades: [
        { id: 'g1', memberId: 'm1', subjectId: 'ma', value: 1.7, kind: 'written', title: 'Arbeit 1', date: '2026-12-01' },
        { id: 'g2', memberId: 'm1', subjectId: 'ma', value: 2, kind: 'test', title: 'Test', date: '2026-12-02', term: '2026-1' },
      ],
      reportCards: [{ id: 'rc1', memberId: 'm1', title: '2025/26 Halbjahr', date: '2026-01-30', term: '2025-1', grades: { ma: 2 } }],
      packHints: { sp: 'Hallenschuhe' },
      syncSuppliesToShopping: false,
    });
    schoolSettingsStore.set({
      featureOrder: ['teachers', 'timetable', 'tasks', 'grades', 'supplies', 'pack'],
      enabledFeatures: { overview: true, timetable: true, teachers: true, tasks: true, grades: false, supplies: true, pack: false },
      subjectDisplay: 'short',
      homeworkInCalendar: false,
    });
    wasteStore.set({
      bins: [
        {
          id: 'bin1',
          kind: 'paper',
          name: 'Papier',
          color: '#2563eb',
          active: true,
          schedule: { kind: 'weekly', weekday: 2 },
          overrides: { '2026-06-09': '2026-06-10' },
        },
      ],
      putOut: { 'bin1:2026-06-10': '2026-06-09T18:00:00Z' },
    });
    wasteSettingsStore.set({
      showInCalendar: false,
      remindEveningBefore: false,
      remindTime: '20:00',
      defaultView: 'month',
      assignMembers: true,
    });
    cycleStore.set({ logs: [{ date: '2026-12-01', flow: 'medium' }] });
    cycleSettingsStore.set({
      defaultCycleLength: 30,
      defaultPeriodLength: 4,
      showFertileWindow: false,
      discreetMode: true,
      showInCalendar: true,
    });
    mealsStore.set({ recipes: [], favoriteIds: ['cat-curry'], plan: { '2026-12-06:dinner': { recipeId: 'cat-curry' } } });
    mealsSettingsStore.set({ showBreakfast: true, showInCalendar: true });
    trainingStore.set({
      plan: [{ id: 'tp1', title: 'Lauf', category: 'cardio', weekday: 1, durationMin: 30, active: true }],
      logs: [
        { id: 'tl1', date: '2026-12-06', planId: 'tp1', title: 'Lauf', category: 'cardio', durationMin: 32, distanceKm: 5.5, loggedAt: 1 },
      ],
    });
    trainingSettingsStore.set({
      showInCalendar: false,
      pausedMembers: { m1: true },
    });
    studyStore.set({
      courses: [
        {
          id: 'sc1',
          exceptions: [{ from: '2026-11-10', through: '2026-11-10' }],
          title: 'Info',
          short: 'INF',
          kind: 'lecture',
          color: '#2563eb',
          scheduleMode: 'dates',
          weekday: 2,
          dates: ['2026-11-10', '2026-11-24'],
          start: '10:00',
          end: '11:30',
        },
      ],
      deadlines: [{ id: 'due', title: 'Paper', kind: 'paper', date: '2026-11-12', progress: 100, done: false, memberId: 'm1' }],
      sessions: [{ id: 'learned', date: '2026-11-10', minutes: 25, memberId: 'm1' }],
    });
    studyFocusStore.set({ id: 'transient-focus', minutes: 25, pause: false, end: null, remaining: 30000, memberId: 'm1' });
    studySettingsStore.set({
      termType: 'trimester',
      termName: 'HT 26',
      termStart: '2026-09-01',
      termEnd: '2026-12-31',
      targetCredits: 25,
      showInCalendar: false,
      featureOrder: ['deadlines', 'schedule', 'focus'],
      enabledFeatures: { schedule: true, deadlines: true, focus: true },
    });
    departuresStore.set({
      stops: [{ id: 'st1', name: 'Hbf', walkMin: 5, products: ['bus'], memberIds: [] }],
      routes: [],
      trafficProvider: 'valhalla',
    });
    appsSettingsStore.set({ defaultView: 'categories' });
    petsStore.set({
      supplies: [],
      pets: [
        {
          id: 'p1',
          name: 'Bello',
          species: 'dog',
          color: '#b45309',
          chipNumber: '276098106543210',
          allergies: 'Fish',
          lastVaccine: '2026-10-10',
          createdAt: 1,
        },
      ],
      tasks: [
        {
          id: 'pt1',
          petId: 'p1',
          title: 'Wurmkur',
          endDate: '2027-04-10',
          shareNotes: true,
          dueDate: '2027-01-10',
          interval: '3m',
          leadDays: 7,
          active: true,
          createdAt: 2,
        },
      ],
      logs: [],
    });
    petsSettingsStore.set({ showInCalendar: false });
    healthStore.set({
      profiles: { m1: { memberId: 'm1', bloodType: 'A+', gpName: 'Dr. Schneider' } },
      vaccines: [
        { id: 'v1', memberId: 'm1', name: 'Tetanus', lastDate: '2020-05-01', validUntil: '2030-05-01', boosterYears: 10, createdAt: 1 },
      ],
      allergies: [{ id: 'al1', memberId: 'm1', name: 'Birkenpollen', kind: 'allergy', severity: 'moderate', createdAt: 1 }],
      conditions: [],
      checkups: [],
      appointments: [
        { id: 'ap1', memberId: 'm1', title: 'Zahnkontrolle', specialty: 'dentist', date: '2027-02-01', time: '10:00', createdAt: 1 },
      ],
    });
    healthSettingsStore.set({
      showInCalendar: false,
      featureOrder: ['vaccines', 'overview', 'appointments'],
      enabledFeatures: { overview: true, vaccines: true, appointments: false },
    });

    const raw = JSON.parse(JSON.stringify(backup.buildBackup(defaultConfig())));

    pinboardSettingsStore.restore({});
    pinboardFacts.restore([]);
    birthdaySettingsStore.restore({});
    medsStore.restore({});
    schoolExtrasStore.restore({});
    schoolSettingsStore.restore({});
    wasteStore.restore({});
    wasteSettingsStore.restore({});
    cycleStore.restore({});
    cycleSettingsStore.restore({});
    mealsStore.restore({});
    mealsSettingsStore.restore({});
    trainingStore.restore({});
    trainingSettingsStore.restore({});
    studyStore.restore({});
    studySettingsStore.restore({});
    departuresStore.restore({});
    appsSettingsStore.restore({});
    petsStore.restore({});
    petsSettingsStore.restore({});
    healthStore.restore({});
    healthSettingsStore.restore({});

    backup.applyBackup(backup.parseBackup(raw), vi.fn());

    expect(pinboardSettingsStore.get()).toMatchObject({ showInCalendar: false });
    expect(pinboardFacts.get()).toMatchObject([
      { id: 'fact-1', category: 'sizes', title: 'Sitzknochenabstand', value: '13 cm', memberIds: ['m1'] },
    ]);
    expect(birthdaySettingsStore.get()).toEqual({
      showInCalendar: false,
      featureOrder: ['year', 'upcoming'],
      enabledFeatures: { upcoming: true, year: true },
    });
    expect(medsStore.get().medications[0].name).toBe('Vitamin C');
    expect(medsStore.get().medications[0].scheduleFrom).toBe(12345);
    expect(medsStore.get().settings).toMatchObject({ featureOrder: ['plan', 'today'], enabledFeatures: { history: false } });
    expect(schoolExtrasStore.get().supplies[0].name).toBe('Heft A4');
    expect(schoolExtrasStore.get().grades[0].term).toBeUndefined();
    expect(schoolExtrasStore.get().grades[1]).toMatchObject({ kind: 'test', term: '2026-1' });
    expect(schoolExtrasStore.get().reportCards[0].term).toBe('2025-1');
    expect(schoolSettingsStore.get().subjectDisplay).toBe('short');
    expect(schoolSettingsStore.get().homeworkInCalendar).toBe(false);
    // A backup from before the overview existed: it moves in front, the rest keeps its order.
    expect(schoolSettingsStore.get().featureOrder.slice(0, 3)).toEqual(['overview', 'teachers', 'timetable']);
    expect(schoolSettingsStore.get().enabledFeatures.tasks).toBe(true);
    expect(wasteStore.get().bins[0].name).toBe('Papier');
    expect(wasteStore.get().bins[0].overrides).toEqual({ '2026-06-09': '2026-06-10' });
    expect(wasteStore.get().putOut['bin1:2026-06-10']).toBe('2026-06-09T18:00:00Z');
    expect(wasteSettingsStore.get()).toMatchObject({ remindTime: '20:00', defaultView: 'month', assignMembers: true });
    expect(cycleStore.get().logs[0].date).toBe('2026-12-01');
    expect(cycleSettingsStore.get().discreetMode).toBe(true);
    expect(mealsStore.get().favoriteIds).toEqual(['cat-curry']);
    expect(mealsSettingsStore.get().showBreakfast).toBe(true);
    expect(trainingStore.get().logs[0]).toMatchObject({ title: 'Lauf', distanceKm: 5.5 });
    expect(trainingSettingsStore.get()).toMatchObject({
      showInCalendar: false,
      pausedMembers: { m1: true },
    });
    expect(studyStore.get().courses[0]).toMatchObject({
      exceptions: [{ from: '2026-11-10', through: '2026-11-10' }],
      short: 'INF',
      scheduleMode: 'dates',
      dates: ['2026-11-10', '2026-11-24'],
    });
    expect(studyStore.get().deadlines[0]).toMatchObject({ progress: 100, done: false, memberId: 'm1' });
    expect(studyStore.get().sessions[0]).toMatchObject({ minutes: 25, memberId: 'm1' });
    expect(JSON.stringify(raw)).not.toContain('transient-focus');
    expect(studyFocusStore.get()).toBeNull();
    expect(studySettingsStore.get()).toMatchObject({
      termType: 'trimester',
      termStart: '2026-09-01',
      termEnd: '2026-12-31',
      featureOrder: ['deadlines', 'schedule', 'focus'],
      enabledFeatures: { schedule: true, deadlines: true, focus: true },
    });
    expect(departuresStore.get().stops[0].name).toBe('Hbf');
    expect(appsSettingsStore.get()).toEqual({ defaultView: 'categories' });
    expect(petsStore.get().pets[0]).toMatchObject({
      name: 'Bello',
      species: 'dog',
      chipNumber: '276098106543210',
      allergies: 'Fish',
      lastVaccine: '2026-10-10',
    });
    expect(petsStore.get().tasks[0]).toMatchObject({ title: 'Wurmkur', endDate: '2027-04-10', shareNotes: true });
    expect(petsSettingsStore.get()).toEqual({ showInCalendar: false });
    expect(healthStore.get().profiles.m1.bloodType).toBe('A+');
    expect(healthStore.get().vaccines[0].name).toBe('Tetanus');
    expect(healthStore.get().appointments[0].title).toBe('Zahnkontrolle');
    expect(healthSettingsStore.get()).toEqual({
      showInCalendar: false,
      featureOrder: ['vaccines', 'overview', 'appointments'],
      enabledFeatures: { overview: true, vaccines: true, appointments: false },
    });
  });

  it('round-trips My Day tasks and per-person settings and stays backward-compatible with older backups', async () => {
    const { backup } = await loadModules();
    const { myDaySettingsStore, myDayStore, defaultMyDaySettings } = await import('./myday');
    myDayStore.restore({
      tasks: [
        {
          id: 'md-1',
          text: 'Paket abholen',
          memberIds: ['m1'],
          due: '2026-12-25',
          bucket: 'evening',
          done: false,
          createdAt: 1000,
        },
      ],
      snoozed: {},
      checkins: {},
    });
    myDaySettingsStore.restore({
      ...defaultMyDaySettings(),
      eveningFrom: '19:30',
      memberPrefs: { m1: { sources: { waste: false, health: true }, groupMeds: false } },
    });

    const exported = JSON.parse(JSON.stringify(backup.buildBackup(defaultConfig())));
    myDayStore.restore({ tasks: [], snoozed: {}, checkins: {} });
    myDaySettingsStore.restore(defaultMyDaySettings());

    backup.applyBackup(backup.parseBackup(exported), vi.fn());
    expect(myDayStore.get().tasks[0]).toMatchObject({ id: 'md-1', text: 'Paket abholen', bucket: 'evening' });
    expect(myDaySettingsStore.get().eveningFrom).toBe('19:30');
    expect(myDaySettingsStore.get().memberPrefs.m1).toEqual({ sources: { waste: false, health: true }, groupMeds: false });

    // Older backup without myday fields remains importable
    const legacy = { ...exported, data: { ...exported.data } };
    delete legacy.data.myday;
    delete legacy.data.mydaySettings;
    expect(() => backup.applyBackup(backup.parseBackup(legacy), vi.fn())).not.toThrow();
  });

  it('never exports proxyKey, preserves local proxyKey on import, and round-trips local notification settings', async () => {
    const { backup } = await loadModules();
    const { configStore } = await import('./config');
    const { localNotificationSettingsStore } = await import('./localNotifications');
    const cfg = defaultConfig();
    cfg.settings.proxyKey = 'super-secret-worker-key';
    configStore.set(cfg);
    localNotificationSettingsStore.restore({ enabled: true, reminders: true, waste: false, meds: true, birthdays: false, training: false });

    const exported = JSON.parse(JSON.stringify(backup.buildBackup(cfg)));
    expect(exported.settings.proxyKey).toBe('');
    expect(JSON.stringify(exported)).not.toContain('super-secret-worker-key');

    // Simulate importing onto a device with its own local proxyKey
    const localCfg = defaultConfig();
    localCfg.settings.proxyKey = 'device-local-key';
    configStore.set(localCfg);
    localNotificationSettingsStore.restore({});

    let appliedCfg = localCfg;
    backup.applyBackup(backup.parseBackup({ ...exported, settings: { ...exported.settings, proxyKey: 'foreign-key' } }), (next) => {
      appliedCfg = next;
      configStore.set(next);
    });
    expect(appliedCfg.settings.proxyKey).toBe('device-local-key');
    expect(localNotificationSettingsStore.get()).toEqual({
      enabled: true,
      reminders: true,
      waste: false,
      meds: true,
      birthdays: false,
      training: false,
    });
  });
});
