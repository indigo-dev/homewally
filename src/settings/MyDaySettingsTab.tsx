import { useState } from 'react';
import { t } from '../i18n';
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
import { useGamesSettings } from '../games/store';
import type { ModuleId } from '../components/ModuleNav';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import { PersonPicker } from '../components/PersonPicker';
import { useStore } from '../store';
import { CalendarGroup, Group, OptionGroup, Row, Switch } from './controls';
import { FeatureOrderList, type FeatureOrderItem } from './FeatureOrderList';

export function MyDaySettingsTab() {
  const {
    members,
    deviceMemberId,
    settings: { schoolEnabled },
  } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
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

  const isOn = (id: ModuleId) => isAnyModuleEnabled(id, schoolEnabled, games.enabled, miniApps);
  const sources = EXTERNAL_DAY_SOURCE_IDS.filter(isOn);
  const medsEnabledForPerson = isOn('meds') && person ? isSourceEnabledForMember(settings, person.id, 'meds') : false;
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

      {person && sources.length > 0 && (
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
            {sources.map((src: ExternalDaySourceId) => {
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
          {isOn('weather') && (
            <Row label={t('myday.settings.contextWeather')}>
              <Switch
                checked={settings.showContextWeather}
                onChange={(v) => updateSettings({ showContextWeather: v })}
                label={t('myday.settings.contextWeather')}
              />
            </Row>
          )}
          {isOn('meals') && (
            <Row label={t('myday.settings.contextMeals')}>
              <Switch
                checked={settings.showContextMeals}
                onChange={(v) => updateSettings({ showContextMeals: v })}
                label={t('myday.settings.contextMeals')}
              />
            </Row>
          )}
          {isOn('birthdays') && (
            <Row label={t('myday.settings.contextBirthdays')}>
              <Switch
                checked={settings.showContextBirthdays}
                onChange={(v) => updateSettings({ showContextBirthdays: v })}
                label={t('myday.settings.contextBirthdays')}
              />
            </Row>
          )}
        </div>
      </Group>

      <CalendarGroup
        label={t('myday.settings.showInCalendar')}
        hint={t('myday.settings.showInCalendarHint')}
        checked={settings.showInCalendar}
        onChange={(v) => updateSettings({ showInCalendar: v })}
      />

      <Group title={t('settings.sections.look')}>
        <div className="set-card">
          <Row label={t('myday.settings.defaultGroup')} hint={t('myday.settings.defaultGroupHint')}>
            <OptionGroup
              options={groupOptions}
              value={settings.defaultGroupMode}
              onChange={(v) => updateSettings({ defaultGroupMode: v })}
              label={t('myday.settings.defaultGroup')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}
