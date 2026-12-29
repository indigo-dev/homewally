import { useEffect, useState } from 'react';
import {
  appIconSizeOf,
  appsViewOrderOf,
  moveAppsViewInOrder,
  moveAppsViewToIndex,
  updateAppsSettings,
  useAppsSettings,
  type AppIconSize,
  type AppsViewMode,
} from '../../apps/categories';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GlyphIcon } from '../../components/Icon';
import { MapStylePicker } from '../../departures/MapStylePicker';
import { resetGamesRecords, updateGamesSettings, useGamesSettings, useRecords } from '../../games/store';
import { t, useLanguage } from '../../i18n';
import { useDeparturesStore } from '../../lib/departures';
import {
  financeFeatureOrderOf,
  isBasicFinanceFeature,
  isFinanceFeatureEnabled,
  useFinanceSettings,
  type FinanceFeatureId,
} from '../../lib/finance';
import { CLOCK_FACES, INTERVALS, SCREENSAVER, patchFrameSettings, useFrameSettings, type FrameFit } from '../../lib/frame';
import { useIsPhone } from '../../lib/hooks';
import {
  SLEEP_METHODS,
  SLEEP_TRIGGERS,
  SOUND_SENSITIVITIES,
  updatePowerSettings,
  usePowerSettings,
  type SleepMethod,
  type SleepTrigger,
  type SoundSensitivity,
} from '../../lib/power';
import { clearRoadCache, useTrafficSecrets, type TrafficProvider } from '../../lib/roadRouting';
import { useSoundSettings } from '../../lib/sounds';
import {
  finishStudyTerm,
  isBasicStudyFeature,
  isStudyFeatureEnabled,
  studyFeatureOrderOf,
  useStudy,
  type StudyFeatureId,
} from '../../lib/study';
import { syncWebDavPhotos, useWebDavPhotos } from '../../lib/webdavPhotos';
import { pickLocalized } from '../../modules/manifest';
import { missingWappPermissions, useMiniApps } from '../../modules/miniAppsStore';
import { isDefaultAssistant, isDefaultLauncher, openAndroidSettings } from '../../native/launcher';
import {
  disconnectAndroidPhotoFolder,
  pickAndroidPhotoFolder,
  syncAndroidPhotoFolder,
  useAndroidPhotoFolder,
} from '../../native/photoFolder';
import { capabilities } from '../../native/platform';
import { useStore } from '../../store';
import { updateTimerSettings, useTimerSettings } from '../../timer/store';
import { TIMER_CATEGORIES, type TimerCategoryId } from '../../timer/types';
import { isVoiceConfigured, useVoiceSettings } from '../../voice/settings';
import { PlacesManager } from '../../weather/Places';
import { WeatherIconPicker } from '../../weather/WeatherIconPicker';
import { Group, OptionGroup, Row, Stepper, Switch } from '../controls';
import { FeatureOrderList, type FeatureOrderItem } from '../FeatureOrderList';
import { MiniAppMembersPicker } from './shared';

const FITS: FrameFit[] = ['cover', 'contain', 'mat'];

export function StudySettingsPlugin() {
  const { state, settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useStudy();
  const [confirmFinish, setConfirmFinish] = useState(false);
  const completedCount = state.deadlines.filter((d) => d.done).length;
  const canFinishTerm = state.courses.length > 0 || completedCount > 0;
  const deadlinesEnabled = isStudyFeatureEnabled(settings, 'deadlines');
  const featureItems: FeatureOrderItem<StudyFeatureId>[] = studyFeatureOrderOf(settings).map((id) => ({
    id,
    label: t(`study.tabs.${id}`),
    hint: t(`study.featureHints.${id}`),
    icon: id === 'schedule' ? '🗓️' : id === 'deadlines' ? '📝' : '⏱️',
    basic: isBasicStudyFeature(id),
    enabled: isStudyFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <MiniAppMembersPicker appId="study" />
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      <Group title={t('study.settingsTermTitle')} note={t('study.settingsTermNote')}>
        <div className="set-card">
          <Row label={t('study.settingsTermType')}>
            <OptionGroup
              label={t('study.settingsTermType')}
              value={settings.termType}
              onChange={(termType) => updateSettings({ termType })}
              options={[
                { value: 'semester', label: t('study.termTypes.semester') },
                { value: 'trimester', label: t('study.termTypes.trimester') },
              ]}
            />
          </Row>
          <Row label={t('study.settingsTermName')}>
            <input
              type="text"
              aria-label={t('study.settingsTermName')}
              style={{ width: 150 }}
              value={settings.termName}
              onChange={(e) => updateSettings({ termName: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTermStart')}>
            <input
              type="date"
              aria-label={t('study.settingsTermStart')}
              value={settings.termStart}
              onChange={(e) => e.target.value && updateSettings({ termStart: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTermEnd')}>
            <input
              type="date"
              aria-label={t('study.settingsTermEnd')}
              value={settings.termEnd}
              onChange={(e) => e.target.value && updateSettings({ termEnd: e.target.value })}
            />
          </Row>
          <Row label={t('study.settingsTargetCredits')}>
            <Stepper value={settings.targetCredits} min={5} max={90} unit="ECTS" onChange={(v) => updateSettings({ targetCredits: v })} />
          </Row>
          {canFinishTerm && (
            <Row label={t('study.finishTermBtn')} hint={t('study.finishTermSettingsHint')}>
              <button type="button" className="btn" onClick={() => setConfirmFinish(true)}>
                {t('study.finishTermBtn')}
              </button>
            </Row>
          )}
        </div>
      </Group>
      {confirmFinish && (
        <ConfirmDialog
          title={t('study.finishTermTitle')}
          confirmLabel={t('study.finishTermConfirmBtn')}
          onConfirm={() => {
            finishStudyTerm();
            setConfirmFinish(false);
          }}
          onClose={() => setConfirmFinish(false)}
        >
          <p>{t('study.finishTermConfirm', { courses: state.courses.length, deadlines: completedCount })}</p>
        </ConfirmDialog>
      )}
      {deadlinesEnabled && (
        <Group title={t('study.settingsDeadlinesTitle')} note={t('study.settingsDeadlinesNote')}>
          <div className="set-card">
            <Row label={t('study.settingsShowInCalendar')} hint={t('study.settingsShowInCalendarHint')}>
              <Switch
                checked={settings.showInCalendar}
                onChange={(v) => updateSettings({ showInCalendar: v })}
                label={t('study.settingsShowInCalendar')}
              />
            </Row>
          </div>
        </Group>
      )}
    </div>
  );
}

export function WeatherSettingsPlugin() {
  const { settings, updateSettings } = useStore();
  return (
    <div className="form">
      <div className="field">
        <span>{t('settings.design.weatherIcons')}</span>
        <p className="hint muted">{t('settings.design.weatherNote')}</p>
        <WeatherIconPicker value={settings.weatherIcons} onChange={(weatherIcons) => updateSettings({ weatherIcons })} />
      </div>
      <Group title={t('weather.places')}>
        <PlacesManager />
      </Group>
    </div>
  );
}

export function FrameSettingsPlugin() {
  const cfg = useFrameSettings();
  const folder = useAndroidPhotoFolder();
  const { state: dav, update: updateDav } = useWebDavPhotos();
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  const [davBusy, setDavBusy] = useState(false);
  const [davStatus, setDavStatus] = useState<string | null>(null);

  const pickFolder = async () => {
    setFolderBusy(true);
    setFolderStatus(null);
    try {
      const ok = await pickAndroidPhotoFolder();
      if (ok) {
        const added = await syncAndroidPhotoFolder();
        setFolderStatus(t('frame.folderSynced', { n: added }));
      }
    } catch {
      setFolderStatus(t('frame.syncFailed'));
    } finally {
      setFolderBusy(false);
    }
  };

  const syncFolder = async () => {
    setFolderBusy(true);
    setFolderStatus(null);
    try {
      const added = await syncAndroidPhotoFolder();
      setFolderStatus(t('frame.folderSynced', { n: added }));
    } catch {
      setFolderStatus(t('frame.syncFailed'));
    } finally {
      setFolderBusy(false);
    }
  };

  const syncDav = async () => {
    setDavBusy(true);
    setDavStatus(null);
    try {
      const added = await syncWebDavPhotos();
      setDavStatus(t('frame.folderSynced', { n: added }));
    } catch (e) {
      setDavStatus(e instanceof Error && e.message ? e.message : t('frame.syncFailed'));
    } finally {
      setDavBusy(false);
    }
  };

  return (
    <div className="form">
      <Group title={t('frame.screensaver')}>
        <div className="set-card">
          <Row
            label={t('frame.screensaver')}
            hint={cfg.screensaverMin ? t('frame.screensaverOn', { n: cfg.screensaverMin }) : t('frame.screensaverOff')}
          >
            <OptionGroup
              label={t('frame.screensaver')}
              value={cfg.screensaverMin}
              onChange={(screensaverMin) => patchFrameSettings({ screensaverMin })}
              options={SCREENSAVER.map((m) => ({ value: m, label: m === 0 ? t('frame.off') : t('frame.minutes', { n: m }) }))}
            />
          </Row>
        </div>
      </Group>

      <Group title={t('frame.displayTitle')}>
        <div className="set-card">
          <Row label={t('frame.interval')}>
            <OptionGroup
              label={t('frame.interval')}
              value={cfg.intervalSec}
              onChange={(intervalSec) => patchFrameSettings({ intervalSec })}
              options={INTERVALS.map((item) => ({ value: item.sec, label: item.label }))}
            />
          </Row>
          <Row label={t('frame.fit')}>
            <OptionGroup
              label={t('frame.fit')}
              value={cfg.fit}
              onChange={(fit) => patchFrameSettings({ fit })}
              options={FITS.map((f) => ({ value: f, label: t(`frame.fits.${f}`) }))}
            />
          </Row>
          {cfg.fit !== 'mat' && (
            <Row label={t('frame.zoom')}>
              <Switch checked={cfg.motion} onChange={(motion) => patchFrameSettings({ motion })} label={t('frame.zoom')} />
            </Row>
          )}
          <Row label={t('frame.clock')}>
            <select
              aria-label={t('frame.clock')}
              value={cfg.clockFace}
              onChange={(e) => patchFrameSettings({ clockFace: e.target.value as typeof cfg.clockFace })}
            >
              <option value="none">{t('frame.noClock')}</option>
              {CLOCK_FACES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </Row>
        </div>
      </Group>

      {capabilities.nativePhotoFolder && (
        <Group title={t('frame.folderTitle')} note={t('frame.folderNote')}>
          <div className="set-card">
            <Row label={folder.uri ? folder.name || t('frame.folderActive') : t('frame.folderNone')} hint={folderStatus ?? undefined}>
              <div className="row-actions">
                <button type="button" className="btn" disabled={folderBusy} onClick={() => void pickFolder()}>
                  {t('frame.folderPickBtn')}
                </button>
                {folder.uri && (
                  <>
                    <button type="button" className="btn primary" disabled={folderBusy} onClick={() => void syncFolder()}>
                      {folderBusy ? t('waste.icsSubLoading') : t('frame.syncNowBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => {
                        disconnectAndroidPhotoFolder();
                        setFolderStatus(null);
                      }}
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
            </Row>
          </div>
        </Group>
      )}

      <Group title={t('frame.webdavTitle')} note={t('frame.webdavNote')}>
        <div className="set-card">
          <Row label={t('frame.webdavEnable')} hint={t('frame.webdavEnableHint')}>
            <Switch checked={dav.enabled} onChange={(enabled) => updateDav({ enabled })} label={t('frame.webdavEnable')} />
          </Row>
          {dav.enabled && (
            <>
              <Row label={t('frame.webdavUrl')}>
                <input
                  type="url"
                  value={dav.url}
                  placeholder="https://cloud.example.de/remote.php/dav/files/user/Familie/"
                  aria-label={t('frame.webdavUrl')}
                  onChange={(e) => updateDav({ url: e.target.value })}
                />
              </Row>
              <Row label={t('settings.calendars.davUserLabel')}>
                <input
                  value={dav.username}
                  aria-label={t('settings.calendars.davUserLabel')}
                  onChange={(e) => updateDav({ username: e.target.value })}
                />
              </Row>
              <Row label={t('settings.calendars.davPassLabel')}>
                <input
                  type="password"
                  value={dav.password}
                  aria-label={t('settings.calendars.davPassLabel')}
                  onChange={(e) => updateDav({ password: e.target.value })}
                />
              </Row>
              <Row label={t('frame.webdavSyncLabel')} hint={davStatus ?? undefined}>
                <button type="button" className="btn primary" disabled={davBusy || !dav.url.trim()} onClick={() => void syncDav()}>
                  {davBusy ? t('waste.icsSubLoading') : t('frame.syncNowBtn')}
                </button>
              </Row>
            </>
          )}
        </div>
      </Group>
    </div>
  );
}

export function GamesSettingsPlugin() {
  const g = useGamesSettings();
  const records = useRecords();
  const [confirmResetRecords, setConfirmResetRecords] = useState(false);
  const hasRecords = Object.values(records).some((byPlayer) => Object.keys(byPlayer).length > 0);
  const hasLimits = g.dailyMinutes > 0 || g.from !== 0 || g.to !== 24;
  const [limitsOpen, setLimitsOpen] = useState(hasLimits);
  const showLimits = limitsOpen || hasLimits;
  const toggleLimits = (on: boolean) => {
    setLimitsOpen(on);
    if (on) {
      if (!hasLimits) updateGamesSettings(g.savedLimits ?? { dailyMinutes: 30 });
    } else {
      updateGamesSettings({
        savedLimits: hasLimits ? { dailyMinutes: g.dailyMinutes, from: g.from, to: g.to } : g.savedLimits,
        dailyMinutes: 0,
        from: 0,
        to: 24,
      });
    }
  };
  return (
    <div className="form">
      <Group title={t('settings.device.gamesTitle')} note={t('settings.device.gamesNote')}>
        <div className="set-card">
          <Row label={t('settings.device.gamesLimitEnable')} hint={t('settings.device.gamesLimitHint')}>
            <Switch checked={showLimits} onChange={toggleLimits} label={t('settings.device.gamesLimitEnable')} />
          </Row>
          {showLimits && (
            <>
              <Row label={t('settings.device.gamesMinutes')} hint={t('settings.device.gamesMinutesHint')}>
                <Stepper
                  value={g.dailyMinutes}
                  min={0}
                  max={240}
                  unit={t('common.minutesShort')}
                  onChange={(dailyMinutes) => updateGamesSettings({ dailyMinutes })}
                />
              </Row>
              <Row label={t('settings.device.gamesFrom')}>
                <Stepper
                  value={g.from}
                  min={0}
                  max={23}
                  unit={t('settings.device.oClock')}
                  onChange={(from) => updateGamesSettings({ from })}
                />
              </Row>
              <Row label={t('settings.device.gamesTo')} hint={t('settings.device.gamesHoursHint')}>
                <Stepper value={g.to} min={1} max={24} unit={t('settings.device.oClock')} onChange={(to) => updateGamesSettings({ to })} />
              </Row>
            </>
          )}
          {hasRecords && (
            <Row label={t('games.resetRecordsTitle')} hint={t('games.resetRecordsHint')}>
              <button type="button" className="btn danger" onClick={() => setConfirmResetRecords(true)}>
                {t('games.resetRecordsBtn')}
              </button>
            </Row>
          )}
        </div>
      </Group>
      {confirmResetRecords && (
        <ConfirmDialog
          title={t('games.resetRecordsTitle')}
          confirmLabel={t('games.resetRecordsBtn')}
          onConfirm={() => {
            resetGamesRecords();
            setConfirmResetRecords(false);
          }}
          onClose={() => setConfirmResetRecords(false)}
        >
          <p>{t('games.resetRecordsConfirm')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export function DeparturesSettingsPlugin() {
  const { commuteRoutesEnabled, setCommuteRoutesEnabled, trafficProvider, setTrafficProvider, mapStyle, setMapStyle, home, setHome } =
    useDeparturesStore();
  const [remove, setRemove] = useState(false);
  const { secrets, setSecrets } = useTrafficSecrets();
  const providers: readonly TrafficProvider[] = ['osrm', 'tomtom', 'google'];
  return (
    <div className="form">
      <Group title={t('departures.commuteToggleTitle')} note={t('departures.commuteToggleNote')}>
        <div className="set-card">
          <Row label={t('departures.commuteToggleLabel')} hint={t('departures.commuteToggleHint')}>
            <Switch checked={commuteRoutesEnabled} onChange={setCommuteRoutesEnabled} label={t('departures.commuteToggleLabel')} />
          </Row>
        </div>
      </Group>
      {commuteRoutesEnabled && (
        <>
          {home && (
            <Group title={t('departures.tabRoutes')} note={t('departures.homeHint')}>
              <div className="set-card">
                <Row label={t('departures.defaultStart', { name: home.name })}>
                  <button className="btn danger" onClick={() => setRemove(true)}>
                    {t('common.delete')}
                  </button>
                </Row>
              </div>
            </Group>
          )}
          {remove && home && (
            <ConfirmDialog
              title={t('departures.forgetHome')}
              confirmLabel={t('common.delete')}
              onConfirm={() => {
                setHome(undefined);
                setRemove(false);
              }}
              onClose={() => setRemove(false)}
            >
              <p>{t('departures.forgetHint', { name: home.name })}</p>
            </ConfirmDialog>
          )}
          <Group title={t('departures.trafficTitle')} note={t('departures.trafficIntro')}>
            <div className="set-card">
              <Row label={t('departures.trafficTitle')}>
                <OptionGroup
                  label={t('departures.trafficTitle')}
                  value={trafficProvider}
                  onChange={(p) => {
                    clearRoadCache();
                    setTrafficProvider(p);
                  }}
                  options={providers.map((p) => ({ value: p, label: t(`departures.providers.${p}.title`) }))}
                />
              </Row>
              {trafficProvider === 'tomtom' && (
                <Row label={t('departures.tomtomKeyLabel')} hint={t('departures.tomtomKeyHint')}>
                  <input
                    type="password"
                    aria-label={t('departures.tomtomKeyLabel')}
                    value={secrets.tomtomKey}
                    placeholder="TomTom API Key"
                    autoComplete="off"
                    onChange={(e) => {
                      clearRoadCache();
                      setSecrets({ ...secrets, tomtomKey: e.target.value.trim() });
                    }}
                  />
                </Row>
              )}
              {trafficProvider === 'google' && (
                <Row label={t('departures.googleKeyLabel')} hint={t('departures.googleKeyHint')}>
                  <input
                    type="password"
                    aria-label={t('departures.googleKeyLabel')}
                    value={secrets.googleKey}
                    placeholder="Google Routes API Key"
                    autoComplete="off"
                    onChange={(e) => {
                      clearRoadCache();
                      setSecrets({ ...secrets, googleKey: e.target.value.trim() });
                    }}
                  />
                </Row>
              )}
            </div>
          </Group>
          <Group title={t('departures.mapStyleTitle')} note={t('departures.mapStyleNote')}>
            <div className="set-card">
              <MapStylePicker value={mapStyle} onChange={setMapStyle} />
            </div>
          </Group>
        </>
      )}
    </div>
  );
}

export function FinanceSettingsPlugin() {
  const { settings, updateSettings, setFeatureEnabled, moveFeatureInOrder, moveFeatureToIndex } = useFinanceSettings();
  const allowanceEnabled = isFinanceFeatureEnabled(settings, 'allowance');
  const featureItems: FeatureOrderItem<FinanceFeatureId>[] = financeFeatureOrderOf(settings).map((id) => ({
    id,
    label: t(`finance.${id}`),
    hint: t(`finance.featureHints.${id}`),
    icon: id === 'expenses' ? '🧾' : '🪙',
    basic: isBasicFinanceFeature(id),
    enabled: isFinanceFeatureEnabled(settings, id),
  }));
  return (
    <div className="form">
      <Group title={t('settings.features.sectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList
          items={featureItems}
          ariaLabel={t('settings.features.sectionTitle')}
          onToggle={setFeatureEnabled}
          onMoveBy={moveFeatureInOrder}
          onMoveTo={moveFeatureToIndex}
        />
      </Group>
      {allowanceEnabled && (
        <>
          <MiniAppMembersPicker appId="finance" />
          <Group title={t('finance.settingsAllowanceTitle')}>
            <div className="set-card">
              <Row label={t('finance.settingsChoresEnabled')} hint={t('finance.settingsChoresEnabledHint')}>
                <Switch
                  checked={Boolean(settings.choresEnabled)}
                  onChange={(choresEnabled) => updateSettings({ choresEnabled })}
                  label={t('finance.settingsChoresEnabled')}
                />
              </Row>
              <Row label={t('finance.settingsShowInCalendar')} hint={t('finance.settingsShowInCalendarHint')}>
                <Switch
                  checked={settings.showInCalendar}
                  onChange={(showInCalendar) => updateSettings({ showInCalendar })}
                  label={t('finance.settingsShowInCalendar')}
                />
              </Row>
            </div>
          </Group>
        </>
      )}
    </div>
  );
}

export function AppsSettingsPlugin({
  onOpenVoiceSettings,
  onOpenSoundsSettings,
}: {
  onOpenVoiceSettings?: () => void;
  onOpenSoundsSettings?: () => void;
}) {
  const { settings, updateSettings } = useStore();
  const isPhone = useIsPhone();
  const appsSettings = useAppsSettings();
  const voice = useVoiceSettings();
  const voiceReady = isVoiceConfigured(voice);
  const [isHome, setIsHome] = useState<boolean | null>(null);
  const [isAssistant, setIsAssistant] = useState<boolean | null>(null);
  useEffect(() => {
    if (!capabilities.appLauncher) return;
    const check = () => {
      isDefaultLauncher()
        .then(setIsHome)
        .catch(() => {});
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

  if (!capabilities.appLauncher) return null;

  const viewItems: FeatureOrderItem<AppsViewMode>[] = appsViewOrderOf(appsSettings).map((id) => ({
    id,
    label: id === 'all' ? t('apps.tabAll') : t('apps.tabCategories'),
    hint: id === 'all' ? t('apps.viewHints.all') : t('apps.viewHints.categories'),
    icon: id === 'all' ? '📱' : '🗂️',
    basic: true,
    enabled: true,
  }));

  return (
    <div className="form">
      <Group title={t('apps.viewSectionTitle')} note={t('settings.features.orderNote')}>
        <FeatureOrderList<AppsViewMode>
          items={viewItems}
          ariaLabel={t('apps.viewSectionTitle')}
          onToggle={() => {}}
          onMoveBy={moveAppsViewInOrder}
          onMoveTo={moveAppsViewToIndex}
        />
        <div className="set-card">
          <Row label={t('apps.iconSizeTitle')} hint={t('apps.iconSizeHint')}>
            <OptionGroup<AppIconSize>
              label={t('apps.iconSizeTitle')}
              value={appIconSizeOf(appsSettings, isPhone)}
              options={[
                { value: 'small', label: t('apps.iconSizeSmall') },
                { value: 'normal', label: t('apps.iconSizeNormal') },
                { value: 'large', label: t('apps.iconSizeLarge') },
              ]}
              onChange={(iconSize) => updateAppsSettings({ iconSize })}
            />
          </Row>
        </div>
      </Group>
      <Group title={t('apps.integrationTitle')}>
        <div className="set-card">
          <Row label={t('apps.defaultLauncherTitle')} hint={isHome ? t('apps.isHomeHint') : t('apps.notHome')}>
            <button
              type="button"
              className={isHome ? 'btn' : 'btn primary'}
              onClick={() => void openAndroidSettings('home').catch(() => {})}
            >
              {isHome ? t('apps.changeHome') : t('apps.setHome')}
            </button>
          </Row>
          <Row
            label={t('apps.defaultAssistantTitle')}
            hint={voiceReady ? (isAssistant ? t('apps.isAssistantHint') : t('apps.notAssistant')) : t('apps.assistantNeedsVoice')}
          >
            {voiceReady ? (
              <button
                type="button"
                className={isAssistant ? 'btn' : 'btn primary'}
                onClick={() => void openAndroidSettings('assistant').catch(() => {})}
              >
                {isAssistant ? t('apps.changeAssistant') : t('apps.setAssistant')}
              </button>
            ) : (
              onOpenVoiceSettings && (
                <button type="button" className="btn" onClick={onOpenVoiceSettings}>
                  {t('apps.openVoiceSettings')}
                </button>
              )
            )}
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
      {capabilities.powerSaving && <PowerSavingGroup onOpenSoundsSettings={onOpenSoundsSettings} />}
      <div className="set-footer-actions">
        <button type="button" className="btn" onClick={() => void openAndroidSettings().catch(() => {})}>
          <GlyphIcon glyph="⚙" name="gear" />
          <span>{t('apps.openSystemSettings')}</span>
        </button>
      </div>
    </div>
  );
}

/** Android-only screen auto-sleep (timeout or room silence; display off or black dim overlay). */
function PowerSavingGroup({ onOpenSoundsSettings }: { onOpenSoundsSettings?: () => void }) {
  const p = usePowerSettings();
  const sounds = useSoundSettings();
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
    <>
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
                <OptionGroup
                  size="default"
                  className="reminder-leads"
                  label={t('settings.device.powerTrigger')}
                  value={p.trigger}
                  onChange={(trigger) => updatePowerSettings({ trigger })}
                  options={SLEEP_TRIGGERS.map((tr) => ({ value: tr, label: triggerLabel[tr] }))}
                />
              </Row>
              <Row label={t('settings.device.powerMethod')} hint={t('settings.device.powerMethodHint')}>
                <OptionGroup
                  size="default"
                  className="reminder-leads"
                  label={t('settings.device.powerMethod')}
                  value={p.method}
                  onChange={(method) => updatePowerSettings({ method })}
                  options={SLEEP_METHODS.map((m) => ({ value: m, label: methodLabel[m] }))}
                />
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
                    <OptionGroup
                      size="default"
                      className="reminder-leads"
                      label={t('settings.device.powerSensitivity')}
                      value={p.soundSensitivity}
                      onChange={(soundSensitivity) => updatePowerSettings({ soundSensitivity })}
                      options={SOUND_SENSITIVITIES.map((s) => ({ value: s, label: sensLabel[s] }))}
                    />
                  </Row>
                </>
              )}
            </>
          )}
        </div>
      </Group>
      <Group title={t('settings.device.powerQuietTitle')}>
        <div className="set-card">
          {sounds.quietEnabled ? (
            <Row label={t('settings.device.powerQuietSleep')} hint={t('settings.device.powerQuietSleepHint')}>
              <Switch
                checked={p.sleepInQuietHours}
                onChange={(sleepInQuietHours) => updatePowerSettings({ sleepInQuietHours })}
                label={t('settings.device.powerQuietSleep')}
              />
            </Row>
          ) : (
            <Row label={t('settings.device.powerQuietSleep')} hint={t('settings.device.powerQuietNeedsSetup')}>
              {onOpenSoundsSettings && (
                <button type="button" className="btn" onClick={onOpenSoundsSettings}>
                  {t('settings.device.powerQuietOpenSounds')}
                </button>
              )}
            </Row>
          )}
        </div>
      </Group>
    </>
  );
}

export function TimerSettingsPlugin() {
  useLanguage();
  const settings = useTimerSettings();
  return (
    <div className="form">
      <Group title={t('timer.settingsTitle')} note={t('timer.settingsNote')}>
        <div className="set-card">
          <Row label={t('timer.settingsDefaultCat')} hint={t('timer.settingsDefaultCatHint')}>
            <OptionGroup<TimerCategoryId>
              size="default"
              label={t('timer.settingsDefaultCat')}
              value={settings.defaultCategory}
              onChange={(defaultCategory) => updateTimerSettings({ defaultCategory })}
              options={TIMER_CATEGORIES.map((cat) => ({
                value: cat.id as TimerCategoryId,
                label: `${cat.icon} ${t(`timer.categories.${cat.id}`)}`,
              }))}
            />
          </Row>
          <Row label={t('timer.settingsAutoStart')} hint={t('timer.settingsAutoStartHint')}>
            <Switch
              checked={settings.autoStart}
              onChange={(v) => updateTimerSettings({ autoStart: v })}
              label={t('timer.settingsAutoStart')}
            />
          </Row>
          <Row label={t('timer.settingsAnnounce')} hint={t('timer.settingsAnnounceHint')}>
            <Switch
              checked={settings.announceOnFinish}
              onChange={(v) => updateTimerSettings({ announceOnFinish: v })}
              label={t('timer.settingsAnnounce')}
            />
          </Row>
        </div>
      </Group>
    </div>
  );
}

export function ExternalMiniAppSettingsPlugin({
  extId,
  onOpenExtSettings,
  onOpenWappPermissions,
}: {
  extId: string;
  onOpenExtSettings?: (extId: string) => void;
  onOpenWappPermissions?: (wappId: string) => void;
}) {
  const miniApps = useMiniApps();
  const lang = useLanguage();
  const app = miniApps.installed.find((m) => m.manifest.id === extId);
  if (!app) return null;
  const name = pickLocalized(app.manifest.name, app.manifest.id, lang);
  const desc = pickLocalized(app.manifest.description, '', lang);
  const missing = missingWappPermissions(app);
  return (
    <div className="form">
      <Group title={`${app.manifest.icon} ${name}`} note={desc || undefined}>
        <div className="set-card">
          <Row label={t('miniApps.appSettings')} hint={`v${app.manifest.version}`}>
            <button type="button" className="btn primary" onClick={() => onOpenExtSettings?.(extId)}>
              {t('miniApps.appSettings')}
            </button>
          </Row>
        </div>
      </Group>
      {missing.length > 0 && (
        <Group title={t('settings.miniApps.permissionsTitle')}>
          <div className="set-card">
            <div className="wapp-perm-notice" role="note">
              <strong>
                <span aria-hidden>⚠</span> {t('settings.miniApps.missingPermissions', { n: missing.length })}
              </strong>
              <p>{t('settings.miniApps.missingPermissionsNote')}</p>
              <ul>
                {missing.map((perm) => (
                  <li key={perm}>{t(`settings.miniApps.perm.${perm}`)}</li>
                ))}
              </ul>
              {onOpenWappPermissions && (
                <button type="button" className="btn primary" onClick={() => onOpenWappPermissions(extId)}>
                  {t('settings.miniApps.openStorePermissions')}
                </button>
              )}
            </div>
          </div>
        </Group>
      )}
    </div>
  );
}
