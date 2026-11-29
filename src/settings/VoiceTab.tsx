import { useEffect, useState } from 'react';
import { Group, Row, Switch } from './controls';
import { DEFAULT_MODEL, updateVoiceSettings, useVoiceSettings } from '../voice/settings';
import { listModels, VoiceError, type ModelInfo } from '../voice/gemini';
import { isNative } from '../native/launcher';
import { listVoices, speak, stopSpeaking, type SpeechVoice } from '../native/speech';
import { useStore } from '../store';
import { useGamesSettings } from '../games/store';
import { t, locale, type MessageKey } from '../i18n';

type Test = { busy: true } | { busy: false; ok: boolean; text: string };
type VoiceSection = 'setup' | 'commands';

const SECTIONS: { id: VoiceSection; label: () => string }[] = [
  { id: 'setup', label: () => t('settings.voice.sectionSetup') },
  { id: 'commands', label: () => t('settings.voice.sectionCommands') },
];

interface CommandGroupDef {
  id: string;
  icon: string;
  titleKey: MessageKey;
  items: readonly { id: string; labelKey: MessageKey; exampleKey: MessageKey }[];
  nativeOnly?: boolean;
  schoolOnly?: boolean;
  gamesOnly?: boolean;
}

/** Complete user-facing catalogue of all voice commands (keep in sync with VOICE_COMMANDS.md and src/voice/command.ts). */
export const VOICE_COMMAND_GROUPS: readonly CommandGroupDef[] = [
  {
    id: 'shopping',
    icon: '🛒',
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
    titleKey: 'settings.voice.commands.weather.title',
    items: [
      { id: 'ask', labelKey: 'settings.voice.commands.weather.ask.label', exampleKey: 'settings.voice.commands.weather.ask.example' },
    ],
  },
  {
    id: 'timetable',
    icon: '🎒',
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
        id: 'ask',
        labelKey: 'settings.voice.commands.highscores.ask.label',
        exampleKey: 'settings.voice.commands.highscores.ask.example',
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

const inputStyle = { flex: 1, minHeight: 44, border: '1px solid var(--line-strong)', borderRadius: 10, padding: '0 12px' };

export function VoiceTab() {
  const voice = useVoiceSettings();
  const [section, setSection] = useState<VoiceSection>('setup');
  const [key, setKey] = useState(voice.apiKey);
  const [test, setTest] = useState<Test | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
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

  const save = async () => {
    const apiKey = key.trim();
    setKey(apiKey);
    updateVoiceSettings({ apiKey });
    if (!apiKey) return setTest(null);
    setTest({ busy: true });
    try {
      const list = await listModels(apiKey);
      setModels(list);
      const known = list.some((m) => m.id === voice.model);
      // the chosen model is gone, but the recommended one is there: switch silently
      const switched = !known && list.some((m) => m.id === DEFAULT_MODEL);
      if (switched) updateVoiceSettings({ model: DEFAULT_MODEL });
      setTest({
        busy: false,
        ok: true,
        text: switched
          ? t('settings.voice.connectedSwitched', { model: DEFAULT_MODEL })
          : known
            ? t('settings.voice.connected')
            : t('settings.voice.unknownModel', { model: voice.model }),
      });
    } catch (e) {
      setTest({ busy: false, ok: false, text: e instanceof VoiceError ? e.message : t('settings.voice.testFailed') });
    }
  };

  const options = models.length ? models : [{ id: voice.model, label: voice.model }];

  return (
    <div className="form">
      <div className="segmented design-sections" role="tablist" aria-label={t('settings.tabs.voice')}>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={section === s.id}
            className={section === s.id ? 'active' : ''}
            onClick={() => setSection(s.id)}
          >
            {s.label()}
          </button>
        ))}
      </div>

      {section === 'commands' ? (
        <VoiceCommandsOverview />
      ) : (
        <div className="form" key="setup">
          <div className="field">
            <span>{t('settings.voice.apiKey')}</span>
            <div className="copy-row">
              <input
                style={inputStyle}
                type="password"
                value={key}
                placeholder="AIza…"
                aria-label={t('settings.voice.apiKey')}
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
              {t('settings.voice.keyHelp1')} <strong>Google AI Studio</strong> {t('settings.voice.keyHelp2')}
            </p>
          </div>

          <Group note={t('settings.voice.privacy')}>
            <div className="set-card">
              <Row
                label={t('settings.voice.model')}
                hint={models.length ? t('settings.voice.modelsOfKey') : t('settings.voice.modelsAfterTest')}
              >
                <select value={voice.model} onChange={(e) => updateVoiceSettings({ model: e.target.value })}>
                  {!options.some((m) => m.id === voice.model) && <option value={voice.model}>{voice.model}</option>}
                  {options.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Row>
              {voice.model !== DEFAULT_MODEL && (
                <Row label={t('settings.voice.defaultModel')} hint={DEFAULT_MODEL}>
                  <button className="btn" onClick={() => updateVoiceSettings({ model: DEFAULT_MODEL })}>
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
            </div>
          </Group>
        </div>
      )}
    </div>
  );
}

/** Complete, categorized reference of all supported voice commands for the user. */
function VoiceCommandsOverview() {
  const { settings } = useStore();
  const games = useGamesSettings();
  const visible = VOICE_COMMAND_GROUPS.filter(
    (g) => (!g.nativeOnly || isNative) && (!g.schoolOnly || settings.schoolEnabled) && (!g.gamesOnly || games.enabled),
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
