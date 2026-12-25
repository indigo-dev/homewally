import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { capabilities } from '../native/platform';
import { pickAndroidPhotos } from '../native/photoFolder';
import {
  INTERVALS,
  SCREENSAVER,
  addFiles,
  addMotif,
  fetchMotifs,
  motifThumb,
  orderPhotoAlbum,
  patchFrameSettings,
  removePhotos,
  reorderPhotos,
  shuffledPages,
  usePhotoImage,
  toggleSelected,
  useFrameSettings,
  usePhotos,
  CLOCK_FACES,
  CLOCK_LAYOUTS,
  isAnalog,
  type ClockFace,
  type FrameFit,
  type Motif,
} from '../lib/frame';
import { Clock } from './Clocks';
import { useMinute } from '../lib/clock';
import './frame.css';
import { t } from '../i18n';

const LONG_PRESS_MS = 460;
const MOVE_CANCEL_PX = 10;

function PlusGlyph() {
  return (
    <svg className="fr-check-svg" viewBox="0 0 12 12" aria-hidden>
      <path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg className="fr-check-svg" viewBox="0 0 12 12" aria-hidden>
      <path d="M2.2 6.3 4.8 9l5-5.8" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AlbumThumbnail({ id }: { id: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '160px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const image = usePhotoImage(visible ? id : undefined, 'thumb');
  return (
    <>
      <img ref={ref} src={image?.url} alt="" draggable={false} />
      {image?.credit && <span className="fr-tile-cap">{image.credit}</span>}
    </>
  );
}

type Tab = 'mine' | 'motifs';

const FITS: FrameFit[] = ['cover', 'contain', 'mat'];

/** Album + settings; the slideshow itself is the full-screen `PhotoFrame` opened by the shell. */
export function FrameModule({ onStart }: { onStart: (startId?: string) => void }) {
  const rawPhotos = usePhotos();
  const cfg = useFrameSettings();
  const [tab, setTab] = useSessionTab<Tab>('frame', 'mine');
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [menuPhotoId, setMenuPhotoId] = useState<string | null>(null);
  const [confirmPhotoId, setConfirmPhotoId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Long-press state refs (no re-renders while holding)
  const holdTimer = useRef<number | null>(null);
  const holdStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  // Pointer-based drag state for touch devices on the grip handle
  const touchDrag = useRef<{ fromId: string; targetId: string | null; pointerId: number } | null>(null);

  useEffect(
    () => () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    },
    [],
  );

  const photos = useMemo(() => (rawPhotos === null ? null : orderPhotoAlbum(rawPhotos, cfg.photoOrder)), [rawPhotos, cfg.photoOrder]);

  const selected = new Set(cfg.selected);
  const count = photos?.filter((p) => selected.has(p.id)).length ?? 0;
  const clockOnly = cfg.clockFace !== 'none' && (count === 0 || cfg.clockLayout === 'solo');

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    holdStart.current = null;
  };

  const onTilePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    clearHold();
    suppressClick.current = false;
    holdStart.current = { x: e.clientX, y: e.clientY };
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      suppressClick.current = true;
      haptic('tap');
      setMenuPhotoId(id);
    }, LONG_PRESS_MS);
  };

  const onTilePointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const start = holdStart.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_CANCEL_PX) {
      clearHold();
    }
  };

  const onTileClick = (id: string) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    toggleSelected(id);
    haptic('tap');
  };

  const commitReorder = (fromId: string, toId: string) => {
    if (!photos || fromId === toId) return;
    reorderPhotos(photos, fromId, toId);
    haptic('tap');
    playSound('shopPop');
  };

  const onGripPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    clearHold();
    e.currentTarget.setPointerCapture(e.pointerId);
    touchDrag.current = { fromId: id, targetId: id, pointerId: e.pointerId };
    setDragId(id);
    setDropId(id);
    haptic('tap');
  };

  const onGripPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const cur = touchDrag.current;
    if (!cur || cur.pointerId !== e.pointerId) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-photo-id]');
    const target = hit?.dataset.photoId ?? null;
    if (target && target !== cur.targetId) {
      cur.targetId = target;
      setDropId(target);
      haptic('tap');
    }
  };

  const finishGripDrag = (e: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const cur = touchDrag.current;
    if (!cur || cur.pointerId !== e.pointerId) return;
    touchDrag.current = null;
    setDragId(null);
    setDropId(null);
    if (commit && cur.targetId && cur.targetId !== cur.fromId) {
      commitReorder(cur.fromId, cur.targetId);
    }
  };

  const importFiles = async (files: File[]) => {
    if (!files.length) return;
    setNotice('');
    setImporting({ done: 0, total: files.length });
    const ok = await addFiles(files, (done) => setImporting({ done, total: files.length }));
    setImporting(null);
    if (ok < files.length) setNotice(t('frame.unreadable', { n: files.length - ok }));
  };

  const onFiles = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (fileRef.current) fileRef.current.value = '';
    await importFiles(files);
  };

  const openPhotoPicker = async () => {
    if (capabilities.nativePhotoFolder) {
      try {
        const picked = await pickAndroidPhotos();
        if (picked !== null) {
          await importFiles(picked);
          return;
        }
      } catch {
        // Fall back to standard file input if the native bridge is unavailable
      }
    }
    fileRef.current?.click();
  };

  const menuPhotoActive = menuPhotoId ? selected.has(menuPhotoId) : false;
  const menuIndex = photos?.findIndex((p) => p.id === menuPhotoId) ?? -1;
  const preview = usePhotoImage(clockOnly ? undefined : photos?.find((p) => selected.has(p.id))?.id, 'thumb');
  const now = useMinute();

  return (
    <>
      {notice && <OverlayToast tone="info">{notice}</OverlayToast>}
      <WappToolbar<'mine' | 'motifs'>
        tabs={[
          { id: 'mine', label: t('frame.mine') },
          { id: 'motifs', label: t('frame.discover') },
        ]}
        value={tab}
        ariaLabel={t('titles.frame')}
        onChange={setTab}
        secondary={
          tab === 'mine' && photos?.length ? (
            <>
              <span className="fr-head-info">{t('frame.inShow', { n: count, total: photos.length })}</span>
              <button
                type="button"
                className="btn"
                onClick={() => patchFrameSettings({ selected: count === photos.length ? [] : photos.map((p) => p.id) })}
              >
                {count === photos.length ? t('frame.none') : t('frame.all')}
              </button>
            </>
          ) : undefined
        }
      />
      <div className="fr">
        <section className="view fr-main">
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />

          <div className="fr-scroll">
            {tab === 'mine' ? (
              photos === null ? null : photos.length === 0 && !importing ? (
                <div className="fr-empty">
                  <h3>{t('frame.noPhotos')}</h3>
                  <p>{t('frame.noPhotosHint')}</p>
                  <button className="btn primary" onClick={() => void openPhotoPicker()}>
                    {t('frame.addPhotos')}
                  </button>
                  <button className="btn" onClick={() => setTab('motifs')}>
                    {t('frame.discover')}
                  </button>
                </div>
              ) : (
                <>
                  <p className="fr-note">{t('frame.selectionHint')}</p>
                  <div className="fr-grid fr-grid-selection">
                    <button className="fr-add" onClick={() => void openPhotoPicker()} disabled={!!importing}>
                      {importing ? (
                        <span>
                          {importing.done} / {importing.total} …
                        </span>
                      ) : (
                        <>
                          <b>+</b>
                          <span>{t('frame.addPhotos')}</span>
                        </>
                      )}
                    </button>
                    {photos.map((p) => {
                      const on = selected.has(p.id);
                      const isDragging = dragId === p.id;
                      const isDrop = dropId === p.id && dragId !== null && dragId !== p.id;
                      return (
                        <div
                          key={p.id}
                          data-photo-id={p.id}
                          draggable={photos.length > 1}
                          className={`fr-tile ${on ? 'on' : 'off'}${isDragging ? ' is-dragging' : ''}${isDrop ? ' is-drop' : ''}`}
                          onDragStart={(e) => {
                            clearHold();
                            setDragId(p.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', p.id);
                          }}
                          onDragOver={(e) => {
                            if (!dragId || dragId === p.id) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dropId !== p.id) setDropId(p.id);
                          }}
                          onDragLeave={() => {
                            if (dropId === p.id) setDropId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const from = dragId ?? e.dataTransfer.getData('text/plain');
                            setDragId(null);
                            setDropId(null);
                            if (from && from !== p.id) commitReorder(from, p.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setDropId(null);
                          }}
                        >
                          <button
                            type="button"
                            className="fr-tile-hit"
                            onPointerDown={(e) => onTilePointerDown(e, p.id)}
                            onPointerMove={onTilePointerMove}
                            onPointerUp={clearHold}
                            onPointerCancel={clearHold}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              clearHold();
                              haptic('tap');
                              setMenuPhotoId(p.id);
                            }}
                            onClick={() => onTileClick(p.id)}
                            aria-label={on ? t('frame.removeFromShow') : t('frame.addToShow')}
                          >
                            <AlbumThumbnail id={p.id} />
                            <span className="fr-check" aria-hidden>
                              {on ? <CheckGlyph /> : null}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="fr-play"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStart(p.id);
                            }}
                            aria-label={t('frame.startHere')}
                          >
                            ▶
                          </button>
                          {photos.length > 1 && (
                            <button
                              type="button"
                              className="fr-grip"
                              aria-label={t('frame.dragReorder')}
                              title={t('frame.dragReorder')}
                              onClick={(e) => {
                                if (e.detail === 0) setMenuPhotoId(p.id);
                              }}
                              onPointerDown={(e) => onGripPointerDown(e, p.id)}
                              onPointerMove={onGripPointerMove}
                              onPointerUp={(e) => {
                                if (touchDrag.current?.targetId === p.id) setMenuPhotoId(p.id);
                                finishGripDrag(e, true);
                              }}
                              onPointerCancel={(e) => finishGripDrag(e, false)}
                              onLostPointerCapture={(e) => finishGripDrag(e, false)}
                            >
                              ⠿
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )
            ) : (
              <MotifBrowser />
            )}
          </div>
        </section>

        <aside className="view fr-side">
          <div className="fr-side-head">
            {(clockOnly || count > 0) && (
              <div className="fr-preview" aria-hidden>
                {preview && <img src={preview.url} alt="" style={{ objectFit: cfg.fit === 'cover' ? 'cover' : 'contain' }} />}
                {cfg.clockFace !== 'none' && <Clock face={cfg.clockFace} now={now} seconds={cfg.seconds} />}
              </div>
            )}
            <span className="fr-hint">
              {t('frame.screensaver')}: {cfg.screensaverMin ? t('frame.minutes', { n: cfg.screensaverMin }) : t('frame.off')}
            </span>
            <button className="btn primary fr-start" disabled={count === 0 && !clockOnly} onClick={() => onStart()}>
              {clockOnly ? t('frame.showClock') : count === 1 ? t('frame.showPhoto') : t('frame.startShow')}
            </button>
            {count === 0 && <p className="fr-start-hint">{clockOnly ? t('frame.clockOnlyHint') : t('frame.selectHint')}</p>}
          </div>

          <div className="fr-side-scroll">
            {/* 1. Screensaver right at the top */}
            <details className="fr-section">
              <summary className="fr-section-head">{t('frame.screensaver')}</summary>
              <div className="fr-field">
                <div className="fr-chips">
                  {SCREENSAVER.map((m) => (
                    <button
                      key={m}
                      className={cfg.screensaverMin === m ? 'on' : ''}
                      onClick={() => patchFrameSettings({ screensaverMin: m })}
                    >
                      {m === 0 ? t('frame.off') : t('frame.minutes', { n: m })}
                    </button>
                  ))}
                </div>
              </div>
            </details>

            {/* 2. Slideshow */}
            <details className="fr-section">
              <summary className="fr-section-head">{t('frame.sectionSlideshow')}</summary>
              <div className="fr-field">
                <span>{t('frame.interval')}</span>
                <div className="fr-chips">
                  {INTERVALS.map((i) => (
                    <button
                      key={i.sec}
                      className={cfg.intervalSec === i.sec ? 'on' : ''}
                      onClick={() => patchFrameSettings({ intervalSec: i.sec })}
                    >
                      {i.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="fr-field">
                <span>{t('frame.order')}</span>
                <OptionGroup<'seq' | 'shuffle'>
                  label={t('frame.order')}
                  value={cfg.order}
                  onChange={(order) => patchFrameSettings({ order })}
                  options={[
                    { value: 'seq', label: t('frame.seq') },
                    { value: 'shuffle', label: t('frame.shuffle') },
                  ]}
                />
              </div>

              <div className="fr-field">
                <span>{t('frame.fit')}</span>
                <div className="fr-fits" role="radiogroup" aria-label={t('frame.fit')}>
                  {FITS.map((f) => (
                    <button
                      key={f}
                      role="radio"
                      aria-checked={cfg.fit === f}
                      className={`fr-fit ${cfg.fit === f ? 'on' : ''}`}
                      onClick={() => patchFrameSettings({ fit: f })}
                    >
                      {/* miniature screen with a portrait photo, drawn the way this option shows it */}
                      <span className={`fr-fit-thumb fit-${f}`} aria-hidden>
                        <i />
                      </span>
                      <span>{t(`frame.fits.${f}`)}</span>
                    </button>
                  ))}
                </div>
                <label className="fr-toggle">
                  {t('frame.zoom')}
                  <input
                    type="checkbox"
                    checked={cfg.motion}
                    disabled={cfg.fit === 'mat'}
                    onChange={(e) => patchFrameSettings({ motion: e.target.checked })}
                  />
                </label>
              </div>
            </details>

            {/* 3. Date, Weather & Events as own section above Clocks */}
            <details className="fr-section">
              <summary className="fr-section-head">{t('frame.sectionInfo')}</summary>
              <div className="fr-field fr-toggles-list">
                <label className="fr-toggle">
                  {t('frame.date')}
                  <input type="checkbox" checked={cfg.date} onChange={(e) => patchFrameSettings({ date: e.target.checked })} />
                </label>
                <label className="fr-toggle">
                  {t('frame.weather')}
                  <input type="checkbox" checked={cfg.weather} onChange={(e) => patchFrameSettings({ weather: e.target.checked })} />
                </label>
                <label className="fr-toggle">
                  {t('frame.events')}
                  <input type="checkbox" checked={cfg.events} onChange={(e) => patchFrameSettings({ events: e.target.checked })} />
                </label>
              </div>
            </details>

            {/* 4. Clocks */}
            <details className="fr-section">
              <summary className="fr-section-head">{t('frame.clock')}</summary>
              <ClockSettings />
            </details>
          </div>
        </aside>
      </div>

      {/* Long-press photo options menu */}
      {menuPhotoId && (
        <Modal onClose={() => setMenuPhotoId(null)} label={t('frame.photoOptionsTitle')}>
          <div className="modal fr-action-modal">
            <div className="fr-action-preview">
              <AlbumThumbnail id={menuPhotoId} />
              <span className={`fr-action-status ${menuPhotoActive ? 'on' : 'off'}`}>
                {menuPhotoActive ? t('frame.statusActive') : t('frame.statusInactive')}
              </span>
            </div>
            <div className="fr-action-btns">
              {menuIndex >= 0 &&
                [-1, 1].map((step) => {
                  const target = photos?.[menuIndex + step];
                  return (
                    target && (
                      <button
                        key={step}
                        className="btn"
                        onClick={() => {
                          commitReorder(menuPhotoId, target.id);
                          setMenuPhotoId(null);
                        }}
                      >
                        {step < 0 ? t('frame.earlier') : t('frame.later')}
                      </button>
                    )
                  );
                })}
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  toggleSelected(menuPhotoId);
                  haptic('tap');
                  setMenuPhotoId(null);
                }}
              >
                {menuPhotoActive ? t('frame.deactivate') : t('frame.activate')}
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  const id = menuPhotoId;
                  setMenuPhotoId(null);
                  setConfirmPhotoId(id);
                }}
              >
                {t('frame.removePhoto')}
              </button>
              <button type="button" className="btn" onClick={() => setMenuPhotoId(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {confirmPhotoId && (
        <ConfirmDialog
          title={t('common.delete')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            removePhotos([confirmPhotoId]);
            setConfirmPhotoId(null);
          }}
          onClose={() => setConfirmPhotoId(null)}
        >
          <p>{t('frame.confirmDelete')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** 10:09 – the classic watch pose, so the previews show both hands nicely */
const PREVIEW_TIME = new Date(2026, 0, 1, 10, 9);

/** Clock face and its placement – each choice with a small preview. */
function ClockSettings() {
  const cfg = useFrameSettings();
  const on = cfg.clockFace !== 'none';
  const faceCard = (id: ClockFace, label: string) => (
    <button
      key={id}
      role="radio"
      aria-checked={cfg.clockFace === id}
      className={`fr-ck ${cfg.clockFace === id ? 'on' : ''}`}
      onClick={() => patchFrameSettings({ clockFace: id })}
    >
      <span className="fr-ck-thumb" aria-hidden>
        {id === 'none' ? <span className="fr-ck-none">—</span> : <Clock face={id} now={PREVIEW_TIME} seconds={cfg.seconds} still />}
      </span>
      <span>{label}</span>
    </button>
  );
  return (
    <>
      <div className="fr-field">
        <div className="fr-cks" role="radiogroup" aria-label={t('frame.clock')}>
          {faceCard('none', t('frame.noClock'))}
          {CLOCK_FACES.filter((f) => f.kind === 'digital').map((f) => faceCard(f.id, f.label))}
        </div>
        <div className="fr-cks" role="radiogroup" aria-label={t('frame.analog')}>
          {CLOCK_FACES.filter((f) => f.kind === 'analog').map((f) => faceCard(f.id, f.label))}
        </div>

        {on && (
          <>
            <div className="fr-fits" role="radiogroup" aria-label={t('frame.clockPlace')}>
              {CLOCK_LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  role="radio"
                  aria-checked={cfg.clockLayout === l.id}
                  className={`fr-fit ${cfg.clockLayout === l.id ? 'on' : ''}`}
                  onClick={() => patchFrameSettings({ clockLayout: l.id })}
                >
                  <span className={`fr-fit-thumb fr-lay-${l.id}`} aria-hidden>
                    {l.id !== 'solo' && <i />}
                    <b />
                  </span>
                  <span>{l.label}</span>
                </button>
              ))}
            </div>
            {isAnalog(cfg.clockFace) && (
              <label className="fr-toggle">
                {t('frame.seconds')}
                <input type="checkbox" checked={cfg.seconds} onChange={(e) => patchFrameSettings({ seconds: e.target.checked })} />
              </label>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** Free photos from picsum.photos (Unsplash licence). A tap downloads the motif into the album. */
function MotifBrowser() {
  const photos = usePhotos();
  const [pages] = useState(shuffledPages);
  const [motifs, setMotifs] = useState<Motif[]>([]);
  const [page, setPage] = useState(0);
  // page 0 starts loading right away; the buttons set the flags for the next page / retry
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (page >= pages.length) return;
    let cancelled = false;
    fetchMotifs(pages[page])
      .then((list) => !cancelled && setMotifs((m) => [...m, ...list]))
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [pages, page, retry]);

  const inAlbum = new Map((photos ?? []).filter((p) => p.motifId).map((p) => [p.motifId!, p.id]));
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [motifNotice, setMotifNotice] = useState('');

  const pick = async (m: Motif) => {
    setMotifNotice('');
    const existing = inAlbum.get(m.id);
    if (existing) {
      setConfirmRemoveId(existing);
      return;
    }
    setBusy((b) => new Set(b).add(m.id));
    try {
      await addMotif(m);
    } catch {
      setMotifNotice(t('frame.motifFailed'));
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(m.id);
        return n;
      });
    }
  };

  return (
    <>
      <p className="fr-note">{t('frame.motifNote')}</p>
      {motifNotice && (
        <p className="fr-note warn" role="status">
          {motifNotice}
        </p>
      )}
      <div className="fr-grid">
        {motifs.map((m) => {
          const has = inAlbum.has(m.id);
          return (
            <div key={m.id} className={`fr-tile ${has ? 'on' : ''}`}>
              <button
                className="fr-tile-hit"
                onClick={() => pick(m)}
                disabled={busy.has(m.id)}
                aria-label={t('frame.motifBy', { author: m.author })}
              >
                <img src={motifThumb(m)} alt="" loading="lazy" draggable={false} />
                <span className="fr-check" aria-hidden>
                  {has ? <CheckGlyph /> : <PlusGlyph />}
                </span>
                <span className="fr-tile-cap">{m.author}</span>
                {busy.has(m.id) && (
                  <span className="fr-busy">
                    <span className="fr-spinner" />
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
      {error && (
        <div className="fr-empty">
          <p>{t('frame.motifsFailed')}</p>
          <button
            className="btn"
            onClick={() => {
              setLoading(true);
              setError(false);
              setRetry((r) => r + 1);
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      )}
      {!error && page < pages.length - 1 && (
        <div className="fr-more">
          <button
            className="btn"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setPage((p) => p + 1);
            }}
          >
            {loading ? t('dashboard.loading') : t('frame.moreMotifs')}
          </button>
        </div>
      )}
      {confirmRemoveId && (
        <ConfirmDialog
          title={t('common.delete')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            removePhotos([confirmRemoveId]);
            setConfirmRemoveId(null);
          }}
          onClose={() => setConfirmRemoveId(null)}
        >
          <p>{t('frame.confirmRemoveMotif')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
