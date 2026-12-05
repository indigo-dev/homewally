import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  getApps,
  isDefaultLauncher,
  launchApp,
  onAppsChanged,
  openAndroidSettings,
  openAppInfo,
  uninstallApp,
  type InstalledApp,
} from '../native/launcher';
import { addAppTile } from '../lib/dashboard';
import { useTapOrLongPress } from '../lib/hooks';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { groupAppsByCategory } from './categories';
import { DeviceInfoModal } from './DeviceInfoModal';
import './apps.css';
import { t, locale } from '../i18n';

type AppsViewMode = 'all' | 'categories';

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
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<AppsViewMode>('all');
  const [isHome, setIsHome] = useState(true);
  const [menuApp, setMenuApp] = useState<InstalledApp | null>(null);
  const [showDeviceInfo, setShowDeviceInfo] = useState(false);

  const load = useCallback(() => {
    getApps()
      .then((list) => {
        setApps(list);
        setError('');
      })
      .catch(() => setError(t('apps.loadFailed')));
    isDefaultLauncher()
      .then(setIsHome)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const off = onAppsChanged(load);
    // back from the Android settings (home app chosen?): check again
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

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

  return (
    <div className="view apps-view">
      {!isHome && (
        <div className="apps-banner">
          <span>{t('apps.notHome')}</span>
          <button className="btn primary" onClick={() => openAndroidSettings('home')}>
            {t('apps.setHome')}
          </button>
        </div>
      )}
      <div className="apps-bar">
        <div className="apps-bar-left">
          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'all'}
              className={viewMode === 'all' ? 'active' : ''}
              onClick={() => setViewMode('all')}
            >
              {t('apps.tabAll')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'categories'}
              className={viewMode === 'categories' ? 'active' : ''}
              onClick={() => setViewMode('categories')}
            >
              {t('apps.tabCategories')}
            </button>
          </div>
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

      {notice && (
        <div className="apps-notice" role="status">
          {notice}
        </div>
      )}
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
            <section key={meta.id} className="apps-cat-section" style={{ '--cat-c': meta.color } as CSSProperties}>
              <header className="apps-cat-head">
                <span className="apps-cat-orb" aria-hidden>
                  {meta.icon}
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
