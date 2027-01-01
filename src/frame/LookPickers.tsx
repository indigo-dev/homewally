import { CLOCK_FACES, patchFrameSettings, useFrameSettings, type ClockFace, type FrameFit } from '../lib/frame';
import { t } from '../i18n';
import { Clock } from './Clocks';
import './frame.css';

const FITS: FrameFit[] = ['cover', 'contain', 'mat'];

/** 10:09 – the classic watch pose, so the previews show both hands nicely */
const PREVIEW_TIME = new Date(2026, 0, 1, 10, 9);

/** Clock faces, each with a small preview. */
export function ClockFacePicker() {
  const cfg = useFrameSettings();
  const faceCard = (id: ClockFace, label: string) => (
    <button
      key={id}
      type="button"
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
      <div className="fr-cks" role="radiogroup" aria-label={t('frame.clock')}>
        {faceCard('none', t('frame.noClock'))}
        {CLOCK_FACES.filter((f) => f.kind === 'digital').map((f) => faceCard(f.id, f.label))}
      </div>
      <div className="fr-cks" role="radiogroup" aria-label={t('frame.analog')}>
        {CLOCK_FACES.filter((f) => f.kind === 'analog').map((f) => faceCard(f.id, f.label))}
      </div>
    </>
  );
}

/** How a photo fills the screen: miniature screens with a portrait photo, drawn the way each option shows it. */
export function FitPicker() {
  const cfg = useFrameSettings();
  return (
    <div className="fr-fits" role="radiogroup" aria-label={t('frame.fit')}>
      {FITS.map((f) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={cfg.fit === f}
          className={`fr-fit ${cfg.fit === f ? 'on' : ''}`}
          onClick={() => patchFrameSettings({ fit: f })}
        >
          <span className={`fr-fit-thumb fit-${f}`} aria-hidden>
            <i />
          </span>
          <span>{t(`frame.fits.${f}`)}</span>
        </button>
      ))}
    </div>
  );
}
