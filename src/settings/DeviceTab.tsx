import { memo, useMemo } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { personSegmentColors } from '../lib/colors';
import { useIsDarkMode } from '../lib/hooks';
import { useStore } from '../store';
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
  const dark = useIsDarkMode();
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
              <div className="chip-row" role="radiogroup" aria-label={t('settings.device.ownerTitle')}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={deviceMemberId === null}
                  className={`chip all ${deviceMemberId === null ? 'on' : ''}`}
                  onClick={() => setDeviceMember(null)}
                >
                  <GlyphIcon glyph="🏠" name="home" />
                  <span>{t('settings.device.ownerAll')}</span>
                </button>
                {members.map((m) => {
                  const on = deviceMemberId === m.id;
                  const seg = on ? personSegmentColors(m.color, dark) : null;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`chip ${on ? 'on' : ''}`}
                      style={seg ? { background: seg.bg, borderColor: seg.bg, color: seg.fg } : undefined}
                      onClick={() => setDeviceMember(m.id)}
                    >
                      <Avatar member={m} size={22} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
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
        </div>
      </Group>
    </div>
  );
}
