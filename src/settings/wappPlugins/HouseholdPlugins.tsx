import { Sym } from '../../components/Sym';
import { t } from '../../i18n';
import { useCleaning } from '../../lib/cleaning';
import { inSavedOrder, reorderFeatureBy, reorderFeatureToIndex } from '../../lib/featureOrder';
import { useMeals } from '../../lib/meals';
import { NINA_REGION_PRESETS, normalizeNinaArs } from '../../lib/nina';
import { petOrder, usePets } from '../../lib/pets';
import { usePinboardSettings } from '../../lib/pinboard';
import { isPreppingFeatureEnabled, usePrepping, type PreppingFeatureId } from '../../lib/prepping';
import { useReminders } from '../../lib/reminders';
import { CATEGORIES } from '../../lib/shopping';
import { useWasteSettings } from '../../lib/waste';
import { useShoppingCategoryExtras } from '../../modules/shoppingProviders';
import { SymbolPicker } from '../../shopping/SymbolPicker';
import { useStore } from '../../store';
import { Group, OptionGroup, Row, Stepper, Switch } from '../controls';
import { FeatureOrderList, type FeatureOrderItem } from '../FeatureOrderList';
import { MiniAppMembersPicker } from './shared';

export function PinboardSettingsPlugin() {
  const { settings, updateSettings } = usePinboardSettings();
  return (
    <div className="form">
      <Group title={t('pinboard.settingsCalendarTitle')} note={t('pinboard.settingsCalendarNote')}>
        <div className="set-card">
          <Row label={t('pinboard.settingsShowInCalendar')} hint={t('pinboard.settingsShowInCalendarHint')}>
            <Switch
              checked={settings.showInCalendar}
              onChange={(v) => updateSettings({ showInCalendar: v })}
              label={t('pinboard.settingsShowInCalendar')}
            />
          </Row>
          {settings.showInCalendar && (
            <>
              <Row label={t('pinboard.settingsRemindMorning')} hint={t('pinboard.settingsRemindMorningHint')}>
                <Switch
                  checked={settings.remindMorning}
                  onChange={(v) => updateSettings({ remindMorning: v })}
                  label={t('pinboard.settingsRemindMorning')}
                />
              </Row>
              {settings.remindMorning && (
                <Row label={t('pinboard.settingsRemindTime')}>
                  <input
                    type="time"
                    aria-label={t('pinboard.settingsRemindTime')}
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

export function ShoppingSettingsPlugin() {
  const { settings, updateSettings } = useStore();
  const extras = useShoppingCategoryExtras();
  const departments = inSavedOrder([...CATEGORIES, ...extras], settings.pantryOrder);
  const ids: string[] = departments.map((c) => c.id);
  const save = (pantryOrder: string[] | null) => pantryOrder && updateSettings({ pantryOrder });
  return (
    <div className="form">
      <Group title={t('shopping.pantryOrder')} note={t('shopping.pantryOrderNote')}>
        <FeatureOrderList
          items={departments.map((c) => ({ id: c.id as string, label: c.label, icon: <Sym emoji={c.icon} />, enabled: true }))}
          ariaLabel={t('shopping.pantryOrder')}
          onMoveBy={(id, by) => save(reorderFeatureBy(ids, id, by))}
          onMoveTo={(id, index) => save(reorderFeatureToIndex(ids, id, index))}
        />
        {settings.pantryOrder.length > 0 && (
          <button type="button" className="btn" onClick={() => save([])}>
            {t('shopping.pantryOrderReset')}
          </button>
        )}
      </Group>
      <div className="field">
        <span>{t('settings.design.shoppingTitle')}</span>
        <SymbolPicker value={settings.symbols} onChange={(symbols) => updateSettings({ symbols })} />
      </div>
    </div>
  );
}

export function WasteSettingsPlugin() {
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
        </div>
      </Group>
    </div>
  );
}

export function MealsSettingsPlugin() {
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

export function PreppingSettingsPlugin() {
  const { settings, updateSettings } = usePrepping();
  const { members } = useStore();
  const moveFeatureInOrder = (id: PreppingFeatureId, delta: -1 | 1) => {
    const next = reorderFeatureBy(settings.featureOrder, id, delta);
    if (next) updateSettings({ featureOrder: next });
  };
  const moveFeatureToIndex = (id: PreppingFeatureId, targetIndex: number) => {
    const next = reorderFeatureToIndex(settings.featureOrder, id, targetIndex);
    if (next) updateSettings({ featureOrder: next });
  };
  const featureItems: FeatureOrderItem<PreppingFeatureId>[] = settings.featureOrder.map((id) => ({
    id,
    label: t(`prepping.features.${id}.title`),
    hint: t(`prepping.features.${id}.hint`),
    icon: id === 'dashboard' ? '🛡️' : '☑️',
    basic: id === 'dashboard',
    enabled: isPreppingFeatureEnabled(settings, id),
  }));
  const checklistEnabled = isPreppingFeatureEnabled(settings, 'checklist');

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
          {checklistEnabled && (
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

export function CleaningSettingsPlugin() {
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

export function RemindersSettingsPlugin() {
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

export function PetsSettingsPlugin() {
  const { settings, updateSettings } = usePets();
  return (
    <div className="form">
      <MiniAppMembersPicker appId="pets" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={petOrder(settings).map((id) => ({
            id,
            label: t(`pets.views.${id}`),
            icon: id === 'care' ? '🐾' : '📋',
            basic: true,
            enabled: true,
          }))}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={() => {}}
          onMoveBy={(id, by) => updateSettings({ featureOrder: reorderFeatureBy(petOrder(settings), id, by) ?? petOrder(settings) })}
          onMoveTo={(id, index) =>
            updateSettings({ featureOrder: reorderFeatureToIndex(petOrder(settings), id, index) ?? petOrder(settings) })
          }
        />
      </Group>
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

export function FlatshareSettingsPlugin() {
  return (
    <div className="form">
      <MiniAppMembersPicker appId="flatshare" />
    </div>
  );
}
