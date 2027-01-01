import { useState } from 'react';
import { playSound, REMINDER_LEADS, updateSoundSettings, useSoundSettings } from '../lib/sounds';
import { buildCurrentLocalNotifications, useLocalNotificationSettings } from '../lib/localNotifications';
import { clearAndroidLocalNotifications, syncAndroidLocalNotifications } from '../native/notifications';
import { capabilities } from '../native/platform';
import { Group, OptionGroup, Row, Stepper, Switch } from './controls';
import { t } from '../i18n';

/** Sounds, quiet hours and calendar event reminders on this device. */
export function SoundsTab() {
  const s = useSoundSettings();
  const { settings: localNotif, update: updateLocalNotif } = useLocalNotificationSettings();
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  const syncNativeNotifs = async (enabled: boolean) => {
    if (!enabled) {
      await clearAndroidLocalNotifications();
      setNotifStatus(null);
      return;
    }
    const items = buildCurrentLocalNotifications();
    const res = await syncAndroidLocalNotifications(items);
    if (!res.ok) {
      setNotifStatus(res.reason === 'denied' ? t('settings.device.androidNotifDenied') : t('settings.device.androidNotifError'));
      return;
    }
    setNotifStatus(t('settings.device.androidNotifScheduled', { n: res.scheduled }));
  };
  return (
    <div className="form">
      <Group title={t('settings.device.remindersTitle')} note={t('settings.device.remindersNote')}>
        <div className="set-card">
          <Row label={t('settings.device.remindersEnable')} hint={t('settings.device.remindersEnableHint')}>
            <Switch
              checked={s.remindersEnabled}
              onChange={(remindersEnabled) => updateSoundSettings({ remindersEnabled })}
              label={t('settings.device.remindersEnable')}
            />
          </Row>
          {s.remindersEnabled && (
            <>
              <Row label={t('settings.device.remindersLead')} hint={t('settings.device.remindersLeadHint')}>
                <OptionGroup
                  size="default"
                  className="reminder-leads"
                  label={t('settings.device.remindersLead')}
                  value={s.reminderMinutes}
                  onChange={(reminderMinutes) => updateSoundSettings({ reminderMinutes })}
                  options={REMINDER_LEADS.map((m) => ({
                    value: m,
                    label: m === 0 ? t('settings.device.remindersAtStart') : `${m} ${t('common.minutesShort')}`,
                  }))}
                />
              </Row>
              {s.enabled && (
                <Row label={t('settings.device.remindersSound')} hint={t('settings.device.remindersSoundHint')}>
                  <div className="sound-vol-row">
                    {s.reminderSound && (
                      <button type="button" className="btn" onClick={() => playSound('reminder', { force: true })}>
                        {t('settings.device.soundsTest')}
                      </button>
                    )}
                    <Switch
                      checked={s.reminderSound}
                      onChange={(reminderSound) => updateSoundSettings({ reminderSound })}
                      label={t('settings.device.remindersSound')}
                    />
                  </div>
                </Row>
              )}
              <Row label={t('settings.device.remindersSpeak')} hint={t('settings.device.remindersSpeakHint')}>
                <Switch
                  checked={s.reminderSpeak}
                  onChange={(reminderSpeak) => updateSoundSettings({ reminderSpeak })}
                  label={t('settings.device.remindersSpeak')}
                />
              </Row>
            </>
          )}
        </div>
      </Group>

      {capabilities.nativeNotifications && (
        <Group title={t('settings.device.androidNotifTitle')} note={t('settings.device.androidNotifNote')}>
          <div className="set-card">
            <Row label={t('settings.device.androidNotifEnable')} hint={notifStatus ?? t('settings.device.androidNotifEnableHint')}>
              <Switch
                checked={localNotif.enabled}
                onChange={(enabled) => {
                  updateLocalNotif({ enabled });
                  void syncNativeNotifs(enabled);
                }}
                label={t('settings.device.androidNotifEnable')}
              />
            </Row>
            {localNotif.enabled && (
              <>
                <Row label={t('titles.reminders')}>
                  <Switch
                    checked={localNotif.reminders}
                    onChange={(reminders) => {
                      updateLocalNotif({ reminders });
                      void syncNativeNotifs(true);
                    }}
                    label={t('titles.reminders')}
                  />
                </Row>
                <Row label={t('titles.waste')}>
                  <Switch
                    checked={localNotif.waste}
                    onChange={(waste) => {
                      updateLocalNotif({ waste });
                      void syncNativeNotifs(true);
                    }}
                    label={t('titles.waste')}
                  />
                </Row>
                <Row label={t('titles.meds')}>
                  <Switch
                    checked={localNotif.meds}
                    onChange={(meds) => {
                      updateLocalNotif({ meds });
                      void syncNativeNotifs(true);
                    }}
                    label={t('titles.meds')}
                  />
                </Row>
                <Row label={t('titles.birthdays')}>
                  <Switch
                    checked={localNotif.birthdays}
                    onChange={(birthdays) => {
                      updateLocalNotif({ birthdays });
                      void syncNativeNotifs(true);
                    }}
                    label={t('titles.birthdays')}
                  />
                </Row>
                <Row label={t('titles.training')}>
                  <Switch
                    checked={localNotif.training}
                    onChange={(training) => {
                      updateLocalNotif({ training });
                      void syncNativeNotifs(true);
                    }}
                    label={t('titles.training')}
                  />
                </Row>
              </>
            )}
          </div>
        </Group>
      )}

      <Group title={t('settings.device.quietHours')} note={t('settings.device.quietHoursHint')}>
        <div className="set-card">
          <Row label={t('settings.device.quietHours')}>
            <Switch
              checked={s.quietEnabled}
              onChange={(quietEnabled) => updateSoundSettings({ quietEnabled })}
              label={t('settings.device.quietHours')}
            />
          </Row>
          {s.quietEnabled && (
            <>
              <Row label={t('settings.device.quietFrom')}>
                <Stepper
                  value={s.quietFrom}
                  min={0}
                  max={23}
                  unit={t('settings.device.oClock')}
                  onChange={(quietFrom) => updateSoundSettings({ quietFrom })}
                />
              </Row>
              <Row label={t('settings.device.quietTo')}>
                <Stepper
                  value={s.quietTo}
                  min={0}
                  max={23}
                  unit={t('settings.device.oClock')}
                  onChange={(quietTo) => updateSoundSettings({ quietTo })}
                />
              </Row>
            </>
          )}
        </div>
      </Group>

      <Group title={t('settings.device.soundsTitle')} note={t('settings.device.soundsNote')}>
        <div className="set-card">
          <Row label={t('settings.device.soundsEnable')} hint={t('settings.device.soundsEnableHint')}>
            <Switch
              checked={s.enabled}
              onChange={(enabled) => {
                updateSoundSettings({ enabled });
                if (enabled) playSound('todoDone', { force: true });
              }}
              label={t('settings.device.soundsEnable')}
            />
          </Row>
          {s.enabled && (
            <>
              <Row label={t('settings.device.soundsVolume')}>
                <div className="sound-vol-row">
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={Math.round(s.volume * 100)}
                    onChange={(e) => updateSoundSettings({ volume: Number(e.target.value) / 100 })}
                    aria-label={t('settings.device.soundsVolume')}
                  />
                  <span className="sound-vol-pct">{Math.round(s.volume * 100)} %</span>
                  <button type="button" className="btn" onClick={() => playSound('todoDone', { force: true })}>
                    {t('settings.device.soundsTest')}
                  </button>
                </div>
              </Row>
              <Row label={t('settings.device.soundsActions')} hint={t('settings.device.soundsActionsHint')}>
                <Switch
                  checked={s.actions}
                  onChange={(actions) => updateSoundSettings({ actions })}
                  label={t('settings.device.soundsActions')}
                />
              </Row>
              <Row label={t('settings.device.soundsGames')} hint={t('settings.device.soundsGamesHint')}>
                <Switch checked={s.games} onChange={(games) => updateSoundSettings({ games })} label={t('settings.device.soundsGames')} />
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}
