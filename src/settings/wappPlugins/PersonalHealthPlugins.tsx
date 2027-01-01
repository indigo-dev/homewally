import { useState } from 'react';
import { PersonPicker } from '../../components/PersonPicker';
import { t } from '../../i18n';
import { isBasicBirthdayFeature, isBirthdayFeatureEnabled, useBirthdaySettings, type BirthdayFeatureId } from '../../lib/birthdays';
import { useCycle } from '../../lib/cycle';
import { healthFeatureOrderOf, isBasicHealthFeature, isHealthFeatureEnabled, useHealth, type HealthFeatureId } from '../../lib/health';
import { isBasicMedFeature, isMedFeatureEnabled, medFeatureOrderOf, useMeds, type MedFeatureId } from '../../lib/meds';
import { trainingParticipants, useTraining } from '../../lib/training';
import { useMiniApps } from '../../modules/miniAppsStore';
import { syncHealthConnectTraining, useHealthConnectSettings } from '../../native/healthConnect';
import { capabilities } from '../../native/platform';
import { useStore } from '../../store';
import { CalendarGroup, Group, OptionGroup, Row, Stepper, Switch } from '../controls';
import { FeatureOrderList, type FeatureOrderItem } from '../FeatureOrderList';
import { MiniAppMembersPicker, useReminderHint } from './shared';

export function MedsSettingsPlugin() {
  const remindHint = useReminderHint(t('meds.settingsRemindHint'), 'meds');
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
      <Group title={t('settings.sections.reminders')}>
        <div className="set-card">
          <Row label={t('meds.settingsRemind')} hint={remindHint}>
            <Switch checked={settings.remind} onChange={(remind) => updateSettings({ remind })} label={t('meds.settingsRemind')} />
          </Row>
        </div>
      </Group>
      <CalendarGroup
        label={t('meds.settingsShowInCalendar')}
        hint={t('meds.settingsShowInCalendarHint')}
        checked={settings.showInCalendar}
        onChange={(showInCalendar) => updateSettings({ showInCalendar })}
      >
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
      </CalendarGroup>
      <Group title={t('settings.sections.look')}>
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
    </div>
  );
}

export function CycleSettingsPlugin() {
  const { settings, updateSettings } = useCycle();
  return (
    <div className="form">
      <MiniAppMembersPicker appId="cycle" />
      <Group title={t('cycle.settingsLengths')}>
        <div className="set-card">
          <Row label={t('cycle.settingsDefaultCycle')}>
            <Stepper
              value={settings.defaultCycleLength}
              min={20}
              max={45}
              unit={t('cycle.settingsDays')}
              onChange={(v) => updateSettings({ defaultCycleLength: v })}
            />
          </Row>
          <Row label={t('cycle.settingsDefaultPeriod')}>
            <Stepper
              value={settings.defaultPeriodLength}
              min={2}
              max={10}
              unit={t('cycle.settingsDays')}
              onChange={(v) => updateSettings({ defaultPeriodLength: v })}
            />
          </Row>
        </div>
      </Group>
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
            <Row label={t('cycle.settingsFertile')} hint={t('cycle.settingsFertileHint')}>
              <Switch
                checked={settings.showFertileWindow}
                onChange={(v) => updateSettings({ showFertileWindow: v })}
                label={t('cycle.settingsFertile')}
              />
            </Row>
          )}
        </div>
      </Group>
      {!settings.discreetMode && (
        <CalendarGroup
          label={t('cycle.settingsShowInCalendar')}
          hint={t('cycle.settingsShowInCalendarHint')}
          checked={settings.showInCalendar}
          onChange={(showInCalendar) => updateSettings({ showInCalendar })}
        />
      )}
    </div>
  );
}

export function TrainingSettingsPlugin() {
  const members = trainingParticipants(useStore().members, useMiniApps().builtInMembers?.training);
  const { settings, updateSettings } = useTraining();
  const { state: hc, update: updateHc } = useHealthConnectSettings();
  const [hcBusy, setHcBusy] = useState(false);
  const [hcStatus, setHcStatus] = useState<string | null>(null);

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
      setHcStatus(t('training.hcSynced', { workouts: res.workoutsAdded }));
    } catch {
      setHcStatus(t('training.hcError'));
    } finally {
      setHcBusy(false);
    }
  };
  return (
    <div className="form">
      <MiniAppMembersPicker appId="training" />
      <CalendarGroup
        label={t('training.settingsShowInCalendar')}
        hint={t('training.settingsShowInCalendarHint')}
        note={t('training.settingsPlanNote')}
        checked={settings.showInCalendar}
        onChange={(showInCalendar) => updateSettings({ showInCalendar })}
      />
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
      {capabilities.nativeNotifications && (
        <Group title={t('settings.sections.reminders')}>
          <div className="set-card">
            <Row label={t('birthdays.settingsLeadDays')} hint={t('birthdays.settingsLeadDaysHint')}>
              <OptionGroup<string>
                label={t('birthdays.settingsLeadDays')}
                value={String(settings.leadDays ?? 7)}
                onChange={(v) => update({ leadDays: Number(v) })}
                options={[
                  { value: '0', label: t('birthdays.leadOptions.d0') },
                  { value: '3', label: t('birthdays.leadOptions.d3') },
                  { value: '7', label: t('birthdays.leadOptions.d7') },
                  { value: '14', label: t('birthdays.leadOptions.d14') },
                ]}
              />
            </Row>
          </div>
        </Group>
      )}
      <CalendarGroup
        label={t('birthdays.settingsShowInCalendar')}
        hint={t('birthdays.settingsShowInCalendarHint')}
        checked={settings.showInCalendar}
        onChange={(showInCalendar) => update({ showInCalendar })}
      />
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
      {(settings.enabledFeatures.appointments || settings.enabledFeatures.vaccines) && (
        <CalendarGroup
          label={t('health.settingsShowInCalendar')}
          hint={t('health.settingsShowInCalendarHint')}
          checked={settings.showInCalendar}
          onChange={(showInCalendar) => updateSettings({ showInCalendar })}
        />
      )}
    </div>
  );
}
