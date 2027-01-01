import { useTestResult } from './useTestResult';
import { useSettingsDraft } from './drafts';
import { useEffect, useRef, useState } from 'react';
import { Fold, Group, OptionGroup, Row, Switch } from './controls';
import { liveVoices, activeApiKey, updateVoiceSettings, useVoiceSettings, type VoiceProviderId } from '../voice/settings';
import { listVoices, speak, stopSpeaking, type SpeechVoice } from '../native/speech';
import { liveModels } from '../voice/liveTypes';
import { capabilities } from '../native/platform';
import { isDefaultAssistant, openAndroidSettings } from '../native/launcher';
import { useStore } from '../store';
import { useGamesSettings } from '../games/store';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import type { BuiltInModuleId } from '../components/ModuleNav';
import { locale, LANGUAGES, isLanguageSetting, t, type MessageKey } from '../i18n';
import { WakeWordTest, type WakeWordTestControls } from './WakeWordTest';

type Test = { busy: true } | { busy: false; ok: boolean; text: string };

interface CommandGroupDef {
  id: string;
  icon: string;
  titleKey: MessageKey;
  items: readonly { id: string; labelKey: MessageKey; exampleKey: MessageKey }[];
  module?: BuiltInModuleId;
  launcherOnly?: boolean;
  schoolOnly?: boolean;
  gamesOnly?: boolean;
}

/** Complete user-facing catalogue of all voice commands (keep in sync with VOICE_COMMANDS.md and src/voice/command.ts). */
export const VOICE_COMMAND_GROUPS: readonly CommandGroupDef[] = [
  {
    id: 'study',
    module: 'study',
    icon: '🎓',
    titleKey: 'titles.study',
    items: [{ id: 'schedule', labelKey: 'study.voiceLabel', exampleKey: 'study.voiceExample' }],
  },
  {
    id: 'training',
    module: 'training',
    icon: '🏋️',
    titleKey: 'titles.training',
    items: [{ id: 'plan', labelKey: 'training.voiceLabel', exampleKey: 'training.voiceExample' }],
  },
  {
    id: 'meals',
    module: 'meals',
    icon: '🍽️',
    titleKey: 'titles.meals',
    items: [{ id: 'draftMeal', labelKey: 'voice.mealLabel', exampleKey: 'voice.mealExample' }],
  },
  {
    id: 'waste',
    icon: '🗑️',
    module: 'waste',
    titleKey: 'settings.voice.commands.waste.title',
    items: [
      { id: 'views', labelKey: 'settings.voice.commands.waste.views.label', exampleKey: 'settings.voice.commands.waste.views.example' },
    ],
  },
  {
    id: 'conversation',
    icon: '🎙️',
    titleKey: 'voice.title',
    items: [
      { id: 'endConversation', labelKey: 'voice.endLabel', exampleKey: 'voice.endExample' },
      { id: 'undo', labelKey: 'dashboard.undo', exampleKey: 'voice.undoExample' },
      { id: 'snoozeReminder', labelKey: 'reminders.snoozeLabel', exampleKey: 'reminders.snoozeExample' },
    ],
  },
  {
    id: 'shopping',
    icon: '🛒',
    module: 'shopping',
    titleKey: 'settings.voice.commands.shopping.title',
    items: [
      { id: 'add', labelKey: 'settings.voice.commands.shopping.add.label', exampleKey: 'settings.voice.commands.shopping.add.example' },
      {
        id: 'check',
        labelKey: 'settings.voice.commands.shopping.check.label',
        exampleKey: 'settings.voice.commands.shopping.check.example',
      },
      {
        id: 'clear',
        labelKey: 'settings.voice.commands.shopping.clear.label',
        exampleKey: 'settings.voice.commands.shopping.clear.example',
      },
      { id: 'ask', labelKey: 'settings.voice.commands.shopping.ask.label', exampleKey: 'settings.voice.commands.shopping.ask.example' },
    ],
  },
  {
    id: 'pinboard',
    icon: '📌',
    module: 'pinboard',
    titleKey: 'settings.voice.commands.pinboard.title',
    items: [
      { id: 'add', labelKey: 'settings.voice.commands.pinboard.add.label', exampleKey: 'settings.voice.commands.pinboard.add.example' },
      {
        id: 'check',
        labelKey: 'settings.voice.commands.pinboard.check.label',
        exampleKey: 'settings.voice.commands.pinboard.check.example',
      },
      { id: 'ask', labelKey: 'settings.voice.commands.pinboard.ask.label', exampleKey: 'settings.voice.commands.pinboard.ask.example' },
    ],
  },
  {
    id: 'events',
    icon: '📅',
    titleKey: 'settings.voice.commands.events.title',
    items: [
      { id: 'ask', labelKey: 'settings.voice.commands.events.ask.label', exampleKey: 'settings.voice.commands.events.ask.example' },
      { id: 'add', labelKey: 'settings.voice.commands.events.add.label', exampleKey: 'settings.voice.commands.events.add.example' },
      {
        id: 'delete',
        labelKey: 'settings.voice.commands.events.delete.label',
        exampleKey: 'settings.voice.commands.events.delete.example',
      },
    ],
  },
  {
    id: 'birthdays',
    icon: '🎂',
    module: 'birthdays',
    titleKey: 'settings.voice.commands.birthdays.title',
    items: [
      { id: 'add', labelKey: 'settings.voice.commands.birthdays.add.label', exampleKey: 'settings.voice.commands.birthdays.add.example' },
      {
        id: 'delete',
        labelKey: 'settings.voice.commands.birthdays.delete.label',
        exampleKey: 'settings.voice.commands.birthdays.delete.example',
      },
    ],
  },
  {
    id: 'weather',
    icon: '☀️',
    module: 'weather',
    titleKey: 'settings.voice.commands.weather.title',
    items: [
      {
        id: 'detail',
        labelKey: 'settings.voice.commands.weather.detail.label',
        exampleKey: 'settings.voice.commands.weather.detail.example',
      },
      { id: 'ask', labelKey: 'settings.voice.commands.weather.ask.label', exampleKey: 'settings.voice.commands.weather.ask.example' },
    ],
  },
  {
    id: 'timetable',
    icon: '🎒',
    module: 'timetable',
    titleKey: 'settings.voice.commands.timetable.title',
    schoolOnly: true,
    items: [
      {
        id: 'homework',
        labelKey: 'settings.voice.commands.timetable.homework.label',
        exampleKey: 'settings.voice.commands.timetable.homework.example',
      },
      { id: 'ask', labelKey: 'settings.voice.commands.timetable.ask.label', exampleKey: 'settings.voice.commands.timetable.ask.example' },
      {
        id: 'subjects',
        labelKey: 'settings.voice.commands.timetable.subjects.label',
        exampleKey: 'settings.voice.commands.timetable.subjects.example',
      },
      {
        id: 'show',
        labelKey: 'settings.voice.commands.timetable.show.label',
        exampleKey: 'settings.voice.commands.timetable.show.example',
      },
    ],
  },
  {
    id: 'navigation',
    icon: '🧭',
    titleKey: 'settings.voice.commands.navigation.title',
    items: [
      {
        id: 'wappStore',
        labelKey: 'settings.voice.commands.navigation.wappStore.label',
        exampleKey: 'settings.voice.commands.navigation.wappStore.example',
      },
      {
        id: 'module',
        labelKey: 'settings.voice.commands.navigation.module.label',
        exampleKey: 'settings.voice.commands.navigation.module.example',
      },
      {
        id: 'dashboardPage',
        labelKey: 'settings.voice.commands.navigation.dashboardPage.label',
        exampleKey: 'settings.voice.commands.navigation.dashboardPage.example',
      },
      {
        id: 'dashboardScreen',
        labelKey: 'settings.voice.commands.navigation.dashboardScreen.label',
        exampleKey: 'settings.voice.commands.navigation.dashboardScreen.example',
      },
      {
        id: 'member',
        labelKey: 'settings.voice.commands.navigation.member.label',
        exampleKey: 'settings.voice.commands.navigation.member.example',
      },
      {
        id: 'meds',
        labelKey: 'settings.voice.commands.navigation.meds.label',
        exampleKey: 'settings.voice.commands.navigation.meds.example',
      },
      {
        id: 'calendar',
        labelKey: 'settings.voice.commands.navigation.calendar.label',
        exampleKey: 'settings.voice.commands.navigation.calendar.example',
      },
    ],
  },
  {
    id: 'timer',
    module: 'timer',
    icon: '⏱️',
    titleKey: 'titles.timer',
    items: [
      {
        id: 'start',
        labelKey: 'settings.voice.commands.timer.start.label',
        exampleKey: 'settings.voice.commands.timer.start.example',
      },
      {
        id: 'open',
        labelKey: 'settings.voice.commands.timer.open.label',
        exampleKey: 'settings.voice.commands.timer.open.example',
      },
    ],
  },
  {
    id: 'finance',
    module: 'finance',
    icon: '💶',
    titleKey: 'titles.finance',
    items: [
      {
        id: 'finance',
        labelKey: 'settings.voice.commands.navigation.finance.label',
        exampleKey: 'settings.voice.commands.navigation.finance.example',
      },
    ],
  },
  {
    id: 'prepping',
    module: 'prepping',
    icon: '🛡️',
    titleKey: 'titles.prepping',
    items: [
      {
        id: 'prepping',
        labelKey: 'settings.voice.commands.navigation.prepping.label',
        exampleKey: 'settings.voice.commands.navigation.prepping.example',
      },
      {
        id: 'blackout',
        labelKey: 'settings.voice.commands.navigation.blackout.label',
        exampleKey: 'settings.voice.commands.navigation.blackout.example',
      },
    ],
  },
  {
    id: 'presence',
    module: 'myday',
    icon: '🏠',
    titleKey: 'dashboard.widgets.presence.title',
    items: [
      {
        id: 'set',
        labelKey: 'settings.voice.commands.presence.set.label',
        exampleKey: 'settings.voice.commands.presence.set.example',
      },
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.presence.ask.label',
        exampleKey: 'settings.voice.commands.presence.ask.example',
      },
    ],
  },
  {
    id: 'cleaning',
    module: 'cleaning',
    icon: '🧽',
    titleKey: 'titles.cleaning',
    items: [
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.cleaning.ask.label',
        exampleKey: 'settings.voice.commands.cleaning.ask.example',
      },
      {
        id: 'check',
        labelKey: 'settings.voice.commands.cleaning.check.label',
        exampleKey: 'settings.voice.commands.cleaning.check.example',
      },
      {
        id: 'note',
        labelKey: 'settings.voice.commands.cleaning.note.label',
        exampleKey: 'settings.voice.commands.cleaning.note.example',
      },
      {
        id: 'open',
        labelKey: 'settings.voice.commands.cleaning.open.label',
        exampleKey: 'settings.voice.commands.cleaning.open.example',
      },
    ],
  },
  {
    id: 'reminders',
    module: 'reminders',
    icon: '🔔',
    titleKey: 'titles.reminders',
    items: [
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.reminders.ask.label',
        exampleKey: 'settings.voice.commands.reminders.ask.example',
      },
      {
        id: 'check',
        labelKey: 'settings.voice.commands.reminders.check.label',
        exampleKey: 'settings.voice.commands.reminders.check.example',
      },
      {
        id: 'open',
        labelKey: 'settings.voice.commands.reminders.open.label',
        exampleKey: 'settings.voice.commands.reminders.open.example',
      },
    ],
  },
  {
    id: 'pets',
    module: 'pets',
    icon: '🐾',
    titleKey: 'titles.pets',
    items: [
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.pets.ask.label',
        exampleKey: 'settings.voice.commands.pets.ask.example',
      },
      {
        id: 'check',
        labelKey: 'settings.voice.commands.pets.check.label',
        exampleKey: 'settings.voice.commands.pets.check.example',
      },
      {
        id: 'open',
        labelKey: 'settings.voice.commands.pets.open.label',
        exampleKey: 'settings.voice.commands.pets.open.example',
      },
    ],
  },
  {
    id: 'health',
    module: 'health',
    icon: '🩺',
    titleKey: 'titles.health',
    items: [
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.health.ask.label',
        exampleKey: 'settings.voice.commands.health.ask.example',
      },
      {
        id: 'open',
        labelKey: 'settings.voice.commands.health.open.label',
        exampleKey: 'settings.voice.commands.health.open.example',
      },
    ],
  },
  {
    id: 'flatshare',
    module: 'flatshare',
    icon: '🔑',
    titleKey: 'titles.flatshare',
    items: [
      {
        id: 'flatshare',
        labelKey: 'settings.voice.commands.navigation.flatshare.label',
        exampleKey: 'settings.voice.commands.navigation.flatshare.example',
      },
      {
        id: 'flatshareView',
        labelKey: 'settings.voice.commands.navigation.flatshareView.label',
        exampleKey: 'settings.voice.commands.navigation.flatshareView.example',
      },
    ],
  },
  {
    id: 'screensaver',
    icon: '🖼️',
    titleKey: 'settings.voice.commands.screensaver.title',
    items: [
      {
        id: 'start',
        labelKey: 'settings.voice.commands.screensaver.start.label',
        exampleKey: 'settings.voice.commands.screensaver.start.example',
      },
      {
        id: 'stop',
        labelKey: 'settings.voice.commands.screensaver.stop.label',
        exampleKey: 'settings.voice.commands.screensaver.stop.example',
      },
    ],
  },
  {
    id: 'highscores',
    icon: '🏆',
    titleKey: 'settings.voice.commands.highscores.title',
    gamesOnly: true,
    items: [
      {
        id: 'start',
        labelKey: 'settings.voice.commands.highscores.start.label',
        exampleKey: 'settings.voice.commands.highscores.start.example',
      },
      {
        id: 'records',
        labelKey: 'settings.voice.commands.highscores.records.label',
        exampleKey: 'settings.voice.commands.highscores.records.example',
      },
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.highscores.ask.label',
        exampleKey: 'settings.voice.commands.highscores.ask.example',
      },
    ],
  },
  {
    id: 'departures',
    icon: '🚆',
    module: 'departures',
    titleKey: 'settings.voice.commands.departures.title',
    items: [
      {
        id: 'ask',
        labelKey: 'settings.voice.commands.departures.ask.label',
        exampleKey: 'settings.voice.commands.departures.ask.example',
      },
      {
        id: 'route',
        labelKey: 'settings.voice.commands.departures.route.label',
        exampleKey: 'settings.voice.commands.departures.route.example',
      },
    ],
  },
  {
    id: 'apps',
    icon: '📱',
    titleKey: 'settings.voice.commands.apps.title',
    launcherOnly: true,
    items: [
      {
        id: 'launch',
        labelKey: 'settings.voice.commands.apps.launch.label',
        exampleKey: 'settings.voice.commands.apps.launch.example',
      },
    ],
  },
];

const PROVIDERS: { id: VoiceProviderId; labelKey: MessageKey }[] = [
  { id: 'gemini', labelKey: 'settings.voice.providerGemini' },
  { id: 'openai', labelKey: 'settings.voice.providerOpenai' },
];

export const VOICE_PROVIDER_LINKS: Record<VoiceProviderId, { consoleUrl: string; consoleLabel: string; termsUrl: string }> = {
  gemini: {
    consoleUrl: 'https://aistudio.google.com/apikey',
    consoleLabel: 'Google AI Studio',
    termsUrl: 'https://ai.google.dev/gemini-api/terms',
  },
  openai: {
    consoleUrl: 'https://platform.openai.com/api-keys',
    consoleLabel: 'OpenAI Platform',
    termsUrl: 'https://openai.com/policies/',
  },
};

export function VoiceTab({ wakeWordTest }: { wakeWordTest: WakeWordTestControls }) {
  const voice = useVoiceSettings();
  const [showCommands, setShowCommands] = useState(false);
  const [key, setKey, clearKey] = useSettingsDraft('voice:' + voice.provider, activeApiKey(voice));
  const [test, setTest] = useTestResult<Test>();
  const revision = useRef(0);
  const provider = voice.provider;
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const [isAssistant, setIsAssistant] = useState<boolean | null>(null);
  const lang = locale();
  useEffect(() => {
    let cancelled = false;
    void listVoices(lang).then((list) => {
      if (!cancelled) setVoices(list);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  useEffect(() => {
    if (!capabilities.appLauncher) return;
    const check = () => {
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

  const switchProvider = (next: VoiceProviderId) => {
    if (next === provider) return;
    revision.current++;
    updateVoiceSettings({ provider: next });
    setTest(null);
  };

  const save = async () => {
    const request = ++revision.current;
    const apiKey = key.trim();
    clearKey();
    updateVoiceSettings(provider === 'openai' ? { openaiApiKey: apiKey } : { apiKey });

    if (!apiKey) return setTest(null);
    setTest({ busy: true });
    try {
      const model = liveModels[provider];
      const res =
        provider === 'openai'
          ? await fetch('https://api.openai.com/v1/models/' + model, { headers: { Authorization: 'Bearer ' + apiKey } })
          : await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model, { headers: { 'x-goog-api-key': apiKey } });
      if (request === revision.current)
        setTest({ busy: false, ok: res.ok, text: res.ok ? t('settings.voice.connected') : t('settings.voice.testFailed') });
    } catch {
      if (request === revision.current) setTest({ busy: false, ok: false, text: t('settings.voice.testFailed') });
    }
  };

  const hasSavedKey = Boolean(activeApiKey(voice));
  // The key comes first until it works. From the next visit on it is folded away at the end.
  const [settingUp, setSettingUp] = useState(!hasSavedKey || key !== activeApiKey(voice));
  if (!hasSavedKey && !settingUp) setSettingUp(true);
  const keyLabel = provider === 'openai' ? t('settings.voice.openaiApiKey') : t('settings.voice.apiKey');
  const privacyNote = provider === 'openai' ? t('settings.voice.privacyOpenai') : t('settings.voice.privacy');
  const providerLinks = VOICE_PROVIDER_LINKS[provider];

  const access = (
    <>
      <Group note={t('settings.voice.providerNote')}>
        <div className="set-card">
          <Row label={t('settings.voice.provider')} hint={liveModels[provider]}>
            <OptionGroup
              size="default"
              label={t('settings.voice.provider')}
              value={provider}
              onChange={switchProvider}
              options={PROVIDERS.map((p) => ({ value: p.id, label: t(p.labelKey) }))}
            />
          </Row>
        </div>
      </Group>

      <div className="field">
        <span>{keyLabel}</span>
        <div className="copy-row">
          <input
            className="copy-row-input"
            type="password"
            value={key}
            placeholder={provider === 'openai' ? 'sk-…' : 'AIza…'}
            aria-label={keyLabel}
            onChange={(e) => {
              revision.current++;
              setTest(null);
              setKey(e.target.value);
            }}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="btn primary" onClick={save} disabled={test?.busy}>
            {test?.busy ? t('common.checking') : t('settings.calendars.saveTest')}
          </button>
        </div>
        {key !== activeApiKey(voice) && <small role="status">{t('settings.keyPending')}</small>}
        {test && !test.busy && <p className={test.ok ? 'success' : 'error'}>{test.text}</p>}
        <p className="help">
          {provider === 'openai' ? t('settings.voice.openaiKeyHelp1') : t('settings.voice.keyHelp1')}{' '}
          <a href={providerLinks.consoleUrl} target="_blank" rel="noopener noreferrer">
            {providerLinks.consoleLabel} ↗
          </a>
          . {provider === 'openai' ? t('settings.voice.openaiKeyHelp2') : t('settings.voice.keyHelp2')}
        </p>
        <p className="help">
          {t('settings.voice.termsNotice')}{' '}
          <a href={providerLinks.termsUrl} target="_blank" rel="noopener noreferrer">
            {provider === 'openai' ? t('settings.voice.openaiTermsLink') : t('settings.voice.geminiTermsLink')} ↗
          </a>
        </p>
      </div>
    </>
  );

  return (
    <div className="form">
      <Group>
        <div className="set-card">
          <Row label={t('settings.voice.enable')} hint={t('settings.voice.enableHint')}>
            <Switch
              label={t('settings.voice.enable')}
              checked={voice.enabled}
              onChange={(enabled) => {
                revision.current++;
                setTest(null);
                updateVoiceSettings({ enabled });
              }}
            />
          </Row>
        </div>
      </Group>

      {voice.enabled && (
        <>
          {settingUp && access}

          {hasSavedKey && (
            <>
              {(capabilities.appLauncher || capabilities.wakeWord) && (
                <Group title={t('settings.voice.activationTitle')}>
                  <div className="set-card">
                    {capabilities.appLauncher && (
                      <Row
                        label={t('settings.voice.assistant')}
                        hint={isAssistant ? t('apps.isAssistantHint') : t('settings.voice.assistantHint')}
                      >
                        <button
                          type="button"
                          className={isAssistant ? 'btn' : 'btn primary'}
                          onClick={() => void openAndroidSettings('assistant').catch(() => {})}
                        >
                          {isAssistant ? t('apps.changeAssistant') : t('settings.voice.assistantBtn')}
                        </button>
                      </Row>
                    )}
                    {capabilities.wakeWord && (
                      <Row label={t('settings.voice.wakeWord')} hint={t('settings.voice.wakeWordHint')}>
                        <Switch
                          checked={voice.wakeWord}
                          onChange={(wakeWord) => updateVoiceSettings({ wakeWord })}
                          label={t('settings.voice.wakeWord')}
                        />
                      </Row>
                    )}
                    {capabilities.wakeWord && voice.wakeWord && <WakeWordTest controls={wakeWordTest} />}
                  </div>
                </Group>
              )}

              <Group>
                <div className="set-card">
                  <Row label={t('settings.voice.allCommands')} hint={t('settings.voice.allCommandsHint')}>
                    <button
                      type="button"
                      className={`btn voice-cmd-toggle ${showCommands ? 'open' : ''}`}
                      aria-expanded={showCommands}
                      onClick={() => setShowCommands((v) => !v)}
                    >
                      <span>{showCommands ? t('settings.voice.hideCommands') : t('settings.voice.showCommands')}</span>
                      <span className="voice-cmd-chev" aria-hidden>
                        ▾
                      </span>
                    </button>
                  </Row>
                </div>
                <div className={`voice-cmd-collapse ${showCommands ? 'open' : ''}`} aria-hidden={!showCommands}>
                  <div className="voice-cmd-inner">
                    <VoiceCommandsOverview />
                  </div>
                </div>
              </Group>

              <Group title={t('settings.voice.speechTitle')} note={privacyNote}>
                <div className="set-card">
                  <Row label={t('settings.voice.conversationLanguage')} hint={t('settings.voice.nextSession')}>
                    <select
                      aria-label={t('settings.voice.conversationLanguage')}
                      value={voice.conversationLanguage}
                      onChange={(e) => {
                        if (isLanguageSetting(e.target.value)) updateVoiceSettings({ conversationLanguage: e.target.value });
                      }}
                    >
                      <option value="auto">{t('settings.voice.appLanguage')}</option>
                      {LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label={t('settings.voice.liveVoice')}>
                    <select
                      aria-label={t('settings.voice.liveVoice')}
                      value={provider === 'gemini' ? voice.geminiVoice : voice.openaiVoice}
                      onChange={(e) =>
                        updateVoiceSettings(provider === 'gemini' ? { geminiVoice: e.target.value } : { openaiVoice: e.target.value })
                      }
                    >
                      <option value="">{t('settings.voice.providerDefault')}</option>
                      {liveVoices[provider].map((v) => (
                        <option value={v} key={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label={t('settings.voice.speak')} hint={t('settings.voice.speakHint')}>
                    <Switch checked={voice.speak} onChange={(speak) => updateVoiceSettings({ speak })} label={t('settings.voice.speak')} />
                  </Row>
                  {voice.speak && (
                    <Row label={t('settings.voice.deviceVoice')} hint={t('settings.voice.ttsVoiceHint')}>
                      <select
                        aria-label={t('settings.voice.deviceVoice')}
                        value={voice.ttsVoice}
                        onChange={(e) => updateVoiceSettings({ ttsVoice: e.target.value })}
                      >
                        <option value="">{t('settings.voice.ttsVoiceAuto')}</option>
                        {voice.ttsVoice && !voices.some((v) => v.name === voice.ttsVoice) && (
                          <option value={voice.ttsVoice}>{voice.ttsVoice}</option>
                        )}
                        {voices.map((v) => (
                          <option key={v.name} value={v.name}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          stopSpeaking();
                          void speak(t('settings.voice.ttsTestSample'), { voice: voice.ttsVoice });
                        }}
                      >
                        {t('settings.device.soundsTest')}
                      </button>
                    </Row>
                  )}
                </div>
              </Group>

              {!settingUp && <Fold title={t('settings.voice.access')}>{access}</Fold>}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Complete, categorized reference of all supported voice commands for the user. */
function VoiceCommandsOverview() {
  const { settings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const visible = VOICE_COMMAND_GROUPS.filter(
    (g) =>
      (!g.launcherOnly || capabilities.appLauncher) &&
      (!g.schoolOnly || settings.schoolEnabled) &&
      (!g.gamesOnly || games.enabled) &&
      (!g.module || isAnyModuleEnabled(g.module, settings.schoolEnabled, games.enabled, miniApps)),
  );
  return (
    <div className="voice-cmd-wrap" key="commands">
      <p className="voice-cmd-tip">{t('settings.voice.examplesNote')}</p>
      <div className="voice-cmd-grid">
        {visible.map((g) => (
          <section key={g.id} className="voice-cmd-card">
            <h4 className="voice-cmd-head">
              <span aria-hidden>{g.icon}</span>
              <span>{t(g.titleKey)}</span>
            </h4>
            <dl className="voice-cmd-list">
              {g.items.map((item) => (
                <div key={item.id} className="voice-cmd-row">
                  <dt>{t(item.labelKey)}</dt>
                  <dd>{t(item.exampleKey)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
