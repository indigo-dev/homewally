import { memo, useMemo } from 'react';
import { GlyphIcon } from '../components/Icon';
import { PersonPicker } from '../components/PersonPicker';
import { useStore } from '../store';
import { Group, Row, Stepper, Switch } from './controls';
import { LANGUAGES, resolveLanguage, t, withLanguage, type LanguageSetting } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmt, fmtTime } from '../lib/dates';
import { useIsPhone } from '../lib/hooks';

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
  const isPhone = useIsPhone();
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
              <PersonPicker
                mode="single"
                members={members}
                value={deviceMemberId}
                onChange={setDeviceMember}
                label={t('settings.device.ownerTitle')}
                allOption={{
                  label: (
                    <>
                      <GlyphIcon glyph="🏠" name="home" />
                      <span>{t('settings.device.ownerAll')}</span>
                    </>
                  ),
                }}
              />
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
          {isPhone && settings.idleResetMinutes > 0 && (
            <Row label={t('settings.device.idlePhone')} hint={t('settings.device.idlePhoneHint')}>
              <Switch
                checked={settings.idleResetPhone}
                onChange={(idleResetPhone) => updateSettings({ idleResetPhone })}
                label={t('settings.device.idlePhone')}
              />
            </Row>
          )}
          <Row label={t('settings.device.keepAwake')} hint={t('settings.device.keepAwakeHint')}>
            <Switch
              checked={settings.keepAwake}
              onChange={(keepAwake) => updateSettings({ keepAwake })}
              label={t('settings.device.keepAwake')}
            />
          </Row>
          <Row label={t('settings.device.wallDiscreet')} hint={t('settings.device.wallDiscreetHint')}>
            <Switch
              checked={settings.wallDiscreet}
              onChange={(wallDiscreet) => updateSettings({ wallDiscreet })}
              label={t('settings.device.wallDiscreet')}
            />
          </Row>
          <Row label={t('settings.device.surprises')} hint={t('settings.device.surprisesHint')}>
            <Switch
              checked={settings.surprises}
              onChange={(surprises) => updateSettings({ surprises })}
              label={t('settings.device.surprises')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}
