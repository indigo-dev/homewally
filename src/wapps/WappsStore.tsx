import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs } from '../components/ViewTabs';
import { moduleOrderStore, type ModuleId } from '../components/ModuleNav';
import { t, useLanguage } from '../i18n';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { installBundledWapp, updateBundledWappPermissions } from '../modules/miniAppsStore';
import { isMiniAppModuleId } from '../modules/registry';
import { capabilities } from '../native/platform';
import type { UiStyle } from '../types';
import { wappStoreUrl } from './catalog';
import { DesignBrowse } from './DesignBrowse';
import { DesignDetail } from './DesignDetail';
import { activateDesign, installDesign, isDesignStyleId, readDesignEntries, uninstallDesign, useInstalledDesigns } from './designs';
import { readWappEntries, type WappModuleId } from './entries';
import { storeCatalog } from './discovery';
import { isWappRequired, setBuiltInWappInstalled, useInstalledWapps } from './lifecycle';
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
}

export type StoreSection = 'wapps' | 'designs';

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
  | 'designInstallSuccess'
  | 'designActivated'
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

  const [section, setSection] = useState<StoreSection>(initialRoute.section);
  const [selectedId, setSelectedId] = useState<string | undefined>(initialRoute.wappId);
  const [selectedDesignId, setSelectedDesignId] = useState<UiStyle | undefined>(initialRoute.designId);
  const missingDesign = external && page?.startsWith('designs/') && !selectedDesignId;

  const entries = useMemo(() => storeCatalog(readWappEntries(lang), external, capabilities.appLauncher), [lang, external]);
  const designEntries = useMemo(() => readDesignEntries(lang), [lang]);

  const detail = section === 'wapps' ? entries.find((e) => e.id === selectedId) : undefined;
  const designDetail = section === 'designs' ? designEntries.find((e) => e.id === selectedDesignId) : undefined;
  const inDetail = Boolean(selectedId || selectedDesignId || missingDesign);

  const installed = !!detail && !!app?.installed.has(detail.module);
  const designInstalled = !!designDetail && !!app?.installedDesigns.has(designDetail.id);
  const designActive = !!designDetail && app?.activeStyle === designDetail.id;

  const [pending, setPending] = useState<'install' | 'permissions' | null>(
    target?.openPermissions && installed && detail?.pack ? 'permissions' : null,
  );
  const [removing, setRemoving] = useState(false);
  const [removingDesign, setRemovingDesign] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  useEffect(() => {
    if (!previewStyle) return;
    const prev = document.documentElement.getAttribute('data-style');
    document.documentElement.setAttribute('data-style', previewStyle);
    return () => {
      if (prev) document.documentElement.setAttribute('data-style', prev);
      else document.documentElement.removeAttribute('data-style');
    };
  }, [previewStyle]);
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
    const timer = window.setTimeout(() => setFeedback(undefined), feedback.endsWith('Failed') ? 5000 : 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  // Keep the catalogue mounted behind the detail so the vertical position and every independent shelf survive.
  useLayoutEffect(() => {
    if (external) return;
    if (selectedId || selectedDesignId) backButton.current?.focus({ preventScroll: true });
    else if (origin.current) {
      const fallback = root.current?.querySelector<HTMLElement>('.wapp-status-filter [aria-pressed=true]');
      (origin.current.isConnected ? origin.current : fallback)?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [selectedId, selectedDesignId, external]);

  useLayoutEffect(() => {
    if (feedback === 'uninstallSuccess' || feedback === 'designUninstallSuccess') {
      root.current?.querySelector<HTMLButtonElement>('.wapps-store-detail .wapp-action--accent')?.focus({ preventScroll: true });
    }
  }, [feedback]);

  const switchSection = (next: StoreSection) => {
    if (next === section || busy) return;
    setSection(next);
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
    if (pending) setPending(null);
    else if (removing) setRemoving(false);
    else if (removingDesign) setRemovingDesign(false);
    else if (selectedId) {
      setFeedback(undefined);
      setSelectedId(undefined);
    } else if (selectedDesignId) {
      setFeedback(undefined);
      setSelectedDesignId(undefined);
    } else return false;
    return true;
  };
  useImperativeHandle(app?.backRef, () => back);

  async function perform(work: () => void | Promise<unknown>, success: Feedback) {
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const isInstall = success === 'installSuccess' || success === 'designInstallSuccess';
      const animate = isInstall && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      await Promise.all([work(), animate && new Promise((resolve) => window.setTimeout(resolve, 850))]);
      setPending(null);
      playSound('eventSaved');
      setFeedback(success);
    } catch {
      setFeedback(success === 'permissionsSaved' ? 'permissionsFailed' : 'installFailed');
    } finally {
      setBusy(false);
    }
  }

  const action = () => {
    if (!detail || !app || busy) return;
    if (installed) {
      app.open(detail.module);
      return;
    }
    if (detail.pack) {
      setPending('install');
      return;
    }
    const mod = detail.module;
    if (!isMiniAppModuleId(mod)) void perform(() => setBuiltInWappInstalled(mod, true), 'installSuccess');
  };

  const handleInstallDesign = () => {
    if (!designDetail || !app || busy || designInstalled) return;
    void perform(() => installDesign(designDetail.id), 'designInstallSuccess');
  };

  const handleActivateDesign = () => {
    if (!designDetail || !app || busy || !designInstalled) return;
    activateDesign(designDetail.id);
    playSound('eventSaved');
    setFeedback('designActivated');
  };

  const handleUninstallDesign = () => {
    if (!designDetail || !app || busy || designDetail.core) return;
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
          {(!external || inDetail) && (
            <h2>
              {!external && !inDetail && <GlyphIcon glyph="🛍️" name="wappStore" />}
              {t('wappsStore.title')}
            </h2>
          )}
        </div>

        {!inDetail && (
          <div className="ws-head-tabs">
            <ViewTabs<StoreSection>
              ariaLabel={t('wappsStore.sectionsLabel')}
              value={section}
              onChange={switchSection}
              options={[
                { id: 'wapps', label: t('wappsStore.sections.wapps') },
                { id: 'designs', label: t('wappsStore.sections.designs') },
              ]}
            />
          </div>
        )}

        <div className="ws-head-end">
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
          concealed={!!selectedId}
          onPick={(id, button) => {
            origin.current = button;
            setSelectedId(id);
          }}
        />
      )}

      {section === 'designs' && (!external || !inDetail) && (
        <DesignBrowse
          entries={designEntries}
          installed={app?.installedDesigns}
          activeStyle={app?.activeStyle}
          onManage={app?.onManageDesigns}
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
            onAction={action}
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
            installed={designInstalled && !busy}
            active={designActive}
            previewing={previewStyle === designDetail.id}
            busy={busy}
            onInstall={() => {
              setPreviewStyle(null);
              handleInstallDesign();
            }}
            onActivate={() => {
              setPreviewStyle(null);
              handleActivateDesign();
            }}
            onPreview={() => setPreviewStyle((cur) => (cur === designDetail.id ? null : designDetail.id))}
            onCustomize={app?.onManageDesigns}
            onUninstall={() => setRemovingDesign(true)}
          />
        ) : (
          <p className="wapps-store-empty">{t('wappsStore.missingDesign')}</p>
        ))}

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
      {previewStyle && designDetail && (
        <OverlayToast
          portalTarget={dialog}
          tone="info"
          action={
            <div style={{ display: 'inline-flex', gap: 10 }}>
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPreviewStyle(null);
                  if (!designInstalled) handleInstallDesign();
                  else handleActivateDesign();
                }}
              >
                {t('wappsStore.applyPreviewDesign')}
              </button>
              <button type="button" className="link" onClick={() => setPreviewStyle(null)}>
                {t('common.back')}
              </button>
            </div>
          }
        >
          {t('wappsStore.previewDesignBanner', { name: designDetail.name })}
        </OverlayToast>
      )}
      {feedback && !pending && (
        <OverlayToast portalTarget={dialog} tone={feedback === 'installFailed' ? 'danger' : 'ok'} onClose={() => setFeedback(undefined)}>
          {t(`wappsStore.${feedback}`)}
        </OverlayToast>
      )}
    </section>
  );
}
