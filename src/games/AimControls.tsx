import { useEffect, useState } from 'react';
import { t } from '../i18n';

export function AimControls({
  onShoot,
  onAim,
  angle = 0,
  maxPull,
}: {
  onShoot: (dx: number, dy: number) => void;
  /** the pull while the sliders are open (to draw the aim on the field), then `null` */
  onAim?: (pull: { x: number; y: number } | null) => void;
  angle?: number;
  maxPull: number;
}) {
  const [degrees, setDegrees] = useState(angle);
  const [power, setPower] = useState(60);
  const [open, setOpen] = useState(false);
  const radians = (degrees * Math.PI) / 180;
  const pull = (power * maxPull) / 100;
  const x = -Math.cos(radians) * pull;
  const y = Math.sin(radians) * pull;
  useEffect(() => {
    onAim?.(open ? { x, y } : null);
    return () => onAim?.(null);
  });
  return (
    <details className="game-aim" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="btn">{t('games.aim')}</summary>
      <div>
        <label>
          {t('games.angle')} {degrees}°{' '}
          <span aria-hidden style={{ display: 'inline-block', transform: `rotate(${-degrees}deg)` }}>
            ➜
          </span>
          <input type="range" min="0" max="359" value={degrees} onChange={(e) => setDegrees(e.target.valueAsNumber)} />
        </label>
        <label>
          {t('games.strength')} {power}%
          <input type="range" min="15" max="100" value={power} onChange={(e) => setPower(e.target.valueAsNumber)} />
        </label>
        <button
          className="btn primary"
          onClick={(e) => {
            const details = e.currentTarget.closest('details');
            if (details) details.open = false;
            onShoot(x, y);
          }}
        >
          {t('games.shoot')}
        </button>
      </div>
    </details>
  );
}
