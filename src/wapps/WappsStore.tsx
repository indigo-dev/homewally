import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs } from '../components/ViewTabs';
import { moduleOrderStore, type ModuleId } from '../components/ModuleNav';
import { t, useLanguage } from '../i18n';
import { dashboardLayout, pagesOf, removeWidget } from '../lib/dashboard';
import { usePersisted } from '../lib/persisted';
import { publicDemo } from '../lib/publicDemo';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { installBundledWapp, updateBundledWappPermissions } from '../modules/miniAppsStore';
import { isMiniAppModuleId } from '../modules/registry';
import { capabilities } from '../native/platform';
import type { UiStyle } from '../types';
import { demoTarget } from './builtInCatalog';
import { wappStoreUrl } from './catalog';
import { DesignBrowse } from './DesignBrowse';
import { DesignDetail } from './DesignDetail';
import { activateDesign, isDesignStyleId, readDesignEntries, uninstallDesign, useInstalledDesigns } from './designs';
import { readWappEntries, type WappModuleId } from './entries';
import { storeCatalog } from './discovery';
import { hasTile, isOnOverview, putOnOverview } from './homeTile';
import { isWappRequired, setBuiltInWappInstalled, useInstalledWapps } from './lifecycle';
import { moveIn } from './moveIn';
import { TryWapp } from './TryWapp';
import { WappInstallDialog } from './WappInstallDialog';
import { WappUninstallDialog } from './WappUninstallDialog';
import { StoreBrowse } from './StoreBrowse';
import { WappDetail } from './WappDetail';
import './wapps-store.css';

export interface StoreControls {
  backRef: RefObject<(() => boolean) | null>;
  onClose: () => void;
  onManage: () => void;
  onManageDesigns: () => void;
  /** The store steps aside and the own overview tries designs on. */
  onFitDesign: (id: UiStyle) => void;
}

export type StoreSection = 'wapps' | 'designs';
type StoreTab = 'discover' | 'mine' | 'designs';

interface AppActions extends StoreControls {
  installed: ReadonlySet<WappModuleId>;
  order: readonly ModuleId[];
  permissions: (id: string) => MiniAppPermission[] | undefined;
  open: (id: ModuleId) => void;
  installedDesigns: ReadonlySet<UiStyle>;
  activeStyle: UiStyle;
}

export interface WappStoreTarget {
  section?: StoreSection;
  id?: string;
  openPermissions?: boolean;
  nonce: number;
}

export function AppWappsStore({
  onOpenModule,
  target,
  ...controls
}: StoreControls & { onOpenModule: (id: ModuleId) => void; target?: WappStoreTarget }) {
  const { installed, packages } = useInstalledWapps();
  const { installed: installedDesigns, activeStyle } = useInstalledDesigns();
  const order = usePersisted(moduleOrderStore);
  const close = useModalClose(controls.onClose);
  return (
    <WappsStore
      key={target?.nonce}
      target={target}
      app={{
        ...controls,
        onClose: close,
        order,
        installed,
        permissions: (id) => packages.find(({ manifest, enabled }) => enabled && manifest.id === id)?.grantedPermissions,
        open: onOpenModule,
        installedDesigns,
        activeStyle,
      }}
    />
  );
}

type Feedback =
  | 'installSuccess'
  | 'installFailed'
  | 'uninstallSuccess'
  | 'permissionsSaved'
  | 'permissionsFailed'
  | 'designActivated'
  | 'onOverview'
  | 'designUninstallSuccess';

function parseExternalPage(page?: string): { section: StoreSection; wappId?: string; designId?: UiStyle } {
  if (!page) return { section: 'wapps' };
  if (page === 'designs') return { section: 'designs' };
  if (page.startsWith('designs/')) {
    const id = page.slice('designs/'.length);
    return { section: 'designs', designId: isDesignStyleId(id) ? id : undefined };
  }
  return { section: 'wapps', wappId: page };
}

export function WappsStore({ page, app, target }: { page?: string; app?: AppActions; target?: WappStoreTarget }) {
  const lang = useLanguage();
  const external = !app;
  const initialRoute = useMemo(() => {
    if (target) {
      if (target.section === 'designs') {
        return {
          section: 'designs' as StoreSection,
          wappId: undefined,
          designId: target.id && isDesignStyleId(target.id) ? target.id : undefined,
        };
      }
      return { section: 'wapps' as StoreSection, wappId: target.id, designId: undefined };
    }
    return parseExternalPage(page);
  }, [page, target]);

  const [tab, setTab] = useState<StoreTab>(initialRoute.section === 'designs' ? 'designs' : 'discover');
  const section: StoreSection = tab === 'designs' ? 'designs' : 'wapps';
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | undefined>(initialRoute.wappId);
  const [selectedDesignId, setSelectedDesignId] = useState<UiStyle | undefined>(initialRoute.designId);
  const missingDesign = external && page?.startsWith('designs/') && !selectedDesignId;

  const entries = useMemo(() => storeCatalog(readWappEntries(lang), external, capabilities.appLauncher), [lang, external]);
  const designEntries = useMemo(() => readDesignEntries(lang), [lang]);

  const detail = section === 'wapps' ? entries.find((e) => e.id === selectedId) : undefined;
  const designDetail = section === 'designs' ? designEntries.find((e) => e.id === selectedDesignId) : undefined;
  const inDetail = Boolean(selectedId || selectedDesignId || missingDesign);

  const installed = !!detail && !!app?.installed.has(detail.module);
  const tryModule = app && detail && !detail.pack && !installed && !publicDemo ? demoTarget(detail.id) : undefined;
  const designInstalled = !!designDetail && !!app?.installedDesigns.has(designDetail.id);
  const designActive = !!designDetail && app?.activeStyle === designDetail.id;

  const [pending, setPending] = useState<'install' | 'permissions' | null>(
    target?.openPermissions && installed && detail?.pack ? 'permissions' : null,
  );
  const [removing, setRemoving] = useState(false);
  const [removingDesign, setRemovingDesign] = useState(false);
  const [trying, setTrying] = useState(false);
  const [movedIn, setMovedIn] = useState(false);
  const [tileId, setTileId] = useState<string>();
  const pages = pagesOf(usePersisted(dashboardLayout));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const appBaseRef = useRef<string>(document.baseURI);
  const root = useRef<HTMLElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const attach = useCallback((el: HTMLElement | null) => {
    root.current = el;
    setDialog(el?.closest('dialog') ?? null);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(undefined), feedback.endsWith('Failed') || feedback === 'onOverview' ? 5000 : 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  // Keep the catalogue mounted behind the detail so the vertical position and every independent shelf survive.
  useLayoutEffect(() => {
    if (external) return;
    if (selectedId || selectedDesignId) backButton.current?.focus({ preventScroll: true });
    else if (origin.current) {
      const fallback = root.current?.querySelector<HTMLElement>('.ws-head-tabs [aria-selected=true]');
      (origin.current.isConnected ? origin.current : fallback)?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [selectedId, selectedDesignId, external]);

  useLayoutEffect(() => {
    if (feedback === 'uninstallSuccess' || feedback === 'designUninstallSuccess') {
      root.current?.querySelector<HTMLButtonElement>('.wapps-store-detail .wapp-action--accent')?.focus({ preventScroll: true });
    }
  }, [feedback]);

  const closeDetail = () => {
    setSelectedId(undefined);
    setSelectedDesignId(undefined);
    setMovedIn(false);
    setTileId(undefined);
  };

  const switchTab = (next: StoreTab) => {
    if (next === tab || busy) return;
    setTab(next);
    setQuery('');
    setSelectedId(undefined);
    setSelectedDesignId(undefined);
    setRemoving(false);
    setRemovingDesign(false);
    setFeedback(undefined);
    if (external) {
      // Pin <base href> to the resolved app root so changing path depth (/wapps/ <-> /wapps/designs/)
      // does not shift relative asset and link resolution.
      const baseEl = document.querySelector('base');
      if (baseEl) baseEl.href = appBaseRef.current;
      const nextUrl = next === 'designs' ? wappStoreUrl('designs/', appBaseRef.current).href : wappStoreUrl('', appBaseRef.current).href;
      try {
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // ignore history errors on restricted origins
      }
    }
  };

  const back = () => {
    if (busy) return true;
    if (trying) setTrying(false);
    else if (pending) setPending(null);
    else if (removing) setRemoving(false);
    else if (removingDesign) setRemovingDesign(false);
    else if (selectedId) {
      setFeedback(undefined);
      closeDetail();
    } else if (selectedDesignId) {
      setFeedback(undefined);
      closeDetail();
    } else return false;
    return true;
  };
  useImperativeHandle(app?.backRef, () => back);

  async function perform(work: () => void | Promise<unknown>, success: Feedback) {
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await work();
      setPending(null);
      if (success === 'installSuccess' && detail) {
        // The Wapp is installed already. The flight only shows where it lives now.
        const cover = root.current?.querySelector<HTMLImageElement>('img.wapps-store-cover') ?? null;
        await moveIn(dialog, cover, detail.module, () => playSound('eventSaved'));
        setMovedIn(true);
      } else {
        playSound('eventSaved');
        setFeedback(success);
      }
    } catch {
      setFeedback(success === 'permissionsSaved' ? 'permissionsFailed' : 'installFailed');
    } finally {
      setBusy(false);
    }
  }

  const keep = () => {
    if (!detail || !app || busy) return;
    setTrying(false);
    if (detail.pack) {
      setPending('install');
      return;
    }
    const mod = detail.module;
    if (!isMiniAppModuleId(mod)) void perform(() => setBuiltInWappInstalled(mod, true), 'installSuccess');
  };

  const addTile = () => {
    if (!detail) return;
    const id = putOnOverview(detail);
    if (!id) return;
    setTileId(id);
    playSound('eventSaved');
    setFeedback('onOverview');
  };

  const handleActivateDesign = () => {
    if (!designDetail || !app) return;
    activateDesign(designDetail.id);
    playSound('eventSaved');
    setFeedback('designActivated');
  };

  const handleUninstallDesign = () => {
    if (!designDetail || !app || designDetail.core) return;
    uninstallDesign(designDetail.id);
    playSound('shopPop');
    setFeedback('designUninstallSuccess');
  };

  const publicBackHref = section === 'designs' ? wappStoreUrl('designs/').href : wappStoreUrl().href;
  const backLabel = (
    <>
      <GlyphIcon glyph="‹" name="back" />
      {t('common.back')}
    </>
  );

  return (
    <section ref={attach} className="wapps-store" aria-label={t('wappsStore.title')}>
      <header className={`wapp-store-modal-head ${inDetail ? 'is-detail' : ''}`}>
        <div className="ws-head-start">
          {inDetail ? (
            app ? (
              <button className="ws-text wapps-store-back" ref={backButton} onClick={back} disabled={busy}>
                {backLabel}
              </button>
            ) : (
              <a className="ws-text wapps-store-back" href={publicBackHref}>
                {backLabel}
              </a>
            )
          ) : null}
          {external && !inDetail && (
            <a className="wapps-store-home" href={new URL('./', document.baseURI).href}>
              <img src={new URL('./icon.svg', document.baseURI).href} alt="" width="31" height="31" />
              <span>{t('wappsStore.title')}</span>
            </a>
          )}
          {!external && !inDetail && (
            <h2>
              <GlyphIcon glyph="🛍️" name="wappStore" />
              <span>{t('wappsStore.title')}</span>
            </h2>
          )}
        </div>

        {!inDetail && (
          <div className="ws-head-tabs">
            <ViewTabs<StoreTab>
              ariaLabel={t('wappsStore.sectionsLabel')}
              value={tab}
              onChange={switchTab}
              options={[
                { id: 'discover', label: t(app ? 'wappsStore.discover' : 'wappsStore.sections.wapps') },
                ...(app ? [{ id: 'mine' as const, label: t('wappsStore.mine') }] : []),
                { id: 'designs', label: t('wappsStore.sections.designs') },
              ]}
            />
          </div>
        )}

        <div className="ws-head-end">
          {!inDetail && section === 'wapps' && (
            <label className="wapps-store-search" data-filled={!!query}>
              <GlyphIcon glyph="⌕" name="wappSearch" />
              <input
                className="wapp-store-input"
                type="search"
                aria-label={t('wappsStore.search')}
                placeholder={t('wappsStore.searchHint')}
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
              />
            </label>
          )}
          {app && (
            <button className="ws-circle" disabled={busy} onClick={app.onClose} aria-label={t('common.close')}>
              <GlyphIcon glyph="×" name="wappClose" />
            </button>
          )}
        </div>
      </header>

      {section === 'wapps' && (!external || !selectedId) && (
        <StoreBrowse
          entries={entries}
          installed={app?.installed}
          order={app?.order}
          onManage={app?.onManage}
          mine={tab === 'mine'}
          query={query}
          onReset={() => setQuery('')}
          onDiscover={() => switchTab('discover')}
          concealed={!!selectedId}
          onPick={(id, button) => {
            origin.current = button;
            setSelectedId(id);
          }}
          onTry={(id, button) => {
            origin.current = button;
            setSelectedId(id);
            setTrying(true);
          }}
        />
      )}

      {section === 'designs' && (!external || !inDetail) && (
        <DesignBrowse
          entries={designEntries}
          installed={app?.installedDesigns}
          activeStyle={app?.activeStyle}
          onManage={app?.onManageDesigns}
          onFit={app && (() => app.onFitDesign(app.activeStyle))}
          concealed={!!selectedDesignId}
          onPick={(id, button) => {
            origin.current = button;
            setSelectedDesignId(id);
          }}
        />
      )}

      {section === 'wapps' &&
        selectedId &&
        (detail ? (
          <WappDetail
            key={detail.id}
            entry={detail}
            available={!!app}
            installed={installed && !(busy && pending !== 'permissions')}
            required={isWappRequired(detail.module)}
            busy={busy}
            movedIn={movedIn}
            tile={!installed || !hasTile(detail) ? undefined : isOnOverview(detail, pages) ? 'there' : 'offer'}
            onInstall={keep}
            onOpen={() => app?.open(detail.module)}
            onTry={tryModule && (() => setTrying(true))}
            onTile={addTile}
            onPermissions={() => setPending('permissions')}
            onUninstall={() => setRemoving(true)}
          />
        ) : (
          <p className="wapps-store-empty">{t('wappsStore.missing')}</p>
        ))}

      {section === 'designs' &&
        (selectedDesignId || missingDesign) &&
        (designDetail ? (
          <DesignDetail
            key={designDetail.id}
            entry={designDetail}
            available={!!app}
            installed={designInstalled}
            active={designActive}
            onActivate={handleActivateDesign}
            onFit={() => app?.onFitDesign(designDetail.id)}
            onCustomize={app?.onManageDesigns}
            onUninstall={() => setRemovingDesign(true)}
          />
        ) : (
          <p className="wapps-store-empty">{t('wappsStore.missingDesign')}</p>
        ))}

      {trying && detail && tryModule && <TryWapp entry={detail} module={tryModule} onKeep={keep} onBack={() => setTrying(false)} />}

      {pending && detail?.pack && (
        <WappInstallDialog
          error={feedback === 'permissionsFailed' || feedback === 'installFailed' ? t(`wappsStore.${feedback}`) : undefined}
          manifest={detail.pack.manifest}
          initialPermissions={app?.permissions(detail.id)}
          editPermissions={pending === 'permissions'}
          busy={busy}
          onConfirm={(perms) => {
            if (pending === 'permissions') void perform(() => updateBundledWappPermissions(detail.id, perms), 'permissionsSaved');
            else void perform(() => installBundledWapp(detail.id, perms), 'installSuccess');
          }}
          onClose={() => {
            if (!busy) {
              setPending(null);
              setFeedback(undefined);
            }
          }}
        />
      )}
      {removing && detail && (
        <WappUninstallDialog
          entry={detail}
          onClose={() => setRemoving(false)}
          onUninstalled={() => {
            setRemoving(false);
            setMovedIn(false);
            setFeedback('uninstallSuccess');
          }}
        />
      )}
      {removingDesign && designDetail && (
        <ConfirmDialog
          title={t('wappsStore.uninstallDesignTitle', { name: designDetail.name })}
          confirmLabel={t('wappsStore.uninstall')}
          onConfirm={() => {
            setRemovingDesign(false);
            handleUninstallDesign();
          }}
          onClose={() => setRemovingDesign(false)}
        >
          <p>{t(designActive ? 'wappsStore.uninstallActiveDesignBody' : 'wappsStore.uninstallDesignBody', { name: designDetail.name })}</p>
        </ConfirmDialog>
      )}
      {feedback && !pending && (
        <OverlayToast
          portalTarget={dialog}
          tone={feedback === 'installFailed' ? 'danger' : 'ok'}
          onClose={() => setFeedback(undefined)}
          action={
            feedback === 'onOverview' &&
            tileId && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  removeWidget(tileId);
                  setTileId(undefined);
                  setFeedback(undefined);
                }}
              >
                {t('common.undo')}
              </button>
            )
          }
        >
          {t(`wappsStore.${feedback}`, { name: detail?.name ?? '' })}
        </OverlayToast>
      )}
    </section>
  );
}
