import { memo, useMemo } from 'react';
import { Avatar } from '../components/Avatar';
import { useStore } from '../store';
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
import { capabilities } from '../native/platform';
import { Group, Row, Stepper, Switch } from './controls';
import { LANGUAGES, resolveLanguage, t, withLanguage, type LanguageSetting } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmt, fmtTime } from '../lib/dates';

/** Today's date and time as the language writes it – tiny memoized leaf so minute ticks never re-render DeviceTab. */
const LanguageSample = memo(function LanguageSample({ setting }: { setting: LanguageSetting }) {
  const now = useMinute();
  const sample = withLanguage(
    resolveLanguage(setting),
    () => `${fmt(now, { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtTime(now)}`,
  );
  return (
    <span className="lang-thumb" aria-hidden>
      {sample}
    </span>
  );
});

export function DeviceTab() {
  const { settings, updateSettings, members, deviceMemberId, setDeviceMember } = useStore();
  const options = useMemo<{ id: LanguageSetting; label: string; note: string }[]>(() => {
    const deviceName = LANGUAGES.find((l) => l.id === resolveLanguage('auto'))!.label;
    return [
      { id: 'auto', label: t('settings.device.auto'), note: t('settings.device.autoNote', { language: deviceName }) },
      ...LANGUAGES.map((l) => ({ id: l.id, label: l.label, note: '' })),
    ];
  }, []);
  return (
    <div className="form">
      {members.length > 0 && (
        <Group title={t('settings.device.ownerTitle')} note={t('settings.device.ownerHint')}>
          <div className="set-card">
            <Row label={t('settings.device.ownerLabel')} hint={t('settings.device.ownerSubhint')}>
              <div className="chip-row" role="group" aria-label={t('settings.device.ownerTitle')}>
                <button
                  type="button"
                  className={`chip ${deviceMemberId === null ? 'on' : ''}`}
                  aria-pressed={deviceMemberId === null}
                  onClick={() => setDeviceMember(null)}
                >
                  🏠 {t('settings.device.ownerAll')}
                </button>
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip ${deviceMemberId === m.id ? 'on' : ''}`}
                    style={{ '--c': m.color } as React.CSSProperties}
                    aria-pressed={deviceMemberId === m.id}
                    onClick={() => setDeviceMember(m.id)}
                  >
                    <Avatar member={m} size={22} ring={false} />
                    {m.name}
                  </button>
                ))}
              </div>
            </Row>
          </div>
        </Group>
      )}
      <Group title={t('settings.device.language')}>
        <div className="pick-grid three" role="radiogroup" aria-label={t('settings.device.language')}>
          {options.map((o) => (
            <button
              key={o.id}
              role="radio"
              aria-checked={settings.language === o.id}
              className={`pick-card ${settings.language === o.id ? 'on' : ''}`}
              onClick={() => updateSettings({ language: o.id })}
            >
              <LanguageSample setting={o.id} />
              <span className="pick-label">{o.label}</span>
              {o.note && <span className="pick-note">{o.note}</span>}
            </button>
          ))}
        </div>
      </Group>
      <Group title={t('settings.device.wallTitle')}>
        <div className="set-card">
          <Row label={t('settings.device.refresh')} hint={t('settings.device.refreshHint')}>
            <Stepper
              value={settings.refreshMinutes}
              min={1}
              max={120}
              unit={t('common.minutesShort')}
              onChange={(v) => updateSettings({ refreshMinutes: v })}
            />
          </Row>
          <Row label={t('settings.device.idle')} hint={t('settings.device.idleHint')}>
            <Stepper
              value={settings.idleResetMinutes}
              min={0}
              max={120}
              unit={t('common.minutesShort')}
              onChange={(v) => updateSettings({ idleResetMinutes: v })}
            />
          </Row>
          <Row label={t('settings.device.keepAwake')} hint={t('settings.device.keepAwakeHint')}>
            <Switch
              checked={settings.keepAwake}
              onChange={(keepAwake) => updateSettings({ keepAwake })}
              label={t('settings.device.keepAwake')}
            />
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
      {capabilities.powerSaving && <PowerSavingGroup />}
    </div>
  );
}

/** Android-only screen auto-sleep (timeout or room silence; display off or black dim overlay). */
function PowerSavingGroup() {
  const p = usePowerSettings();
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
              <div className="segmented reminder-leads" role="radiogroup" aria-label={t('settings.device.powerTrigger')}>
                {SLEEP_TRIGGERS.map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    role="radio"
                    aria-checked={p.trigger === tr}
                    className={p.trigger === tr ? 'active' : ''}
                    onClick={() => updatePowerSettings({ trigger: tr })}
                  >
                    {triggerLabel[tr]}
                  </button>
                ))}
              </div>
            </Row>
            <Row label={t('settings.device.powerMethod')} hint={t('settings.device.powerMethodHint')}>
              <div className="segmented reminder-leads" role="radiogroup" aria-label={t('settings.device.powerMethod')}>
                {SLEEP_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={p.method === m}
                    className={p.method === m ? 'active' : ''}
                    onClick={() => updatePowerSettings({ method: m })}
                  >
                    {methodLabel[m]}
                  </button>
                ))}
              </div>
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
                  <div className="segmented reminder-leads" role="radiogroup" aria-label={t('settings.device.powerSensitivity')}>
                    {SOUND_SENSITIVITIES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={p.soundSensitivity === s}
                        className={p.soundSensitivity === s ? 'active' : ''}
                        onClick={() => updatePowerSettings({ soundSensitivity: s })}
                      >
                        {sensLabel[s]}
                      </button>
                    ))}
                  </div>
                </Row>
              </>
            )}
          </>
        )}
        <Row label={t('settings.device.powerQuietSleep')} hint={t('settings.device.powerQuietSleepHint')}>
          <Switch
            checked={p.sleepInQuietHours}
            onChange={(sleepInQuietHours) => updatePowerSettings({ sleepInQuietHours })}
            label={t('settings.device.powerQuietSleep')}
          />
        </Row>
      </div>
    </Group>
  );
}
