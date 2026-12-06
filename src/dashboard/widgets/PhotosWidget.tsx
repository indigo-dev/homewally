import { useEffect, useState } from 'react';
import { usePhotoImage, useFrameSettings, usePhotos } from '../../lib/frame';
import { Empty, stop, useDash, type WidgetProps } from './shared';
import { t } from '../../i18n';

const PREVIEW_PHOTO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#fed7aa"/><stop offset="100%" stop-color="#fb923c"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/><circle cx="460" cy="115" r="46" fill="#fef08a" opacity="0.92"/><path d="M0 310 L150 185 L290 285 L430 170 L600 295 L600 400 L0 400 Z" fill="#1e3a5f" opacity="0.72"/><path d="M0 340 L195 235 L350 325 L505 245 L600 320 L600 400 L0 400 Z" fill="#0f2942" opacity="0.88"/></svg>',
  );

export function PhotosWidget({ size }: WidgetProps) {
  const { startFrame, openModule, preview } = useDash();
  const photos = usePhotos();
  const cfg = useFrameSettings();
  const selected = (photos ?? []).filter((p) => cfg.selected.includes(p.id));
  const pool = selected.length ? selected : (photos ?? []);
  const [i, setI] = useState(() => Math.floor(Math.random() * 1000));
  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 20_000);
    return () => clearInterval(t);
  }, []);
  const photo = pool.length ? pool[i % pool.length] : undefined;
  const image = usePhotoImage(photo?.id, size === 'l' || size === 'xl' ? 'full' : 'thumb');

  if (preview && !photo) {
    return (
      <div className="dw-photo">
        <img src={PREVIEW_PHOTO_SVG} alt="" draggable={false} />
        <span className="dw-photo-play">{t('dashboard.slideshow')}</span>
      </div>
    );
  }
  if (photos === null) return <Empty>{t('dashboard.loading')}</Empty>;
  if (!photo)
    return (
      <Empty action={t('dashboard.addPhotos')} onAction={() => openModule('frame')}>
        {t('dashboard.noPhotos')}
      </Empty>
    );
  return (
    <div
      className="dw-photo"
      onClick={(e) => {
        if (!selected.length) return; // no slideshow selection: the tap opens the module
        stop(e);
        startFrame(photo.id);
      }}
    >
      <img key={photo.id} src={image?.url} alt="" draggable={false} />
      {selected.length > 0 && <span className="dw-photo-play">{t('dashboard.slideshow')}</span>}
    </div>
  );
}
