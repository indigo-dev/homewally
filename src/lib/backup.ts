import type { AppConfig } from '../types';
import { parseConfig } from './config';
import { isRecord, withStorageBatch } from './persisted';
import { todoSettingsStore, todos } from './todos';
import { localEvents } from './localEvents';
import { birthdaySettingsStore, birthdays } from './birthdays';
import { medsStore } from './meds';
import { schoolExtrasStore, schoolSettingsStore } from './schoolExtras';
import { wasteSettingsStore, wasteStore } from './waste';
import { cycleSettingsStore, cycleStore } from './cycle';
import { mealsSettingsStore, mealsStore } from './meals';
import { trainingSettingsStore, trainingStore } from './training';
import { studySettingsStore, studyStore } from './study';
import { timerSettingsStore, timerStore } from '../timer/store';
import { departuresStore } from './departures';
import { financeSettingsStore, financeStore } from './finance';
import { preppingSettingsStore, preppingStore } from './prepping';
import { flatshareSettingsStore, flatshareStore } from './flatshare';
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
import { isNative, saveTextFile } from '../native/launcher';

export interface BackupData {
  todos?: unknown;
  todoSettings?: unknown;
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
  flatshare?: unknown;
  flatshareSettings?: unknown;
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
  moduleOrder?: unknown;
  miniApps?: unknown;
  miniAppStates?: unknown;
  /** provider, read-aloud, TTS voice and wake-word preference only; API keys are never exported */
  voice?: {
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

/** Builds a complete backup snapshot: config (family, calendars, timetables, school, settings) + all module data. */
export function buildBackup(cfg: AppConfig) {
  const voice = getVoiceSettings();
  return {
    ...cfg,
    data: {
      todos: todos.get(),
      todoSettings: todoSettingsStore.get(),
      localEvents: localEvents.get(),
      birthdays: birthdays.get(),
      birthdaySettings: birthdaySettingsStore.get(),
      meds: medsStore.get(),
      schoolExtras: schoolExtrasStore.get(),
      schoolSettings: schoolSettingsStore.get(),
      waste: wasteStore.get(),
      wasteSettings: wasteSettingsStore.get(),
      cycle: cycleStore.get(),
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
      flatshare: flatshareStore.get(),
      flatshareSettings: flatshareSettingsStore.get(),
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
      moduleOrder: moduleOrderStore.get(),
      miniApps: miniAppsStore.get(),
      miniAppStates: exportAllMiniAppStates(),
      voice: {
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

type BackupSavePicker = (options: {
  suggestedName: string;
  types: { accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/** Saves the backup in a system picker when available, with a browser download as fallback. */
export async function exportBackup(cfg: AppConfig): Promise<boolean> {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fileName = `${t('settings.backup.fileName')}-${stamp}.json`;

  if (isNative) {
    return saveTextFile(fileName, JSON.stringify(buildBackup(cfg), null, 2), BACKUP_MIME_TYPE);
  }

  const fileWindow = window as Window & { showSaveFilePicker?: BackupSavePicker };
  if (typeof fileWindow.showSaveFilePicker === 'function') {
    let handle: FileSystemFileHandle;
    try {
      handle = await fileWindow.showSaveFilePicker({ suggestedName: fileName, types: [{ accept: { [BACKUP_MIME_TYPE]: ['.json'] } }] });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
    const json = JSON.stringify(buildBackup(cfg), null, 2);
    const stream = await handle.createWritable();
    try {
      await stream.write(json);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => undefined);
      throw error;
    }
    return true;
  }

  const blob = new Blob([JSON.stringify(buildBackup(cfg), null, 2)], { type: BACKUP_MIME_TYPE });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

/** Parses a backup object. Older config-only backups (without `data`) remain fully supported. */
export function parseBackup(raw: unknown): BackupPayload {
  const config = parseConfig(raw);
  if (!isRecord(raw) || !isRecord(raw.data)) return { config };
  const d = raw.data;
  const data: BackupData = {};
  if ('todos' in d) data.todos = d.todos;
  if ('todoSettings' in d) data.todoSettings = d.todoSettings;
  if ('localEvents' in d) data.localEvents = d.localEvents;
  if ('birthdays' in d) data.birthdays = d.birthdays;
  if ('birthdaySettings' in d) data.birthdaySettings = d.birthdaySettings;
  if ('meds' in d) data.meds = d.meds;
  if ('schoolExtras' in d) data.schoolExtras = d.schoolExtras;
  if ('schoolSettings' in d) data.schoolSettings = d.schoolSettings;
  if ('waste' in d) data.waste = d.waste;
  if ('wasteSettings' in d) data.wasteSettings = d.wasteSettings;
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
  if ('finance' in d) data.finance = d.finance;
  if ('financeSettings' in d) data.financeSettings = d.financeSettings;
  if ('prepping' in d) data.prepping = d.prepping;
  if ('preppingSettings' in d) data.preppingSettings = d.preppingSettings;
  if ('flatshare' in d) data.flatshare = d.flatshare;
  if ('flatshareSettings' in d) data.flatshareSettings = d.flatshareSettings;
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
  if (isRecord(d.voice)) {
    data.voice = {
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

export async function readBackupFile(file: File): Promise<BackupPayload> {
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
    withStorageBatch(() => restoreBackup(backup, replaceConfig));
  } catch {
    throw new Error(t('settings.backup.importFailed'));
  }
}

function restoreBackup(backup: BackupPayload, replaceConfig: (cfg: AppConfig) => void): void {
  replaceConfig(backup.config);
  const d = backup.data;
  if (!d) return;
  if ('todos' in d) todos.restore(d.todos);
  if ('todoSettings' in d) todoSettingsStore.restore(d.todoSettings);
  if ('localEvents' in d) localEvents.restore(d.localEvents);
  if ('birthdays' in d) birthdays.restore(d.birthdays);
  if ('birthdaySettings' in d) birthdaySettingsStore.restore(d.birthdaySettings);
  if ('meds' in d) medsStore.restore(d.meds);
  if ('schoolExtras' in d) schoolExtrasStore.restore(d.schoolExtras);
  if ('schoolSettings' in d) schoolSettingsStore.restore(d.schoolSettings);
  if ('waste' in d) wasteStore.restore(d.waste);
  if ('wasteSettings' in d) wasteSettingsStore.restore(d.wasteSettings);
  if ('cycle' in d) cycleStore.restore(d.cycle);
  if ('cycleSettings' in d) cycleSettingsStore.restore(d.cycleSettings);
  if ('meals' in d) mealsStore.restore(d.meals);
  if ('mealsSettings' in d) mealsSettingsStore.restore(d.mealsSettings);
  if ('training' in d) trainingStore.restore(d.training);
  if ('trainingSettings' in d) trainingSettingsStore.restore(d.trainingSettings);
  if ('study' in d) studyStore.restore(d.study);
  if ('studySettings' in d) studySettingsStore.restore(d.studySettings);
  if ('timer' in d) timerStore.restore(d.timer);
  if ('timerSettings' in d) timerSettingsStore.restore(d.timerSettings);
  if ('departures' in d) departuresStore.restore(d.departures);
  if ('finance' in d) financeStore.restore(d.finance);
  if ('financeSettings' in d) financeSettingsStore.restore(d.financeSettings);
  if ('prepping' in d) preppingStore.restore(d.prepping);
  if ('preppingSettings' in d) preppingSettingsStore.restore(d.preppingSettings);
  if ('flatshare' in d) flatshareStore.restore(d.flatshare);
  if ('flatshareSettings' in d) flatshareSettingsStore.restore(d.flatshareSettings);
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
  if (d.voice) {
    const patch: {
      provider?: VoiceProviderId;
      speak?: boolean;
      conversationLanguage?: LanguageSetting;
      geminiVoice?: string;
      openaiVoice?: string;
      ttsVoice?: string;
      wakeWord?: boolean;
    } = {};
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
