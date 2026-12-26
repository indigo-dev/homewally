import { useState } from 'react';
import { PersonPicker } from '../../components/PersonPicker';
import { t } from '../../i18n';
import { isBasicBirthdayFeature, isBirthdayFeatureEnabled, useBirthdaySettings, type BirthdayFeatureId } from '../../lib/birthdays';
import { useCycle } from '../../lib/cycle';
import { healthFeatureOrderOf, isBasicHealthFeature, isHealthFeatureEnabled, useHealth, type HealthFeatureId } from '../../lib/health';
import { isBasicMedFeature, isMedFeatureEnabled, medFeatureOrderOf, useMeds, type MedFeatureId } from '../../lib/meds';
import {
  isBasicTrainingFeature,
  isTrainingFeatureEnabled,
  trainingFeatureOrderOf,
  trainingParticipants,
  useTraining,
  type TrainingFeatureId,
} from '../../lib/training';
import { useMiniApps } from '../../modules/miniAppsStore';
import { syncHealthConnectTraining, useHealthConnectSettings } from '../../native/healthConnect';
import { capabilities } from '../../native/platform';
import { useStore } from '../../store';
import { Group, OptionGroup, Row, Stepper, Switch } from '../controls';
import { FeatureOrderList, type FeatureOrderItem } from '../FeatureOrderList';
import { MiniAppMembersPicker } from './shared';

export function MedsSettingsPlugin() {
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

export function CycleSettingsPlugin() {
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

export function TrainingSettingsPlugin() {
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
    try {
      const res = await syncHealthConnectTraining(30);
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
    } catch {
      setHcStatus(t('training.hcError'));
    } finally {
      setHcBusy(false);
    }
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

export function BirthdaysSettingsPlugin() {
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

export function HealthSettingsPlugin() {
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
