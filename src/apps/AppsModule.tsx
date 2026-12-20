import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getApps,
  invalidateAppsCache,
  isDefaultAssistant,
  isDefaultLauncher,
  launchApp,
  onAppsChanged,
  openAndroidSettings,
  openAppInfo,
  uninstallApp,
  type InstalledApp,
} from '../native/launcher';
import { isVoiceConfigured, useVoiceSettings } from '../voice/settings';
import { addAppTile } from '../lib/dashboard';
import { useTapOrLongPress } from '../lib/hooks';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs } from '../components/ViewTabs';
import {
  appsViewOrderOf,
  groupAppsByCategory,
  updateAppsSettings,
  useAppsSettings,
  type AppCategoryId,
  type AppsViewMode,
} from './categories';
import { DeviceInfoModal } from './DeviceInfoModal';
import './apps.css';
import { t, locale } from '../i18n';

function CategoryIcon({ id }: { id: AppCategoryId }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {id === 'media' && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M10 9.5l5 2.5-5 2.5z" fill="currentColor" stroke="none" />
        </>
      )}
      {id === 'communication' && <path d="M21 11.5a8.5 8.5 0 01-12.3 7.6L4 20l1.1-4.2A8.5 8.5 0 1121 11.5z" />}
      {id === 'productivity' && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8.5 12l2.3 2.3L15.8 9.5" />
        </>
      )}
      {id === 'navigation' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M15.5 8.5l-2.2 5.3-5.3 2.2 2.2-5.3z" />
        </>
      )}
      {id === 'games' && (
        <>
          <rect x="3" y="7" width="18" height="10" rx="4" />
          <path d="M8 10v4M6 12h4" />
          <circle cx="15.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="17.5" cy="13" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
      {id === 'tools' && (
        <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3-3a5.5 5.5 0 01-7.4 7.4l-6.6 6.6a2 2 0 01-2.8-2.8l6.6-6.6a5.5 5.5 0 017.4-7.4z" />
      )}
      {id === 'more' && (
        <>
          <rect x="4" y="4" width="7" height="7" rx="1.8" />
          <rect x="13" y="4" width="7" height="7" rx="1.8" />
          <rect x="4" y="13" width="7" height="7" rx="1.8" />
          <rect x="13" y="13" width="7" height="7" rx="1.8" />
        </>
      )}
    </svg>
  );
}

function AppTile({ app, onLaunch, onMenu }: { app: InstalledApp; onLaunch: () => void; onMenu: () => void }) {
  const press = useTapOrLongPress(onLaunch, onMenu);
  return (
    <button className="app-tile" {...press}>
      {app.icon ? (
        <img className="app-icon" src={app.icon} alt="" draggable={false} />
      ) : (
        <span className="app-icon app-icon-letter" aria-hidden>
          {app.label.slice(0, 1)}
        </span>
      )}
      <span className="app-label">{app.label}</span>
    </button>
  );
}

/**
 * Module "Android" (only in the Android app): all installed apps (flat or grouped by category),
 * centered search bar, quick Device Info dialog, and direct Android system settings.
 */
export function AppsModule() {
  const appsSettings = useAppsSettings();
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<AppsViewMode>(() => appsSettings.defaultView);
  const [seenDefaultView, setSeenDefaultView] = useState<AppsViewMode>(() => appsSettings.defaultView);
  if (seenDefaultView !== appsSettings.defaultView) {
    setSeenDefaultView(appsSettings.defaultView);
    setViewMode(appsSettings.defaultView);
  }
  const voice = useVoiceSettings();
  const voiceReady = isVoiceConfigured(voice);
  const [isHome, setIsHome] = useState(true);
  const [isAssistant, setIsAssistant] = useState(true);
  const [menuApp, setMenuApp] = useState<InstalledApp | null>(null);
  const [showDeviceInfo, setShowDeviceInfo] = useState(false);

  const checkSystemRoles = useCallback(() => {
    isDefaultLauncher()
      .then(setIsHome)
      .catch(() => {});
    isDefaultAssistant()
      .then(setIsAssistant)
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    getApps()
      .then((list) => {
        setApps(list);
        setError('');
      })
      .catch(() => setError(t('apps.loadFailed')));
    checkSystemRoles();
  }, [checkSystemRoles]);

  useEffect(() => {
    load();
    const off = onAppsChanged(() => {
      invalidateAppsCache();
      load();
    });
    // back from Android settings (home app or assistant chosen?): re-check system roles
    const onVis = () => document.visibilityState === 'visible' && checkSystemRoles();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', checkSystemRoles);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', checkSystemRoles);
    };
  }, [load, checkSystemRoles]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 2800);
    return () => window.clearTimeout(id);
  }, [notice]);

  const q = query.trim().toLocaleLowerCase(locale());
  const shown = useMemo(() => (apps ?? []).filter((a) => !q || a.label.toLocaleLowerCase(locale()).includes(q)), [apps, q]);
  const grouped = useMemo(() => (viewMode === 'categories' ? groupAppsByCategory(shown) : []), [viewMode, shown]);

  const addToDashboard = (app: InstalledApp) => {
    addAppTile(app);
    setMenuApp(null);
    setNotice(t('apps.addedToDashboard', { name: app.label }));
  };

  const showInfo = (app: InstalledApp) => {
    setMenuApp(null);
    openAppInfo(app.packageName).catch(() => setError(t('apps.infoFailed', { name: app.label })));
  };

  const uninstall = (app: InstalledApp) => {
    setMenuApp(null);
    uninstallApp(app.packageName).catch(() => setError(t('apps.uninstallFailed', { name: app.label })));
  };

  const showLauncherNotice = !isHome && !appsSettings.dismissedLauncherHint;
  const showAssistantNotice = voiceReady && !isAssistant && !appsSettings.dismissedAssistantHint;

  return (
    <div className="view apps-view">
      {(showLauncherNotice || showAssistantNotice) && (
        <div className="apps-banners">
          {showLauncherNotice && (
            <div className="apps-banner">
              <span>{t('apps.notHome')}</span>
              <div className="apps-banner-actions">
                <button type="button" className="btn primary" onClick={() => void openAndroidSettings('home').catch(() => {})}>
                  {t('apps.setHome')}
                </button>
                <button
                  type="button"
                  className="icon-btn apps-banner-close"
                  aria-label={t('common.close')}
                  title={t('common.close')}
                  onClick={() => updateAppsSettings({ dismissedLauncherHint: true })}
                >
                  ✕
                </button>
              </div>
            </div>
          )}
          {showAssistantNotice && (
            <div className="apps-banner">
              <span>{t('apps.notAssistant')}</span>
              <div className="apps-banner-actions">
                <button type="button" className="btn primary" onClick={() => void openAndroidSettings('assistant').catch(() => {})}>
                  {t('apps.setAssistant')}
                </button>
                <button
                  type="button"
                  className="icon-btn apps-banner-close"
                  aria-label={t('common.close')}
                  title={t('common.close')}
                  onClick={() => updateAppsSettings({ dismissedAssistantHint: true })}
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="apps-bar">
        <div className="apps-bar-left">
          <ViewTabs<AppsViewMode>
            options={appsViewOrderOf(appsSettings).map((id) => ({
              id,
              label: id === 'all' ? t('apps.tabAll') : t('apps.tabCategories'),
            }))}
            value={viewMode}
            ariaLabel={t('apps.viewSectionTitle')}
            onChange={setViewMode}
          />
        </div>

        <div className="apps-bar-center">
          <div className="apps-search-box">
            <span className="apps-search-icon" aria-hidden>
              🔍
            </span>
            <input
              type="search"
              value={query}
              placeholder={t('apps.search')}
              onChange={(e) => setQuery(e.target.value)}
              enterKeyHint="search"
            />
            {query && (
              <button type="button" className="apps-search-clear" onClick={() => setQuery('')} aria-label={t('common.close')}>
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="apps-bar-right">
          <button type="button" className="btn apps-settings-btn" onClick={() => setShowDeviceInfo(true)}>
            <span aria-hidden>📱</span>
            <span>{t('apps.deviceBtn')}</span>
          </button>
          <button type="button" className="btn apps-settings-btn" onClick={() => openAndroidSettings()}>
            <GlyphIcon glyph="⚙" name="gear" />
            <span>{t('apps.systemSettings')}</span>
          </button>
        </div>
      </div>

      {notice && <OverlayToast tone="info">{notice}</OverlayToast>}

      <div className="apps-scroll">
        {error && <p className="empty">{error}</p>}
        {!error && apps === null && <div className="module-loading" aria-busy="true" />}
        {!error && apps !== null && shown.length === 0 && <p className="empty">{t('apps.none')}</p>}

        {viewMode === 'all' ? (
          <div className="apps-grid">
            {shown.map((app) => (
              <AppTile
                key={`${app.packageName}/${app.activity}`}
                app={app}
                onLaunch={() => launchApp(app).catch(() => setError(t('apps.startFailed', { name: app.label })))}
                onMenu={() => setMenuApp(app)}
              />
            ))}
          </div>
        ) : (
          <div className="apps-cat-list">
            {grouped.map(({ meta, apps: catApps }) => (
              <section key={meta.id} className="apps-cat-section">
                <header className="apps-cat-head">
                  <span className="apps-cat-icon" aria-hidden>
                    <CategoryIcon id={meta.id} />
                  </span>
                  <h3>{t(`apps.categories.${meta.id}`)}</h3>
                  <span className="apps-cat-count">{catApps.length}</span>
                </header>
                <div className="apps-grid">
                  {catApps.map((app) => (
                    <AppTile
                      key={`${app.packageName}/${app.activity}`}
                      app={app}
                      onLaunch={() => launchApp(app).catch(() => setError(t('apps.startFailed', { name: app.label })))}
                      onMenu={() => setMenuApp(app)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {showDeviceInfo && <DeviceInfoModal appCount={apps?.length ?? 0} onClose={() => setShowDeviceInfo(false)} />}

      {menuApp && (
        <Modal onClose={() => setMenuApp(null)} label={menuApp.label}>
          <div className="modal app-menu">
            <div className="app-menu-head">
              {menuApp.icon ? (
                <img className="app-menu-icon" src={menuApp.icon} alt="" draggable={false} />
              ) : (
                <span className="app-menu-icon app-icon-letter" aria-hidden>
                  {menuApp.label.slice(0, 1)}
                </span>
              )}
              <div className="app-menu-meta">
                <h2>{menuApp.label}</h2>
                <span className="app-menu-pkg">{menuApp.packageName}</span>
              </div>
              <button className="icon-btn" onClick={() => setMenuApp(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="app-menu-actions">
              <button className="btn" onClick={() => addToDashboard(menuApp)}>
                {t('apps.addToDashboard')}
              </button>
              <button className="btn" onClick={() => showInfo(menuApp)}>
                {t('apps.appInfo')}
              </button>
              {!menuApp.system && (
                <button className="btn danger" onClick={() => uninstall(menuApp)}>
                  {t('apps.uninstall')}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
