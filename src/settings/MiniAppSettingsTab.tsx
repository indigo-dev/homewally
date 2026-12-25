import { useEffect, useState } from 'react';
import { t, useLanguage } from '../i18n';
import { updateGamesSettings, useGamesSettings } from '../games/store';
import { isBasicMedFeature, isMedFeatureEnabled, medFeatureOrderOf, useMeds, type MedFeatureId } from '../lib/meds';
import { useTodoSettings } from '../lib/todos';
import {
  isBasicMyDayFeature,
  isMyDayFeatureEnabled,
  isSourceEnabledForMember,
  myDayFeatureOrderOf,
  useMyDaySettings,
  type MyDayFeatureId,
  type MyDayGroupMode,
} from '../lib/myday';
import { EXTERNAL_DAY_SOURCE_IDS, type ExternalDaySourceId } from '../modules/dayProviders';
import { useWasteSettings } from '../lib/waste';
import { useCycle } from '../lib/cycle';
import { useMeals } from '../lib/meals';
import {
  isBasicTrainingFeature,
  isTrainingFeatureEnabled,
  trainingFeatureOrderOf,
  trainingParticipants,
  useTraining,
  type TrainingFeatureId,
} from '../lib/training';
import { isBasicStudyFeature, isStudyFeatureEnabled, studyFeatureOrderOf, useStudy, type StudyFeatureId } from '../lib/study';
import { updateTimerSettings, useTimerSettings } from '../timer/store';
import { TIMER_CATEGORIES, type TimerCategoryId } from '../timer/types';
import { isBasicBirthdayFeature, isBirthdayFeatureEnabled, useBirthdaySettings, type BirthdayFeatureId } from '../lib/birthdays';
import { useDeparturesStore } from '../lib/departures';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { clearRoadCache, useTrafficSecrets, type TrafficProvider } from '../lib/roadRouting';
import {
  financeFeatureOrderOf,
  isBasicFinanceFeature,
  isFinanceFeatureEnabled,
  useFinanceSettings,
  type FinanceFeatureId,
} from '../lib/finance';
import { isPreppingFeatureEnabled, usePrepping, type PreppingFeatureId } from '../lib/prepping';
import { NINA_REGION_PRESETS, normalizeNinaArs } from '../lib/nina';
import { useCleaning } from '../lib/cleaning';
import { useReminders } from '../lib/reminders';
import { usePets } from '../lib/pets';
import { healthFeatureOrderOf, isBasicHealthFeature, isHealthFeatureEnabled, useHealth, type HealthFeatureId } from '../lib/health';
import { CLOCK_FACES, INTERVALS, SCREENSAVER, patchFrameSettings, useFrameSettings, type FrameFit } from '../lib/frame';
import {
  SLEEP_METHODS,
  SLEEP_TRIGGERS,
  SOUND_SENSITIVITIES,
  updatePowerSettings,
  usePowerSettings,
  type SleepMethod,
  type SleepTrigger,
  type SoundSensitivity,
} from '../lib/power';
import { GlyphIcon } from '../components/Icon';
import { PersonPicker } from '../components/PersonPicker';
import { useIsPhone } from '../lib/hooks';
import {
  appIconSizeOf,
  appsViewOrderOf,
  moveAppsViewInOrder,
  moveAppsViewToIndex,
  updateAppsSettings,
  useAppsSettings,
  type AppIconSize,
  type AppsViewMode,
} from '../apps/categories';
import { useSoundSettings } from '../lib/sounds';
import { pickLocalized } from '../modules/manifest';
import { missingWappPermissions, setBuiltInMiniAppMembers, useMiniApps, type ToggleableBuiltInId } from '../modules/miniAppsStore';
import type { MiniAppSettingsPluginId } from '../modules/registry';
import { capabilities } from '../native/platform';
import { disconnectAndroidPhotoFolder, pickAndroidPhotoFolder, syncAndroidPhotoFolder, useAndroidPhotoFolder } from '../native/photoFolder';
import { syncWebDavPhotos, useWebDavPhotos } from '../lib/webdavPhotos';
import { syncHealthConnectTraining, useHealthConnectSettings } from '../native/healthConnect';
import { isDefaultAssistant, isDefaultLauncher, openAndroidSettings } from '../native/launcher';
import { isVoiceConfigured, useVoiceSettings } from '../voice/settings';
import { SymbolPicker } from '../shopping/SymbolPicker';
import { useStore } from '../store';
import { TimetableSettingsContent } from '../timetable/TimetableSettingsModal';
import { PlacesManager } from '../weather/Places';
import { WeatherIconPicker } from '../weather/WeatherIconPicker';
import { Group, OptionGroup, Row, Stepper, Switch } from './controls';
import { FeatureOrderList, type FeatureOrderItem } from './FeatureOrderList';

const FITS: FrameFit[] = ['cover', 'contain', 'mat'];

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
  if (pluginId === 'myday') return <MyDaySettingsPlugin />;
  if (pluginId === 'todos') return <TodosSettingsPlugin />;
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

function MyDaySettingsPlugin() {
  const { members, deviceMemberId } = useStore();
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex, setMemberSourcePref, setMemberGroupMeds } =
    useMyDaySettings();
  const [chosen, setChosen] = useState<string | null>(() => deviceMemberId ?? members[0]?.id ?? null);
  const person = members.find((m) => m.id === chosen) ?? members[0];

  const order = myDayFeatureOrderOf(settings);
  const featureItems: FeatureOrderItem<MyDayFeatureId>[] = order.map((id) => ({
    id,
    icon: id === 'today' ? '⭕' : '✓',
    label: id === 'today' ? t('myday.tabs.today') : t('myday.tabs.tasksLabel'),
    hint: t(`myday.settings.featureHints.${id}`),
    basic: isBasicMyDayFeature(id),
    enabled: isMyDayFeatureEnabled(settings, id),
  }));

  const groupOptions: { value: MyDayGroupMode; label: string }[] = [
    { value: 'time', label: t('myday.groupTime') },
    { value: 'source', label: t('myday.groupSource') },
  ];

  const medsEnabledForPerson = person ? isSourceEnabledForMember(settings, person.id, 'meds') : true;
  const groupMedsForPerson = person ? settings.memberPrefs[person.id]?.groupMeds !== false : true;

  return (
    <div className="form">
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList<MyDayFeatureId>
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>

      <Group title={t('myday.settings.generalTitle')}>
        <div className="set-card">
          <Row label={t('myday.settings.defaultGroup')} hint={t('myday.settings.defaultGroupHint')}>
            <OptionGroup
              options={groupOptions}
              value={settings.defaultGroupMode}
              onChange={(v) => updateSettings({ defaultGroupMode: v })}
              label={t('myday.settings.defaultGroup')}
            />
          </Row>
          <Row label={t('myday.settings.showInCalendar')} hint={t('myday.settings.showInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('myday.settings.showInCalendar')}
            />
          </Row>
        </div>
      </Group>

      <Group title={t('myday.settings.ritualsTitle')} note={t('myday.settings.ritualsNote')}>
        <div className="set-card">
          <Row label={t('myday.settings.morningBriefing')} hint={t('myday.settings.morningBriefingHint')}>
            <Switch
              checked={settings.morningBriefingEnabled}
              onChange={(v) => updateSettings({ morningBriefingEnabled: v })}
              label={t('myday.settings.morningBriefing')}
            />
          </Row>
          {settings.morningBriefingEnabled && (
            <Row label={t('myday.settings.morningUntil')}>
              <input
                type="time"
                aria-label={t('myday.settings.morningUntil')}
                value={settings.morningUntil}
                onChange={(e) => e.target.value && updateSettings({ morningUntil: e.target.value })}
              />
            </Row>
          )}
          <Row label={t('myday.settings.eveningCheck')} hint={t('myday.settings.eveningCheckHint')}>
            <Switch
              checked={settings.eveningCheckEnabled}
              onChange={(v) => updateSettings({ eveningCheckEnabled: v })}
              label={t('myday.settings.eveningCheck')}
            />
          </Row>
          {settings.eveningCheckEnabled && (
            <Row label={t('myday.settings.eveningFrom')}>
              <input
                type="time"
                aria-label={t('myday.settings.eveningFrom')}
                value={settings.eveningFrom}
                onChange={(e) => e.target.value && updateSettings({ eveningFrom: e.target.value })}
              />
            </Row>
          )}
        </div>
      </Group>

      <Group title={t('myday.settings.contextTitle')} note={t('myday.settings.contextNote')}>
        <div className="set-card">
          <Row label={t('myday.settings.contextEvents')}>
            <Switch
              checked={settings.showContextEvents}
              onChange={(v) => updateSettings({ showContextEvents: v })}
              label={t('myday.settings.contextEvents')}
            />
          </Row>
          <Row label={t('myday.settings.contextWeather')}>
            <Switch
              checked={settings.showContextWeather}
              onChange={(v) => updateSettings({ showContextWeather: v })}
              label={t('myday.settings.contextWeather')}
            />
          </Row>
          <Row label={t('myday.settings.contextMeals')}>
            <Switch
              checked={settings.showContextMeals}
              onChange={(v) => updateSettings({ showContextMeals: v })}
              label={t('myday.settings.contextMeals')}
            />
          </Row>
          <Row label={t('myday.settings.contextBirthdays')}>
            <Switch
              checked={settings.showContextBirthdays}
              onChange={(v) => updateSettings({ showContextBirthdays: v })}
              label={t('myday.settings.contextBirthdays')}
            />
          </Row>
        </div>
      </Group>

      {members.length > 0 && person && (
        <Group title={t('myday.settings.sourcesTitle')} note={t('myday.settings.sourcesNote')}>
          <div className="set-card">
            <Row label={t('myday.settings.choosePerson')}>
              <PersonPicker
                mode="single"
                members={members}
                value={person.id}
                onChange={setChosen}
                label={t('myday.settings.choosePerson')}
              />
            </Row>
            {EXTERNAL_DAY_SOURCE_IDS.map((src: ExternalDaySourceId) => {
              const checked = isSourceEnabledForMember(settings, person.id, src);
              return (
                <Row
                  key={src}
                  label={t(`myday.sources.${src}`)}
                  hint={src === 'health' ? t('myday.settings.healthPrivacyHint') : undefined}
                >
                  <Switch checked={checked} onChange={(v) => setMemberSourcePref(person.id, src, v)} label={t(`myday.sources.${src}`)} />
                </Row>
              );
            })}
            {medsEnabledForPerson && (
              <Row label={t('myday.settings.groupMeds')} hint={t('myday.settings.groupMedsHint')}>
                <Switch
                  checked={groupMedsForPerson}
                  onChange={(v) => setMemberGroupMeds(person.id, v)}
                  label={t('myday.settings.groupMeds')}
                />
              </Row>
            )}
          </div>
        </Group>
      )}
    </div>
  );
}

function TodosSettingsPlugin() {
  const { settings, updateSettings } = useTodoSettings();
  return (
    <div className="form">
      <Group title={t('todos.settingsCalendarTitle')} note={t('todos.settingsCalendarNote')}>
        <div className="set-card">
          <Row label={t('todos.settingsShowInCalendar')} hint={t('todos.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('todos.settingsShowInCalendar')}
            />
          </Row>
          {settings.showInCalendar && (
            <>
              <Row label={t('todos.settingsRemindMorning')} hint={t('todos.settingsRemindMorningHint')}>
                <Switch
                  checked={settings.remindMorning}
                  onChange={(v) => updateSettings({ remindMorning: v })}
                  label={t('todos.settingsRemindMorning')}
                />
              </Row>
              {settings.remindMorning && (
                <Row label={t('todos.settingsRemindTime')}>
                  <input
                    type="time"
                    aria-label={t('todos.settingsRemindTime')}
                    value={settings.remindTime}
                    onChange={(e) => e.target.value && updateSettings({ remindTime: e.target.value })}
                  />
                </Row>
              )}
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function ShoppingSettingsPlugin() {
  const { settings, updateSettings } = useStore();
  return (
    <div className="form">
      <div className="field">
        <span>{t('settings.design.shoppingTitle')}</span>
        <SymbolPicker value={settings.symbols} onChange={(symbols) => updateSettings({ symbols })} />
      </div>
    </div>
  );
}

function MiniAppMembersPicker({ appId }: { appId: ToggleableBuiltInId }) {
  const { members } = useStore();
  const miniApps = useMiniApps();
  if (members.length === 0) return null;
  const selected = miniApps.builtInMembers?.[appId] ?? [];
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    setBuiltInMiniAppMembers(appId, next);
  };
  return (
    <Group
      title={appId === 'finance' ? t('finance.allowancePeople') : t('settings.miniApps.participantsTitle')}
      note={appId === 'finance' ? t('finance.allowanceScope') : t('settings.miniApps.participantsNote')}
    >
      <PersonPicker
        mode="multi"
        members={members}
        selectedIds={selected}
        avatarSize={24}
        label={t('settings.miniApps.participantsTitle')}
        allOption={{ label: t('common.all'), onSelectAll: () => setBuiltInMiniAppMembers(appId, []) }}
        onToggle={(m) => toggle(m.id)}
      />
    </Group>
  );
}

function MedsSettingsPlugin() {
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useMeds();
  const featureItems: FeatureOrderItem<MedFeatureId>[] = medFeatureOrderOf(settings).map((id) => ({
    id,
    label: id === 'today' ? t('meds.tabToday') : t('meds.tabPlan'),
    hint: t(`meds.featureHints.${id}`),
    icon: id === 'today' ? '💊' : '📦',
    basic: isBasicMedFeature(id),
    enabled: isMedFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <MiniAppMembersPicker appId="meds" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('meds.tabHistory')}>
        <div className="set-card">
          <Row label={t('meds.showHistory')} hint={t('meds.featureHints.history')}>
            <Switch
              checked={isMedFeatureEnabled(settings, 'history')}
              onChange={(v) => setFeatureEnabled('history', v)}
              label={t('meds.showHistory')}
            />
          </Row>
        </div>
      </Group>
      <Group title={t('meds.settingsCalendarTitle')} note={t('meds.settingsCalendarNote')}>
        <div className="set-card">
          <Row label={t('meds.settingsShowInCalendar')} hint={t('meds.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('meds.settingsShowInCalendar')}
            />
          </Row>
          {settings.showInCalendar && (
            <Row label={t('meds.settingsCalendarMode')} hint={t('meds.settingsCalendarModeHint')}>
              <OptionGroup
                label={t('meds.settingsCalendarMode')}
                value={settings.calendarMode}
                onChange={(calendarMode) => updateSettings({ calendarMode })}
                options={[
                  { value: 'grouped', label: t('meds.calendarModeGrouped') },
                  { value: 'individual', label: t('meds.calendarModeIndividual') },
                ]}
              />
            </Row>
          )}
        </div>
      </Group>
    </div>
  );
}

function WasteSettingsPlugin() {
  const { settings, update } = useWasteSettings();
  return (
    <div className="form">
      <Group title={t('waste.settingsViewTitle')} note={t('waste.settingsViewNote')}>
        <div className="set-card">
          <Row label={t('waste.settingsAssignMembers')} hint={t('waste.settingsAssignMembersHint')}>
            <Switch
              checked={settings.assignMembers}
              onChange={(v) => update({ assignMembers: v })}
              label={t('waste.settingsAssignMembers')}
            />
          </Row>
        </div>
      </Group>

      <Group title={t('waste.settingsCalendarTitle')} note={t('waste.settingsCalendarNote')}>
        <div className="set-card">
          <Row label={t('waste.settingsShowInCalendar')} hint={t('waste.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => update({ showInCalendar: v })}
              label={t('waste.settingsShowInCalendar')}
            />
          </Row>
          {settings.showInCalendar && (
            <>
              <Row label={t('waste.settingsRemindEvening')} hint={t('waste.settingsRemindEveningHint')}>
                <Switch
                  checked={settings.remindEveningBefore}
                  onChange={(v) => update({ remindEveningBefore: v })}
                  label={t('waste.settingsRemindEvening')}
                />
              </Row>
              {settings.remindEveningBefore && (
                <Row label={t('waste.settingsRemindTime')}>
                  <input
                    type="time"
                    aria-label={t('waste.settingsRemindTime')}
                    value={settings.remindTime}
                    onChange={(e) => e.target.value && update({ remindTime: e.target.value })}
                  />
                </Row>
              )}
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function CycleSettingsPlugin() {
  const { settings, updateSettings } = useCycle();
  return (
    <div className="form">
      <MiniAppMembersPicker appId="cycle" />
      <Group title={t('cycle.settingsTitle')} note={t('cycle.settingsPrivacyNote')}>
        <div className="set-card">
          <Row label={t('cycle.settingsDiscreet')} hint={t('cycle.settingsDiscreetHint')}>
            <Switch
              checked={settings.discreetMode}
              onChange={(v) => updateSettings({ discreetMode: v })}
              label={t('cycle.settingsDiscreet')}
            />
          </Row>
          {!settings.discreetMode && (
            <>
              <Row label={t('cycle.settingsFertile')} hint={t('cycle.settingsFertileHint')}>
                <Switch
                  checked={settings.showFertileWindow}
                  onChange={(v) => updateSettings({ showFertileWindow: v })}
                  label={t('cycle.settingsFertile')}
                />
              </Row>
              <Row label={t('cycle.settingsShowInCalendar')} hint={t('cycle.settingsShowInCalendarHint')}>
                <Switch
                  checked={settings.showInCalendar}
                  onChange={(v) => updateSettings({ showInCalendar: v })}
                  label={t('cycle.settingsShowInCalendar')}
                />
              </Row>
            </>
          )}
          <Row label={t('cycle.settingsDefaultCycle')}>
            <Stepper
              value={settings.defaultCycleLength}
              min={20}
              max={45}
              unit="d"
              onChange={(v) => updateSettings({ defaultCycleLength: v })}
            />
          </Row>
          <Row label={t('cycle.settingsDefaultPeriod')}>
            <Stepper
              value={settings.defaultPeriodLength}
              min={2}
              max={10}
              unit="d"
              onChange={(v) => updateSettings({ defaultPeriodLength: v })}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function MealsSettingsPlugin() {
  const { settings, updateSettings } = useMeals();
  return (
    <div className="form">
      <Group title={t('meals.settingsTitle')} note={t('meals.settingsNote')}>
        <div className="set-card">
          <Row label={t('meals.settingsShowBreakfast')} hint={t('meals.settingsShowBreakfastHint')}>
            <Switch
              checked={settings.showBreakfast}
              onChange={(v) => updateSettings({ showBreakfast: v })}
              label={t('meals.settingsShowBreakfast')}
            />
          </Row>
          <Row label={t('meals.settingsShowInCalendar')} hint={t('meals.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('meals.settingsShowInCalendar')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function TrainingSettingsPlugin() {
  const members = trainingParticipants(useStore().members, useMiniApps().builtInMembers?.training);
  const [chosen, setChosen] = useState<string | null>(null);
  const person = members.find((m) => m.id === chosen);
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useTraining();
  const { state: hc, update: updateHc } = useHealthConnectSettings();
  const [hcBusy, setHcBusy] = useState(false);
  const [hcStatus, setHcStatus] = useState<string | null>(null);
  const weightEnabled = isTrainingFeatureEnabled(settings, 'weight');
  const goal = person ? settings.goals?.[person.id] : undefined;
  const goalInput = (key: 'goalWeightKg' | 'goalBodyFatPct', label: string, min: number, max: number) => (
    <input
      key={`${person?.id}:${key}:${goal?.[key]}`}
      type="number"
      aria-label={label}
      step="0.1"
      min={min}
      max={max}
      style={{ width: 96 }}
      defaultValue={goal?.[key] ?? ''}
      placeholder="–"
      onBlur={(e) => {
        if (!person || !e.currentTarget.reportValidity()) return;
        const value = e.currentTarget.value;
        updateSettings({ goals: { ...settings.goals, [person.id]: { ...goal, [key]: value ? Number(value) : undefined } } });
      }}
    />
  );

  const syncHealthConnect = async () => {
    setHcBusy(true);
    setHcStatus(null);
    const res = await syncHealthConnectTraining(30);
    setHcBusy(false);
    if (!res.ok) {
      setHcStatus(
        res.reason === 'requires_android_14'
          ? t('training.hcRequiresAndroid14')
          : res.reason === 'denied'
            ? t('training.hcDenied')
            : t('training.hcError'),
      );
      return;
    }
    setHcStatus(t('training.hcSynced', { workouts: res.workoutsAdded, weights: res.weightsUpdated }));
  };
  const featureItems: FeatureOrderItem<TrainingFeatureId>[] = trainingFeatureOrderOf(settings).map((id) => ({
    id,
    label: t(`training.tabs.${id}`),
    hint: t(`training.featureHints.${id}`),
    icon: id === 'plan' ? '🏋️' : '⚖️',
    basic: isBasicTrainingFeature(id),
    enabled: isTrainingFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <MiniAppMembersPicker appId="training" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('training.settingsPlanTitle')} note={t('training.settingsPlanNote')}>
        <div className="set-card">
          <Row label={t('training.settingsShowInCalendar')} hint={t('training.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('training.settingsShowInCalendar')}
            />
          </Row>
        </div>
      </Group>
      {weightEnabled && (
        <Group title={t('training.settingsWeightTitle')} note={t('training.settingsWeightNote')}>
          <div className="set-card">
            <Row label={t('training.settingsTrackBodyFat')} hint={t('training.settingsTrackBodyFatHint')}>
              <Switch
                checked={settings.trackBodyFat}
                onChange={(v) => updateSettings({ trackBodyFat: v })}
                label={t('training.settingsTrackBodyFat')}
              />
            </Row>
            <Row label={t('training.choosePerson')}>
              <PersonPicker
                mode="single"
                members={members}
                value={person?.id ?? null}
                onChange={setChosen}
                label={t('training.personLabel')}
              />
            </Row>
            {person && (
              <Row label={t('training.settingsGoalWeight')} hint={t('training.settingsGoalWeightHint')}>
                {goalInput('goalWeightKg', t('training.settingsGoalWeight'), 20, 300)}
              </Row>
            )}
            {person && settings.trackBodyFat && (
              <Row label={t('training.settingsGoalBodyFat')} hint={t('training.settingsGoalBodyFatHint')}>
                {goalInput('goalBodyFatPct', t('training.settingsGoalBodyFat'), 3, 65)}
              </Row>
            )}
          </div>
        </Group>
      )}
      {capabilities.healthConnect && (
        <Group title={t('training.hcTitle')} note={t('training.hcNote')}>
          <div className="set-card">
            <Row label={t('training.hcEnable')} hint={t('training.hcEnableHint')}>
              <Switch checked={hc.enabled} onChange={(enabled) => updateHc({ enabled })} label={t('training.hcEnable')} />
            </Row>
            {hc.enabled && (
              <>
                {members.length > 0 && (
                  <Row label={t('training.hcMember')} hint={t('training.hcMemberHint')}>
                    <PersonPicker
                      mode="single"
                      members={members}
                      value={hc.memberId ?? null}
                      onChange={(memberId) => updateHc({ memberId: memberId ?? undefined })}
                      label={t('training.hcMember')}
                    />
                  </Row>
                )}
                <Row label={t('training.hcSyncLabel')} hint={hcStatus ?? undefined}>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={hcBusy || !members.some((m) => m.id === hc.memberId)}
                    onClick={() => void syncHealthConnect()}
                  >
                    {hcBusy ? t('waste.icsSubLoading') : t('training.hcSyncBtn')}
                  </button>
                </Row>
              </>
            )}
          </div>
        </Group>
      )}
    </div>
  );
}

function StudySettingsPlugin() {
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useStudy();
  const deadlinesEnabled = isStudyFeatureEnabled(settings, 'deadlines');
  const featureItems: FeatureOrderItem<StudyFeatureId>[] = studyFeatureOrderOf(settings).map((id) => ({
    id,
    label: t(`study.tabs.${id}`),
    hint: t(`study.featureHints.${id}`),
    icon: id === 'schedule' ? '🗓️' : id === 'deadlines' ? '📝' : '⏱️',
    basic: isBasicStudyFeature(id),
    enabled: isStudyFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <MiniAppMembersPicker appId="study" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('study.settingsTermTitle')} note={t('study.settingsTermNote')}>
        <div className="set-card">
          <Row label={t('study.settingsTermType')}>
            <OptionGroup
              label={t('study.settingsTermType')}
              value={settings.termType}
              onChange={(termType) => updateSettings({ termType })}
              options={[
                { value: 'semester', label: t('study.termTypes.semester') },
                { value: 'trimester', label: t('study.termTypes.trimester') },
              ]}
            />
          </Row>
          <Row label={t('study.settingsTermName')}>
            <input
              type="text"
              aria-label={t('study.settingsTermName')}
              style={{ width: 150 }}
              value={settings.termName}
              onChange={(e) => updateSettings({ termName: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTermStart')}>
            <input
              type="date"
              aria-label={t('study.settingsTermStart')}
              value={settings.termStart}
              onChange={(e) => e.target.value && updateSettings({ termStart: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTermEnd')}>
            <input
              type="date"
              aria-label={t('study.settingsTermEnd')}
              value={settings.termEnd}
              onChange={(e) => e.target.value && updateSettings({ termEnd: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTargetCredits')}>
            <Stepper value={settings.targetCredits} min={5} max={90} unit="ECTS" onChange={(v) => updateSettings({ targetCredits: v })} />
          </Row>
        </div>
      </Group>
      {deadlinesEnabled && (
        <Group title={t('study.settingsDeadlinesTitle')} note={t('study.settingsDeadlinesNote')}>
          <div className="set-card">
            <Row label={t('study.settingsShowInCalendar')} hint={t('study.settingsShowInCalendarHint')}>
              <Switch
                checked={settings.showInCalendar}
                onChange={(v) => updateSettings({ showInCalendar: v })}
                label={t('study.settingsShowInCalendar')}
              />
            </Row>
          </div>
        </Group>
      )}
    </div>
  );
}

function WeatherSettingsPlugin() {
  const { settings, updateSettings } = useStore();
  return (
    <div className="form">
      <div className="field">
        <span>{t('settings.design.weatherIcons')}</span>
        <p className="hint muted">{t('settings.design.weatherNote')}</p>
        <WeatherIconPicker value={settings.weatherIcons} onChange={(weatherIcons) => updateSettings({ weatherIcons })} />
      </div>
      <Group title={t('weather.places')}>
        <PlacesManager />
      </Group>
    </div>
  );
}

function FrameSettingsPlugin() {
  const cfg = useFrameSettings();
  const folder = useAndroidPhotoFolder();
  const { state: dav, update: updateDav } = useWebDavPhotos();
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  const [davBusy, setDavBusy] = useState(false);
  const [davStatus, setDavStatus] = useState<string | null>(null);

  const pickFolder = async () => {
    setFolderBusy(true);
    setFolderStatus(null);
    try {
      const ok = await pickAndroidPhotoFolder();
      if (ok) {
        const added = await syncAndroidPhotoFolder();
        setFolderStatus(t('frame.folderSynced', { n: added }));
      }
    } catch {
      setFolderStatus(t('frame.syncFailed'));
    } finally {
      setFolderBusy(false);
    }
  };

  const syncFolder = async () => {
    setFolderBusy(true);
    setFolderStatus(null);
    try {
      const added = await syncAndroidPhotoFolder();
      setFolderStatus(t('frame.folderSynced', { n: added }));
    } catch {
      setFolderStatus(t('frame.syncFailed'));
    } finally {
      setFolderBusy(false);
    }
  };

  const syncDav = async () => {
    setDavBusy(true);
    setDavStatus(null);
    try {
      const added = await syncWebDavPhotos();
      setDavStatus(t('frame.folderSynced', { n: added }));
    } catch (e) {
      setDavStatus(e instanceof Error && e.message ? e.message : t('frame.syncFailed'));
    } finally {
      setDavBusy(false);
    }
  };

  return (
    <div className="form">
      <Group title={t('frame.screensaver')}>
        <div className="set-card">
          <Row
            label={t('frame.screensaver')}
            hint={cfg.screensaverMin ? t('frame.screensaverOn', { n: cfg.screensaverMin }) : t('frame.screensaverOff')}
          >
            <OptionGroup
              label={t('frame.screensaver')}
              value={cfg.screensaverMin}
              onChange={(screensaverMin) => patchFrameSettings({ screensaverMin })}
              options={SCREENSAVER.map((m) => ({ value: m, label: m === 0 ? t('frame.off') : t('frame.minutes', { n: m }) }))}
            />
          </Row>
        </div>
      </Group>

      <Group title={t('frame.displayTitle')}>
        <div className="set-card">
          <Row label={t('frame.interval')}>
            <OptionGroup
              label={t('frame.interval')}
              value={cfg.intervalSec}
              onChange={(intervalSec) => patchFrameSettings({ intervalSec })}
              options={INTERVALS.map((item) => ({ value: item.sec, label: item.label }))}
            />
          </Row>
          <Row label={t('frame.fit')}>
            <OptionGroup
              label={t('frame.fit')}
              value={cfg.fit}
              onChange={(fit) => patchFrameSettings({ fit })}
              options={FITS.map((f) => ({ value: f, label: t(`frame.fits.${f}`) }))}
            />
          </Row>
          {cfg.fit !== 'mat' && (
            <Row label={t('frame.zoom')}>
              <Switch checked={cfg.motion} onChange={(motion) => patchFrameSettings({ motion })} label={t('frame.zoom')} />
            </Row>
          )}
          <Row label={t('frame.clock')}>
            <select
              aria-label={t('frame.clock')}
              value={cfg.clockFace}
              onChange={(e) => patchFrameSettings({ clockFace: e.target.value as typeof cfg.clockFace })}
            >
              <option value="none">{t('frame.noClock')}</option>
              {CLOCK_FACES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </Row>
        </div>
      </Group>

      {capabilities.nativePhotoFolder && (
        <Group title={t('frame.folderTitle')} note={t('frame.folderNote')}>
          <div className="set-card">
            <Row label={folder.uri ? folder.name || t('frame.folderActive') : t('frame.folderNone')} hint={folderStatus ?? undefined}>
              <div className="row-actions">
                <button type="button" className="btn" disabled={folderBusy} onClick={() => void pickFolder()}>
                  {t('frame.folderPickBtn')}
                </button>
                {folder.uri && (
                  <>
                    <button type="button" className="btn primary" disabled={folderBusy} onClick={() => void syncFolder()}>
                      {folderBusy ? t('waste.icsSubLoading') : t('frame.syncNowBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => {
                        disconnectAndroidPhotoFolder();
                        setFolderStatus(null);
                      }}
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
            </Row>
          </div>
        </Group>
      )}

      <Group title={t('frame.webdavTitle')} note={t('frame.webdavNote')}>
        <div className="set-card">
          <Row label={t('frame.webdavEnable')} hint={t('frame.webdavEnableHint')}>
            <Switch checked={dav.enabled} onChange={(enabled) => updateDav({ enabled })} label={t('frame.webdavEnable')} />
          </Row>
          {dav.enabled && (
            <>
              <Row label={t('frame.webdavUrl')}>
                <input
                  type="url"
                  value={dav.url}
                  placeholder="https://cloud.example.de/remote.php/dav/files/user/Familie/"
                  aria-label={t('frame.webdavUrl')}
                  onChange={(e) => updateDav({ url: e.target.value })}
                />
              </Row>
              <Row label={t('settings.calendars.davUserLabel')}>
                <input
                  value={dav.username}
                  aria-label={t('settings.calendars.davUserLabel')}
                  onChange={(e) => updateDav({ username: e.target.value })}
                />
              </Row>
              <Row label={t('settings.calendars.davPassLabel')}>
                <input
                  type="password"
                  value={dav.password}
                  aria-label={t('settings.calendars.davPassLabel')}
                  onChange={(e) => updateDav({ password: e.target.value })}
                />
              </Row>
              <Row label={t('frame.webdavSyncLabel')} hint={davStatus ?? undefined}>
                <button type="button" className="btn primary" disabled={davBusy || !dav.url.trim()} onClick={() => void syncDav()}>
                  {davBusy ? t('waste.icsSubLoading') : t('frame.syncNowBtn')}
                </button>
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function GamesSettingsPlugin() {
  const g = useGamesSettings();
  const hasLimits = g.dailyMinutes > 0 || g.from !== 0 || g.to !== 24;
  const [limitsOpen, setLimitsOpen] = useState(hasLimits);
  const showLimits = limitsOpen || hasLimits;
  const toggleLimits = (on: boolean) => {
    setLimitsOpen(on);
    if (on) {
      if (!hasLimits) updateGamesSettings({ dailyMinutes: 30 });
    } else {
      updateGamesSettings({ dailyMinutes: 0, from: 0, to: 24 });
    }
  };
  return (
    <div className="form">
      <Group title={t('settings.device.gamesTitle')} note={t('settings.device.gamesNote')}>
        <div className="set-card">
          <Row label={t('settings.device.gamesLimitEnable')} hint={t('settings.device.gamesLimitHint')}>
            <Switch checked={showLimits} onChange={toggleLimits} label={t('settings.device.gamesLimitEnable')} />
          </Row>
          {showLimits && (
            <>
              <Row label={t('settings.device.gamesMinutes')} hint={t('settings.device.gamesMinutesHint')}>
                <Stepper
                  value={g.dailyMinutes}
                  min={0}
                  max={240}
                  unit={t('common.minutesShort')}
                  onChange={(dailyMinutes) => updateGamesSettings({ dailyMinutes })}
                />
              </Row>
              <Row label={t('settings.device.gamesFrom')}>
                <Stepper
                  value={g.from}
                  min={0}
                  max={23}
                  unit={t('settings.device.oClock')}
                  onChange={(from) => updateGamesSettings({ from })}
                />
              </Row>
              <Row label={t('settings.device.gamesTo')} hint={t('settings.device.gamesHoursHint')}>
                <Stepper value={g.to} min={1} max={24} unit={t('settings.device.oClock')} onChange={(to) => updateGamesSettings({ to })} />
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function BirthdaysSettingsPlugin() {
  const { settings, update, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useBirthdaySettings();
  const featureMeta = (id: BirthdayFeatureId): { label: string; hint: string; icon: string } => {
    if (id === 'upcoming') {
      return {
        label: t('birthdays.viewUpcoming'),
        hint: t('birthdays.featureHints.upcoming'),
        icon: '🎂',
      };
    }
    return {
      label: t('birthdays.viewYear'),
      hint: t('birthdays.featureHints.year'),
      icon: '📅',
    };
  };
  const featureItems: FeatureOrderItem<BirthdayFeatureId>[] = settings.featureOrder.map((id) => {
    const meta = featureMeta(id);
    return {
      id,
      label: meta.label,
      hint: meta.hint,
      icon: meta.icon,
      basic: isBasicBirthdayFeature(id),
      enabled: isBirthdayFeatureEnabled(settings, id),
    };
  });
  return (
    <div className="form">
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('birthdays.settingsTitle')} note={t('birthdays.settingsNote')}>
        <div className="set-card">
          <Row label={t('birthdays.settingsShowInCalendar')} hint={t('birthdays.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(showInCalendar) => update({ showInCalendar })}
              label={t('birthdays.settingsShowInCalendar')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function DeparturesSettingsPlugin() {
  const { trafficProvider, setTrafficProvider, home, setHome } = useDeparturesStore();
  const [remove, setRemove] = useState(false);
  const { secrets, setSecrets } = useTrafficSecrets();
  const providers: readonly TrafficProvider[] = ['osrm', 'tomtom', 'google'];
  return (
    <div className="form">
      {home && (
        <Group title={t('departures.tabRoutes')} note={t('departures.homeHint')}>
          <div className="set-card">
            <Row label={t('departures.defaultStart', { name: home.name })}>
              <button className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            </Row>
          </div>
        </Group>
      )}
      {remove && home && (
        <ConfirmDialog
          title={t('departures.forgetHome')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setHome(undefined);
            setRemove(false);
          }}
          onClose={() => setRemove(false)}
        >
          <p>{t('departures.forgetHint', { name: home.name })}</p>
        </ConfirmDialog>
      )}
      <Group title={t('departures.trafficTitle')} note={t('departures.trafficIntro')}>
        <div className="set-card">
          <Row label={t('departures.trafficTitle')}>
            <OptionGroup
              label={t('departures.trafficTitle')}
              value={trafficProvider}
              onChange={(p) => {
                clearRoadCache();
                setTrafficProvider(p);
              }}
              options={providers.map((p) => ({ value: p, label: t(`departures.providers.${p}.title`) }))}
            />
          </Row>
          {trafficProvider === 'tomtom' && (
            <Row label={t('departures.tomtomKeyLabel')} hint={t('departures.tomtomKeyHint')}>
              <input
                type="password"
                aria-label={t('departures.tomtomKeyLabel')}
                value={secrets.tomtomKey}
                placeholder="TomTom API Key"
                autoComplete="off"
                onChange={(e) => {
                  clearRoadCache();
                  setSecrets({ ...secrets, tomtomKey: e.target.value.trim() });
                }}
              />
            </Row>
          )}
          {trafficProvider === 'google' && (
            <Row label={t('departures.googleKeyLabel')} hint={t('departures.googleKeyHint')}>
              <input
                type="password"
                aria-label={t('departures.googleKeyLabel')}
                value={secrets.googleKey}
                placeholder="Google Routes API Key"
                autoComplete="off"
                onChange={(e) => {
                  clearRoadCache();
                  setSecrets({ ...secrets, googleKey: e.target.value.trim() });
                }}
              />
            </Row>
          )}
        </div>
      </Group>
    </div>
  );
}

function FinanceSettingsPlugin() {
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useFinanceSettings();
  const allowanceEnabled = isFinanceFeatureEnabled(settings, 'allowance');
  const featureItems: FeatureOrderItem<FinanceFeatureId>[] = financeFeatureOrderOf(settings).map((id) => ({
    id,
    label: t(`finance.${id}`),
    hint: t(`finance.featureHints.${id}`),
    icon: id === 'expenses' ? '🧾' : '🪙',
    basic: isBasicFinanceFeature(id),
    enabled: isFinanceFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      {allowanceEnabled && (
        <>
          <MiniAppMembersPicker appId="finance" />
          <Group title={t('finance.settingsAllowanceTitle')}>
            <div className="set-card">
              <Row label={t('finance.settingsShowInCalendar')} hint={t('finance.settingsShowInCalendarHint')}>
                <Switch
                  checked={settings.showInCalendar}
                  onChange={(showInCalendar) => updateSettings({ showInCalendar })}
                  label={t('finance.settingsShowInCalendar')}
                />
              </Row>
            </div>
          </Group>
        </>
      )}
    </div>
  );
}

function PreppingSettingsPlugin() {
  const { settings, updateSettings } = usePrepping();
  const { members } = useStore();
  const moveFeatureInOrder = (id: PreppingFeatureId, delta: -1 | 1) => {
    const order = [...settings.featureOrder];
    const i = order.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    updateSettings({ featureOrder: order });
  };
  const moveFeatureToIndex = (id: PreppingFeatureId, targetIndex: number) => {
    const order = [...settings.featureOrder];
    const from = order.indexOf(id);
    if (from < 0 || from === targetIndex || targetIndex < 0 || targetIndex >= order.length) return;
    order.splice(from, 1);
    order.splice(targetIndex, 0, id);
    updateSettings({ featureOrder: order });
  };
  const featureItems: FeatureOrderItem<PreppingFeatureId>[] = settings.featureOrder.map((id) => ({
    id,
    label: t(`prepping.features.${id}.title`),
    hint: t(`prepping.features.${id}.hint`),
    icon: id === 'dashboard' ? '🛡️' : id === 'inventory' ? '📦' : '☑️',
    basic: id === 'dashboard',
    enabled: isPreppingFeatureEnabled(settings, id),
  }));
  const inventoryEnabled = isPreppingFeatureEnabled(settings, 'inventory');

  return (
    <div className="form">
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={(id, on) => {
            if (id === 'dashboard') return;
            updateSettings({ features: { ...settings.features, [id]: on } });
          }}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>

      <Group title={t('titles.prepping')} note={t('settings.miniAppNotes.prepping')}>
        <div className="set-card">
          <Row label={t('prepping.settingsTargetDays')} hint={t('prepping.settingsTargetDaysHint')}>
            <OptionGroup
              label={t('prepping.settingsTargetDays')}
              value={settings.targetDays}
              onChange={(targetDays) => updateSettings({ targetDays })}
              options={([3, 7, 10, 14] as const).map((days) => ({ value: days, label: `${days}d` }))}
            />
          </Row>
          <Row label={t('prepping.settingsHousehold')} hint={t('prepping.settingsHouseholdHint', { n: Math.max(1, members.length) })}>
            <Stepper
              value={settings.householdOverride}
              min={0}
              max={12}
              unit={settings.householdOverride === 0 ? t('prepping.settingsHouseholdAuto') : ''}
              onChange={(householdOverride) => updateSettings({ householdOverride })}
            />
          </Row>
          {inventoryEnabled && (
            <>
              <Row label={t('prepping.settingsExpiryWarn')} hint={t('prepping.settingsExpiryWarnHint')}>
                <OptionGroup
                  label={t('prepping.settingsExpiryWarn')}
                  value={settings.expiryWarnDays}
                  onChange={(expiryWarnDays) => updateSettings({ expiryWarnDays })}
                  options={([14, 30, 60] as const).map((days) => ({ value: days, label: `${days}d` }))}
                />
              </Row>
              <Row label={t('prepping.settingsShowInCalendar')} hint={t('prepping.settingsShowInCalendarHint')}>
                <Switch
                  checked={settings.showInCalendar}
                  onChange={(showInCalendar) => updateSettings({ showInCalendar })}
                  label={t('prepping.settingsShowInCalendar')}
                />
              </Row>
            </>
          )}
        </div>
      </Group>

      <Group title={t('prepping.ninaSettingsTitle')} note={t('prepping.ninaSettingsNote')}>
        <div className="set-card">
          <Row label={t('prepping.ninaEnableLabel')} hint={t('prepping.ninaEnableHint')}>
            <Switch
              checked={Boolean(settings.ninaEnabled)}
              onChange={(ninaEnabled) =>
                updateSettings({
                  ninaEnabled,
                  ...(ninaEnabled && !settings.ninaArs
                    ? { ninaArs: NINA_REGION_PRESETS[0].ars, ninaRegionName: NINA_REGION_PRESETS[0].name }
                    : {}),
                })
              }
              label={t('prepping.ninaEnableLabel')}
            />
          </Row>
          {settings.ninaEnabled && (
            <>
              <Row label={t('prepping.ninaRegionPreset')} hint={t('prepping.ninaRegionPresetHint')}>
                <select
                  aria-label={t('prepping.ninaRegionPreset')}
                  value={NINA_REGION_PRESETS.some((p) => p.ars === settings.ninaArs) ? (settings.ninaArs ?? '') : ''}
                  onChange={(e) => {
                    const preset = NINA_REGION_PRESETS.find((p) => p.ars === e.target.value);
                    if (preset) updateSettings({ ninaArs: preset.ars, ninaRegionName: preset.name });
                  }}
                >
                  <option value="">{t('prepping.ninaRegionCustom')}</option>
                  {NINA_REGION_PRESETS.map((p) => (
                    <option key={p.ars} value={p.ars}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label={t('prepping.ninaArsLabel')} hint={t('prepping.ninaArsHint')}>
                <input
                  type="text"
                  inputMode="numeric"
                  value={settings.ninaArs ?? ''}
                  placeholder="053150000000"
                  aria-label={t('prepping.ninaArsLabel')}
                  onChange={(e) => {
                    const norm = normalizeNinaArs(e.target.value);
                    const preset = norm ? NINA_REGION_PRESETS.find((p) => p.ars === norm) : undefined;
                    updateSettings({
                      ninaArs: norm ?? (e.target.value.trim() ? e.target.value.trim() : undefined),
                      ninaRegionName: preset?.name ?? (norm ? norm.slice(0, 5) : undefined),
                    });
                  }}
                />
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function CleaningSettingsPlugin() {
  const { settings, updateSettings } = useCleaning();

  return (
    <div className="form">
      <MiniAppMembersPicker appId="cleaning" />
      <Group title={t('titles.cleaning')} note={t('settings.miniAppNotes.cleaning')}>
        <div className="set-card">
          <Row label={t('cleaning.settingsShowInCalendar')} hint={t('cleaning.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(showInCalendar) => updateSettings({ showInCalendar })}
              label={t('cleaning.settingsShowInCalendar')}
            />
          </Row>
          <Row label={t('cleaning.settingsFairnessEnabled')} hint={t('cleaning.settingsFairnessEnabledHint')}>
            <Switch
              checked={settings.fairnessEnabled}
              onChange={(fairnessEnabled) => updateSettings({ fairnessEnabled })}
              label={t('cleaning.settingsFairnessEnabled')}
            />
          </Row>
          {settings.fairnessEnabled && (
            <>
              <Row label={t('cleaning.settingsAssignMode')} hint={t('cleaning.settingsAssignModeHint')}>
                <OptionGroup
                  label={t('cleaning.settingsAssignMode')}
                  value={settings.assignMode}
                  onChange={(assignMode) => updateSettings({ assignMode })}
                  options={(['fairness', 'rotation'] as const).map((mode) => ({ value: mode, label: t(`cleaning.assignModes.${mode}`) }))}
                />
              </Row>
              <Row label={t('cleaning.settingsFairnessWindow')} hint={t('cleaning.settingsFairnessWindowHint')}>
                <OptionGroup
                  label={t('cleaning.settingsFairnessWindow')}
                  value={settings.fairnessWindowDays}
                  onChange={(fairnessWindowDays) => updateSettings({ fairnessWindowDays })}
                  options={([30, 90, 0] as const).map((days) => ({
                    value: days,
                    label: days === 0 ? t('cleaning.windowAll') : t('cleaning.windowDays', { n: days }),
                  }))}
                />
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

function RemindersSettingsPlugin() {
  const { settings, updateSettings } = useReminders();
  return (
    <div className="form">
      <MiniAppMembersPicker appId="reminders" />
      <Group title={t('titles.reminders')} note={t('settings.miniAppNotes.reminders')}>
        <div className="set-card">
          <Row label={t('reminders.settingsShowInCalendar')} hint={t('reminders.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(showInCalendar) => updateSettings({ showInCalendar })}
              label={t('reminders.settingsShowInCalendar')}
            />
          </Row>
          <Row label={t('reminders.settingsNudgesEnabled')} hint={t('reminders.settingsNudgesEnabledHint')}>
            <Switch
              checked={settings.nudgesEnabled}
              onChange={(nudgesEnabled) => updateSettings({ nudgesEnabled })}
              label={t('reminders.settingsNudgesEnabled')}
            />
          </Row>
          {settings.nudgesEnabled && (
            <Row label={t('reminders.settingsNudgeHour')} hint={t('reminders.settingsNudgeHourHint')}>
              <OptionGroup
                label={t('reminders.settingsNudgeHour')}
                value={settings.nudgeHour}
                onChange={(nudgeHour) => updateSettings({ nudgeHour })}
                options={([8, 9, 12, 18] as const).map((h) => ({ value: h, label: `${String(h).padStart(2, '0')}:00` }))}
              />
            </Row>
          )}
          <Row label={t('reminders.settingsCostsEnabled')} hint={t('reminders.settingsCostsEnabledHint')}>
            <Switch
              checked={settings.costsEnabled}
              onChange={(costsEnabled) => updateSettings({ costsEnabled })}
              label={t('reminders.settingsCostsEnabled')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function PetsSettingsPlugin() {
  const { settings, updateSettings } = usePets();
  return (
    <div className="form">
      <MiniAppMembersPicker appId="pets" />
      <Group title={t('titles.pets')}>
        <div className="set-card">
          <Row label={t('pets.settingsShowInCalendar')} hint={t('pets.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(showInCalendar) => updateSettings({ showInCalendar })}
              label={t('pets.settingsShowInCalendar')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function HealthSettingsPlugin() {
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useHealth();
  const order = healthFeatureOrderOf(settings);
  const items: FeatureOrderItem<HealthFeatureId>[] = order.map((id) => ({
    id,
    label: id === 'overview' ? t('health.tabs.overview') : id === 'vaccines' ? t('health.tabs.vaccines') : t('health.tabs.appointments'),
    hint: t(`health.featureHints.${id}`),
    icon: id === 'overview' ? '🪪' : id === 'vaccines' ? '💉' : '📅',
    basic: isBasicHealthFeature(id),
    enabled: isHealthFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <MiniAppMembersPicker appId="health" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList<HealthFeatureId>
          items={items}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('titles.health')} note={t('settings.miniAppNotes.health')}>
        <div className="set-card">
          <Row label={t('health.settingsShowInCalendar')} hint={t('health.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(showInCalendar) => updateSettings({ showInCalendar })}
              label={t('health.settingsShowInCalendar')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function FlatshareSettingsPlugin() {
  return (
    <div className="form">
      <MiniAppMembersPicker appId="flatshare" />
    </div>
  );
}

function AppsSettingsPlugin({
  onOpenVoiceSettings,
  onOpenSoundsSettings,
}: {
  onOpenVoiceSettings?: () => void;
  onOpenSoundsSettings?: () => void;
}) {
  const { settings, updateSettings } = useStore();
  const isPhone = useIsPhone();
  const appsSettings = useAppsSettings();
  const voice = useVoiceSettings();
  const voiceReady = isVoiceConfigured(voice);
  const [isHome, setIsHome] = useState<boolean | null>(null);
  const [isAssistant, setIsAssistant] = useState<boolean | null>(null);
  useEffect(() => {
    if (!capabilities.appLauncher) return;
    const check = () => {
      isDefaultLauncher()
        .then(setIsHome)
        .catch(() => {});
      isDefaultAssistant()
        .then(setIsAssistant)
        .catch(() => {});
    };
    check();
    const onVis = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!capabilities.appLauncher) return null;

  const viewItems: FeatureOrderItem<AppsViewMode>[] = appsViewOrderOf(appsSettings).map((id) => ({
    id,
    label: id === 'all' ? t('apps.tabAll') : t('apps.tabCategories'),
    hint: id === 'all' ? t('apps.viewHints.all') : t('apps.viewHints.categories'),
    icon: id === 'all' ? '📱' : '🗂️',
    basic: true,
    enabled: true,
  }));

  return (
    <div className="form">
      <Group title={t('apps.viewSectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList<AppsViewMode>
          items={viewItems}
          ariaLabel={t('apps.viewSectionTitle')}
          onToggle={() => {}}
          onMoveBy={moveAppsViewInOrder}
          onMoveTo={moveAppsViewToIndex}
        />
        <div className="set-card">
          <Row label={t('apps.iconSizeTitle')} hint={t('apps.iconSizeHint')}>
            <OptionGroup<AppIconSize>
              label={t('apps.iconSizeTitle')}
              value={appIconSizeOf(appsSettings, isPhone)}
              options={[
                { value: 'large', label: t('apps.iconSizeLarge') },
                { value: 'small', label: t('apps.iconSizeSmall') },
              ]}
              onChange={(iconSize) => updateAppsSettings({ iconSize })}
            />
          </Row>
        </div>
      </Group>
      <Group title={t('apps.integrationTitle')}>
        <div className="set-card">
          <Row label={t('apps.defaultLauncherTitle')} hint={isHome ? t('apps.isHomeHint') : t('apps.notHome')}>
            <button
              type="button"
              className={isHome ? 'btn' : 'btn primary'}
              onClick={() => void openAndroidSettings('home').catch(() => {})}
            >
              {isHome ? t('apps.changeHome') : t('apps.setHome')}
            </button>
          </Row>
          <Row
            label={t('apps.defaultAssistantTitle')}
            hint={voiceReady ? (isAssistant ? t('apps.isAssistantHint') : t('apps.notAssistant')) : t('apps.assistantNeedsVoice')}
          >
            {voiceReady ? (
              <button
                type="button"
                className={isAssistant ? 'btn' : 'btn primary'}
                onClick={() => void openAndroidSettings('assistant').catch(() => {})}
              >
                {isAssistant ? t('apps.changeAssistant') : t('apps.setAssistant')}
              </button>
            ) : (
              onOpenVoiceSettings && (
                <button type="button" className="btn" onClick={onOpenVoiceSettings}>
                  {t('apps.openVoiceSettings')}
                </button>
              )
            )}
          </Row>
          {capabilities.systemBars && (
            <Row label={t('settings.device.hideStatusBar')} hint={t('settings.device.hideStatusBarHint')}>
              <Switch
                checked={settings.hideStatusBar}
                onChange={(hideStatusBar) => updateSettings({ hideStatusBar })}
                label={t('settings.device.hideStatusBar')}
              />
            </Row>
          )}
        </div>
      </Group>
      {capabilities.powerSaving && <PowerSavingGroup onOpenSoundsSettings={onOpenSoundsSettings} />}
      <div className="set-footer-actions">
        <button type="button" className="btn" onClick={() => void openAndroidSettings().catch(() => {})}>
          <GlyphIcon glyph="⚙" name="gear" />
          <span>{t('apps.openSystemSettings')}</span>
        </button>
      </div>
    </div>
  );
}

/** Android-only screen auto-sleep (timeout or room silence; display off or black dim overlay). */
function PowerSavingGroup({ onOpenSoundsSettings }: { onOpenSoundsSettings?: () => void }) {
  const p = usePowerSettings();
  const sounds = useSoundSettings();
  const triggerLabel: Record<SleepTrigger, string> = {
    timeout: t('settings.device.powerTriggerTimeout'),
    silence: t('settings.device.powerTriggerSilence'),
  };
  const methodLabel: Record<SleepMethod, string> = {
    screenOff: t('settings.device.powerMethodScreenOff'),
    dim: t('settings.device.powerMethodDim'),
  };
  const sensLabel: Record<SoundSensitivity, string> = {
    low: t('settings.device.powerSensitivityLow'),
    medium: t('settings.device.powerSensitivityMedium'),
    high: t('settings.device.powerSensitivityHigh'),
  };
  return (
    <>
      <Group title={t('settings.device.powerTitle')} note={t('settings.device.powerNote')}>
        <div className="set-card">
          <Row label={t('settings.device.powerSleepEnable')} hint={t('settings.device.powerSleepEnableHint')}>
            <Switch
              checked={p.sleepEnabled}
              onChange={(sleepEnabled) => updatePowerSettings({ sleepEnabled })}
              label={t('settings.device.powerSleepEnable')}
            />
          </Row>
          {p.sleepEnabled && (
            <>
              <Row
                label={t('settings.device.powerSleepMinutes')}
                hint={
                  p.trigger === 'silence' ? t('settings.device.powerSleepMinutesSilenceHint') : t('settings.device.powerSleepMinutesHint')
                }
              >
                <Stepper
                  value={p.sleepMinutes}
                  min={1}
                  max={120}
                  unit={t('common.minutesShort')}
                  onChange={(sleepMinutes) => updatePowerSettings({ sleepMinutes })}
                />
              </Row>
              <Row label={t('settings.device.powerTrigger')} hint={t('settings.device.powerTriggerHint')}>
                <OptionGroup
                  size="default"
                  className="reminder-leads"
                  label={t('settings.device.powerTrigger')}
                  value={p.trigger}
                  onChange={(trigger) => updatePowerSettings({ trigger })}
                  options={SLEEP_TRIGGERS.map((tr) => ({ value: tr, label: triggerLabel[tr] }))}
                />
              </Row>
              <Row label={t('settings.device.powerMethod')} hint={t('settings.device.powerMethodHint')}>
                <OptionGroup
                  size="default"
                  className="reminder-leads"
                  label={t('settings.device.powerMethod')}
                  value={p.method}
                  onChange={(method) => updatePowerSettings({ method })}
                  options={SLEEP_METHODS.map((m) => ({ value: m, label: methodLabel[m] }))}
                />
              </Row>
              {p.trigger === 'silence' && (
                <>
                  <Row label={t('settings.device.powerWakeOnSound')} hint={t('settings.device.powerWakeOnSoundHint')}>
                    <Switch
                      checked={p.wakeOnSound}
                      onChange={(wakeOnSound) => updatePowerSettings({ wakeOnSound })}
                      label={t('settings.device.powerWakeOnSound')}
                    />
                  </Row>
                  <Row label={t('settings.device.powerSensitivity')}>
                    <OptionGroup
                      size="default"
                      className="reminder-leads"
                      label={t('settings.device.powerSensitivity')}
                      value={p.soundSensitivity}
                      onChange={(soundSensitivity) => updatePowerSettings({ soundSensitivity })}
                      options={SOUND_SENSITIVITIES.map((s) => ({ value: s, label: sensLabel[s] }))}
                    />
                  </Row>
                </>
              )}
            </>
          )}
        </div>
      </Group>
      <Group title={t('settings.device.powerQuietTitle')}>
        <div className="set-card">
          {sounds.quietEnabled ? (
            <Row label={t('settings.device.powerQuietSleep')} hint={t('settings.device.powerQuietSleepHint')}>
              <Switch
                checked={p.sleepInQuietHours}
                onChange={(sleepInQuietHours) => updatePowerSettings({ sleepInQuietHours })}
                label={t('settings.device.powerQuietSleep')}
              />
            </Row>
          ) : (
            <Row label={t('settings.device.powerQuietSleep')} hint={t('settings.device.powerQuietNeedsSetup')}>
              {onOpenSoundsSettings && (
                <button type="button" className="btn" onClick={onOpenSoundsSettings}>
                  {t('settings.device.powerQuietOpenSounds')}
                </button>
              )}
            </Row>
          )}
        </div>
      </Group>
    </>
  );
}

function TimerSettingsPlugin() {
  useLanguage();
  const settings = useTimerSettings();
  return (
    <div className="form">
      <Group title={t('timer.settingsTitle')} note={t('timer.settingsNote')}>
        <div className="set-card">
          <Row label={t('timer.settingsDefaultCat')} hint={t('timer.settingsDefaultCatHint')}>
            <OptionGroup<TimerCategoryId>
              size="default"
              label={t('timer.settingsDefaultCat')}
              value={settings.defaultCategory}
              onChange={(defaultCategory) => updateTimerSettings({ defaultCategory })}
              options={TIMER_CATEGORIES.map((cat) => ({
                value: cat.id as TimerCategoryId,
                label: `${cat.icon} ${t(`timer.categories.${cat.id}`)}`,
              }))}
            />
          </Row>
          <Row label={t('timer.settingsAutoStart')} hint={t('timer.settingsAutoStartHint')}>
            <Switch
              checked={settings.autoStart}
              onChange={(v) => updateTimerSettings({ autoStart: v })}
              label={t('timer.settingsAutoStart')}
            />
          </Row>
          <Row label={t('timer.settingsAnnounce')} hint={t('timer.settingsAnnounceHint')}>
            <Switch
              checked={settings.announceOnFinish}
              onChange={(v) => updateTimerSettings({ announceOnFinish: v })}
              label={t('timer.settingsAnnounce')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

function ExternalMiniAppSettingsPlugin({
  extId,
  onOpenExtSettings,
  onOpenWappPermissions,
}: {
  extId: string;
  onOpenExtSettings?: (extId: string) => void;
  onOpenWappPermissions?: (wappId: string) => void;
}) {
  const miniApps = useMiniApps();
  const lang = useLanguage();
  const app = miniApps.installed.find((m) => m.manifest.id === extId);
  if (!app) return null;
  const name = pickLocalized(app.manifest.name, app.manifest.id, lang);
  const desc = pickLocalized(app.manifest.description, '', lang);
  const missing = missingWappPermissions(app);
  return (
    <div className="form">
      <Group title={`${app.manifest.icon} ${name}`} note={desc || undefined}>
        <div className="set-card">
          <Row label={t('miniApps.appSettings')} hint={`v${app.manifest.version}`}>
            <button type="button" className="btn primary" onClick={() => onOpenExtSettings?.(extId)}>
              {t('miniApps.appSettings')}
            </button>
          </Row>
        </div>
      </Group>
      {missing.length > 0 && (
        <Group title={t('settings.miniApps.permissionsTitle')}>
          <div className="set-card">
            <div className="wapp-perm-notice" role="note">
              <strong>
                <span aria-hidden>⚠</span> {t('settings.miniApps.missingPermissions', { n: missing.length })}
              </strong>
              <p>{t('settings.miniApps.missingPermissionsNote')}</p>
              <ul>
                {missing.map((perm) => (
                  <li key={perm}>{t(`settings.miniApps.perm.${perm}`)}</li>
                ))}
              </ul>
              {onOpenWappPermissions && (
                <button type="button" className="btn primary" onClick={() => onOpenWappPermissions(extId)}>
                  {t('settings.miniApps.openStorePermissions')}
                </button>
              )}
            </div>
          </div>
        </Group>
      )}
    </div>
  );
}
