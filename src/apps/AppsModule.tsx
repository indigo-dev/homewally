import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getApps,
  invalidateAppsCache,
  launchApp,
  onAppsChanged,
  openAndroidSettings,
  openAppInfo,
  uninstallApp,
  type InstalledApp,
} from '../native/launcher';
import { addAppTile } from '../lib/dashboard';
import { useIsPhone, useSessionScroll, useSessionState, useSessionTab, useTapOrLongPress } from '../lib/hooks';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { appIconSizeOf, appsViewOrderOf, groupAppsByCategory, useAppsSettings, type AppCategoryId, type AppsViewMode } from './categories';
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
 * on-demand search toggle, direct Device Info dialog & Android system settings in the top header.
 */
export function AppsModule({ backRef, onSettings }: { backRef?: React.RefObject<(() => boolean) | null>; onSettings: () => void }) {
  const [failure, setFailure] = useState('');
  const isPhone = useIsPhone();
  const appsSettings = useAppsSettings();
  const iconSize = appIconSizeOf(appsSettings, isPhone);
  const gridSizeClass = iconSize === 'small' ? 'compact' : iconSize === 'large' ? 'large' : '';
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchOpen, setSearchOpen] = useSessionState('apps:searchOpen', false);
  const [query, setQuery] = useSessionState('apps:query', '');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useSessionTab<AppsViewMode>('apps', appsSettings.defaultView);
  const scrollRef = useSessionScroll<HTMLDivElement>(`apps:scroll:${viewMode}`);
  const [menuApp, setMenuApp] = useState<InstalledApp | null>(null);
  const [showDeviceInfo, setShowDeviceInfo] = useState(false);
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);
  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => {
      if (menuApp) setMenuApp(null);
      else if (showDeviceInfo) setShowDeviceInfo(false);
      else if (query) setQuery('');
      else if (searchOpen) setSearchOpen(false);
      else return false;
      return true;
    };
    return () => {
      backRef.current = null;
    };
  }, [backRef, menuApp, showDeviceInfo, query, searchOpen, setQuery, setSearchOpen]);
  useEffect(() => {
    if (!failure) return;
    const timer = window.setTimeout(() => setFailure(''), 4000);
    return () => window.clearTimeout(timer);
  }, [failure]);
  const openSystemSettings = () => {
    openAndroidSettings().catch(() => setFailure(t('apps.settingsFailed')));
  };
  const activate = (app: InstalledApp) => {
    launchApp(app).catch(() => setFailure(t('apps.startFailed', { name: app.label })));
  };

  const load = useCallback(() => {
    getApps()
      .then((list) => {
        setApps(list);
        setError('');
      })
      .catch(() => setError(t('apps.loadFailed')));
  }, []);

  useEffect(() => {
    load();
    const off = onAppsChanged(() => {
      invalidateAppsCache();
      load();
    });
    return () => {
      off();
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
    openAppInfo(app.packageName).catch(() => setFailure(t('apps.infoFailed', { name: app.label })));
  };

  const uninstall = (app: InstalledApp) => {
    setMenuApp(null);
    uninstallApp(app.packageName).catch(() => setFailure(t('apps.uninstallFailed', { name: app.label })));
  };

  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

  const headerActions = (
    <>
      <button
        type="button"
        className="btn apps-head-btn"
        onClick={() => setShowDeviceInfo(true)}
        aria-label={t('apps.device.title')}
        title={t('apps.device.title')}
      >
        <GlyphIcon glyph="📱" name="device" />
        <span>{t('apps.deviceBtn')}</span>
      </button>
      <button
        type="button"
        className="btn apps-head-btn apps-head-system"
        onClick={openSystemSettings}
        aria-label={t('apps.openSystemSettings')}
        title={t('apps.openSystemSettings')}
      >
        <GlyphIcon glyph="⚙" name="gear" />
        <span className="apps-head-system-label">{t('apps.systemSettings')}</span>
      </button>
    </>
  );

  return (
    <>
      <ModuleHeader title={t('titles.apps')} actions={headerActions} onSettings={onSettings} />
      <WappToolbar<AppsViewMode>
        tabs={appsViewOrderOf(appsSettings).map((id) => ({
          id,
          label: id === 'all' ? t('apps.tabAll') : t('apps.tabCategories'),
        }))}
        value={viewMode}
        ariaLabel={t('apps.viewSectionTitle')}
        onChange={setViewMode}
        secondary={
          <button
            type="button"
            className={`icon-btn apps-search-toggle ${searchOpen ? 'on' : ''}`}
            aria-expanded={searchOpen}
            aria-label={searchOpen ? t('apps.closeSearch') : t('apps.search')}
            title={searchOpen ? t('apps.closeSearch') : t('apps.search')}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          >
            <GlyphIcon glyph="🔍" name="wappSearch" />
          </button>
        }
      />
      <div className="apps-mod">
        {searchOpen && (
          <div className="apps-search-row">
            <div className="apps-search-box">
              <span className="apps-search-icon" aria-hidden>
                <GlyphIcon glyph="🔍" name="wappSearch" />
              </span>
              <input
                ref={searchInputRef}
                type="search"
                aria-label={t('apps.search')}
                value={query}
                placeholder={t('apps.search')}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') closeSearch();
                }}
                enterKeyHint="search"
              />
              <button
                type="button"
                className="apps-search-clear"
                onClick={() => {
                  if (query) {
                    setQuery('');
                    searchInputRef.current?.focus();
                  } else {
                    setSearchOpen(false);
                  }
                }}
                aria-label={query ? t('common.close') : t('apps.closeSearch')}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {failure ? (
          <OverlayToast tone="danger" onClose={() => setFailure('')}>
            {failure}
          </OverlayToast>
        ) : (
          notice && <OverlayToast tone="info">{notice}</OverlayToast>
        )}

        <div className="apps-scroll" ref={scrollRef}>
          {error && (
            <p className="empty">
              {error}{' '}
              <button
                className="btn"
                onClick={() => {
                  invalidateAppsCache();
                  load();
                }}
              >
                {t('common.retry')}
              </button>
            </p>
          )}
          {!error && apps === null && <div className="module-loading" aria-busy="true" />}
          {!error && apps !== null && shown.length === 0 && <p className="empty">{t('apps.none')}</p>}

          {viewMode === 'all' ? (
            <div className={`apps-grid ${gridSizeClass}`}>
              {shown.map((app) => (
                <AppTile
                  key={`${app.packageName}/${app.activity}`}
                  app={app}
                  onLaunch={() => activate(app)}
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
                  <div className={`apps-grid ${gridSizeClass}`}>
                    {catApps.map((app) => (
                      <AppTile
                        key={`${app.packageName}/${app.activity}`}
                        app={app}
                        onLaunch={() => activate(app)}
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
    </>
  );
}
