import type { ReactNode } from 'react';
import { GlyphIcon, type IconName } from '../components/Icon';
import { useGamesSettings } from '../games/store';
import { t, type MessageKey } from '../i18n';
import { useBirthdaySettings } from '../lib/birthdays';
import { useCleaning } from '../lib/cleaning';
import { useCycle } from '../lib/cycle';
import { isFinanceFeatureEnabled, useFinanceSettings } from '../lib/finance';
import { useHealth } from '../lib/health';
import { useMeals } from '../lib/meals';
import { useMeds } from '../lib/meds';
import { useMyDaySettings } from '../lib/myday';
import { usePets } from '../lib/pets';
import { usePinboardSettings } from '../lib/pinboard';
import { isPreppingFeatureEnabled, usePrepping } from '../lib/prepping';
import { useReminders } from '../lib/reminders';
import { useSchoolSettings } from '../lib/schoolExtras';
import { isStudyFeatureEnabled, useStudy } from '../lib/study';
import { useTraining } from '../lib/training';
import { useWasteSettings } from '../lib/waste';
import { useMiniApps } from '../modules/miniAppsStore';
import { BUILTIN_MODULE_DEFS, isAnyModuleEnabled } from '../modules/registry';
import { useStore } from '../store';
import { Group, Row, Switch } from './controls';

interface Item {
  wapp: IconName;
  label: MessageKey;
  on: boolean;
  set: (on: boolean) => void;
  /** false while the area behind it is switched off in its Wapp */
  available?: boolean;
}

/** Everything the Wapps put into the calendar, in one place. Each switch is the same one as on the Wapp's own page. */
export function CalendarContents() {
  const { settings, updateSettings } = useStore();
  const miniApps = useMiniApps();
  const games = useGamesSettings();
  const myday = useMyDaySettings();
  const school = useSchoolSettings();
  const birthdays = useBirthdaySettings();
  const waste = useWasteSettings();
  const pinboard = usePinboardSettings();
  const reminders = useReminders();
  const meals = useMeals();
  const cleaning = useCleaning();
  const training = useTraining();
  const study = useStudy();
  const finance = useFinanceSettings();
  const pets = usePets();
  const health = useHealth();
  const meds = useMeds();
  const prepping = usePrepping();
  const cycle = useCycle();
  const patch = (update: (patch: { showInCalendar: boolean }) => void) => (showInCalendar: boolean) => update({ showInCalendar });

  const items: Item[] = [
    {
      wapp: 'timetable',
      label: 'settings.calendarContents.school',
      on: settings.showSchoolInCalendar,
      set: (showSchoolInCalendar) => updateSettings({ showSchoolInCalendar }),
    },
    {
      wapp: 'timetable',
      label: 'settings.calendarContents.homework',
      on: school.settings.homeworkInCalendar,
      set: (homeworkInCalendar) => school.update({ homeworkInCalendar }),
      available: school.settings.enabledFeatures.tasks,
    },
    {
      wapp: 'birthdays',
      label: 'settings.calendarContents.birthdays',
      on: birthdays.settings.showInCalendar,
      set: patch(birthdays.update),
    },
    { wapp: 'waste', label: 'settings.calendarContents.waste', on: waste.settings.showInCalendar, set: patch(waste.update) },
    { wapp: 'myday', label: 'settings.calendarContents.myday', on: myday.settings.showInCalendar, set: patch(myday.updateSettings) },
    {
      wapp: 'pinboard',
      label: 'settings.calendarContents.pinboard',
      on: pinboard.settings.showInCalendar,
      set: patch(pinboard.updateSettings),
    },
    {
      wapp: 'reminders',
      label: 'settings.calendarContents.reminders',
      on: reminders.settings.showInCalendar,
      set: patch(reminders.updateSettings),
    },
    { wapp: 'meals', label: 'settings.calendarContents.meals', on: meals.settings.showInCalendar, set: patch(meals.updateSettings) },
    {
      wapp: 'cleaning',
      label: 'settings.calendarContents.cleaning',
      on: cleaning.settings.showInCalendar,
      set: patch(cleaning.updateSettings),
    },
    {
      wapp: 'training',
      label: 'settings.calendarContents.training',
      on: training.settings.showInCalendar,
      set: patch(training.updateSettings),
    },
    {
      wapp: 'study',
      label: 'settings.calendarContents.study',
      on: study.settings.showInCalendar,
      set: patch(study.updateSettings),
      available: isStudyFeatureEnabled(study.settings, 'deadlines'),
    },
    {
      wapp: 'finance',
      label: 'settings.calendarContents.finance',
      on: finance.settings.showInCalendar,
      set: patch(finance.updateSettings),
      available: isFinanceFeatureEnabled(finance.settings, 'allowance'),
    },
    { wapp: 'pets', label: 'settings.calendarContents.pets', on: pets.settings.showInCalendar, set: patch(pets.updateSettings) },
    {
      wapp: 'health',
      label: 'settings.calendarContents.health',
      on: health.settings.showInCalendar,
      set: patch(health.updateSettings),
      available: health.settings.enabledFeatures.appointments || health.settings.enabledFeatures.vaccines,
    },
    { wapp: 'meds', label: 'settings.calendarContents.meds', on: meds.settings.showInCalendar, set: patch(meds.updateSettings) },
    {
      wapp: 'prepping',
      label: 'settings.calendarContents.prepping',
      on: prepping.settings.showInCalendar,
      set: patch(prepping.updateSettings),
      available: isPreppingFeatureEnabled(prepping.settings, 'stock'),
    },
    {
      wapp: 'cycle',
      label: 'settings.calendarContents.cycle',
      on: cycle.settings.showInCalendar,
      set: patch(cycle.updateSettings),
      available: !cycle.settings.discreetMode,
    },
  ];

  const icon = (id: IconName): ReactNode => <GlyphIcon glyph={BUILTIN_MODULE_DEFS.find((m) => m.id === id)?.icon ?? '📅'} name={id} />;

  return (
    <Group title={t('settings.calendarContents.title')} note={t('settings.calendarContents.note')}>
      <div className="set-card">
        {items
          .filter((i) => i.available !== false && isAnyModuleEnabled(i.wapp, settings.schoolEnabled, games.enabled, miniApps))
          .map((i) => (
            <Row key={i.label} label={t(i.label)} icon={icon(i.wapp)}>
              <Switch checked={i.on} onChange={i.set} label={t(i.label)} />
            </Row>
          ))}
      </div>
    </Group>
  );
}
