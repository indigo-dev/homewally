import { useRef, useState, type ChangeEvent } from 'react';
import { Modal } from './Modal';
import { t } from '../i18n';
import { fetchIcs, normalizeIcsUrl, type Proxy } from '../lib/icsFetch';
import { capabilities } from '../native/platform';

export function IcsImportModal({
  title,
  hint,
  proxy,
  onIcsLoaded,
  onClose,
}: {
  title: string;
  hint: string;
  proxy: Proxy;
  onIcsLoaded: (icsText: string) => string | null;
  onClose: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const err = onIcsLoaded(await file.text());
      if (err) setError(err);
    } catch {
      setError(t('waste.icsError'));
    }
  };

  const loadUrl = async () => {
    const clean = normalizeIcsUrl(url);
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    try {
      const text = await fetchIcs(proxy, clean, true);
      const err = onIcsLoaded(text);
      if (err) setError(err);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('waste.icsError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal onClose={onClose} label={title}>
      <div className="modal event-editor">
        <input hidden ref={fileRef} type="file" accept=".ics,text/calendar" onChange={onFile} />
        <div className="event-editor-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <p className="muted small">{hint}</p>
          <div>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              {t('waste.importIcsBtn')} (.ics)
            </button>
          </div>
          <label className="event-field">
            <span>{t('waste.icsSubUrlLabel')}</span>
            <input
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t('waste.icsSubUrlPlaceholder')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void loadUrl();
                }
              }}
            />
          </label>
          {!capabilities.nativeHttp && !proxy.url.trim() && <p className="muted small">{t('waste.icsSubNoProxy')}</p>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="event-editor-foot">
          <button type="button" className="btn" disabled={loading} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!url.trim() || loading} onClick={() => void loadUrl()}>
            {loading ? t('waste.icsSubLoading') : t('waste.icsSubLoadBtn')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
