import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon, type IconName } from '../components/Icon';
import { MODULES, moduleOrderStore, moveModuleInOrder, moveModuleToIndex, type ModuleId } from '../components/ModuleNav';
import { updateGamesSettings, useGamesSettings } from '../games/store';
import { t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { pickLocalized, type MiniAppPermission } from '../modules/manifest';
import { canInstallWebWapp, installMiniAppPackage, uninstallMiniApp, useMiniApps, type InstalledMiniApp } from '../modules/miniAppsStore';
import { parseWappPackage, type ParsedWappPackage } from '../modules/package';
import {
  BUILTIN_MINI_APP_DEFS,
  CORE_MODULES_INFO_IDS,
  isAnyModuleEnabled,
  isMiniAppModuleId,
  setModuleEnabled,
  toMiniAppModuleId,
} from '../modules/registry';
import { useStore } from '../store';
import { isNative } from '../native/launcher';
import { MAX_WAPP_BYTES } from '../wapps/catalog';
import { WappInstallDialog } from '../wapps/WappInstallDialog';
import { Group, Switch } from './controls';

interface PendingInstall {
  pkg: ParsedWappPackage;
  existing?: InstalledMiniApp;
}

interface DragState {
  id: ModuleId;
  pointerId: number;
  startY: number;
  fromIdx: number;
  targetIdx: number;
  mids: number[];
  rowHeight: number;
  lastY: number;
}

/** Settings -> Mini-Apps: enable/disable & reorder modules via drag-and-drop, and install/remove `.wma` Mini-Apps. */
export function MiniAppsTab({ onOpenStore }: { onOpenStore: () => void }) {
  const { settings, updateSettings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const order = usePersisted(moduleOrderStore);
  const lang = useLanguage();
  const fileRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef(new Map<ModuleId, HTMLDivElement>());
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);

  const [pending, setPending] = useState<PendingInstall | null>(null);
  const [removing, setRemoving] = useState<InstalledMiniApp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragPreview, setDragPreview] = useState<{ id: ModuleId; fromIdx: number; targetIdx: number; rowHeight: number } | null>(null);

  const builtInMap = useMemo(() => new Map(BUILTIN_MINI_APP_DEFS.map((m) => [m.id, m])), []);
  const extMap = useMemo(() => new Map(miniApps.installed.map((m) => [toMiniAppModuleId(m.manifest.id), m])), [miniApps.installed]);

  // All sortable module IDs currently present on this device (built-in + installed external `.wma`)
  const allSortableIds = useMemo<ModuleId[]>(
    () => [
      ...new Set<ModuleId>([
        ...order.filter((id) => builtInMap.has(id as never) || extMap.has(id)),
        ...BUILTIN_MINI_APP_DEFS.map((m) => m.id),
        ...miniApps.installed.map((m) => toMiniAppModuleId(m.manifest.id)),
      ]),
    ],
    [order, builtInMap, extMap, miniApps.installed],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const clearDragTransforms = () => {
    for (const el of rowRefs.current.values()) el.style.transform = '';
  };

  const onDragStart = (id: ModuleId, idx: number) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || allSortableIds.length < 2) return;
    e.preventDefault();
    // Snapshot row midpoints once at drag start (never measure DOM during pointermove)
    const mids: number[] = [];
    let rowHeight = 62;
    for (let i = 0; i < allSortableIds.length; i++) {
      const r = rowRefs.current.get(allSortableIds[i])?.getBoundingClientRect();
      mids.push(r ? r.top + r.height / 2 : 0);
      if (allSortableIds[i] === id && r) rowHeight = r.height;
    }
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      fromIdx: idx,
      targetIdx: idx,
      mids,
      rowHeight,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    haptic('tap');
    setDragPreview({ id, fromIdx: idx, targetIdx: idx, rowHeight });
  };

  const onDragMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.lastY = e.clientY;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const cur = dragRef.current;
      if (!cur) return;
      const dy = cur.lastY - cur.startY;
      const rowEl = rowRefs.current.get(cur.id);
      if (rowEl) rowEl.style.transform = `translate3d(0, ${dy}px, 0) scale(1.015)`;

      const draggedCenter = cur.mids[cur.fromIdx] + dy;
      let nextIdx = cur.fromIdx;
      for (let i = 0; i < cur.mids.length; i++) {
        if (i < cur.fromIdx && draggedCenter < cur.mids[i]) {
          nextIdx = i;
          break;
        }
        if (i > cur.fromIdx && draggedCenter > cur.mids[i]) nextIdx = i;
      }
      if (nextIdx !== cur.targetIdx) {
        cur.targetIdx = nextIdx;
        haptic('tap');
        setDragPreview({ id: cur.id, fromIdx: cur.fromIdx, targetIdx: nextIdx, rowHeight: cur.rowHeight });
      }
    });
  };

  const finishDrag = (e: RPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragRef.current = null;
    clearDragTransforms();
    setDragPreview(null);
    if (commit && d.targetIdx !== d.fromIdx) {
      playSound('shopPop');
      moveModuleToIndex(d.id, d.targetIdx, allSortableIds);
    }
  };

  const onDragEnd = (e: RPointerEvent<HTMLButtonElement>) => finishDrag(e, true);
  const onDragCancel = (e: RPointerEvent<HTMLButtonElement>) => finishDrag(e, false);

  const handleFile = async (file: File | undefined) => {
    if (!file || isNative) return;
    setError(null);
    try {
      if (file.size > MAX_WAPP_BYTES) {
        setError(t('wappsStore.tooLarge'));
        return;
      }
      const buf = new Uint8Array(await file.arrayBuffer());
      const pkg = await parseWappPackage(buf);
      const existing = miniApps.installed.find((m) => m.manifest.id === pkg.manifest.id);
      if (!canInstallWebWapp(existing, pkg.manifest)) {
        setError(t('wappsStore.wrongSource'));
        return;
      }
      setPending({ pkg, existing });
    } catch {
      setError(t('settings.miniApps.invalidFile'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmInstall = async (permissions: MiniAppPermission[]) => {
    if (!pending) return;
    setBusy(true);
    try {
      await installMiniAppPackage(pending.pkg.manifest, pending.pkg.files, permissions);
      playSound('eventSaved');
      setPending(null);
    } catch {
      setError(t('settings.miniApps.installFailed'));
      setPending(null);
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
      <div className="miniapps-install-bar">
        <button className="btn primary" type="button" onClick={onOpenStore}>
          {t('wappsStore.title')}
        </button>
      </div>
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
        <div className={`set-card ${dragPreview ? 'miniapps-sorting' : ''}`}>
          {allSortableIds.map((id, idx) => {
            const isExt = isMiniAppModuleId(id);
            const builtIn = !isExt ? builtInMap.get(id) : undefined;
            const ext = isExt ? extMap.get(id) : undefined;
            if (!builtIn && !ext) return null;

            const active = isAnyModuleEnabled(id, settings.schoolEnabled, games.enabled, miniApps);
            const icon = ext ? ext.manifest.icon : builtIn!.icon;
            const name = ext ? pickLocalized(ext.manifest.name, ext.manifest.id, lang) : t(`nav.${builtIn!.id}`);
            const desc = ext
              ? pickLocalized(ext.manifest.description, '', lang)
              : builtIn && builtIn.id !== 'dashboard' && builtIn.id !== 'calendar'
                ? t(`settings.miniApps.descriptions.${builtIn.id}`)
                : '';
            const sub = ext
              ? `${ext.manifest.version}${ext.manifest.widget ? ` · ${t('settings.miniApps.hasWidget')}` : ''}`
              : builtIn!.widgets.length > 0
                ? t('settings.miniApps.widgetsCount', { n: builtIn!.widgets.length })
                : t('settings.miniApps.noWidgets');

            const isDragged = dragPreview?.id === id;
            let shiftY = 0;
            if (dragPreview && !isDragged) {
              if (dragPreview.fromIdx < dragPreview.targetIdx && idx > dragPreview.fromIdx && idx <= dragPreview.targetIdx) {
                shiftY = -dragPreview.rowHeight;
              } else if (dragPreview.fromIdx > dragPreview.targetIdx && idx >= dragPreview.targetIdx && idx < dragPreview.fromIdx) {
                shiftY = dragPreview.rowHeight;
              }
            }

            return (
              <div
                key={id}
                ref={(el) => {
                  if (el) rowRefs.current.set(id, el);
                  else rowRefs.current.delete(id);
                }}
                className={`set-row miniapp-row ${active ? 'active' : ''} ${isDragged ? 'dragging' : ''}`}
                style={!isDragged && shiftY !== 0 ? { transform: `translate3d(0, ${shiftY}px, 0)` } : undefined}
              >
                <div className="miniapp-row-main">
                  <button
                    type="button"
                    className="miniapp-drag-handle"
                    aria-label={`${name}: ${t('settings.miniApps.dragHint')}`}
                    title={t('settings.miniApps.dragHint')}
                    onPointerDown={onDragStart(id, idx)}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={onDragCancel}
                    onLostPointerCapture={onDragCancel}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp' && idx > 0) {
                        e.preventDefault();
                        playSound('shopPop');
                        moveModuleInOrder(id, -1, allSortableIds);
                      } else if (e.key === 'ArrowDown' && idx < allSortableIds.length - 1) {
                        e.preventDefault();
                        playSound('shopPop');
                        moveModuleInOrder(id, 1, allSortableIds);
                      }
                    }}
                  >
                    <svg viewBox="0 0 16 20" width="14" height="18" aria-hidden>
                      <circle cx="5" cy="4" r="1.5" />
                      <circle cx="11" cy="4" r="1.5" />
                      <circle cx="5" cy="10" r="1.5" />
                      <circle cx="11" cy="10" r="1.5" />
                      <circle cx="5" cy="16" r="1.5" />
                      <circle cx="11" cy="16" r="1.5" />
                    </svg>
                  </button>
                  <span className="miniapp-row-icon" aria-hidden>
                    {ext ? icon : <GlyphIcon glyph={icon} name={builtIn!.id as IconName} />}
                  </span>
                  <div className="set-row-label miniapp-row-body">
                    <div className="miniapp-row-head">
                      <strong className="miniapp-row-title">{name}</strong>
                      {ext && <small className="miniapp-badge">.wapp</small>}
                      <small className="miniapp-meta-pill">{sub}</small>
                    </div>
                    {desc && <p className="miniapp-row-desc">{desc}</p>}
                  </div>
                </div>
                <div className="set-row-ctrl">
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

      {!isNative && (
        <Group title={t('settings.miniApps.installTitle')} note={t('settings.miniApps.installNote')}>
          <div className="miniapps-install-bar">
            <input
              ref={fileRef}
              type="file"
              accept=".wapp,.zip,application/zip"
              className="visually-hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
              + {t('settings.miniApps.addButton')}
            </button>
          </div>
          {error && <p className="miniapps-error">{error}</p>}
        </Group>
      )}

      {pending && (
        <WappInstallDialog
          manifest={pending.pkg.manifest}
          initialPermissions={pending.existing?.grantedPermissions}
          action={t(pending.existing ? 'settings.miniApps.updateButton' : 'settings.miniApps.installButton')}
          busy={busy}
          onConfirm={(permissions) => void confirmInstall(permissions)}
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
