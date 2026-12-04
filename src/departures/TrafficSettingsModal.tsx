import { useState } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { clearRoadCache, type TrafficProvider, type TrafficSecrets } from '../lib/roadRouting';

interface Props {
  provider: TrafficProvider;
  secrets: TrafficSecrets;
  onSave: (provider: TrafficProvider, secrets: TrafficSecrets) => void;
  onClose: () => void;
}

const PROVIDERS: readonly { id: TrafficProvider; icon: string }[] = [
  { id: 'osrm', icon: '🗺️' },
  { id: 'tomtom', icon: '🚦' },
  { id: 'google', icon: '📍' },
];

export function TrafficSettingsModal({ provider, secrets, onSave, onClose }: Props) {
  const [selected, setSelected] = useState<TrafficProvider>(provider);
  const [tomtomKey, setTomtomKey] = useState(secrets.tomtomKey);
  const [googleKey, setGoogleKey] = useState(secrets.googleKey);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    clearRoadCache();
    onSave(selected, { tomtomKey: tomtomKey.trim(), googleKey: googleKey.trim() });
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('departures.trafficTitle')}>
      <form onSubmit={submit} className="modal event-editor dep-editor">
        <div className="event-editor-head">
          <h2>🚦 {t('departures.trafficTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <p className="muted small" style={{ margin: 0 }}>
            {t('departures.trafficIntro')}
          </p>

          <div className="dep-provider-list">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`dep-provider-card ${selected === p.id ? 'on' : ''}`}
                onClick={() => setSelected(p.id)}
                aria-pressed={selected === p.id}
              >
                <span className="dep-provider-icon" aria-hidden>
                  {p.icon}
                </span>
                <div className="dep-provider-info">
                  <strong>{t(`departures.providers.${p.id}.title`)}</strong>
                  <small className="muted">{t(`departures.providers.${p.id}.desc`)}</small>
                </div>
              </button>
            ))}
          </div>

          {selected === 'tomtom' && (
            <div className="event-field">
              <span>{t('departures.tomtomKeyLabel')}</span>
              <input
                type="password"
                value={tomtomKey}
                onChange={(e) => setTomtomKey(e.target.value)}
                placeholder="TomTom API Key"
                autoComplete="off"
              />
              <small className="muted">{t('departures.tomtomKeyHint')}</small>
            </div>
          )}

          {selected === 'google' && (
            <div className="event-field">
              <span>{t('departures.googleKeyLabel')}</span>
              <input
                type="password"
                value={googleKey}
                onChange={(e) => setGoogleKey(e.target.value)}
                placeholder="Google Routes API Key (AIza…)"
                autoComplete="off"
              />
              <small className="muted">{t('departures.googleKeyHint')}</small>
            </div>
          )}

          <small className="muted">🔒 {t('departures.keysLocalOnly')}</small>
        </div>

        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary">
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
