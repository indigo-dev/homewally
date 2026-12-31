import type { AppConfig } from '../types';
import { configStore, parseConfig } from './config';
import { localNotificationSettingsStore } from './localNotifications';
import { isRecord, withStorageBatch } from './persisted';
import { pinboardFacts, pinboardNotes, pinboardSettingsStore } from './pinboard';
import { myDaySettingsStore, myDayStore } from './myday';
import { presenceStore } from './presence';
import { localEvents } from './localEvents';
import { birthdaySettingsStore, birthdays } from './birthdays';
import { medsStore } from './meds';
import { schoolExtrasStore, schoolSettingsStore } from './schoolExtras';
import { sanitizeWasteSettings, wasteSettingsStore, wasteStore } from './waste';
import { cycleSettingsStore, cycleStore, sanitizeCycleState } from './cycle';
import { cyclePinStore } from './cyclePin';
import { mealsSettingsStore, mealsStore } from './meals';
import { trainingSettingsStore, trainingStore } from './training';
import { studySettingsStore, studyStore } from './study';
import { studyFocusStore } from './studyFocus';
import { timerSettingsStore, timerStore } from '../timer/store';
import { departuresStore } from './departures';
import { financeSettingsStore, financeStore, parseFinance } from './finance';
import { preppingSettingsStore, preppingStore } from './prepping';
import { cleaningSettingsStore, cleaningStore } from './cleaning';
import { remindersSettingsStore, remindersStore } from './reminders';
import { petsSettingsStore, petsStore } from './pets';
import { healthOf, healthPeople, healthSettingsStore, healthStore, parseHealthState } from './health';
import { healthPinStore } from './healthPin';
import { flatshareStore } from './flatshare';
import { shopping } from './shopping';
import { soundSettings } from './sounds';
import { powerSettings } from './power';
import { weatherSettings } from './weather';
import { dashboardLayout } from './dashboard';
import { frameSettings } from './frame';
import { appsSettingsStore } from '../apps/categories';
import { gamesRecordsStore, gamesSettingsStore, gamesThemesStore } from '../games/store';
import { moduleOrderStore } from '../components/ModuleNav';
import { exportAllMiniAppStates, miniAppsStore, restoreAllMiniAppStates } from '../modules/miniAppsStore';
import { isLiveVoice, getVoiceSettings, isVoiceProvider, updateVoiceSettings, type VoiceProviderId } from '../voice/settings';
import { t, isLanguageSetting, type LanguageSetting } from '../i18n';
import { saveTextDocument } from '../native/files';

export interface BackupData {
  pinboard?: unknown;
  pinboardFacts?: unknown;
  pinboardSettings?: unknown;
  myday?: unknown;
  mydaySettings?: unknown;
  presence?: unknown;
  localEvents?: unknown;
  birthdays?: unknown;
  birthdaySettings?: unknown;
  meds?: unknown;
  schoolExtras?: unknown;
  schoolSettings?: unknown;
  waste?: unknown;
  wasteSettings?: unknown;
  cycle?: unknown;
  cycleSettings?: unknown;
  meals?: unknown;
  mealsSettings?: unknown;
  training?: unknown;
  trainingSettings?: unknown;
  study?: unknown;
  studySettings?: unknown;
  timer?: unknown;
  timerSettings?: unknown;
  departures?: unknown;
  finance?: unknown;
  financeSettings?: unknown;
  prepping?: unknown;
  preppingSettings?: unknown;
  cleaning?: unknown;
  cleaningSettings?: unknown;
  reminders?: unknown;
  remindersSettings?: unknown;
  pets?: unknown;
  petsSettings?: unknown;
  health?: unknown;
  healthSettings?: unknown;
  flatshare?: unknown;
  shopping?: unknown;
  weather?: unknown;
  dashboard?: unknown;
  frame?: unknown;
  appsSettings?: unknown;
  games?: {
    settings?: unknown;
    records?: unknown;
    themes?: unknown;
  };
  sounds?: unknown;
  power?: unknown;
  localNotifications?: unknown;
  moduleOrder?: unknown;
  miniApps?: unknown;
  miniAppStates?: unknown;
  /** provider, read-aloud, TTS voice and wake-word preference only; API keys are never exported */
  voice?: {
    enabled?: unknown;
    provider?: unknown;
    speak?: unknown;
    conversationLanguage?: unknown;
    geminiVoice?: unknown;
    openaiVoice?: unknown;
    ttsVoice?: unknown;
    wakeWord?: unknown;
  };
}

export interface BackupPayload {
  config: AppConfig;
  data?: BackupData;
}

// Subscription links may contain access tokens. Only the device that owns a
// subscription can supply its URL and the corresponding refresh timestamp.
function portableWasteSettings(raw: unknown) {
  const { showInCalendar, remindEveningBefore, remindTime, defaultView, assignMembers } = sanitizeWasteSettings(raw);
  return { showInCalendar, remindEveningBefore, remindTime, defaultView, assignMembers };
}

export type ProtectedArea = 'cycle' | 'health';
export interface ProtectedEntry {
  area: ProtectedArea;
  member: AppConfig['members'][number];
}
/** How a protected record is named in `opened`; cycle and health have separate PINs. */
export const protectedKey = (area: ProtectedArea, memberId: string) => `${area}:${memberId}`;

/** Records that are protected by a PIN and would be missing in a backup without it. */
export function protectedEntries(cfg: AppConfig): ProtectedEntry[] {
  const cycle = new Set(cycleStore.get().logs.map((l) => l.memberId));
  const health = healthPeople(healthStore.get());
  return cfg.members.flatMap((member) => [
    ...(cyclePinStore.get()[member.id] && cycle.has(member.id) ? [{ area: 'cycle' as const, member }] : []),
    ...(healthPinStore.get()[member.id] && health.has(member.id) ? [{ area: 'health' as const, member }] : []),
  ]);
}

/**
 * Builds a complete backup snapshot: config (family, calendars, timetables, school, settings) + all module data.
 * Records behind a PIN only go in when their `protectedKey` is in `opened`; the PIN itself never does.
 */
export function buildBackup(cfg: AppConfig, opened: ReadonlySet<string> = new Set()) {
  const allowed = (area: ProtectedArea, pins: object, id: string) => !(id in pins) || opened.has(protectedKey(area, id));
  const voice = getVoiceSettings();
  // Never export the proxy access key (secret credential belonging to the local device/worker).
  const portableCfg: AppConfig = { ...cfg, settings: { ...cfg.settings, proxyKey: '' } };
  return {
    ...portableCfg,
    data: {
      pinboard: pinboardNotes.get(),
      pinboardFacts: pinboardFacts.get(),
      pinboardSettings: pinboardSettingsStore.get(),
      myday: myDayStore.get(),
      mydaySettings: myDaySettingsStore.get(),
      presence: presenceStore.get(),
      localEvents: localEvents.get(),
      birthdays: birthdays.get(),
      birthdaySettings: birthdaySettingsStore.get(),
      meds: medsStore.get(),
      schoolExtras: schoolExtrasStore.get(),
      schoolSettings: schoolSettingsStore.get(),
      waste: wasteStore.get(),
      wasteSettings: portableWasteSettings(wasteSettingsStore.get()),
      cycle: { logs: cycleStore.get().logs.filter((l) => !l.memberId || allowed('cycle', cyclePinStore.get(), l.memberId)) },
      cycleSettings: cycleSettingsStore.get(),
      meals: mealsStore.get(),
      mealsSettings: mealsSettingsStore.get(),
      training: trainingStore.get(),
      trainingSettings: trainingSettingsStore.get(),
      study: studyStore.get(),
      studySettings: studySettingsStore.get(),
      timer: timerStore.get(),
      timerSettings: timerSettingsStore.get(),
      departures: departuresStore.get(),
      finance: financeStore.get(),
      financeSettings: financeSettingsStore.get(),
      prepping: preppingStore.get(),
      preppingSettings: preppingSettingsStore.get(),
      cleaning: cleaningStore.get(),
      cleaningSettings: cleaningSettingsStore.get(),
      reminders: remindersStore.get(),
      remindersSettings: remindersSettingsStore.get(),
      pets: petsStore.get(),
      petsSettings: petsSettingsStore.get(),
      health: healthOf(healthStore.get(), (id) => allowed('health', healthPinStore.get(), id)),
      healthSettings: healthSettingsStore.get(),
      flatshare: flatshareStore.get(),
      shopping: shopping.get(),
      weather: weatherSettings.get(),
      dashboard: dashboardLayout.get(),
      frame: frameSettings.get(),
      appsSettings: appsSettingsStore.get(),
      games: {
        settings: gamesSettingsStore.get(),
        records: gamesRecordsStore.get(),
        themes: gamesThemesStore.get(),
      },
      sounds: soundSettings.get(),
      power: powerSettings.get(),
      localNotifications: localNotificationSettingsStore.get(),
      moduleOrder: moduleOrderStore.get(),
      miniApps: miniAppsStore.get(),
      miniAppStates: exportAllMiniAppStates(),
      voice: {
        enabled: voice.enabled,
        provider: voice.provider,
        speak: voice.speak,
        conversationLanguage: voice.conversationLanguage,
        geminiVoice: voice.geminiVoice,
        openaiVoice: voice.openaiVoice,
        ttsVoice: voice.ttsVoice,
        wakeWord: voice.wakeWord,
      },
    },
    exportedAt: new Date().toISOString(),
    app: 'family-calendar',
  };
}

const BACKUP_MIME_TYPE = 'application/json';

/** Saves the backup in a system picker when available, with a browser download as fallback. */
export async function exportBackup(cfg: AppConfig, opened?: ReadonlySet<string>): Promise<boolean> {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fileName = `${t('settings.backup.fileName')}-${stamp}.json`;

  return saveTextDocument(fileName, BACKUP_MIME_TYPE, () => JSON.stringify(buildBackup(cfg, opened), null, 2));
}

/** Parses a backup object. Older config-only backups (without `data`) remain fully supported. */
export function parseBackup(raw: unknown): BackupPayload {
  const config = parseConfig(raw);
  if (!isRecord(raw) || !isRecord(raw.data)) return { config };
  const d = raw.data;
  const data: BackupData = {};
  if ('pinboard' in d) data.pinboard = d.pinboard;
  if ('pinboardFacts' in d) data.pinboardFacts = d.pinboardFacts;
  if ('pinboardSettings' in d) data.pinboardSettings = d.pinboardSettings;
  if ('myday' in d) data.myday = d.myday;
  if ('mydaySettings' in d) data.mydaySettings = d.mydaySettings;
  if ('presence' in d) data.presence = d.presence;
  if ('localEvents' in d) data.localEvents = d.localEvents;
  if ('birthdays' in d) data.birthdays = d.birthdays;
  if ('birthdaySettings' in d) data.birthdaySettings = d.birthdaySettings;
  if ('meds' in d) data.meds = d.meds;
  if ('schoolExtras' in d) data.schoolExtras = d.schoolExtras;
  if ('schoolSettings' in d) data.schoolSettings = d.schoolSettings;
  if ('waste' in d) data.waste = d.waste;
  if ('wasteSettings' in d) data.wasteSettings = portableWasteSettings(d.wasteSettings);
  if ('cycle' in d) data.cycle = d.cycle;
  if ('cycleSettings' in d) data.cycleSettings = d.cycleSettings;
  if ('meals' in d) data.meals = d.meals;
  if ('mealsSettings' in d) data.mealsSettings = d.mealsSettings;
  if ('training' in d) data.training = d.training;
  if ('trainingSettings' in d) data.trainingSettings = d.trainingSettings;
  if ('study' in d) data.study = d.study;
  if ('studySettings' in d) data.studySettings = d.studySettings;
  if ('timer' in d) data.timer = d.timer;
  if ('timerSettings' in d) data.timerSettings = d.timerSettings;
  if ('departures' in d) data.departures = d.departures;
  if ('finance' in d) data.finance = parseFinance(d.finance);
  if ('financeSettings' in d) data.financeSettings = d.financeSettings;
  if ('prepping' in d) data.prepping = d.prepping;
  if ('preppingSettings' in d) data.preppingSettings = d.preppingSettings;
  if ('cleaning' in d) data.cleaning = d.cleaning;
  if ('cleaningSettings' in d) data.cleaningSettings = d.cleaningSettings;
  if ('reminders' in d) data.reminders = d.reminders;
  if ('remindersSettings' in d) data.remindersSettings = d.remindersSettings;
  if ('pets' in d) data.pets = d.pets;
  if ('petsSettings' in d) data.petsSettings = d.petsSettings;
  if ('health' in d) data.health = d.health;
  if ('healthSettings' in d) data.healthSettings = d.healthSettings;
  if ('flatshare' in d) {
    data.flatshare = d.flatshare;
    // Backward compatibility: older backups stored cleaning tasks/logs inside `flatshare`
    if (!('cleaning' in d) && isRecord(d.flatshare) && ('tasks' in d.flatshare || 'logs' in d.flatshare)) {
      data.cleaning = { tasks: d.flatshare.tasks, logs: d.flatshare.logs };
    }
    // … and who is at home
    if (!('presence' in d) && isRecord(d.flatshare) && 'presence' in d.flatshare) data.presence = d.flatshare.presence;
  }
  if ('shopping' in d) data.shopping = d.shopping;
  if ('weather' in d) data.weather = d.weather;
  if ('dashboard' in d) data.dashboard = d.dashboard;
  if ('frame' in d) data.frame = d.frame;
  if ('appsSettings' in d) data.appsSettings = d.appsSettings;
  if (isRecord(d.games)) {
    data.games = {
      ...('settings' in d.games ? { settings: d.games.settings } : {}),
      ...('records' in d.games ? { records: d.games.records } : {}),
      ...('themes' in d.games ? { themes: d.games.themes } : {}),
    };
  }
  if ('moduleOrder' in d) data.moduleOrder = d.moduleOrder;
  if ('miniApps' in d) data.miniApps = d.miniApps;
  if ('miniAppStates' in d) data.miniAppStates = d.miniAppStates;
  if ('sounds' in d) data.sounds = d.sounds;
  if ('power' in d) data.power = d.power;
  if ('localNotifications' in d) data.localNotifications = d.localNotifications;
  if (isRecord(d.voice)) {
    data.voice = {
      ...(typeof d.voice.enabled === 'boolean' ? { enabled: d.voice.enabled } : {}),
      ...('provider' in d.voice ? { provider: d.voice.provider } : {}),
      ...('speak' in d.voice ? { speak: d.voice.speak } : {}),
      ...(isLanguageSetting(d.voice.conversationLanguage) ? { conversationLanguage: d.voice.conversationLanguage } : {}),
      ...(isLiveVoice('gemini', d.voice.geminiVoice) ? { geminiVoice: d.voice.geminiVoice } : {}),
      ...(isLiveVoice('openai', d.voice.openaiVoice) ? { openaiVoice: d.voice.openaiVoice } : {}),
      ...('ttsVoice' in d.voice ? { ttsVoice: d.voice.ttsVoice } : {}),
      ...('wakeWord' in d.voice ? { wakeWord: d.voice.wakeWord } : {}),
    };
  }
  return { config, data };
}

const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

export async function readBackupFile(file: File): Promise<BackupPayload> {
  if (file.size > MAX_BACKUP_FILE_BYTES) throw new Error(t('config.invalid'));
  const text = await file.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(t('config.noJson'));
  }
  return parseBackup(json);
}

/** Applies a parsed backup to the app config and every included module store. */
export function applyBackup(backup: BackupPayload, replaceConfig: (cfg: AppConfig) => void): void {
  try {
    withStorageBatch(() => restoreBackup(backup, replaceConfig), 'restore');
  } catch {
    throw new Error(t('settings.backup.importFailed'));
  }
}

function restoreBackup(backup: BackupPayload, replaceConfig: (cfg: AppConfig) => void): void {
  const localProxyKey = configStore.get().settings.proxyKey;
  replaceConfig({ ...backup.config, settings: { ...backup.config.settings, proxyKey: localProxyKey } });
  const d = backup.data;
  if (!d) return;
  if ('pinboard' in d) pinboardNotes.restore(d.pinboard);
  if ('pinboardFacts' in d) pinboardFacts.restore(d.pinboardFacts);
  if ('pinboardSettings' in d) pinboardSettingsStore.restore(d.pinboardSettings);
  if ('myday' in d) myDayStore.restore(d.myday);
  if ('mydaySettings' in d) myDaySettingsStore.restore(d.mydaySettings);
  if ('presence' in d) presenceStore.restore(d.presence);
  if ('localEvents' in d) localEvents.restore(d.localEvents);
  if ('birthdays' in d) birthdays.restore(d.birthdays);
  if ('birthdaySettings' in d) birthdaySettingsStore.restore(d.birthdaySettings);
  if ('meds' in d) medsStore.restore(d.meds);
  if ('schoolExtras' in d) schoolExtrasStore.restore(d.schoolExtras);
  if ('schoolSettings' in d) schoolSettingsStore.restore(d.schoolSettings);
  if ('waste' in d) wasteStore.restore(d.waste);
  if ('wasteSettings' in d) {
    const { icsUrl, icsLastSyncedAt } = wasteSettingsStore.get();
    wasteSettingsStore.restore({ ...portableWasteSettings(d.wasteSettings), icsUrl, icsLastSyncedAt });
  }
  if ('cycle' in d) {
    // A backup made without the PIN has nothing for that person. That must not delete what is protected here.
    const incoming = sanitizeCycleState(d.cycle).logs;
    const pins = cyclePinStore.get();
    const known = new Set(incoming.map((l) => l.memberId));
    const members = new Set(backup.config.members.map((m) => m.id));
    const kept = cycleStore.get().logs.filter((l) => l.memberId && pins[l.memberId] && members.has(l.memberId) && !known.has(l.memberId));
    cycleStore.restore({ logs: [...incoming, ...kept] });
  }
  if ('cycleSettings' in d) cycleSettingsStore.restore(d.cycleSettings);
  if ('meals' in d) mealsStore.restore(d.meals);
  if ('mealsSettings' in d) mealsSettingsStore.restore(d.mealsSettings);
  if ('training' in d) trainingStore.restore(d.training);
  if ('trainingSettings' in d) trainingSettingsStore.restore(d.trainingSettings);
  if ('study' in d) {
    studyFocusStore.set(null);
    studyStore.restore(d.study);
  }
  if ('studySettings' in d) studySettingsStore.restore(d.studySettings);
  if ('timer' in d) timerStore.restore(d.timer);
  if ('timerSettings' in d) timerSettingsStore.restore(d.timerSettings);
  if ('departures' in d) departuresStore.restore(d.departures);
  if ('finance' in d) financeStore.restore(d.finance);
  if ('financeSettings' in d) financeSettingsStore.restore(d.financeSettings);
  if ('prepping' in d) preppingStore.restore(d.prepping);
  if ('preppingSettings' in d) preppingSettingsStore.restore(d.preppingSettings);
  if ('cleaning' in d) cleaningStore.restore(d.cleaning);
  if ('cleaningSettings' in d) cleaningSettingsStore.restore(d.cleaningSettings);
  if ('reminders' in d) remindersStore.restore(d.reminders);
  if ('remindersSettings' in d) remindersSettingsStore.restore(d.remindersSettings);
  if ('pets' in d) petsStore.restore(d.pets);
  if ('petsSettings' in d) petsSettingsStore.restore(d.petsSettings);
  if ('health' in d) {
    // As with cycle: a backup made without the PIN must not delete what is protected here.
    const incoming = parseHealthState(d.health);
    const known = healthPeople(incoming);
    const pins = healthPinStore.get();
    const members = new Set(backup.config.members.map((m) => m.id));
    const kept = healthOf(healthStore.get(), (id) => Boolean(pins[id]) && members.has(id) && !known.has(id));
    healthStore.restore({
      profiles: { ...incoming.profiles, ...kept.profiles },
      vaccines: [...incoming.vaccines, ...kept.vaccines],
      allergies: [...incoming.allergies, ...kept.allergies],
      conditions: [...incoming.conditions, ...kept.conditions],
      checkups: [...incoming.checkups, ...kept.checkups],
      appointments: [...incoming.appointments, ...kept.appointments],
    });
  }
  if ('healthSettings' in d) healthSettingsStore.restore(d.healthSettings);
  if ('flatshare' in d) flatshareStore.restore(d.flatshare);
  if ('shopping' in d) shopping.restore(d.shopping);
  if ('weather' in d) weatherSettings.restore(d.weather);
  if ('dashboard' in d) dashboardLayout.restore(d.dashboard);
  if ('frame' in d) frameSettings.restore(d.frame);
  if ('appsSettings' in d) appsSettingsStore.restore(d.appsSettings);
  if (d.games) {
    if ('settings' in d.games) gamesSettingsStore.restore(d.games.settings);
    if ('records' in d.games) gamesRecordsStore.restore(d.games.records);
    if ('themes' in d.games) gamesThemesStore.restore(d.games.themes);
  }
  if ('moduleOrder' in d) moduleOrderStore.restore(d.moduleOrder);
  if ('miniApps' in d) miniAppsStore.restore(d.miniApps);
  if ('miniAppStates' in d) restoreAllMiniAppStates(d.miniAppStates);
  if ('sounds' in d) soundSettings.restore(d.sounds);
  if ('power' in d) powerSettings.restore(d.power);
  if ('localNotifications' in d) localNotificationSettingsStore.restore(d.localNotifications);
  if (d.voice) {
    const patch: {
      enabled?: boolean;
      provider?: VoiceProviderId;
      speak?: boolean;
      conversationLanguage?: LanguageSetting;
      geminiVoice?: string;
      openaiVoice?: string;
      ttsVoice?: string;
      wakeWord?: boolean;
    } = {};
    if (typeof d.voice.enabled === 'boolean') patch.enabled = d.voice.enabled;
    if (isVoiceProvider(d.voice.provider)) patch.provider = d.voice.provider;
    if (typeof d.voice.speak === 'boolean') patch.speak = d.voice.speak;
    if (isLanguageSetting(d.voice.conversationLanguage)) patch.conversationLanguage = d.voice.conversationLanguage;
    if (isLiveVoice('gemini', d.voice.geminiVoice)) patch.geminiVoice = d.voice.geminiVoice;
    if (isLiveVoice('openai', d.voice.openaiVoice)) patch.openaiVoice = d.voice.openaiVoice;
    if (typeof d.voice.ttsVoice === 'string') patch.ttsVoice = d.voice.ttsVoice.trim();
    if (typeof d.voice.wakeWord === 'boolean') patch.wakeWord = d.voice.wakeWord;
    if (Object.keys(patch).length > 0) updateVoiceSettings(patch);
  }
}
