import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { addMotif, motifThumb, removePhotos, shuffle, usePhotos } from '../lib/frame';
import { MOTIFS, type Motif } from '../lib/motifs';
import { t } from '../i18n';
import { CheckGlyph, PlusGlyph } from './glyphs';

/** Free photos from picsum.photos (Unsplash licence). A tap downloads the motif into the album. */
export function MotifBrowser() {
  const photos = usePhotos();
  // another order on every visit, so different motifs come first
  const [motifs] = useState(() => shuffle([...MOTIFS]));
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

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
      {failed && (
        <div className="fr-empty" role="status">
          <p>{t('frame.motifsFailed')}</p>
          <button
            className="btn"
            onClick={() => {
              setFailed(false);
              setRetry((r) => r + 1);
            }}
          >
            {t('common.retry')}
          </button>
        </div>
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
                <img key={retry} src={motifThumb(m)} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />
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
