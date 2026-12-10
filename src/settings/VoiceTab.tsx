import { useEffect, useState } from 'react';
import { Group, Row, Switch } from './controls';
import { activeApiKey, activeModel, defaultModelFor, updateVoiceSettings, useVoiceSettings, type VoiceProviderId } from '../voice/settings';
import { listModels, VoiceError, type ModelInfo } from '../voice/provider';
import { isNative } from '../native/launcher';
import { listVoices, speak, stopSpeaking, type SpeechVoice } from '../native/speech';
import { useStore } from '../store';
import { useGamesSettings } from '../games/store';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import type { BuiltInModuleId } from '../components/ModuleNav';
import { t, locale, type MessageKey } from '../i18n';
import { WakeWordTest, type WakeWordTestControls } from './WakeWordTest';

type Test = { busy: true } | { busy: false; ok: boolean; text: string };

interface CommandGroupDef {
  id: string;
  icon: string;
  titleKey: MessageKey;
  items: readonly { id: string; labelKey: MessageKey; exampleKey: MessageKey }[];
  module?: BuiltInModuleId;
  nativeOnly?: boolean;
  schoolOnly?: boolean;
  gamesOnly?: boolean;
}

/** Complete user-facing catalogue of all voice commands (keep in sync with VOICE_COMMANDS.md and src/voice/command.ts). */
export const VOICE_COMMAND_GROUPS: readonly CommandGroupDef[] = [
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
    id: 'todos',
    icon: '✅',
    module: 'todos',
    titleKey: 'settings.voice.commands.todos.title',
    items: [
      { id: 'add', labelKey: 'settings.voice.commands.todos.add.label', exampleKey: 'settings.voice.commands.todos.add.example' },
      { id: 'check', labelKey: 'settings.voice.commands.todos.check.label', exampleKey: 'settings.voice.commands.todos.check.example' },
      { id: 'ask', labelKey: 'settings.voice.commands.todos.ask.label', exampleKey: 'settings.voice.commands.todos.ask.example' },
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
      { id: 'ask', labelKey: 'settings.voice.commands.timetable.ask.label', exampleKey: 'settings.voice.commands.timetable.ask.example' },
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
        id: 'member',
        labelKey: 'settings.voice.commands.navigation.member.label',
        exampleKey: 'settings.voice.commands.navigation.member.example',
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
    ],
  },
  {
    id: 'flatshare',
    module: 'flatshare',
    icon: '🧽',
    titleKey: 'titles.flatshare',
    items: [
      {
        id: 'flatshare',
        labelKey: 'settings.voice.commands.navigation.flatshare.label',
        exampleKey: 'settings.voice.commands.navigation.flatshare.example',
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
    nativeOnly: true,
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

const inputStyle = { flex: 1, minHeight: 44, border: '1px solid var(--line-strong)', borderRadius: 10, padding: '0 12px' };

export function VoiceTab({ wakeWordTest }: { wakeWordTest: WakeWordTestControls }) {
  const voice = useVoiceSettings();
  const [showCommands, setShowCommands] = useState(false);
  const [key, setKey] = useState(() => activeApiKey(voice));
  const [test, setTest] = useState<Test | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const lang = locale();
  const provider = voice.provider;
  const currentModel = activeModel(voice);
  const defaultModel = defaultModelFor(provider);

  useEffect(() => {
    let cancelled = false;
    void listVoices(lang).then((list) => {
      if (!cancelled) setVoices(list);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const switchProvider = (next: VoiceProviderId) => {
    if (next === provider) return;
    updateVoiceSettings({ provider: next });
    setKey(next === 'openai' ? voice.openaiApiKey : voice.apiKey);
    setTest(null);
    setModels([]);
  };

  const setSelectedModel = (model: string) => {
    updateVoiceSettings(provider === 'openai' ? { openaiModel: model } : { model });
  };

  const save = async () => {
    const apiKey = key.trim();
    setKey(apiKey);
    updateVoiceSettings(provider === 'openai' ? { openaiApiKey: apiKey } : { apiKey });
    if (!apiKey) return setTest(null);
    setTest({ busy: true });
    try {
      const list = await listModels(provider, apiKey);
      setModels(list);
      const known = list.some((m) => m.id === currentModel);
      // the chosen model is gone, but the recommended one is there: switch silently
      const switched = !known && list.some((m) => m.id === defaultModel);
      if (switched) setSelectedModel(defaultModel);
      setTest({
        busy: false,
        ok: true,
        text: switched
          ? t('settings.voice.connectedSwitched', { model: defaultModel })
          : known
            ? t('settings.voice.connected')
            : t('settings.voice.unknownModel', { model: currentModel }),
      });
    } catch (e) {
      setTest({ busy: false, ok: false, text: e instanceof VoiceError ? e.message : t('settings.voice.testFailed') });
    }
  };

  const options = models.length ? models : [{ id: currentModel, label: currentModel }];
  const keyLabel = provider === 'openai' ? t('settings.voice.openaiApiKey') : t('settings.voice.apiKey');
  const privacyNote = provider === 'openai' ? t('settings.voice.privacyOpenai') : t('settings.voice.privacy');

  return (
    <div className="form">
      <Group note={t('settings.voice.providerNote')}>
        <div className="set-card">
          <Row label={t('settings.voice.provider')}>
            <div className="segmented" role="radiogroup" aria-label={t('settings.voice.provider')}>
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={provider === p.id}
                  className={provider === p.id ? 'active' : ''}
                  onClick={() => switchProvider(p.id)}
                >
                  {t(p.labelKey)}
                </button>
              ))}
            </div>
          </Row>
        </div>
      </Group>

      <div className="field">
        <span>{keyLabel}</span>
        <div className="copy-row">
          <input
            style={inputStyle}
            type="password"
            value={key}
            placeholder={provider === 'openai' ? 'sk-…' : 'AIza…'}
            aria-label={keyLabel}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="btn primary" onClick={save} disabled={test?.busy}>
            {test?.busy ? t('common.checking') : t('settings.calendars.saveTest')}
          </button>
        </div>
        {test && !test.busy && <p className={test.ok ? 'success' : 'error'}>{test.text}</p>}
        <p className="help">
          {provider === 'openai' ? (
            <>
              {t('settings.voice.openaiKeyHelp1')} <strong>OpenAI Platform</strong> {t('settings.voice.openaiKeyHelp2')}
            </>
          ) : (
            <>
              {t('settings.voice.keyHelp1')} <strong>Google AI Studio</strong> {t('settings.voice.keyHelp2')}
            </>
          )}
        </p>
      </div>

      <Group note={privacyNote}>
        <div className="set-card">
          <Row
            label={t('settings.voice.model')}
            hint={models.length ? t('settings.voice.modelsOfKey') : t('settings.voice.modelsAfterTest')}
          >
            <select value={currentModel} onChange={(e) => setSelectedModel(e.target.value)}>
              {!options.some((m) => m.id === currentModel) && <option value={currentModel}>{currentModel}</option>}
              {options.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Row>
          {currentModel !== defaultModel && (
            <Row label={t('settings.voice.defaultModel')} hint={defaultModel}>
              <button className="btn" onClick={() => setSelectedModel(defaultModel)}>
                {t('common.reset')}
              </button>
            </Row>
          )}
          <Row label={t('settings.voice.speak')} hint={t('settings.voice.speakHint')}>
            <Switch checked={voice.speak} onChange={(speak) => updateVoiceSettings({ speak })} label={t('settings.voice.speak')} />
          </Row>
          {voice.speak && (
            <Row label={t('settings.voice.ttsVoice')} hint={t('settings.voice.ttsVoiceHint')}>
              <select
                aria-label={t('settings.voice.ttsVoice')}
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
          {isNative && (
            <Row label={t('settings.voice.wakeWord')} hint={t('settings.voice.wakeWordHint')}>
              <Switch
                checked={voice.wakeWord}
                onChange={(wakeWord) => updateVoiceSettings({ wakeWord })}
                label={t('settings.voice.wakeWord')}
              />
            </Row>
          )}
          {isNative && <WakeWordTest controls={wakeWordTest} />}
        </div>
      </Group>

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
      (!g.nativeOnly || isNative) &&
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
