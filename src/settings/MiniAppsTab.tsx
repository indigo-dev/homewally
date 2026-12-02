import { useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { MODULES, moduleOrderStore, moveModuleInOrder, type ModuleId } from '../components/ModuleNav';
import { updateGamesSettings, useGamesSettings } from '../games/store';
import { t, useLanguage } from '../i18n';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { pickLocalized, type MiniAppManifest } from '../modules/manifest';
import { installMiniAppPackage, uninstallMiniApp, useMiniApps, type InstalledMiniApp } from '../modules/miniAppsStore';
import { parseWmaPackage, type ParsedWmaPackage } from '../modules/package';
import {
  BUILTIN_MINI_APP_DEFS,
  CORE_MODULES_INFO_IDS,
  isAnyModuleEnabled,
  isMiniAppModuleId,
  setModuleEnabled,
  toMiniAppModuleId,
} from '../modules/registry';
import { useStore } from '../store';
import { Group, Switch } from './controls';

interface PendingInstall {
  pkg: ParsedWmaPackage;
  replacing: boolean;
}

/** Settings -> Mini-Apps: enable/disable & reorder modules, and install/remove external `.wma` Mini-Apps. */
export function MiniAppsTab() {
  const { settings, updateSettings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const order = usePersisted(moduleOrderStore);
  const lang = useLanguage();
  const fileRef = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<PendingInstall | null>(null);
  const [removing, setRemoving] = useState<InstalledMiniApp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const builtInMap = new Map(BUILTIN_MINI_APP_DEFS.map((m) => [m.id, m]));
  const extMap = new Map(miniApps.installed.map((m) => [toMiniAppModuleId(m.manifest.id), m]));

  // All sortable module IDs currently present on this device (built-in + installed external `.wma`)
  const allSortableIds: ModuleId[] = [
    ...new Set<ModuleId>([
      ...order.filter((id) => builtInMap.has(id as never) || extMap.has(id)),
      ...BUILTIN_MINI_APP_DEFS.map((m) => m.id),
      ...miniApps.installed.map((m) => toMiniAppModuleId(m.manifest.id)),
    ]),
  ];

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const pkg = await parseWmaPackage(buf);
      const replacing = miniApps.installed.some((m) => m.manifest.id === pkg.manifest.id);
      setPending({ pkg, replacing });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.miniApps.invalidFile'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmInstall = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await installMiniAppPackage(pending.pkg.manifest, pending.pkg.files, pending.pkg.manifest.permissions);
      playSound('eventSaved');
      setPending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.miniApps.installFailed'));
    } finally {
      setBusy(false);
    }
  };

  const confirmUninstall = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await uninstallMiniApp(removing.manifest.id);
      playSound('shopPop');
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="form">
      <Group title={t('settings.miniApps.coreTitle')} note={t('settings.miniApps.coreNote')}>
        <div className="miniapps-core-pills">
          {CORE_MODULES_INFO_IDS.map((id) => {
            const mod = MODULES.find((m) => m.id === id);
            return (
              <span key={id} className="miniapps-core-pill">
                <span aria-hidden>{mod?.icon}</span>
                <strong>{mod?.label}</strong>
                <small className="muted">{t('settings.miniApps.coreBadge')}</small>
              </span>
            );
          })}
        </div>
      </Group>

      <Group title={t('settings.miniApps.activeTitle')} note={t('settings.miniApps.activeNote')}>
        <div className="set-card">
          {allSortableIds.map((id, idx) => {
            const isExt = isMiniAppModuleId(id);
            const builtIn = !isExt ? builtInMap.get(id) : undefined;
            const ext = isExt ? extMap.get(id) : undefined;
            if (!builtIn && !ext) return null;

            const active = isAnyModuleEnabled(id, settings.schoolEnabled, games.enabled, miniApps);
            const icon = ext ? ext.manifest.icon : builtIn!.icon;
            const name = ext ? pickLocalized(ext.manifest.name, ext.manifest.id, lang) : t(`nav.${builtIn!.id}`);
            const sub = ext
              ? `${ext.manifest.version}${ext.manifest.widget ? ` · ${t('settings.miniApps.hasWidget')}` : ''}`
              : builtIn!.widgets.length > 0
                ? t('settings.miniApps.widgetsCount', { n: builtIn!.widgets.length })
                : t('settings.miniApps.noWidgets');

            return (
              <div key={id} className="set-row miniapp-row">
                <div className="miniapp-row-main">
                  <span className="miniapp-row-icon" aria-hidden>
                    {icon}
                  </span>
                  <div className="set-row-label">
                    <span>
                      {name} {ext && <small className="miniapp-badge">.wma</small>}
                    </span>
                    <small>{sub}</small>
                  </div>
                </div>
                <div className="set-row-ctrl">
                  <button
                    type="button"
                    className="btn miniapp-icon-btn"
                    disabled={idx === 0}
                    aria-label={t('settings.miniApps.moveUp')}
                    title={t('settings.miniApps.moveUp')}
                    onClick={() => {
                      playSound('shopPop');
                      moveModuleInOrder(id, -1, allSortableIds);
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn miniapp-icon-btn"
                    disabled={idx === allSortableIds.length - 1}
                    aria-label={t('settings.miniApps.moveDown')}
                    title={t('settings.miniApps.moveDown')}
                    onClick={() => {
                      playSound('shopPop');
                      moveModuleInOrder(id, 1, allSortableIds);
                    }}
                  >
                    ↓
                  </button>
                  {ext && (
                    <button
                      type="button"
                      className="btn miniapp-icon-btn danger-text"
                      aria-label={t('settings.miniApps.remove')}
                      title={t('settings.miniApps.remove')}
                      onClick={() => setRemoving(ext)}
                    >
                      ✕
                    </button>
                  )}
                  <Switch
                    checked={active}
                    label={name}
                    onChange={(on) => {
                      playSound('shopPop');
                      setModuleEnabled(id, on, {
                        setSchool: (v) => updateSettings({ schoolEnabled: v }),
                        setGames: (v) => updateGamesSettings({ enabled: v }),
                      });
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Group>

      <Group title={t('settings.miniApps.installTitle')} note={t('settings.miniApps.installNote')}>
        <div className="miniapps-install-bar">
          <input
            ref={fileRef}
            type="file"
            accept=".wma,.zip,application/zip"
            className="visually-hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
            + {t('settings.miniApps.addButton')}
          </button>
        </div>
        {error && <p className="miniapps-error">{error}</p>}
      </Group>

      {pending && (
        <InstallConfirmModal
          manifest={pending.pkg.manifest}
          replacing={pending.replacing}
          busy={busy}
          onConfirm={() => void confirmInstall()}
          onClose={() => !busy && setPending(null)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title={t('settings.miniApps.removeTitle', { name: pickLocalized(removing.manifest.name, removing.manifest.id, lang) })}
          confirmLabel={t('settings.miniApps.removeConfirm')}
          busy={busy}
          onConfirm={() => void confirmUninstall()}
          onClose={() => setRemoving(null)}
        >
          <p>{t('settings.miniApps.removeNote')}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function InstallConfirmModal({
  manifest,
  replacing,
  busy,
  onConfirm,
  onClose,
}: {
  manifest: MiniAppManifest;
  replacing: boolean;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const title = pickLocalized(manifest.name, manifest.id, lang);
  const desc = pickLocalized(manifest.description, '', lang);
  return (
    <Modal onClose={onClose} label={t('settings.miniApps.installDialogTitle')} dismissible={!busy}>
      <div className="modal miniapp-install-modal">
        <div className="miniapp-install-head">
          <span className="miniapp-install-icon" aria-hidden>
            {manifest.icon}
          </span>
          <div>
            <h3>{title}</h3>
            <small className="muted">
              {manifest.id} · v{manifest.version}
              {manifest.author ? ` · ${manifest.author}` : ''}
            </small>
          </div>
        </div>
        {desc && <p className="miniapp-install-desc">{desc}</p>}
        {replacing && <p className="miniapp-install-warn">{t('settings.miniApps.replacingHint')}</p>}
        <div className="miniapp-perms-box">
          <strong>{t('settings.miniApps.permissionsTitle')}</strong>
          <ul>
            {manifest.permissions.map((perm) => (
              <li key={perm}>
                <span>{t(`settings.miniApps.perm.${perm}`)}</span>
                {perm === 'network' && manifest.allowedHosts.length > 0 && (
                  <small className="muted"> ({manifest.allowedHosts.join(', ')})</small>
                )}
              </li>
            ))}
          </ul>
          <small className="muted">{t('settings.miniApps.sandboxNote')}</small>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={onConfirm} disabled={busy}>
            {replacing ? t('settings.miniApps.updateButton') : t('settings.miniApps.installButton')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
