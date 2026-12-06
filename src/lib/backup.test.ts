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
  ] = await Promise.all([
    import('./backup'),
    import('./todos'),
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
  };
}

describe('backup destination', () => {
  afterEach(() => {
    vi.doUnmock('../native/launcher');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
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
    vi.doMock('../native/launcher', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../native/launcher')>()),
      isNative: true,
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

  it('round-trips family finances and accepts older backups without finance data', async () => {
    const { backup } = await loadModules();
    const { financeStore } = await import('./finance');
    const plan = { memberId: 'child', cents: 800, firstDate: '2026-12-05', frequency: 'monthly' as const };
    const paid = { memberId: 'child', cents: 800, date: '2026-12-05', paidOn: '2026-12-06', period: 'month:2026-12' };
    const chore = { id: 'c1', title: 'Müll rausbringen', cents: 100, icon: '🗑️' };
    const choreLog = { id: 'l1', choreId: 'c1', title: 'Müll rausbringen', icon: '🗑️', memberId: 'child', cents: 100, date: '2026-12-06' };
    const splidGroup = { inviteCode: 'PWJE2BP7A', groupId: 'g1', groupName: 'Urlaub', lastSync: '2026-12-06T10:00:00.000Z' };
    financeStore.set({ plans: [plan], paid: [paid], expenses: [], chores: [chore], choreLogs: [choreLog], splidGroups: [splidGroup] });
    const payload = backup.parseBackup(backup.buildBackup(defaultConfig()));
    financeStore.restore({});
    backup.applyBackup(payload, vi.fn());
    expect(financeStore.get()).toEqual({
      plans: [plan],
      paid: [paid],
      expenses: [],
      chores: [chore],
      choreLogs: [choreLog],
      splidGroups: [splidGroup],
    });
    backup.applyBackup(backup.parseBackup(defaultConfig()), vi.fn());
    expect(financeStore.get().paid).toEqual([paid]);
  });

  it('exports and restores settings, timetables, and all module data while keeping the voice API key private', async () => {
    const m = await loadModules();

    const cfg = defaultConfig();
    cfg.settings.style = 'aurora';
    cfg.members = [
      {
        id: 'm1',
        name: 'Lena',
        color: '#a855f7',
        avatar: { type: 'emoji', value: '🦄' },
        timetable: {
          schoolType: 'gymnasium',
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

    m.todosMod.todos.set([{ id: 't1', text: 'Milch kaufen', memberIds: ['m1'], done: false, createdAt: 1000, x: 40, y: 60 }]);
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
    m.dashMod.dashboardLayout.set([{ id: 'w1', type: 'todos', size: 'l' }]);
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
    });
    m.soundsMod.updateSoundSettings({ volume: 0.75, reminderMinutes: 10, reminderSpeak: true, quietFrom: 22 });
    m.powerMod.updatePowerSettings({ sleepEnabled: true, sleepMinutes: 8, trigger: 'silence', method: 'dim', wakeOnSound: true });
    m.navMod.moduleOrderStore.set(['todos', 'shopping', 'calendar', 'timetable', 'weather', 'frame', 'games', 'apps']);
    m.miniAppsMod.setBuiltInMiniAppEnabled('weather', false);
    m.miniAppsMod.writeMiniAppStateKey('study-timer', 'minutesToday', 45);
    m.miniAppsMod.miniAppsStore.restore({
      ...m.miniAppsMod.miniAppsStore.get(),
      installed: [
        {
          manifest: { schemaVersion: 1, id: 'study-timer', version: '1.0.0', name: 'Study Timer' },
          source: 'catalog',
          grantedPermissions: ['storage'],
        },
      ],
    });
    m.voiceMod.updateVoiceSettings({
      provider: 'openai',
      apiKey: 'SECRET-KEY-123',
      openaiApiKey: 'sk-SECRET-OPENAI-999',
      model: 'gemini-3.5-flash',
      openaiModel: 'gpt-4o-mini',
      speak: false,
      ttsVoice: 'de-de-x-deb-local',
      wakeWord: true,
    });

    const raw = JSON.parse(JSON.stringify(m.backup.buildBackup(cfg)));

    // API keys must never appear in the exported JSON
    expect(JSON.stringify(raw)).not.toContain('SECRET-KEY-123');
    expect(JSON.stringify(raw)).not.toContain('sk-SECRET-OPENAI-999');
    expect(raw.data.voice).toEqual({
      provider: 'openai',
      model: 'gemini-3.5-flash',
      openaiModel: 'gpt-4o-mini',
      speak: false,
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
    expect(appliedConfig.members[0].timetable?.cells[0][0]).toBe('de');
    expect(appliedConfig.school.custom[0].name).toBe('Robotik');
    expect(target.todosMod.todos.get()).toHaveLength(1);
    expect(target.todosMod.todos.get()[0].text).toBe('Milch kaufen');
    expect(target.localMod.localEvents.get()).toHaveLength(1);
    expect(target.localMod.localEvents.get()[0]).toMatchObject({ title: 'Fußballtraining', repeat: 'weekly', startTime: '15:00' });
    expect(target.bdayMod.birthdays.get()).toHaveLength(1);
    expect(target.bdayMod.birthdays.get()[0]).toMatchObject({ name: 'Oma Hilde', month: 5, day: 14, year: 1956 });
    expect(target.shoppingMod.shopping.get().list[0].qty).toBe(2);
    expect(target.shoppingMod.shopping.get().custom[0].name).toBe('Hafermilch');
    expect(target.weatherMod.weatherSettings.get().places[0].name).toBe('Berlin');
    expect(target.dashMod.dashboardLayout.get()).toEqual([{ id: 'w1', type: 'todos', size: 'l' }]);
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
    });
    expect(target.soundsMod.soundSettings.get()).toMatchObject({ volume: 0.75, reminderMinutes: 10, reminderSpeak: true, quietFrom: 22 });
    expect(target.powerMod.powerSettings.get()).toMatchObject({
      sleepEnabled: true,
      sleepMinutes: 8,
      trigger: 'silence',
      method: 'dim',
      wakeOnSound: true,
    });
    expect(target.navMod.moduleOrderStore.get().slice(0, 2)).toEqual(['todos', 'shopping']);
    expect(target.miniAppsMod.miniAppsStore.get().builtInEnabled.weather).toBe(false);
    expect(target.miniAppsMod.readMiniAppState('study-timer')).toEqual({ minutesToday: 45 });
    expect(target.miniAppsMod.miniAppsStore.get().installed[0]).toMatchObject({
      source: 'bundled',
      grantedPermissions: ['storage'],
    });
    expect(target.voiceMod.getVoiceSettings()).toEqual({
      provider: 'openai',
      apiKey: 'LOCAL-DEVICE-KEY',
      openaiApiKey: 'sk-LOCAL-OPENAI',
      model: 'gemini-3.5-flash',
      openaiModel: 'gpt-4o-mini',
      speak: false,
      ttsVoice: 'de-de-x-deb-local',
      wakeWord: true,
    });
  });

  it('stays backward-compatible with older config-only backups without data', async () => {
    const m = await loadModules();
    m.todosMod.todos.set([{ id: 'existing', text: 'Bleibt erhalten', memberIds: ['m1'], done: false, createdAt: 1 }]);

    const legacy = { ...defaultConfig(), members: [{ id: 'm1', name: 'Max', color: '#22a06b', avatar: { type: 'initials' } }] };
    const parsed = m.backup.parseBackup(legacy);
    let applied = defaultConfig();
    m.backup.applyBackup(parsed, (c) => {
      applied = c;
    });

    expect(applied.members[0].name).toBe('Max');
    expect(m.todosMod.todos.get()[0].id).toBe('existing');
  });

  it('backs up content kept after uninstalling a bundled Wapp without reinstalling it on restore', async () => {
    const source = await loadModules();
    await source.miniAppsMod.installBundledWapp('study-timer', []);
    source.miniAppsMod.writeMiniAppStateKey('study-timer', 'minutesToday', 30);
    source.miniAppsMod.uninstallBundledWapp('study-timer');
    const raw = JSON.parse(JSON.stringify(source.backup.buildBackup(defaultConfig())));

    const target = await loadModules();
    target.backup.applyBackup(target.backup.parseBackup(raw), () => {});
    expect(target.miniAppsMod.miniAppsStore.get().installed).toEqual([]);
    await target.miniAppsMod.installBundledWapp('study-timer', []);
    expect(target.miniAppsMod.readMiniAppState('study-timer')).toEqual({ minutesToday: 30 });
  });

  it('stays backward-compatible with older data backups that predate power and voice.wakeWord', async () => {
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
    expect(m.miniAppsMod.miniAppsStore.get().installed[0]).toMatchObject({
      manifest: { id: 'study-timer' },
      grantedPermissions: ['storage'],
    });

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
    });
    expect(m.voiceMod.getVoiceSettings()).toEqual({
      provider: 'gemini',
      apiKey: 'KEEP-KEY',
      openaiApiKey: '',
      model: 'gemini-3.5-flash',
      openaiModel: 'gpt-4.1-mini',
      speak: false,
      ttsVoice: '',
      wakeWord: true,
    });
    expect(m.powerMod.powerSettings.get()).toMatchObject({ sleepEnabled: true, sleepMinutes: 10 });
  });
});
