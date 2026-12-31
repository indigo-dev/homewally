import { useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { useMinute } from '../lib/clock';
import {
  addFiles,
  orderPhotoAlbum,
  patchFrameSettings,
  removePhotos,
  reorderPhotos,
  toggleSelected,
  useFrameSettings,
  usePhotos,
  type ClockLayout,
} from '../lib/frame';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { standbySky } from '../lib/standbySky';
import { capabilities } from '../native/platform';
import { pickAndroidPhotos } from '../native/photoFolder';
import { MoreDots } from '../components/Icon';
import { t } from '../i18n';
import { Clock } from './Clocks';
import { FilmStrip, PhotoThumb } from './FilmStrip';
import { AutoStartDialog, DesignDialog } from './FrameSettings';
import { FrameStage } from './FrameStage';
import { MotifBrowser } from './MotifBrowser';
import './frame.css';

type Tab = 'mine' | 'motifs';

/** The wall in small, the photos as a film strip below it; the show itself is the full-screen `PhotoFrame` of the shell. */
export function FrameModule({ onStart }: { onStart: (startId?: string) => void }) {
  const rawPhotos = usePhotos();
  const cfg = useFrameSettings();
  const now = useMinute();
  const [tab, setTab] = useSessionTab<Tab>('frame', 'mine');
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'design' | 'auto' | null>(null);
  const [menuPhotoId, setMenuPhotoId] = useState<string | null>(null);
  const [confirmPhotoId, setConfirmPhotoId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [clockPlace, setClockPlace] = useState<ClockLayout>('corner');
  const fileRef = useRef<HTMLInputElement>(null);

  const photos = useMemo(() => (rawPhotos === null ? null : orderPhotoAlbum(rawPhotos, cfg.photoOrder)), [rawPhotos, cfg.photoOrder]);
  const selected = useMemo(() => new Set(cfg.selected), [cfg.selected]);
  const inShow = photos?.filter((p) => selected.has(p.id)) ?? [];
  const count = inShow.length;
  const solo = cfg.clockLayout === 'solo';
  const clockOnly = count === 0 || solo;
  const canStart = count > 0 || cfg.clockFace !== 'none';
  // the tapped photo stays on the stage as long as it exists, otherwise the show's first one
  const shown = solo ? undefined : (photos?.find((p) => p.id === picked) ?? inShow[0])?.id;
  const shownOff = shown !== undefined && !selected.has(shown);

  const commitReorder = (fromId: string, toId: string) => {
    if (!photos || fromId === toId) return;
    reorderPhotos(photos, fromId, toId);
    haptic('tap');
    playSound('shopPop');
  };

  const show = (id: string) => {
    setPicked(id);
    haptic('tap');
    if (solo) patchFrameSettings({ clockLayout: clockPlace });
  };
  const showClockOnly = () => {
    if (solo) return;
    setClockPlace(cfg.clockLayout);
    patchFrameSettings({ clockLayout: 'solo' });
    haptic('tap');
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
  const sky = standbySky(now.getHours() * 60 + now.getMinutes());

  return (
    <>
      {notice && <OverlayToast tone="info">{notice}</OverlayToast>}
      <WappToolbar<Tab>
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
      {tab === 'motifs' ? (
        <section className="view fr-main">
          <div className="fr-scroll">
            <MotifBrowser />
          </div>
        </section>
      ) : (
        photos !== null && (
          <div className="fr">
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
            <FrameStage photoId={shown} photoCount={shown ? Math.max(count, 1) : count}>
              {shownOff && <span className="fr-stage-note">{t('frame.notInShow')}</span>}
              {shown && (
                <button
                  type="button"
                  className="fr-stage-more"
                  aria-label={t('frame.photoOptionsTitle')}
                  onClick={() => setMenuPhotoId(shown)}
                >
                  <MoreDots />
                </button>
              )}
            </FrameStage>
            <div className="fr-side">
              <button type="button" className="btn primary fr-start" disabled={!canStart} onClick={() => onStart(shown)}>
                {clockOnly ? t('frame.showClock') : count === 1 ? t('frame.showPhoto') : t('frame.startShow')}
              </button>
              <button type="button" className="btn" onClick={() => setDialog('auto')}>
                {cfg.screensaverMin ? t('frame.autoOn', { n: cfg.screensaverMin }) : t('frame.autoOff')}
              </button>
              <button type="button" className="btn" onClick={() => setDialog('design')}>
                {t('frame.design')}
              </button>
              <p className="fr-hint">{t('frame.stageHint')}</p>
            </div>
            <div className="fr-strip">
              <button type="button" className="fr-add" onClick={() => void openPhotoPicker()} disabled={!!importing}>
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
              {photos.length === 0 ? (
                <p className="fr-hint">{t('frame.noPhotosHint')}</p>
              ) : (
                <>
                  <button
                    type="button"
                    className={`fr-only-clock ${solo ? 'is-shown' : ''}`}
                    aria-pressed={solo}
                    aria-label={t('frame.layouts.solo')}
                    style={{ background: `linear-gradient(${sky.top}, ${sky.bottom})` }}
                    onClick={showClockOnly}
                  >
                    <Clock face={cfg.clockFace === 'none' ? 'd-light' : cfg.clockFace} now={now} seconds={false} still />
                  </button>
                  <FilmStrip
                    photos={photos}
                    selected={selected}
                    shown={shown}
                    onShow={show}
                    onToggle={(id) => {
                      toggleSelected(id);
                      haptic('tap');
                    }}
                    onOptions={setMenuPhotoId}
                    onMove={commitReorder}
                  />
                </>
              )}
            </div>
          </div>
        )
      )}

      {dialog === 'design' && <DesignDialog onClose={() => setDialog(null)} />}
      {dialog === 'auto' && <AutoStartDialog onClose={() => setDialog(null)} />}

      {/* Photo options menu */}
      {menuPhotoId && (
        <Modal onClose={() => setMenuPhotoId(null)} label={t('frame.photoOptionsTitle')}>
          <div className="modal fr-action-modal">
            <div className="fr-action-preview">
              <PhotoThumb id={menuPhotoId} />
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
