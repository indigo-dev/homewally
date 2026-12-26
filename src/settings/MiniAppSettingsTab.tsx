import type { MiniAppSettingsPluginId } from '../modules/registry';
import { TimetableSettingsContent } from '../timetable/TimetableSettingsModal';
import {
  CleaningSettingsPlugin,
  FlatshareSettingsPlugin,
  MealsSettingsPlugin,
  PetsSettingsPlugin,
  PinboardSettingsPlugin,
  PreppingSettingsPlugin,
  RemindersSettingsPlugin,
  ShoppingSettingsPlugin,
  WasteSettingsPlugin,
} from './wappPlugins/HouseholdPlugins';
import {
  BirthdaysSettingsPlugin,
  CycleSettingsPlugin,
  HealthSettingsPlugin,
  MedsSettingsPlugin,
  TrainingSettingsPlugin,
} from './wappPlugins/PersonalHealthPlugins';
import {
  AppsSettingsPlugin,
  DeparturesSettingsPlugin,
  ExternalMiniAppSettingsPlugin,
  FinanceSettingsPlugin,
  FrameSettingsPlugin,
  GamesSettingsPlugin,
  StudySettingsPlugin,
  TimerSettingsPlugin,
  WeatherSettingsPlugin,
} from './wappPlugins/PlanningMediaPlugins';

/** Settings plugin host for built-in and installed `.wma` Mini-Apps rendered inside the main Settings modal. */
export function MiniAppSettingsTab({
  pluginId,
  onOpenExtSettings,
  onOpenWappPermissions,
  onOpenVoiceSettings,
  onOpenSoundsSettings,
}: {
  pluginId: MiniAppSettingsPluginId;
  onOpenExtSettings?: (extId: string) => void;
  onOpenWappPermissions?: (wappId: string) => void;
  onOpenVoiceSettings?: () => void;
  onOpenSoundsSettings?: () => void;
}) {
  if (pluginId === 'timetable') return <TimetableSettingsContent />;
  if (pluginId === 'pinboard') return <PinboardSettingsPlugin />;
  if (pluginId === 'shopping') return <ShoppingSettingsPlugin />;
  if (pluginId === 'birthdays') return <BirthdaysSettingsPlugin />;
  if (pluginId === 'meds') return <MedsSettingsPlugin />;
  if (pluginId === 'waste') return <WasteSettingsPlugin />;
  if (pluginId === 'cycle') return <CycleSettingsPlugin />;
  if (pluginId === 'meals') return <MealsSettingsPlugin />;
  if (pluginId === 'training') return <TrainingSettingsPlugin />;
  if (pluginId === 'study') return <StudySettingsPlugin />;
  if (pluginId === 'timer') return <TimerSettingsPlugin />;
  if (pluginId === 'departures') return <DeparturesSettingsPlugin />;
  if (pluginId === 'finance') return <FinanceSettingsPlugin />;
  if (pluginId === 'prepping') return <PreppingSettingsPlugin />;
  if (pluginId === 'cleaning') return <CleaningSettingsPlugin />;
  if (pluginId === 'reminders') return <RemindersSettingsPlugin />;
  if (pluginId === 'pets') return <PetsSettingsPlugin />;
  if (pluginId === 'health') return <HealthSettingsPlugin />;
  if (pluginId === 'flatshare') return <FlatshareSettingsPlugin />;
  if (pluginId === 'weather') return <WeatherSettingsPlugin />;
  if (pluginId === 'frame') return <FrameSettingsPlugin />;
  if (pluginId === 'games') return <GamesSettingsPlugin />;
  if (pluginId === 'apps') {
    return <AppsSettingsPlugin onOpenVoiceSettings={onOpenVoiceSettings} onOpenSoundsSettings={onOpenSoundsSettings} />;
  }
  if (pluginId.startsWith('ext:')) {
    return (
      <ExternalMiniAppSettingsPlugin
        extId={pluginId.slice(4)}
        onOpenExtSettings={onOpenExtSettings}
        onOpenWappPermissions={onOpenWappPermissions}
      />
    );
  }
  return null;
}
