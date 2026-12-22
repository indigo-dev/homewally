import { useState } from 'react';
import { t } from '../i18n';

export function AimControls({
  onShoot,
  angle = 0,
  maxPull,
}: {
  onShoot: (dx: number, dy: number) => void;
  angle?: number;
  maxPull: number;
}) {
  const [degrees, setDegrees] = useState(angle);
  const [power, setPower] = useState(60);
  return (
    <details className="game-aim">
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
            const radians = (degrees * Math.PI) / 180;
            const pull = (power * maxPull) / 100;
            const details = e.currentTarget.closest('details');
            if (details) details.open = false;
            onShoot(-Math.cos(radians) * pull, Math.sin(radians) * pull);
          }}
        >
          {t('games.shoot')}
        </button>
      </div>
    </details>
  );
}
