import { useState } from 'react';
import { Modal, useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { pickLocalized, type MiniAppManifest, type MiniAppPermission } from '../modules/manifest';
import './wapps-store.css';

export function WappInstallDialog({
  error,
  manifest,
  initialPermissions = [],
  editPermissions,
  busy,
  onConfirm,
  onClose,
}: {
  error?: string;
  manifest: MiniAppManifest;
  initialPermissions?: MiniAppPermission[];
  editPermissions: boolean;
  busy: boolean;
  onConfirm: (permissions: MiniAppPermission[]) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      onClose={onClose}
      label={t(editPermissions ? 'wappsStore.managePermissions' : 'wappsStore.installDialogTitle')}
      dismissible={!busy}
    >
      <PermissionForm
        error={error}
        installing={busy && !editPermissions}
        manifest={manifest}
        initialPermissions={initialPermissions}
        action={t(editPermissions ? 'common.save' : 'wappsStore.install')}
        busy={busy}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    </Modal>
  );
}

function PermissionForm({
  error,
  installing,
  manifest,
  initialPermissions,
  action,
  busy,
  onConfirm,
  onClose,
}: {
  error?: string;
  installing: boolean;
  manifest: MiniAppManifest;
  initialPermissions: MiniAppPermission[];
  action: string;
  busy: boolean;
  onConfirm: (permissions: MiniAppPermission[]) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const [permissions, setPermissions] = useState(initialPermissions);
  const close = useModalClose(onClose);
  return (
    <div className="modal miniapp-install-modal">
      {error && (
        <OverlayToast portalTarget={dialog} tone="danger">
          {error}
        </OverlayToast>
      )}
      <div className="miniapp-install-head">
        <span className="miniapp-install-icon" aria-hidden>
          {manifest.icon}
        </span>
        <div>
          <h3>{pickLocalized(manifest.name, manifest.id, lang)}</h3>
          <small className="muted">
            {manifest.author ? `${manifest.author} · ` : ''}v{manifest.version}
          </small>
        </div>
      </div>
      <p className="miniapp-install-desc">{pickLocalized(manifest.description, '', lang)}</p>
      <div className="miniapp-perms-box">
        <strong>{t('settings.miniApps.permissionsTitle')}</strong>
        <ul className="wapp-permission-list">
          {manifest.permissions.map((permission) => {
            const label = t(`settings.miniApps.perm.${permission}`);
            const hosts = permission === 'network' && manifest.allowedHosts.length > 0 ? manifest.allowedHosts.join(', ') : null;
            return (
              <li key={permission}>
                {permission === 'storage' ? (
                  <div className="wapp-permission-row">
                    <span className="wapp-permission-copy">
                      <span>{label}</span>
                    </span>
                    <span className="wapp-permission-badge">{t('settings.miniApps.permRequired')}</span>
                  </div>
                ) : (
                  <label className="wapp-permission-row wapp-permission-row--toggle">
                    <span className="wapp-permission-copy">
                      <span>{label}</span>
                      {hosts && <small className="muted">{hosts}</small>}
                    </span>
                    <span className="switch">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={permissions.includes(permission)}
                        disabled={busy}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setPermissions((current) =>
                            checked
                              ? current.includes(permission)
                                ? current
                                : [...current, permission]
                              : current.filter((value) => value !== permission),
                          );
                        }}
                      />
                      <span className="switch-track" aria-hidden />
                    </span>
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <small className="muted">{t('settings.miniApps.sandboxNote')}</small>
      </div>
      <div
        className="modal-actions"
        ref={(el) => {
          if (el) setDialog(el.closest('dialog'));
        }}
      >
        <button type="button" className="wapp-action" onClick={close} disabled={busy}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          aria-busy={installing}
          className="wapp-action wapp-action--accent"
          onClick={() => onConfirm(permissions)}
          disabled={busy}
        >
          {installing ? t('wappsStore.installing') : busy ? t('common.loading') : action}
        </button>
      </div>
    </div>
  );
}
