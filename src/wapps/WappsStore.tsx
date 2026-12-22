import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { moduleOrderStore, type ModuleId } from '../components/ModuleNav';
import { t, useLanguage } from '../i18n';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { installBundledWapp, updateBundledWappPermissions } from '../modules/miniAppsStore';
import { isMiniAppModuleId } from '../modules/registry';
import { capabilities } from '../native/platform';
import { wappStoreUrl } from './catalog';
import { readWappEntries, type WappModuleId } from './entries';
import { storeCatalog } from './discovery';
import { isWappRequired, setBuiltInWappInstalled, useInstalledWapps } from './lifecycle';
import { WappInstallDialog } from './WappInstallDialog';
import { WappUninstallDialog } from './WappUninstallDialog';
import { StoreBrowse } from './StoreBrowse';
import { WappDetail } from './WappDetail';
import type { StoreControls } from './WappsStoreModal';
import './wapps-store.css';

interface AppActions extends StoreControls {
  installed: ReadonlySet<WappModuleId>;
  order: readonly ModuleId[];
  permissions: (id: string) => MiniAppPermission[] | undefined;
  open: (id: ModuleId) => void;
}

export interface WappStoreTarget {
  id: string;
  openPermissions?: boolean;
  nonce: number;
}

export function AppWappsStore({
  onOpenModule,
  target,
  ...controls
}: StoreControls & { onOpenModule: (id: ModuleId) => void; target?: WappStoreTarget }) {
  const { installed, packages } = useInstalledWapps();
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
      }}
    />
  );
}

type Feedback = 'installSuccess' | 'installFailed' | 'uninstallSuccess' | 'permissionsSaved' | 'permissionsFailed';

export function WappsStore({ page, app, target }: { page?: string; app?: AppActions; target?: WappStoreTarget }) {
  const lang = useLanguage();
  const external = !app;
  const entries = useMemo(() => storeCatalog(readWappEntries(lang), external, capabilities.appLauncher), [lang, external]);
  const [selectedId, setSelectedId] = useState(target?.id || page || undefined);
  const detail = entries.find((e) => e.id === selectedId);
  const installed = !!detail && !!app?.installed.has(detail.module);
  const [pending, setPending] = useState<'install' | 'permissions' | null>(
    target?.openPermissions && installed && detail?.pack ? 'permissions' : null,
  );
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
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
    if (selectedId) backButton.current?.focus({ preventScroll: true });
    else if (origin.current) {
      const fallback = root.current?.querySelector<HTMLElement>('.wapp-status-filter [aria-pressed=true]');
      (origin.current.isConnected ? origin.current : fallback)?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [selectedId, external]);

  useLayoutEffect(() => {
    if (feedback === 'uninstallSuccess') {
      root.current?.querySelector<HTMLButtonElement>('.wapps-store-detail .wapp-action--accent')?.focus({ preventScroll: true });
    }
  }, [feedback]);

  const back = () => {
    if (busy) return true;
    if (pending) setPending(null);
    else if (removing) setRemoving(false);
    else if (selectedId) {
      setFeedback(undefined);
      setSelectedId(undefined);
    } else return false;
    return true;
  };
  useImperativeHandle(app?.backRef, () => back);

  async function perform(work: () => void | Promise<unknown>, success: Feedback) {
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const animate = success === 'installSuccess' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  const publicRoot = wappStoreUrl().href;
  const backLabel = (
    <>
      <GlyphIcon glyph="‹" name="back" />
      {t('common.back')}
    </>
  );
  return (
    <section ref={attach} className="wapps-store" aria-label={t('wappsStore.title')}>
      <header className="wapp-store-modal-head">
        {selectedId ? (
          app ? (
            <button className="ws-text wapps-store-back" ref={backButton} onClick={back} disabled={busy}>
              {backLabel}
            </button>
          ) : (
            <a className="ws-text wapps-store-back" href={publicRoot}>
              {backLabel}
            </a>
          )
        ) : null}
        {external && (
          <a className="wapps-store-home" href={new URL('./', document.baseURI).href}>
            <img src={new URL('./icon.svg', document.baseURI).href} alt="" width="31" height="31" />
            HomeWally
          </a>
        )}
        <h2>
          {!external && !selectedId && <GlyphIcon glyph="🛍️" name="wappStore" />}
          {t('wappsStore.title')}
        </h2>
        {app && (
          <button className="ws-circle" disabled={busy} onClick={app.onClose} aria-label={t('common.close')}>
            <GlyphIcon glyph="×" name="wappClose" />
          </button>
        )}
      </header>
      {(!external || !selectedId) && (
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
      {selectedId &&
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
      {feedback && !pending && (
        <OverlayToast portalTarget={dialog} tone={feedback === 'installFailed' ? 'danger' : 'ok'} onClose={() => setFeedback(undefined)}>
          {t(`wappsStore.${feedback}`)}
        </OverlayToast>
      )}
    </section>
  );
}
