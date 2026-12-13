import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RowPointerEvent } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { moduleOrderStore, moveModuleInOrder, moveModuleToIndex, type ModuleId } from '../components/ModuleNav';
import { locale, t, useLanguage } from '../i18n';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { missingWappPermissions } from '../modules/miniAppsStore';
import { wappStoreUrl } from '../wapps/catalog';
import { installedWappsInOrder, readWappEntries, type StoreEntry } from '../wapps/entries';
import { isWappRequired, useInstalledWapps } from '../wapps/lifecycle';
import { WappUninstallDialog } from '../wapps/WappUninstallDialog';
import './miniapps-tab.css';

interface DragState {
  id: ModuleId;
  pointerId: number;
  startY: number;
  lastY: number;
  from: number;
  target: number;
  midpoints: number[];
  rowStep: number;
  scroller: HTMLElement | null;
  scrollStart: number;
  edgeTop: number;
  edgeBottom: number;
}

export function MiniAppsTab({ onBrowse, onOpenPermissions }: { onBrowse: () => void; onOpenPermissions: (wappId: string) => void }) {
  const { installed, packages } = useInstalledWapps();
  const order = usePersisted(moduleOrderStore);
  const lang = useLanguage();
  const catalog = useMemo(() => readWappEntries(lang), [lang]);
  const entries = useMemo(() => installedWappsInOrder(catalog, installed, order), [catalog, installed, order]);
  const ids = useMemo(() => entries.map(({ module }) => module), [entries]);
  const missingById = useMemo(() => {
    const map = new Map<string, MiniAppPermission[]>();
    for (const pkg of packages) {
      if (!pkg.enabled) continue;
      const missing = missingWappPermissions(pkg);
      if (missing.length > 0) map.set(pkg.manifest.id, missing);
    }
    return map;
  }, [packages]);
  const rowRefs = useRef(new Map<ModuleId, HTMLLIElement>());
  const heading = useRef<HTMLHeadingElement>(null);
  const drag = useRef<DragState | null>(null);
  const frame = useRef<number | null>(null);
  const [shifting, setShifting] = useState<{ id: ModuleId; from: number; target: number; rowStep: number } | null>(null);
  const [managing, setManaging] = useState<StoreEntry | null>(null);
  const [removing, setRemoving] = useState<StoreEntry | null>(null);
  const [removed, setRemoved] = useState<StoreEntry | null>(null);
  const manageIndex = managing ? ids.indexOf(managing.module) : -1;

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useLayoutEffect(() => {
    if (removed) heading.current?.focus({ preventScroll: true });
  }, [removed]);

  const move = (id: ModuleId, index: number, by: -1 | 1) => {
    if (index + by < 0 || index + by >= ids.length) return;
    moveModuleInOrder(id, by, ids);
    playSound('shopPop');
  };

  const onDragStart = (event: RowPointerEvent<HTMLButtonElement>, id: ModuleId, from: number) => {
    if (event.button !== 0 || drag.current || ids.length < 2) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    const boxes = ids.map((item) => rowRefs.current.get(item)!.getBoundingClientRect());
    const scroller = event.currentTarget.closest<HTMLElement>('.settings-body');
    const bounds = scroller?.getBoundingClientRect();
    const edgeTop = (bounds?.top ?? 0) + 52;
    const edgeBottom = (bounds?.bottom ?? window.innerHeight) - 52;
    const startY = event.clientY;
    drag.current = {
      id,
      pointerId: event.pointerId,
      startY,
      lastY: startY,
      from,
      target: from,
      midpoints: boxes.map((box) => box.top + box.height / 2),
      rowStep: boxes[1].top - boxes[0].top,
      scroller,
      scrollStart: scroller?.scrollTop ?? 0,
      edgeTop,
      edgeBottom,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    haptic('tap');
    setShifting({ id, from, target: from, rowStep: drag.current.rowStep });
  };

  const updateDrag = () => {
    frame.current = null;
    const current = drag.current;
    if (!current) return;
    const { scroller, lastY, edgeTop, edgeBottom } = current;
    const scrollBefore = scroller?.scrollTop ?? 0;
    if (scroller) {
      if (lastY < edgeTop) scroller.scrollTop -= Math.min(20, (edgeTop - lastY) / 4);
      else if (lastY > edgeBottom) scroller.scrollTop += Math.min(20, (lastY - edgeBottom) / 4);
    }
    const scrollNow = scroller?.scrollTop ?? 0;
    const dy = lastY - current.startY + scrollNow - current.scrollStart;
    const row = rowRefs.current.get(current.id);
    if (row) row.style.setProperty('--wapp-row-drag', `${dy}px`);
    const center = current.midpoints[current.from] + dy;
    let target = current.from;
    for (let i = 0; i < current.midpoints.length; i++) {
      if (i < current.from && center < current.midpoints[i]) {
        target = i;
        break;
      }
      if (i > current.from && center > current.midpoints[i]) target = i;
    }
    if (target !== current.target) {
      current.target = target;
      setShifting({ id: current.id, from: current.from, target, rowStep: current.rowStep });
      haptic('tap');
    }
    if (scrollNow !== scrollBefore) frame.current = requestAnimationFrame(updateDrag);
  };

  const onDragMove = (event: RowPointerEvent<HTMLButtonElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current.lastY = event.clientY;
    if (frame.current === null) frame.current = requestAnimationFrame(updateDrag);
  };

  const finishDrag = (event: RowPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (commit) {
      current.lastY = event.clientY;
      updateDrag();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    }
    frame.current = null;
    drag.current = null;
    rowRefs.current.get(current.id)?.style.removeProperty('--wapp-row-drag');
    setShifting(null);
    if (commit && current.target !== current.from) {
      moveModuleToIndex(current.id, current.target, ids);
      playSound('shopPop');
    }
  };

  const browse = (
    <button className="wapp-manage-action wapp-manage-browse" type="button" onClick={onBrowse}>
      <GlyphIcon glyph="🛍️" name="wappStore" /> {t('settings.miniApps.discover')}
    </button>
  );

  return (
    <section className="wapp-management" aria-labelledby="installed-wapps-title">
      <header className="wapp-management-header">
        <div>
          <h3 id="installed-wapps-title" ref={heading} tabIndex={-1}>
            {t('settings.miniApps.installedTitle')}
          </h3>
          <p>{t('settings.miniApps.installedCount', { n: entries.length })}</p>
        </div>
        {entries.length > 0 && browse}
      </header>
      <div role="status" className="visually-hidden">
        {removed ? t('settings.miniApps.removed', { name: removed.name }) : ''}
      </div>
      {entries.length > 0 ? (
        <>
          <p className="wapp-manage-sort-note">{t('settings.miniApps.sortNote')}</p>
          <ul className={`wapp-manage-list${shifting ? ' sorting' : ''}`} aria-label={t('settings.miniApps.installedTitle')}>
            {entries.map((entry, index) => {
              const { module, name, category, preview } = entry;
              const dragging = shifting?.id === module;
              let offset = 0;
              if (!dragging && shifting) {
                if (index > shifting.from && index <= shifting.target) offset = -shifting.rowStep;
                else if (index < shifting.from && index >= shifting.target) offset = shifting.rowStep;
              }
              return (
                <li
                  ref={(node) => {
                    if (node) rowRefs.current.set(module, node);
                    else rowRefs.current.delete(module);
                  }}
                  className={`wapp-manage-row${dragging ? ' dragging' : ''}`}
                  style={offset ? { translate: `0 ${offset}px` } : undefined}
                  key={module}
                >
                  <button
                    type="button"
                    className="wapp-manage-icon-button wapp-manage-grip"
                    aria-label={t('settings.miniApps.dragHint', { name })}
                    disabled={ids.length < 2}
                    onPointerDown={(event) => onDragStart(event, module, index)}
                    onPointerMove={onDragMove}
                    onPointerUp={(event) => finishDrag(event, true)}
                    onPointerCancel={(event) => finishDrag(event, false)}
                    onLostPointerCapture={(event) => finishDrag(event, false)}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                      event.preventDefault();
                      move(module, index, event.key === 'ArrowUp' ? -1 : 1);
                    }}
                  >
                    <GlyphIcon glyph="⠿" name="wappGrip" />
                  </button>
                  <img className="wapp-manage-cover" src={wappStoreUrl(preview).href} alt="" loading="lazy" />
                  <div className="wapp-manage-name">
                    <strong>{name}</strong>
                    <small>{t(`wappsStore.categories.${category}`)}</small>
                    {(missingById.get(entry.id)?.length ?? 0) > 0 && (
                      <button type="button" className="wapp-manage-perm-alert" onClick={() => onOpenPermissions(entry.id)}>
                        <span aria-hidden>⚠</span>
                        <span>{t('settings.miniApps.missingPermissions', { n: missingById.get(entry.id)!.length })}</span>
                        <span className="wapp-manage-perm-arrow" aria-hidden>
                          ›
                        </span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="wapp-manage-icon-button wapp-manage-options"
                    aria-label={t('settings.miniApps.manage', { name })}
                    title={t('settings.miniApps.manage', { name })}
                    aria-haspopup="dialog"
                    onClick={() => setManaging(entry)}
                  >
                    <span className="wapp-manage-options-label">{t('settings.miniApps.manageAction')}</span>
                    <GlyphIcon glyph="⋯" name="wappMore" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className="wapp-manage-empty">
          <span className="wapp-manage-orb" aria-hidden>
            <GlyphIcon glyph="🧩" name="miniApps" />
          </span>
          <strong>{t('wappsStore.noneInstalled')}</strong>
          <p>{t('settings.miniApps.emptyNote')}</p>
          {browse}
        </div>
      )}
      {managing && manageIndex >= 0 && (
        <Modal label={t('settings.miniApps.manage', { name: managing.name })} onClose={() => setManaging(null)}>
          <ManageActions
            entry={managing}
            index={manageIndex}
            count={ids.length}
            missingPermissions={missingById.get(managing.id) ?? []}
            onOpenPermissions={() => {
              const id = managing.id;
              setManaging(null);
              onOpenPermissions(id);
            }}
            onMove={(by) => move(managing.module, manageIndex, by)}
            onRemove={
              isWappRequired(managing.module)
                ? undefined
                : () => {
                    setManaging(null);
                    setRemoving(managing);
                  }
            }
            onClose={() => setManaging(null)}
          />
        </Modal>
      )}
      {removing && (
        <WappUninstallDialog
          entry={removing}
          onClose={() => setRemoving(null)}
          onUninstalled={() => {
            setRemoving(null);
            setRemoved(removing);
          }}
        />
      )}
    </section>
  );
}

function ManageActions({
  entry,
  index,
  count,
  missingPermissions,
  onOpenPermissions,
  onMove,
  onRemove,
  onClose,
}: {
  entry: StoreEntry;
  index: number;
  count: number;
  missingPermissions: MiniAppPermission[];
  onOpenPermissions: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  return (
    <div className="modal wapp-manage-sheet">
      <div className="wapp-manage-sheet-heading">
        <img className="wapp-manage-cover" src={wappStoreUrl(entry.preview).href} alt="" />
        <div>
          <h3>{entry.name}</h3>
          <p role="status">
            {t('settings.miniApps.position', { position: (index + 1).toLocaleString(locale()), total: count.toLocaleString(locale()) })}
          </p>
        </div>
      </div>
      {missingPermissions.length > 0 && (
        <div className="wapp-manage-perm-box" role="note">
          <strong>
            <span aria-hidden>⚠</span> {t('settings.miniApps.missingPermissions', { n: missingPermissions.length })}
          </strong>
          <p>{t('settings.miniApps.missingPermissionsNote')}</p>
          <ul>
            {missingPermissions.map((perm) => (
              <li key={perm}>{t(`settings.miniApps.perm.${perm}`)}</li>
            ))}
          </ul>
          <button type="button" className="wapp-manage-action wapp-manage-browse" onClick={onOpenPermissions}>
            {t('settings.miniApps.openStorePermissions')}
          </button>
        </div>
      )}
      {count > 1 && (
        <div className="wapp-manage-sheet-move">
          <button type="button" className="wapp-manage-action" disabled={index === 0} onClick={() => onMove(-1)}>
            <GlyphIcon glyph="↑" name="wappUp" /> {t('settings.miniApps.moveUp')}
          </button>
          <button type="button" className="wapp-manage-action" disabled={index === count - 1} onClick={() => onMove(1)}>
            <GlyphIcon glyph="↓" name="wappDown" /> {t('settings.miniApps.moveDown')}
          </button>
        </div>
      )}
      <div className="wapp-manage-sheet-footer">
        {onRemove ? (
          <button type="button" className="wapp-manage-action wapp-manage-danger" onClick={onRemove}>
            <GlyphIcon glyph="−" name="wappRemove" /> {t('wappsStore.uninstall')}
          </button>
        ) : (
          <span className="wapp-manage-required">{t('wappsStore.requiredOnAndroid')}</span>
        )}
        <button type="button" className="wapp-manage-action" onClick={close} autoFocus>
          {t('common.done')}
        </button>
      </div>
    </div>
  );
}
