import { t, type MessageKey } from '../i18n';
import { capabilities } from '../native/platform';
import type { CalendarSection } from './CalendarsTab';
import type { PanelTab } from './settingsTabs';

/** One setting the search can find. Its label is the text the row shows on its page, so the two never drift apart. */
export interface SettingEntry {
  tab: PanelTab;
  label: MessageKey;
  hint?: MessageKey;
  /** section within Calendars */
  section?: CalendarSection;
  /** the switch that has to be on first: the search leads there while this row is hidden */
  under?: MessageKey;
  /** missing on platforms without this capability */
  needs?: keyof typeof capabilities;
  /** missing on platforms with this capability */
  unless?: keyof typeof capabilities;
}

type Extra = Omit<SettingEntry, 'tab' | 'label' | 'hint'>;
type Line = [label: MessageKey, hint?: MessageKey, extra?: Extra];
const page = (tab: PanelTab, lines: Line[]): SettingEntry[] => lines.map(([label, hint, extra]) => ({ tab, label, hint, ...extra }));

/** `settingsIndex.test.ts` checks that every row of the settings pages is listed here. */
export const SETTINGS_INDEX: readonly SettingEntry[] = [
  ...page('family', [
    ['settings.family.addPerson'],
    ['common.color'],
    ['settings.family.changeAvatar'],
    ['settings.family.calendarsField'],
  ]),
  ...page('calendars', [
    ['settings.calendars.add'],
    ['settings.calendars.localEnable', 'settings.calendars.localEnableHint'],
    ['settings.calendars.localStored', undefined, { under: 'settings.calendars.localEnable' }],
    ['settings.calendars.subscribed', 'settings.calendars.assignHelp'],
    ['settings.calendars.share', 'settings.calendars.shareOff', { under: 'settings.calendars.subscribed' }],
    ['settings.device.refresh', 'settings.device.refreshHint', { under: 'settings.calendars.add' }],
    [
      'settings.calendars.nativeCalEnable',
      'settings.calendars.nativeCalEnableHint',
      { needs: 'nativeCalendar', under: 'settings.calendars.add' },
    ],
    ['settings.calendars.nativeCalDiscover', undefined, { needs: 'nativeCalendar', under: 'settings.calendars.nativeCalEnable' }],
    [
      'settings.calendars.nativeCalWriteTarget',
      'settings.calendars.nativeCalWriteHint',
      { needs: 'nativeCalendar', under: 'settings.calendars.nativeCalEnable' },
    ],
    ['settings.calendars.davEnable', 'settings.calendars.davTitle', { under: 'settings.calendars.add' }],
    ['settings.calendars.proxy', 'settings.sections.advanced', { unless: 'nativeHttp', under: 'settings.calendars.add' }],
  ]),
  ...page(
    'calendars',
    (
      [
        ['settings.calendarContents.title', 'settings.calendarContents.note'],
        ['settings.view.weekStarts', 'settings.notes.view'],
        ['settings.view.dayStarts', 'settings.view.visibleTime'],
        ['settings.view.dayEnds', 'settings.view.visibleTime'],
      ] as Line[]
    ).map(([label, hint]): Line => [label, hint, { section: 'view' }]),
  ),
  ...page(
    'calendars',
    (
      [
        ['settings.holidays.region', 'settings.notes.holidays'],
        ['settings.holidays.showPublic', undefined, { under: 'settings.holidays.region' }],
        ['settings.holidays.showSchool', undefined, { under: 'settings.holidays.region' }],
      ] as Line[]
    ).map(([label, hint, extra]): Line => [label, hint, { ...extra, section: 'holidays' }]),
  ),
  ...page('myday', [
    ['myday.settings.defaultGroup'],
    ['myday.settings.showInCalendar', 'myday.settings.showInCalendarHint'],
    ['myday.settings.morningBriefing', 'myday.settings.morningBriefingHint'],
    ['myday.settings.morningUntil', undefined, { under: 'myday.settings.morningBriefing' }],
    ['myday.settings.eveningCheck', 'myday.settings.eveningCheckHint'],
    ['myday.settings.eveningFrom', undefined, { under: 'myday.settings.eveningCheck' }],
    ['myday.settings.contextEvents'],
    ['myday.settings.contextWeather', undefined, { under: 'myday.settings.contextEvents' }],
    ['myday.settings.contextMeals', undefined, { under: 'myday.settings.contextEvents' }],
    ['myday.settings.contextBirthdays', undefined, { under: 'myday.settings.contextEvents' }],
    ['myday.settings.sourcesTitle', 'myday.settings.sourcesNote'],
    ['myday.settings.groupMeds', 'myday.settings.groupMedsHint'],
  ]),
  ...page('miniApps', [['settings.tabs.templates', 'settings.notes.templates']]),
  ...page('design', [
    ['settings.design.lightDark'],
    ['settings.design.style'],
    ['settings.design.accent', undefined, { under: 'settings.design.style' }],
    ['settings.design.symbols', 'settings.design.symbolsNote'],
    ['settings.device.surprises', 'settings.device.surprisesHint'],
  ]),
  ...page('sounds', [
    ['settings.device.soundsEnable', 'settings.device.soundsEnableHint'],
    ['settings.device.soundsVolume', undefined, { under: 'settings.device.soundsEnable' }],
    ['settings.device.soundsActions', 'settings.device.soundsActionsHint', { under: 'settings.device.soundsEnable' }],
    ['settings.device.soundsGames', 'settings.device.soundsGamesHint', { under: 'settings.device.soundsEnable' }],
    ['settings.device.quietHours', 'settings.device.quietHoursHint'],
    ['settings.device.quietFrom', undefined, { under: 'settings.device.quietHours' }],
    ['settings.device.quietTo', undefined, { under: 'settings.device.quietHours' }],
    ['settings.device.remindersEnable', 'settings.device.remindersEnableHint'],
    ['settings.device.remindersLead', 'settings.device.remindersLeadHint', { under: 'settings.device.remindersEnable' }],
    ['settings.device.remindersSound', 'settings.device.remindersSoundHint', { under: 'settings.device.remindersEnable' }],
    ['settings.device.remindersSpeak', 'settings.device.remindersSpeakHint', { under: 'settings.device.remindersEnable' }],
    ['settings.device.androidNotifEnable', 'settings.device.androidNotifEnableHint', { needs: 'nativeNotifications' }],
  ]),
  ...page('device', [
    ['settings.device.ownerLabel', 'settings.device.ownerSubhint'],
    ['settings.device.language'],
    ['settings.device.idle', 'settings.device.idleHint'],
    ['settings.device.idlePhone', 'settings.device.idlePhoneHint', { under: 'settings.device.idle' }],
    ['settings.device.keepAwake', 'settings.device.keepAwakeHint'],
    ['settings.device.wallDiscreet', 'settings.device.wallDiscreetHint'],
  ]),
  ...page('voice', [
    ['settings.voice.enable', 'settings.voice.enableHint'],
    ['settings.voice.provider', undefined, { under: 'settings.voice.enable' }],
    ['settings.voice.wakeWord', 'settings.voice.wakeWordHint', { needs: 'wakeWord', under: 'settings.voice.enable' }],
    ['settings.voice.conversationLanguage', undefined, { under: 'settings.voice.enable' }],
    ['settings.voice.liveVoice', undefined, { under: 'settings.voice.enable' }],
    ['settings.voice.speak', 'settings.voice.speakHint', { under: 'settings.voice.enable' }],
    ['settings.voice.deviceVoice', 'settings.voice.ttsVoiceHint', { under: 'settings.voice.enable' }],
    ['settings.voice.assistant', 'settings.voice.assistantHint', { needs: 'appLauncher', under: 'settings.voice.enable' }],
    ['settings.voice.allCommands', 'settings.voice.allCommandsHint', { under: 'settings.voice.enable' }],
  ]),
  ...page('backup', [
    ['settings.backup.export'],
    ['settings.backup.import'],
    ['settings.backup.demoTitle'],
    ['settings.backup.resetTitle'],
  ]),
  ...page('miniapp:timetable', [
    ['settings.school.studentsTitle', 'settings.school.studentsNote'],
    ['schoolOverview.agenda', 'settings.school.featureHints.tasks'],
    ['schoolExtras.packToggle', 'settings.school.featureHints.pack'],
    ['settings.school.homeworkCalendar', 'settings.school.homeworkCalendarHint', { under: 'schoolOverview.agenda' }],
    ['schoolExtras.allTeachersTitle', 'settings.school.featureHints.teachers', { under: 'schoolExtras.tabGrades' }],
    ['schoolExtras.marksToggle', 'settings.school.featureHints.grades', { under: 'schoolExtras.tabGrades' }],
    ['schoolExtras.tabSupplies', 'settings.school.featureHints.supplies'],
    ['settings.school.syncSuppliesTitle', 'settings.school.syncSuppliesHint', { under: 'schoolExtras.tabSupplies' }],
    ['settings.school.subjectDisplayTitle', 'settings.school.subjectDisplayHint'],
    ['settings.view.showSchool', 'settings.view.showSchoolHint'],
    ['settings.school.bellTimes', undefined, { under: 'settings.school.studentsTitle' }],
  ]),
  ...page('miniapp:pinboard', [
    ['pinboard.settingsShowInCalendar', 'pinboard.settingsShowInCalendarHint'],
    ['pinboard.settingsRemindMorning', 'pinboard.settingsRemindMorningHint'],
    ['pinboard.settingsRemindTime', undefined, { under: 'pinboard.settingsRemindMorning' }],
  ]),
  ...page('miniapp:shopping', [['shopping.pantryOrder', 'shopping.pantryOrderNote']]),
  ...page('miniapp:birthdays', [
    ['birthdays.viewYear', 'birthdays.featureHints.year'],
    ['birthdays.settingsShowInCalendar', 'birthdays.settingsShowInCalendarHint'],
    ['birthdays.settingsLeadDays', 'birthdays.settingsLeadDaysHint', { needs: 'nativeNotifications' }],
  ]),
  ...page('miniapp:meds', [
    ['meds.settingsRemind', 'meds.settingsRemindHint'],
    ['meds.settingsShowInCalendar', 'meds.settingsShowInCalendarHint'],
    ['meds.settingsCalendarMode', 'meds.settingsCalendarModeHint', { under: 'meds.settingsShowInCalendar' }],
    ['meds.showHistory', 'meds.featureHints.history'],
  ]),
  ...page('miniapp:waste', [
    ['waste.settingsAssignMembers', 'waste.settingsAssignMembersHint'],
    ['waste.settingsShowInCalendar', 'waste.settingsShowInCalendarHint'],
    ['waste.settingsRemindEvening', 'waste.settingsRemindEveningHint'],
    ['waste.settingsRemindTime', undefined, { under: 'waste.settingsRemindEvening' }],
  ]),
  ...page('miniapp:cycle', [
    ['cycle.settingsDiscreet', 'cycle.settingsDiscreetHint'],
    ['cycle.settingsFertile', 'cycle.settingsFertileHint', { under: 'cycle.settingsDiscreet' }],
    ['cycle.settingsShowInCalendar', 'cycle.settingsShowInCalendarHint', { under: 'cycle.settingsDiscreet' }],
    ['cycle.settingsDefaultCycle'],
    ['cycle.settingsDefaultPeriod'],
  ]),
  ...page('miniapp:meals', [
    ['meals.settingsShowBreakfast', 'meals.settingsShowBreakfastHint'],
    ['meals.settingsShowInCalendar', 'meals.settingsShowInCalendarHint'],
  ]),
  ...page('miniapp:training', [
    ['training.settingsShowInCalendar', 'training.settingsShowInCalendarHint'],
    ['training.hcEnable', 'training.hcEnableHint', { needs: 'healthConnect' }],
    ['training.hcMember', 'training.hcMemberHint', { needs: 'healthConnect', under: 'training.hcEnable' }],
    ['training.hcSyncLabel', undefined, { needs: 'healthConnect', under: 'training.hcEnable' }],
  ]),
  ...page('miniapp:study', [
    ['study.settingsTermType'],
    ['study.settingsTermName'],
    ['study.settingsTermStart'],
    ['study.settingsTermEnd'],
    ['study.settingsShowInCalendar', 'study.settingsShowInCalendarHint'],
  ]),
  ...page('miniapp:timer', [
    ['timer.settingsDefaultCat', 'timer.settingsDefaultCatHint'],
    ['timer.settingsAnnounce', 'timer.settingsAnnounceHint'],
  ]),
  ...page('miniapp:departures', [
    ['departures.commuteToggleLabel', 'departures.commuteToggleHint'],
    ['departures.trafficTitle', 'departures.trafficIntro', { under: 'departures.commuteToggleLabel' }],
    ['departures.tomtomKeyLabel', undefined, { under: 'departures.trafficTitle' }],
    ['departures.googleKeyLabel', undefined, { under: 'departures.trafficTitle' }],
    ['departures.homeStored', 'departures.homeHint', { under: 'departures.commuteToggleLabel' }],
    ['departures.mapStyleTitle', 'departures.mapStyleNote', { under: 'departures.commuteToggleLabel' }],
  ]),
  ...page('miniapp:finance', [
    ['finance.allowance', 'finance.featureHints.allowance'],
    ['finance.settingsChoresEnabled', 'finance.settingsChoresEnabledHint', { under: 'finance.allowance' }],
    ['finance.settingsShowInCalendar', 'finance.settingsShowInCalendarHint', { under: 'finance.allowance' }],
  ]),
  ...page('miniapp:prepping', [
    ['prepping.settingsTargetDays', 'prepping.settingsTargetDaysHint', { under: 'prepping.features.stock.title' }],
    ['prepping.settingsHousehold', undefined, { under: 'prepping.features.stock.title' }],
    ['prepping.settingsExpiryWarn', 'prepping.settingsExpiryWarnHint', { under: 'prepping.features.stock.title' }],
    ['prepping.settingsShowInCalendar', 'prepping.settingsShowInCalendarHint', { under: 'prepping.features.stock.title' }],
    ['prepping.ninaEnableLabel', 'prepping.ninaSettingsNote'],
    ['prepping.ninaRegionPreset', 'prepping.ninaRegionPresetHint', { under: 'prepping.ninaEnableLabel' }],
    ['prepping.ninaArsLabel', 'prepping.ninaArsHint', { under: 'prepping.ninaRegionPreset' }],
  ]),
  ...page('miniapp:cleaning', [['cleaning.settingsShowInCalendar', 'cleaning.settingsShowInCalendarHint']]),
  ...page('miniapp:reminders', [
    ['reminders.settingsShowInCalendar', 'reminders.settingsShowInCalendarHint'],
    ['reminders.settingsNudgesEnabled', 'reminders.settingsNudgesEnabledHint'],
    ['reminders.settingsNudgeHour', 'reminders.settingsNudgeHourHint', { under: 'reminders.settingsNudgesEnabled' }],
    ['reminders.settingsCostsEnabled', 'reminders.settingsCostsEnabledHint'],
  ]),
  ...page('miniapp:pets', [['pets.settingsShowInCalendar', 'pets.settingsShowInCalendarHint']]),
  ...page('miniapp:health', [
    ['health.tabs.vaccines', 'health.featureHints.vaccines'],
    ['health.tabs.appointments', 'health.featureHints.appointments'],
    ['health.settingsShowInCalendar', 'health.settingsShowInCalendarHint', { under: 'health.tabs.appointments' }],
  ]),
  ...page('miniapp:weather', [['settings.design.weatherIcons', 'settings.design.weatherNote'], ['weather.places'], ['weather.addPlace']]),
  ...page('miniapp:frame', [
    ['frame.screensaver'],
    ['frame.interval'],
    ['frame.fit'],
    ['frame.zoom', undefined, { under: 'frame.fit' }],
    ['frame.clock'],
    ['frame.folderTitle', 'frame.folderNote', { needs: 'nativePhotoFolder' }],
    ['frame.webdavEnable', 'frame.webdavTitle'],
    ['frame.webdavUrl', undefined, { under: 'frame.webdavEnable' }],
    ['frame.webdavSyncLabel', undefined, { under: 'frame.webdavEnable' }],
  ]),
  ...page('miniapp:games', [
    ['settings.device.gamesLimitEnable', 'settings.device.gamesLimitHint'],
    ['settings.device.gamesMinutes', 'settings.device.gamesMinutesHint', { under: 'settings.device.gamesLimitEnable' }],
    ['settings.device.gamesFrom', undefined, { under: 'settings.device.gamesLimitEnable' }],
    ['settings.device.gamesTo', 'settings.device.gamesHoursHint', { under: 'settings.device.gamesLimitEnable' }],
    ['games.resetRecordsTitle', 'games.resetRecordsHint', { under: 'settings.device.gamesLimitEnable' }],
  ]),
  ...page('miniapp:apps', [
    ['apps.iconSizeTitle', 'apps.iconSizeHint'],
    ['apps.defaultLauncherTitle'],
    ['apps.defaultAssistantTitle'],
    ['settings.device.hideStatusBar', 'settings.device.hideStatusBarHint', { needs: 'systemBars' }],
    ['settings.device.powerSleepEnable', 'settings.device.powerSleepEnableHint', { needs: 'powerSaving' }],
    [
      'settings.device.powerSleepMinutes',
      'settings.device.powerSleepMinutesHint',
      { needs: 'powerSaving', under: 'settings.device.powerSleepEnable' },
    ],
    [
      'settings.device.powerTrigger',
      'settings.device.powerTriggerHint',
      { needs: 'powerSaving', under: 'settings.device.powerSleepEnable' },
    ],
    ['settings.device.powerMethod', 'settings.device.powerMethodHint', { needs: 'powerSaving', under: 'settings.device.powerSleepEnable' }],
    [
      'settings.device.powerWakeOnSound',
      'settings.device.powerWakeOnSoundHint',
      { needs: 'powerSaving', under: 'settings.device.powerTrigger' },
    ],
    ['settings.device.powerSensitivity', undefined, { needs: 'powerSaving', under: 'settings.device.powerTrigger' }],
    ['settings.device.powerQuietSleep', 'settings.device.powerQuietSleepHint', { needs: 'powerSaving' }],
  ]),
];

/** Optional hyphens guide wrapping, but must be invisible to search in either direction. */
export const searchable = (text: string) => text.replaceAll('\u00ad', '').toLocaleLowerCase().trim();

const MAX_HITS = 14;

/**
 * Settings that contain every word of the query in their label, explanation or page name.
 * Hits in the label come first. `pageName` returns undefined for pages this device does not show.
 */
export function searchSettings(query: string, pageName: (tab: PanelTab) => string | undefined): SettingEntry[] {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.join('').length < 2) return [];
  const hits: { entry: SettingEntry; rank: number }[] = [];
  for (const entry of SETTINGS_INDEX) {
    if (entry.needs && !capabilities[entry.needs]) continue;
    if (entry.unless && capabilities[entry.unless]) continue;
    const name = pageName(entry.tab);
    if (name === undefined) continue;
    const label = searchable(t(entry.label));
    const all = `${label} ${entry.hint ? searchable(t(entry.hint)) : ''} ${searchable(name)}`;
    if (!words.every((w) => all.includes(w))) continue;
    const inLabel = words.filter((w) => label.includes(w)).length;
    // Only the page name matches: the page itself is already listed.
    if (!inLabel && words.every((w) => searchable(name).includes(w))) continue;
    hits.push({ entry, rank: label.startsWith(words[0]) ? 0 : inLabel ? 1 : 2 });
  }
  return hits
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_HITS)
    .map((h) => h.entry);
}

/** Rows first: a group often carries the same name as its main row. */
const LABELS = [
  '.set-row-label > span, .feat-order-title-row strong',
  '.set-group-title, .cal-account-head strong, .field > span, summary, h3, .btn',
];

/** The row (or group) on the open page that carries this label. */
export function findSetting(root: ParentNode, label: string): HTMLElement | undefined {
  const wanted = searchable(label);
  const hit = LABELS.flatMap((sel) => [...root.querySelectorAll<HTMLElement>(sel)]).find(
    (el) => searchable(el.textContent ?? '') === wanted,
  );
  return hit?.closest<HTMLElement>('.set-row, .feat-order-row, .set-group, .cal-account, .field, details') ?? hit;
}
