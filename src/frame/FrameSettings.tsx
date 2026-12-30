import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import {
  CLOCK_FACES,
  CLOCK_LAYOUTS,
  INTERVALS,
  SCREENSAVER,
  isAnalog,
  patchFrameSettings,
  useFrameSettings,
  type ClockFace,
  type FrameFit,
} from '../lib/frame';
import { useHasSource } from '../modules/dataSources';
import { t } from '../i18n';
import { Clock } from './Clocks';

const FITS: FrameFit[] = ['cover', 'contain', 'mat'];

/** Everything about the look that is not touched on the stage itself. */
export function DesignDialog({ onClose }: { onClose: () => void }) {
  const cfg = useFrameSettings();
  const hasWeather = useHasSource('weather');
  const hasEvents = useHasSource('events');
  return (
    <Modal onClose={onClose} label={t('frame.design')}>
      <div className="modal fr-dialog">
        <h2>{t('frame.design')}</h2>
        <section className="fr-section">
          <h3 className="fr-section-head">{t('frame.clock')}</h3>
          <ClockSettings />
        </section>
        <section className="fr-section">
          <h3 className="fr-section-head">{t('frame.sectionInfo')}</h3>
          <div className="fr-field fr-toggles-list">
            <label className="fr-toggle">
              {t('frame.date')}
              <input type="checkbox" checked={cfg.date} onChange={(e) => patchFrameSettings({ date: e.target.checked })} />
            </label>
            {hasWeather && (
              <label className="fr-toggle">
                {t('frame.weather')}
                <input type="checkbox" checked={cfg.weather} onChange={(e) => patchFrameSettings({ weather: e.target.checked })} />
              </label>
            )}
            {hasEvents && (
              <label className="fr-toggle">
                {t('frame.events')}
                <input type="checkbox" checked={cfg.events} onChange={(e) => patchFrameSettings({ events: e.target.checked })} />
              </label>
            )}
          </div>
        </section>

        <section className="fr-section">
          <h3 className="fr-section-head">{t('frame.sectionSlideshow')}</h3>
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
        </section>

        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.done')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** After how many quiet minutes Standby starts on its own. */
export function AutoStartDialog({ onClose }: { onClose: () => void }) {
  const { screensaverMin } = useFrameSettings();
  return (
    <Modal onClose={onClose} label={t('frame.autoTitle')}>
      <div className="modal fr-dialog">
        <h2>{t('frame.autoTitle')}</h2>
        <p className="fr-hint">{t('frame.autoHint')}</p>
        <div className="fr-chips" role="radiogroup" aria-label={t('frame.autoTitle')}>
          {SCREENSAVER.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={screensaverMin === m}
              className={screensaverMin === m ? 'on' : ''}
              onClick={() => {
                patchFrameSettings({ screensaverMin: m });
                onClose();
              }}
            >
              {m === 0 ? t('frame.off') : t('frame.minutes', { n: m })}
            </button>
          ))}
        </div>
      </div>
    </Modal>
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
